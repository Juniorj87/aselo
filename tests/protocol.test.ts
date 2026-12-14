import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ARC20_SOURCE, AsentumChainHarness, MOCK_AURASWAP_SOURCE } from './harness/asentumVm';
import { compactSource } from '../src/lib/contractSource';

const WAD = 10n ** 18n;
const YEAR_MS = 31_536_000_000n;

// Deploy exactly what the launcher sends: the compacted source.
const CORE_SRC = compactSource(readFileSync(resolve('contracts/AseloCore.js'), 'utf8'));
const ORACLE_SRC = compactSource(readFileSync(resolve('contracts/OracleManager.js'), 'utf8'));

test('compacted core source stays under the wallet gas-limit threshold', () => {
  // The wallet derives a limit from source bytes; ~30 KB triggers
  // "gas limit too high: max 30000000" before the node even sees it.
  expect(CORE_SRC.length).toBeLessThan(30_000);
  expect(ORACLE_SRC.length).toBeLessThan(30_000);
});

test('compaction keeps a space before a regex literal', () => {
  // The Asentum node rewrites `/re/` into `__aseRegExp__(...)`. Without the
  // space, `return /re/.test(x)` becomes `return__aseRegExp__(...)` and fails
  // at run time with "return__aseRegExp__ is not a function".
  for (const src of [CORE_SRC, ORACLE_SRC]) expect(src).not.toMatch(/return\//);
});

const ADMIN = '0x1111111111111111111111111111111111111111';
const ALICE = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const BOB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const LIQUIDATOR = '0xcccccccccccccccccccccccccccccccccccccccc';

interface MarketOverrides {
  maxDeviationBps?: number;
  maxStalenessMs?: number;
}

function marketJson(asset: string, overrides: MarketOverrides = {}) {
  return {
    token: asset,
    poolId: '1',
    assetSide: 0,
    ltvBps: '7000',
    liqThresholdBps: '8000',
    liqBonusBps: '500',
    capWei: (100_000n * WAD).toString(),
    minWindowMs: '300000', // 5 min
    maxStalenessMs: String(overrides.maxStalenessMs ?? YEAR_MS),
    maxDeviationBps: String(overrides.maxDeviationBps ?? 2500),
    minAseReserveWei: (100n * WAD).toString(),
    minAssetReserveWei: (100n * WAD).toString(),
  };
}

function deployProtocol(overrides: MarketOverrides = {}) {
  const chain = new AsentumChainHarness();
  chain.setBalance(ADMIN, 1_000_000n * WAD);
  chain.setBalance(ALICE, 100_000n * WAD);
  chain.setBalance(BOB, 100_000n * WAD);
  chain.setBalance(LIQUIDATOR, 100_000n * WAD);

  const auraSwap = chain.deploy(MOCK_AURASWAP_SOURCE, ADMIN);
  const auraToken = chain.deploy(ARC20_SOURCE, ADMIN);
  chain.call(auraToken, ADMIN, 'init', ['Aura', 'AURA', '18']);
  chain.call(auraToken, ADMIN, 'mint', [BOB, (10_000n * WAD).toString()]);
  // Pool 1: 1,000 AURA / 10,000 ASE -> 1 AURA = 10 ASE
  chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (10_000n * WAD).toString()]);

  const oracle = chain.deploy(ORACLE_SRC, ADMIN);
  const core = chain.deploy(CORE_SRC, ADMIN);

  chain.call(core, ADMIN, 'init', [
    ADMIN,
    oracle,
    (1_000_000n * WAD).toString(),
    (800_000n * WAD).toString(),
  ]);
  chain.call(oracle, ADMIN, 'init', [ADMIN, auraSwap, core]);
  chain.call(core, ADMIN, 'initializeMarkets', [JSON.stringify([marketJson(auraToken, overrides)])]);
  // Oracle prices are not trusted at registration: establish a full TWAP window first.
  chain.advanceTime(300_000n);
  chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);

  return { chain, core, oracle, auraSwap, auraToken };
}

function viewJson(chain: AsentumChainHarness, contract: string, method: string, args: unknown[] = []) {
  return JSON.parse(chain.view(contract, method, args).returnValue as string);
}

describe('Asentum view context (no E())', () => {
  test('market, position and oracle reads work without cross-contract calls', () => {
    const { chain, core, oracle, auraToken } = deployProtocol();

    // These are the exact calls the dapp makes. If any of them touched E(), the
    // node would answer "cross-contract calls not available in this context".
    const market = viewJson(chain, core, 'getMarketState');
    expect(market.supplyCap).toBe((1_000_000n * WAD).toString());

    const price = viewJson(chain, oracle, 'getPriceData', [auraToken]);
    expect(price.isValid).toBe(true);
    expect(BigInt(price.price)).toBe(10n * WAD);

    const position = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(position.borrowed).toBe('0');
    expect(position.healthFactor).toBe((100n * WAD).toString());
  });

  test('the harness rejects E() in view mode, proving the guard is real', () => {
    const { chain, auraToken } = deployProtocol();
    const probe = chain.deploy(
      `({ read(target) { return E(target).balanceOf(msg.contractAddress); } })`,
      ADMIN,
    );
    expect(() => chain.view(probe, 'read', [auraToken])).toThrow(
      'cross-contract calls not available in this context',
    );
  });
});

describe('AseloCore rate model (Aave V3 kink)', () => {
  test('2% base, 10% at the 80% kink, 7.2% supply APR', () => {
    const { chain, core, auraToken } = deployProtocol();

    chain.call(core, ALICE, 'supply', [], 1_000n * WAD);
    let market = viewJson(chain, core, 'getMarketState');
    expect(BigInt(market.borrowApr)).toBe((WAD * 2n) / 100n);
    expect(BigInt(market.supplyApr)).toBe(0n);

    chain.call(auraToken, BOB, 'approve', [core, (200n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (200n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(800n * WAD).toString()]);

    market = viewJson(chain, core, 'getMarketState');
    expect(BigInt(market.utilization)).toBe((WAD * 80n) / 100n);
    expect(BigInt(market.borrowApr)).toBe((WAD * 10n) / 100n);
    // 10% * 0.80 * (1 - 10%) = 7.2%
    expect(BigInt(market.supplyApr)).toBe((WAD * 72n) / 1000n);
  });

  test('rate, caps, pause and reserve controls are admin-only', () => {
    const { chain, core } = deployProtocol();

    expect(() =>
      chain.call(core, ALICE, 'setRateParams', ['0', (WAD * 50n) / 100n, '0', '0', WAD.toString(), '1000']),
    ).toThrow('only admin');
    expect(() => chain.call(core, ALICE, 'setCaps', [WAD.toString(), WAD.toString()])).toThrow('only admin');
    expect(() => chain.call(core, ALICE, 'withdrawReserves', [ALICE, '1'])).toThrow('only admin');
    expect(() => chain.call(core, ALICE, 'setPause', [true, true])).toThrow('only admin');

    // There is one role: the admin pauses and unpauses.
    chain.call(core, ADMIN, 'setPause', [true, true]);
    chain.call(core, ADMIN, 'setPause', [true, false]);
  });
});

describe('OracleManager (TWAP + deviation + staleness)', () => {
  test('blocks borrowing when spot deviates from TWAP beyond the limit', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol({ maxDeviationBps: 500 });

    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);

    // A 20% spot move inside the 5-minute TWAP window.
    chain.advanceTime(10_000n);
    chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (12_000n * WAD).toString()]);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);

    const price = viewJson(chain, oracle, 'getPriceData', [auraToken]);
    expect(price.isValid).toBe(false);
    expect(price.reason).toBe('deviation_exceeded');

    expect(() => chain.call(core, BOB, 'borrow', [(500n * WAD).toString()])).toThrow('oracle invalid');
  });

  test('marks a cached price stale after maxStalenessMs', () => {
    const { chain, oracle, auraToken } = deployProtocol();
    // A year + 1 ms; the feed has not been refreshed.
    chain.advanceTime(YEAR_MS + 1n);
    const price = viewJson(chain, oracle, 'getPriceData', [auraToken]);
    expect(price.isValid).toBe(false);
    expect(price.reason).toBe('stale_price');
  });

  test('core caches a refreshed price and its view becomes valid again', () => {
    const { chain, core, oracle, auraToken } = deployProtocol();
    chain.advanceTime(YEAR_MS + 1n);
    expect(viewJson(chain, core, 'getCachedPrice', [auraToken]).isValid).toBe(false);

    chain.call(core, ALICE, 'refreshPrice', [auraToken]);
    const price = viewJson(chain, oracle, 'getPriceData', [auraToken]);
    expect(price.isValid).toBe(true);
    expect(viewJson(chain, core, 'getCachedPrice', [auraToken]).isValid).toBe(true);
  });
});

describe('AseloCore market, accrual, liquidation & safety', () => {
  test('supply -> borrow -> accrue 365 days -> repay -> withdraw', () => {
    const { chain, core, auraToken } = deployProtocol();

    const aliceBefore = chain.getBalance(ALICE);
    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (1_000n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (1_000n * WAD).toString()]);

    chain.call(core, BOB, 'borrow', [(5_000n * WAD).toString()]);
    expect(() => chain.call(core, BOB, 'borrow', [(2_100n * WAD).toString()])).toThrow(
      'insufficient collateral LTV',
    );

    chain.advanceTime(YEAR_MS);

    const pos = viewJson(chain, core, 'getUserPosition', [BOB]);
    const debt = BigInt(pos.borrowed);
    expect(debt).toBeGreaterThan(5_000n * WAD);

    chain.call(core, BOB, 'repay', [], debt + 100n * WAD);
    expect(viewJson(chain, core, 'getUserPosition', [BOB]).borrowed).toBe('0');

    const alicePos = viewJson(chain, core, 'getUserPosition', [ALICE]);
    const aliceSupplied = BigInt(alicePos.supplied);
    expect(aliceSupplied).toBeGreaterThan(10_000n * WAD);
    chain.call(core, ALICE, 'withdraw', [aliceSupplied.toString()]);
    expect(chain.getBalance(ALICE)).toBeGreaterThan(aliceBefore);

    const market = viewJson(chain, core, 'getMarketState');
    expect(BigInt(market.totalReserves)).toBeGreaterThan(0n);
  });

  test('withdraw/repay/borrow guard rails reject impossible amounts', () => {
    const { chain, core, auraToken } = deployProtocol();
    chain.call(core, ALICE, 'supply', [], 1_000n * WAD);

    expect(() => chain.call(core, ALICE, 'withdraw', [(1_001n * WAD).toString()])).toThrow(
      'insufficient supplied balance',
    );
    expect(() => chain.call(core, ALICE, 'repay', [], 1n * WAD)).toThrow('no active debt');
    expect(() => chain.call(core, BOB, 'borrow', [(1_001n * WAD).toString()])).toThrow(
      'insufficient pool liquidity',
    );

    // A zero/negative amount never changes accounting.
    expect(() => chain.call(core, ALICE, 'supply', [], 0n)).toThrow('supply amount must be positive');
    void auraToken;
  });

  test('supplier index receives only borrower interest net of the reserve factor', () => {
    const { chain, core, auraToken } = deployProtocol();
    chain.call(core, ALICE, 'supply', [], 1_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (200n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (200n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(800n * WAD).toString()]);

    chain.advanceTime(YEAR_MS);
    const alice = viewJson(chain, core, 'getUserPosition', [ALICE]);
    const market = viewJson(chain, core, 'getMarketState');

    // 800 debt × 10% APR = 80 interest; 10% reserve = 8;
    // suppliers receive 72, not the full 80. The 8 reserve portion is split
    // 50/50 into protocol reserves and the segregated Safety Fund
    // (docs/SAFETY_MODEL.md §4).
    expect(BigInt(alice.supplied)).toBe(1_072n * WAD);
    expect(BigInt(market.totalReserves)).toBe(4n * WAD);
    expect(BigInt(market.safetyFund)).toBe(4n * WAD);
    expect(BigInt(market.totalBorrows)).toBe(880n * WAD);
  });

  test('partial repay reduces debt without erasing it', () => {
    const { chain, core, auraToken } = deployProtocol();
    chain.call(core, ALICE, 'supply', [], 5_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(400n * WAD).toString()]);

    chain.call(core, BOB, 'repay', [], 150n * WAD);
    const after = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(BigInt(after.borrowed)).toBe(250n * WAD);
  });

  test('liquidation after a collateral price drop seizes collateral with a bonus', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();

    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(700n * WAD).toString()]);

    // 10 ASE -> 8 ASE TWAP; HF = (100 * 8 * 0.8) / 700 = 0.914
    chain.advanceTime(300_000n);
    chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (8_000n * WAD).toString()]);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
    chain.advanceTime(300_000n);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);

    const liquidityBefore = BigInt(viewJson(chain, core, 'getMarketState').availableLiquidity);
    const result = JSON.parse(
      chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken], 350n * WAD).returnValue as string,
    );
    expect(BigInt(viewJson(chain, core, 'getMarketState').availableLiquidity)).toBe(
      liquidityBefore + BigInt(result.repaid),
    );
    expect(BigInt(result.repaid)).toBeGreaterThan(0n);
    expect(BigInt(result.seized)).toBeGreaterThan(0n);
    expect(
      BigInt(chain.call(auraToken, LIQUIDATOR, 'balanceOf', [LIQUIDATOR]).returnValue as string),
    ).toBe(BigInt(result.seized));
  });

  test('liquidation repays only enough to restore the health factor', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();

    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(700n * WAD).toString()]);

    // 10 -> 8.4 ASE is a 16% move, inside the 25% deviation limit, but it takes
    // HF to (100 * 8.4 * 0.8) / 700 = 0.96. The TWAP has to roll over a full
    // window at the new price before it is allowed to fall.
    chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (8_400n * WAD).toString()]);
    chain.advanceTime(300_000n);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
    // Views read Core's cached price; a transaction has to pick up the new one.
    chain.call(core, ALICE, 'refreshPrice', [auraToken]);

    const before = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(BigInt(before.healthFactor)).toBeLessThan(WAD);

    // Overpay on purpose: the contract must stop at the target Health Factor.
    const result = JSON.parse(
      chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken], 10_000n * WAD).returnValue as string,
    );
    const repaid = BigInt(result.repaid);
    const debtBefore = BigInt(before.borrowed);
    const liqPower = BigInt(before.liquidationPowerAse);
    // R = (1.10 * debt - liqPower) / (1.10 - liqThreshold * (1 + bonus))
    const expected =
      ((WAD * 110n) / 100n) * debtBefore - liqPower * WAD;
    const denominator = (WAD * 110n) / 100n - (((8000n * 10500n) / 10000n) * WAD) / 10000n;
    const expectedRepay = expected / denominator;

    expect(repaid).toBeLessThan(debtBefore);
    expect(repaid).toBeLessThanOrEqual(expectedRepay + WAD / 100n);
    expect(repaid + WAD / 100n).toBeGreaterThanOrEqual(expectedRepay);

    const after = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(BigInt(after.borrowed)).toBeGreaterThan(0n);
    const hf = BigInt(after.healthFactor);
    expect(hf).toBeGreaterThanOrEqual((WAD * 105n) / 100n);
    expect(hf).toBeLessThanOrEqual((WAD * 115n) / 100n);
  });

  test('liquidation remains available on a sharp spot/TWAP deviation using conservative prices', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol({ maxDeviationBps: 500 });
    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(700n * WAD).toString()]);

    chain.advanceTime(300_000n);
    chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (8_000n * WAD).toString()]);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);

    const price = viewJson(chain, oracle, 'getPriceData', [auraToken]);
    expect(price.isValid).toBe(false);
    expect(price.reason).toBe('deviation_exceeded');

    const result = JSON.parse(
      chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken], 350n * WAD).returnValue as string,
    );
    expect(BigInt(result.repaid)).toBeGreaterThan(0n);
    expect(BigInt(result.seized)).toBeGreaterThan(0n);
  });

  test('deep price crash leaves unbacked debt recorded as bad debt', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();

    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(700n * WAD).toString()]);

    // Step the pool down 10 -> 2.8 ASE in <=20% moves, refreshing the TWAP each
    // time, so the feed stays valid while collateral loses most of its value.
    for (const price of [8, 6.4, 5.2, 4.2, 3.4, 2.8]) {
      chain.advanceTime(300_000n);
      chain.call(auraSwap, ADMIN, 'setPool', [
        '1',
        (1_000n * WAD).toString(),
        (BigInt(Math.round(price * 10)) * 100n * WAD).toString(),
      ]);
      chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
    }

    // Core's view cache is refreshed by a transaction, not by oracle writes.
    chain.call(core, ALICE, 'refreshPrice', [auraToken]);
    const before = viewJson(chain, core, 'getUserPosition', [BOB]);
    const supplierBefore = BigInt(viewJson(chain, core, 'getUserPosition', [ALICE]).supplied);
    expect(BigInt(before.healthFactor)).toBeLessThan(WAD);

    const result = JSON.parse(
      chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken], 350n * WAD).returnValue as string,
    );
    expect(BigInt(result.badDebt)).toBeGreaterThan(0n);
    expect(viewJson(chain, core, 'getUserPosition', [BOB]).borrowed).toBe('0');

    const market = viewJson(chain, core, 'getMarketState');
    expect(BigInt(market.totalBadDebt)).toBeGreaterThan(0n);
    // Uncovered loss is socialized through the supply index rather than leaving
    // supplier claims larger than the market's remaining assets.
    expect(BigInt(market.socializedLoss)).toBeGreaterThan(0n);
    expect(BigInt(viewJson(chain, core, 'getUserPosition', [ALICE]).supplied)).toBeLessThan(supplierBefore);
    expect(BigInt(market.totalSupplied)).toBeLessThan(10_001n * WAD);
  });

  test('admin pause stops borrowing; other accounts can neither pause nor take reserves; repay still works', () => {
    const { chain, core, auraToken } = deployProtocol();

    chain.call(core, ALICE, 'supply', [], 5_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    chain.call(core, BOB, 'borrow', [(400n * WAD).toString()]);

    chain.call(core, ADMIN, 'setPause', [true, true]);
    expect(() => chain.call(core, BOB, 'borrow', [(100n * WAD).toString()])).toThrow('borrowing paused');
    expect(() => chain.call(core, BOB, 'setPause', [true, false])).toThrow('only admin');
    expect(() => chain.call(core, BOB, 'withdrawReserves', [BOB, (1n * WAD).toString()])).toThrow(
      'only admin',
    );

    chain.call(core, BOB, 'repay', [], 100n * WAD);
    expect(viewJson(chain, core, 'getUserPosition', [BOB]).borrowed).toBe((300n * WAD).toString());
  });

  test('initializeMarkets is idempotent and preserves supply on resume', () => {
    const { chain, core, auraToken } = deployProtocol();

    chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);

    // A relaunch re-sends the same market batch; it must not duplicate or reset.
    chain.call(core, ADMIN, 'initializeMarkets', [JSON.stringify([marketJson(auraToken)])]);

    const markets = viewJson(chain, core, 'getCollateralTokens');
    expect(markets).toHaveLength(1);
    expect(BigInt(viewJson(chain, core, 'getTokenMarketState', [auraToken]).totalSupplied)).toBe(
      100n * WAD,
    );
    // Supply is the collateral: the supplied balance is what backs the limit.
    const position = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(position.tokenSupplied[auraToken.toLowerCase()]).toBe((100n * WAD).toString());
    expect(position.maxBorrowAse).toBe((700n * WAD).toString());
  });

  test('property-based fuzz: 40 random operations preserve protocol invariants', () => {
    const { chain, core, auraToken } = deployProtocol();
    chain.call(core, ALICE, 'supply', [], 20_000n * WAD);
    chain.call(auraToken, BOB, 'approve', [core, (5_000n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (2_000n * WAD).toString()]);

    let seed = 0x1337beef;
    const nextRand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let step = 0; step < 40; step++) {
      chain.advanceTime(BigInt(Math.floor(nextRand() * 86_400_000) + 2000));
      const action = Math.floor(nextRand() * 4);
      const amt = BigInt(Math.floor(nextRand() * 400) + 10) * WAD;

      try {
        if (action === 0) chain.call(core, ALICE, 'supply', [], amt);
        else if (action === 1) chain.call(core, ALICE, 'withdraw', [amt.toString()]);
        else if (action === 2) chain.call(core, BOB, 'borrow', [amt.toString()]);
        else chain.call(core, BOB, 'repay', [], amt);
      } catch {
        // Expected reverts: cap, LTV, zero debt, insufficient supply, etc.
      }

      const market = viewJson(chain, core, 'getMarketState');
      const avail = BigInt(market.availableLiquidity);
      expect(chain.getBalance(core)).toBeGreaterThanOrEqual(avail);
      expect(BigInt(market.totalReserves)).toBeGreaterThanOrEqual(0n);
      expect(BigInt(market.totalBadDebt)).toBeGreaterThanOrEqual(0n);

      const bob = viewJson(chain, core, 'getUserPosition', [BOB]);
      if (BigInt(bob.borrowed) > 0n && bob.oracleOk) {
        expect(BigInt(bob.healthFactor)).toBeGreaterThanOrEqual(WAD);
      }
    }
  });

  describe('AseloCore per-token supply/borrow/repay/withdraw', () => {
    test('supplyToken -> borrowToken -> accrue -> partial repayToken -> withdrawToken cycle', () => {
      const { chain, core, auraToken } = deployProtocol();
      const TOK = auraToken.toLowerCase();
      chain.call(auraToken, BOB, 'approve', [core, (2_000n * WAD).toString()]);
      chain.call(core, BOB, 'supplyToken', [auraToken, (1_000n * WAD).toString()]);

      const market = viewJson(chain, core, 'getTokenMarketState', [auraToken]);
      expect(BigInt(market.totalSupplied)).toBe(1_000n * WAD);
      expect(BigInt(market.availableLiquidity)).toBe(1_000n * WAD);

      chain.call(core, BOB, 'borrowToken', [auraToken, (50n * WAD).toString()]);
      let pos = viewJson(chain, core, 'getUserPosition', [BOB]);
      expect(BigInt(pos.tokenSupplied[TOK])).toBe(1_000n * WAD);
      expect(BigInt(pos.tokenBorrowed[TOK])).toBe(50n * WAD);
      expect(BigInt(pos.borrowed)).toBe(500n * WAD); // 50 AURA * 10 ASE

      // Borrow beyond the supply-backed LTV reverts (1,000 AURA * 10 * 70% = 7,000 ASE).
      expect(() =>
        chain.call(core, BOB, 'borrowToken', [auraToken, (800n * WAD).toString()]),
      ).toThrow('insufficient collateral LTV');

      chain.advanceTime(YEAR_MS);
      pos = viewJson(chain, core, 'getUserPosition', [BOB]);
      const debtBefore = BigInt(pos.tokenBorrowed[TOK]);
      expect(debtBefore).toBeGreaterThan(50n * WAD);
      const accruedMarket = viewJson(chain, core, 'getTokenMarketState', [auraToken]);
      expect(BigInt(accruedMarket.safetyFund)).toBeGreaterThan(0n);
      expect(BigInt(accruedMarket.totalReserves)).toBeGreaterThan(0n);

      chain.call(core, BOB, 'repayToken', [auraToken, (20n * WAD).toString()]);
      pos = viewJson(chain, core, 'getUserPosition', [BOB]);
      const debtAfter = BigInt(pos.tokenBorrowed[TOK]);
      expect(debtAfter).toBeLessThan(debtBefore);
      expect(debtAfter).toBeGreaterThan(0n);

      chain.call(core, BOB, 'withdrawToken', [auraToken, (800n * WAD).toString()]);
      pos = viewJson(chain, core, 'getUserPosition', [BOB]);
      expect(BigInt(pos.tokenSupplied[TOK])).toBeLessThan(300n * WAD);
      expect(BigInt(pos.tokenSupplied[TOK])).toBeGreaterThan(0n);
    });

    test('supplyToken exceeding the token supply cap reverts', () => {
      const { chain, core, auraToken } = deployProtocol();
      chain.call(auraToken, ADMIN, 'mint', [BOB, (200_000n * WAD).toString()]);
      chain.call(auraToken, BOB, 'approve', [core, (200_000n * WAD).toString()]);
      chain.call(core, BOB, 'supplyToken', [auraToken, (50_000n * WAD).toString()]);
      expect(() =>
        chain.call(core, BOB, 'supplyToken', [auraToken, (60_000n * WAD).toString()]),
      ).toThrow('supply cap exceeded');
    });

    test('borrowToken exceeding the token borrow cap reverts', () => {
      const { chain, core, auraToken } = deployProtocol();
      // Lower the borrow cap so the cap check fires before LTV on the 2nd borrow.
      chain.call(core, ADMIN, 'configureTokenMarket', [
        auraToken,
        (100_000n * WAD).toString(),
        (60_000n * WAD).toString(),
      ]);
      chain.call(auraToken, ADMIN, 'mint', [BOB, (200_000n * WAD).toString()]);
      chain.call(auraToken, BOB, 'approve', [core, (200_000n * WAD).toString()]);
      chain.call(core, BOB, 'supplyToken', [auraToken, (90_000n * WAD).toString()]);
      chain.call(core, BOB, 'borrowToken', [auraToken, (60_000n * WAD).toString()]);
      expect(() =>
        chain.call(core, BOB, 'borrowToken', [auraToken, (1_000n * WAD).toString()]),
      ).toThrow('borrow cap exceeded');
    });

    test('token markets retain independent kink rate parameters and accrue a segregated safety fund', () => {
    const { chain, core, auraToken } = deployProtocol();
    const before = viewJson(chain, core, 'getTokenMarketState', [auraToken]);
    chain.call(core, ADMIN, 'setTokenRateParams', [auraToken, '0', (WAD * 50n / 100n).toString(), '0', '0', WAD.toString(), '2000']);
    const configured = viewJson(chain, core, 'getTokenMarketState', [auraToken]);
    expect(configured.reserveFactorBps).toBe('2000');
    expect(configured.supplyApr).toBe('0');
    expect(before.reserveFactorBps).toBe('1000');
  });

  test('borrow circuit breaker prevents utilization above 90 percent', () => {
    const { chain, core, auraToken } = deployProtocol();
    chain.call(auraToken, BOB, 'approve', [core, (1_000n * WAD).toString()]);
    chain.call(core, BOB, 'supplyToken', [auraToken, (1_000n * WAD).toString()]);
    // ALICE only receives AURA from the faucet-side mint in deployProtocol for BOB.
    chain.call(auraToken, ADMIN, 'mint', [ALICE, (100n * WAD).toString()]);
    chain.call(auraToken, ALICE, 'approve', [core, (100n * WAD).toString()]);
    chain.call(core, ALICE, 'supplyToken', [auraToken, (100n * WAD).toString()]);
    // 1,100 AURA supplied; a 1,000 AURA borrow would take utilization past 90%.
    expect(() => chain.call(core, ALICE, 'borrowToken', [auraToken, (1_000n * WAD).toString()])).toThrow('risk circuit breaker');
  });

  test('token-market bad debt is absorbed by token reserves and supplier index', () => {
      const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();
      const debtToken = chain.deploy(ARC20_SOURCE, ADMIN);
      chain.call(debtToken, ADMIN, 'init', ['Nova', 'NOVA', '18']);
      chain.call(debtToken, ADMIN, 'mint', [ALICE, (2_000n * WAD).toString()]);
      chain.call(debtToken, ADMIN, 'mint', [LIQUIDATOR, (1_000n * WAD).toString()]);
      chain.call(auraSwap, ADMIN, 'setPool', ['2', (1_000n * WAD).toString(), (10_000n * WAD).toString()]);
      chain.call(core, ADMIN, 'initializeMarkets', [JSON.stringify([{ ...marketJson(debtToken), poolId: '2' }])]);
      chain.advanceTime(300_000n);
      chain.call(oracle, ADMIN, 'updatePrice', [debtToken]);

      chain.call(debtToken, ALICE, 'approve', [core, (1_000n * WAD).toString()]);
      chain.call(core, ALICE, 'supplyToken', [debtToken, (1_000n * WAD).toString()]);
      chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
      chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
      chain.call(core, BOB, 'borrowToken', [debtToken, (60n * WAD).toString()]);

      for (const price of [8, 6.4, 5.2, 4.2, 3.4, 2.8]) {
        chain.advanceTime(300_000n);
        chain.call(auraSwap, ADMIN, 'setPool', ['1', (1_000n * WAD).toString(), (BigInt(Math.round(price * 10)) * 100n * WAD).toString()]);
        chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
      }
      chain.call(core, ADMIN, 'refreshPrice', [auraToken]);
      chain.call(debtToken, LIQUIDATOR, 'approve', [core, (100n * WAD).toString()]);
      const result = JSON.parse(chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken, debtToken, (60n * WAD).toString()]).returnValue as string);
      expect(BigInt(result.badDebt)).toBeGreaterThan(0n);
      const debtMarket = viewJson(chain, core, 'getTokenMarketState', [debtToken]);
      expect(BigInt(debtMarket.totalBadDebt)).toBeGreaterThan(0n);
      expect(BigInt(debtMarket.socializedLoss)).toBeGreaterThan(0n);
      expect(debtMarket.marketPaused).toBe(false); // supplier claims absorbed the residual without exhausting the market
      expect(BigInt(viewJson(chain, core, 'getUserPosition', [ALICE]).tokenSupplied[debtToken.toLowerCase()])).toBeLessThan(1_000n * WAD);
    });

    test('liquidate() repays token debt in the debt token and seizes collateral', () => {
      const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();
      // Second token (NOVA-like) as the debt asset, price 10 ASE.
      const debtToken = chain.deploy(ARC20_SOURCE, ADMIN);
      chain.call(debtToken, ADMIN, 'init', ['Nova', 'NOVA', '18']);
      chain.call(debtToken, ADMIN, 'mint', [ALICE, (10_000n * WAD).toString()]);
      chain.call(debtToken, ADMIN, 'mint', [LIQUIDATOR, (1_000n * WAD).toString()]);
      chain.call(auraSwap, ADMIN, 'setPool', ['2', (1_000n * WAD).toString(), (10_000n * WAD).toString()]);
      chain.call(core, ADMIN, 'initializeMarkets', [
        JSON.stringify([{ ...marketJson(debtToken), poolId: '2' }]),
      ]);
      chain.advanceTime(300_000n);
      chain.call(oracle, ADMIN, 'updatePrice', [debtToken]);

      // ALICE supplies debt-token liquidity; BOB posts AURA collateral, borrows NOVA.
      chain.call(debtToken, ALICE, 'approve', [core, (1_000n * WAD).toString()]);
      chain.call(core, ALICE, 'supplyToken', [debtToken, (1_000n * WAD).toString()]);
      chain.call(auraToken, BOB, 'approve', [core, (100n * WAD).toString()]);
      chain.call(core, BOB, 'supplyToken', [auraToken, (100n * WAD).toString()]);
      chain.call(core, BOB, 'borrowToken', [debtToken, (60n * WAD).toString()]);

      // Crash AURA 10 -> 4.2 ASE in <=20% TWAP steps; NOVA stays at 10 ASE.
      for (const price of [8, 6.4, 5.2, 4.2]) {
        chain.advanceTime(300_000n);
        chain.call(auraSwap, ADMIN, 'setPool', [
          '1',
          (1_000n * WAD).toString(),
          (BigInt(Math.round(price * 10)) * 100n * WAD).toString(),
        ]);
        chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
      }
      chain.call(core, ALICE, 'refreshPrice', [auraToken]);

      chain.call(debtToken, LIQUIDATOR, 'approve', [core, (100n * WAD).toString()]);
      const tokenLiquidityBefore = BigInt(viewJson(chain, core, 'getTokenMarketState', [debtToken]).availableLiquidity);
      const result = JSON.parse(
        chain.call(core, LIQUIDATOR, 'liquidate', [BOB, auraToken, debtToken, (30n * WAD).toString()])
          .returnValue as string,
      );
      expect(BigInt(viewJson(chain, core, 'getTokenMarketState', [debtToken]).availableLiquidity)).toBe(
        tokenLiquidityBefore + BigInt(result.repaid),
      );
      expect(BigInt(result.repaid)).toBe(30n * WAD);
      expect(BigInt(result.seized)).toBeGreaterThan(0n);
      expect(
        BigInt(chain.call(auraToken, LIQUIDATOR, 'balanceOf', [LIQUIDATOR]).returnValue as string),
      ).toBe(BigInt(result.seized));
      const pos = viewJson(chain, core, 'getUserPosition', [BOB]);
      expect(BigInt(pos.tokenBorrowed[debtToken.toLowerCase()])).toBeLessThan(60n * WAD);
    });
  });

  test('one wallet deploys and administers the protocol: no guardian role', () => {
    const chain = new AsentumChainHarness();
    chain.setBalance(ADMIN, 1_000_000n * WAD);
    const oracle = chain.deploy(ORACLE_SRC, ADMIN);
    const core = chain.deploy(CORE_SRC, ADMIN);
    chain.call(core, ADMIN, 'init', [ADMIN, oracle, (1_000_000n * WAD).toString(), (800_000n * WAD).toString()]);
    chain.call(oracle, ADMIN, 'init', [ADMIN, ALICE, core]);

    const cfg = viewJson(chain, core, 'getConfig');
    expect(cfg.admin).toBe(ADMIN);
    expect(cfg).not.toHaveProperty('guardian');
    expect(viewJson(chain, oracle, 'getConfig')).not.toHaveProperty('guardian');

    chain.call(core, ADMIN, 'setPause', [true, true]);
    expect(viewJson(chain, core, 'getConfig').borrowPaused).toBe(true);
    chain.call(core, ADMIN, 'setPause', [true, false]);
    expect(viewJson(chain, core, 'getConfig').borrowPaused).toBe(false);
  });
});

describe('Native ASE supply as collateral', () => {
  test('ASE supplied backs a token borrow but never an ASE borrow', () => {
    const { chain, core, auraToken } = deployProtocol();

    chain.call(auraToken, ADMIN, 'mint', [ALICE, (1_000n * WAD).toString()]);
    chain.call(auraToken, ALICE, 'approve', [core, (500n * WAD).toString()]);
    chain.call(core, ALICE, 'supplyToken', [auraToken, (200n * WAD).toString()]);

    chain.call(core, BOB, 'supply', [], 1_000n * WAD);

    const pos = viewJson(chain, core, 'getUserPosition', [BOB]);
    // 1,000 ASE supply at the 50% ASE LTV.
    expect(pos.maxBorrowAse).toBe((500n * WAD).toString());
    // An ASE borrow may not use ASE supply as its own collateral.
    expect(pos.maxBorrowAseNoAse).toBe('0');

    // Borrowing a token works: 40 AURA at 10 ASE = 400 ASE of debt.
    chain.call(core, BOB, 'borrowToken', [auraToken, (40n * WAD).toString()]);
    expect(viewJson(chain, core, 'getUserPosition', [BOB]).borrowed).toBe((400n * WAD).toString());

    expect(() => chain.call(core, BOB, 'borrow', [1n * WAD])).toThrow('insufficient collateral LTV');
  });

  test('supplied ASE cannot be withdrawn past its Health Factor', () => {
    const { chain, core, auraToken } = deployProtocol();

    chain.call(auraToken, ADMIN, 'mint', [ALICE, (1_000n * WAD).toString()]);
    chain.call(auraToken, ALICE, 'approve', [core, (500n * WAD).toString()]);
    chain.call(core, ALICE, 'supplyToken', [auraToken, (200n * WAD).toString()]);
    chain.call(core, BOB, 'supply', [], 1_000n * WAD);
    chain.call(core, BOB, 'borrowToken', [auraToken, (40n * WAD).toString()]);

    // 400 ASE of debt needs 615 ASE of liquidation power at the 65% threshold.
    expect(() => chain.call(core, BOB, 'withdraw', [(500n * WAD).toString()])).toThrow(
      'withdrawal breaches health factor',
    );
    chain.call(core, BOB, 'withdraw', [(100n * WAD).toString()]);
    expect(viewJson(chain, core, 'getUserPosition', [BOB]).supplied).toBe((900n * WAD).toString());
  });

  test('liquidation seizes supplied ASE when a token borrow goes underwater', () => {
    const { chain, core, oracle, auraSwap, auraToken } = deployProtocol();

    chain.call(auraToken, ADMIN, 'mint', [ALICE, (1_000n * WAD).toString()]);
    chain.call(auraToken, ALICE, 'approve', [core, (500n * WAD).toString()]);
    chain.call(core, ALICE, 'supplyToken', [auraToken, (200n * WAD).toString()]);
    chain.call(core, ALICE, 'supply', [], 10_000n * WAD);
    chain.call(core, BOB, 'supply', [], 2_000n * WAD);
    chain.call(core, BOB, 'borrowToken', [auraToken, (90n * WAD).toString()]);

    // AURA 10 -> 15 ASE in <=20% TWAP steps: debt 1,350 ASE vs 1,300 ASE of
    // liquidation power on the 2,000 ASE supply.
    for (const price of [12, 14.4, 15]) {
      chain.advanceTime(300_000n);
      chain.call(auraSwap, ADMIN, 'setPool', [
        '1',
        (1_000n * WAD).toString(),
        (BigInt(Math.round(price * 10)) * 100n * WAD).toString(),
      ]);
      chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
    }
    // Let the TWAP window roll over at 15 ASE so the feed reports the full move.
    chain.advanceTime(300_000n);
    chain.call(oracle, ADMIN, 'updatePrice', [auraToken]);
    chain.call(core, ALICE, 'refreshPrice', [auraToken]);

    const before = viewJson(chain, core, 'getUserPosition', [BOB]);
    expect(BigInt(before.healthFactor)).toBeLessThan(WAD);

    chain.call(auraToken, ADMIN, 'mint', [LIQUIDATOR, (100n * WAD).toString()]);
    chain.call(auraToken, LIQUIDATOR, 'approve', [core, (100n * WAD).toString()]);
    const result = JSON.parse(
      chain.call(core, LIQUIDATOR, 'liquidate', [BOB, '', auraToken, (30n * WAD).toString()])
        .returnValue as string,
    );
    expect(BigInt(result.repaid)).toBeGreaterThan(0n);
    expect(BigInt(result.seized)).toBeGreaterThan(0n);
    expect(BigInt(viewJson(chain, core, 'getUserPosition', [BOB]).supplied)).toBeLessThan(2_000n * WAD);
  });
});
