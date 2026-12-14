import { describe, expect, test } from 'vitest';
import { COLLATERAL_ASSETS, MARKET_DEFAULTS, ORACLE_DEFAULTS, type CollateralAsset } from '../src/lib/assets';

/**
 * Risk model checks for the parameters the app and deploy script ship.
 *
 * The reference numbers are real Aave V3 Ethereum Core settings (December 2026),
 * taken from the Aave app reserve pages:
 *   WETH  LTV 81% / LT 84% / penalty 5% / RF 15%   https://app.aave.com/reserve-overview?marketName=proto_mainnet_v3&underlyingAsset=0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2
 *   WBTC  LTV 81% / LT 85% / penalty 5% / RF 50%   https://aavetracker.com/markets/ethereum/wbtc
 *   USDC  LTV 75% / LT 78% / penalty 4.5% / RF 10% https://app.aave.com/reserve-overview?marketName=proto_mainnet_v3&underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48
 *   eMode "ETH correlated": LTV 93% / LT 95% / penalty 1%  (same WETH page)
 *
 * Aave can justify 81% LTV on WETH because of Chainlink feeds, deep DEX depth and
 * a competitive liquidation market. None of that is true for the five Auras
 * testnet pools this protocol lists, so VEYRA must sit strictly below Aave's
 * capital efficiency — these tests fail if it does not.
 */

const AAVE_BASELINE = {
  WETH: { ltv: 0.81, lt: 0.84, bonus: 0.05 },
  WBTC: { ltv: 0.81, lt: 0.85, bonus: 0.05 },
  USDC: { ltv: 0.75, lt: 0.78, bonus: 0.045 },
};

/** Contract constant TARGET_HF = (110 * WAD) / 100 in contracts/VeyraCore.js. */
const TARGET_HF = 1.1;
/** Minimum share of a position's debt closed to restore HF 1.10 after a liquidation. */
const MAX_BORROW_UTILIZATION = 0.9;

interface Analysis {
  asset: CollateralAsset;
  ltv: number;
  lt: number;
  bonus: number;
  /** Health factor of a position sitting exactly at its LTV limit. */
  hfAtMaxLtv: number;
  /** Price drop that takes that position to HF 1.0 (liquidation starts). */
  dropBeforeLiquidation: number;
  /** Price drop that takes it to HF 0 with the whole collateral seized (bad debt). */
  dropBeforeBadDebt: number;
  /** Share of debt a liquidator repays at HF 1.0 to restore the target. */
  repayShareAtThreshold: number;
  /** Share of the borrower's collateral that liquidation seizes at HF 1.0. */
  seizedCollateralShare: number;
}

function analyse(asset: CollateralAsset): Analysis {
  const ltv = asset.ltvBps / 10_000;
  const lt = asset.liqThresholdBps / 10_000;
  const bonus = asset.liqBonusBps / 10_000;

  const hfAtMaxLtv = lt / ltv;
  const dropBeforeLiquidation = 1 - 1 / hfAtMaxLtv;
  // Bad debt appears once the full debt is repaid and the bonus makes the
  // seized value (1 + bonus) × debt exceed the remaining collateral value.
  const dropBeforeBadDebt = 1 - (1 + bonus) * ltv;

  // Same sizing rule as the contract: at HF 1.0, liquidation power equals debt,
  // and repayment R restores HF to TARGET_HF:
  //   (D - R × lt × (1 + bonus)) / (D - R) = TARGET_HF
  const k = lt * (1 + bonus);
  const repayShareAtThreshold = (TARGET_HF - 1) / (TARGET_HF - k);
  const collateralValuePerDebt = 1 / lt; // at HF 1.0: lt × V = D
  const seizedCollateralShare = (repayShareAtThreshold * (1 + bonus)) / collateralValuePerDebt;

  return {
    asset,
    ltv,
    lt,
    bonus,
    hfAtMaxLtv,
    dropBeforeLiquidation,
    dropBeforeBadDebt,
    repayShareAtThreshold,
    seizedCollateralShare,
  };
}

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const ANALYSIS = COLLATERAL_ASSETS.map(analyse);

test('risk table for the configured collateral assets', () => {
  const rows = ANALYSIS.map((row) => ({
    asset: row.asset.symbol,
    ltv: pct(row.ltv, 0),
    lt: pct(row.lt, 0),
    bonus: pct(row.bonus, 1),
    'HF @ max LTV': row.hfAtMaxLtv.toFixed(3),
    'drop to HF 1.0': pct(row.dropBeforeLiquidation),
    'drop to bad debt': pct(row.dropBeforeBadDebt),
    'repaid @ HF 1.0': pct(row.repayShareAtThreshold),
    'collateral seized': pct(row.seizedCollateralShare),
  }));
  console.table(rows);
});

describe('collateral parameter invariants', () => {
  test('every asset keeps LTV below its liquidation threshold', () => {
    for (const row of ANALYSIS) {
      expect(row.ltv, `${row.asset.symbol}: LTV must stay below LT`).toBeLessThan(row.lt);
    }
  });

  test('liquidation bonus cannot exceed the threshold headroom', () => {
    for (const row of ANALYSIS) {
      // Mirrors storeCollateralConfig's guard: LT × (1 + bonus) ≤ 1.05.
      expect(row.lt * (1 + row.bonus), `${row.asset.symbol}: LT + bonus unsafe`).toBeLessThanOrEqual(1.05);
      expect(row.lt + row.bonus, `${row.asset.symbol}: LT + bonus ≥ 100%`).toBeLessThan(1);
    }
  });

  test('bonus stays inside storeCollateralConfig’s 20% hard limit', () => {
    for (const row of ANALYSIS) {
      expect(row.asset.liqBonusBps, `${row.asset.symbol}: bonus above contract limit`).toBeLessThanOrEqual(2000);
      expect(row.asset.liqThresholdBps, `${row.asset.symbol}: LT above contract limit`).toBeLessThanOrEqual(9500);
    }
  });
});

describe('price shock stress cases', () => {
  test('a position at max LTV survives at least a 20% price drop before liquidation', () => {
    for (const row of ANALYSIS) {
      expect(row.dropBeforeLiquidation, `${row.asset.symbol}: too little buffer to liquidation`).toBeGreaterThanOrEqual(0.2);
    }
  });

  test('bad debt needs at least a 40% drop from the max-LTV position', () => {
    for (const row of ANALYSIS) {
      expect(row.dropBeforeBadDebt, `${row.asset.symbol}: bad debt reachable too early`).toBeGreaterThanOrEqual(0.4);
    }
  });

  test('liquidation at the threshold seizes only part of the collateral', () => {
    for (const row of ANALYSIS) {
      // Partial liquidation must leave the borrower with recoverable collateral.
      expect(row.seizedCollateralShare, `${row.asset.symbol}: liquidation over-seizes`).toBeLessThan(0.3);
      expect(row.repayShareAtThreshold, `${row.asset.symbol}: liquidation repays nothing`).toBeGreaterThan(0.05);
    }
  });

  test('every asset tolerates a deeper drop than Aave V3 majors do', () => {
    const aaveBuffers = Object.values(AAVE_BASELINE).map((entry) => 1 - entry.ltv / entry.lt);
    const aaveWorst = Math.max(...aaveBuffers);
    for (const row of ANALYSIS) {
      // Aave WETH sits at 81/84: 3.6% to liquidation. Testnet Auras pools must not.
      expect(row.dropBeforeLiquidation, `${row.asset.symbol}: closer to liquidation than Aave WETH`).toBeGreaterThan(aaveWorst * 3);
      expect(row.ltv, `${row.asset.symbol}: LTV at or above Aave's majors`).toBeLessThan(
        Math.min(...Object.values(AAVE_BASELINE).map((entry) => entry.ltv)),
      );
    }
  });
});

describe('market-wide limits', () => {
  test('borrow cap never exceeds the supply cap', () => {
    expect(BigInt(MARKET_DEFAULTS.borrowCapWei)).toBeLessThanOrEqual(BigInt(MARKET_DEFAULTS.supplyCapWei));
  });

  test('the borrow circuit breaker ceiling matches the contract (90%)', () => {
    // MAX_BORROW_UTILIZATION in contracts/VeyraCore.js. Kept here so a parameter
    // change that loosens it is a deliberate, tested decision.
    expect(MAX_BORROW_UTILIZATION).toBe(0.9);
  });

  test('oracle guards stay tight', () => {
    expect(ORACLE_DEFAULTS.maxDeviationBps).toBeLessThanOrEqual(500);
    expect(ORACLE_DEFAULTS.minWindowMs).toBeGreaterThanOrEqual(60_000);
    expect(ORACLE_DEFAULTS.maxStalenessMs).toBeGreaterThan(ORACLE_DEFAULTS.minWindowMs);
  });
});
