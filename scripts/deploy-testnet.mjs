#!/usr/bin/env node
// VEYRA testnet deployment.
//
// Deploys exactly two contracts — VeyraCore and OracleManager — to Asentum
// Testnet (chain 1423), initialises them, registers the five Auras collateral
// markets in one transaction, then verifies and writes deployments/testnet.json.
//
// The script is resumable: if deployments/testnet.json already records an
// address whose on-chain source matches, that contract is reused instead of
// redeployed. Initialised contracts are detected by reading getConfig().
//
// Requires a funded testnet key (env): ASENTUM_SECRET_KEY, ASENTUM_PUBLIC_KEY.
// Test ASE comes from the Asentum airdrop dashboard — the public faucet is off.
//
// Usage:
//   node scripts/deploy-testnet.mjs
//   node scripts/deploy-testnet.mjs --no-collateral
//   VEYRA_RESET=1 node scripts/deploy-testnet.mjs     # ignore saved addresses

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsentumClient, AsentumContract, AsentumWallet, DEFAULT_RPC, TESTNET_CHAIN_ID, formatAse, toAse1, toHexAddress } from '@asentum/sdk';

const COLLATERAL_ASSETS = [
  { symbol: 'AURA', address: '0x63f640a9b98b6f28e06cb5cc0fce5d72b6c0eabd', poolId: '1', assetSide: 0, ltvBps: '5000', liqThresholdBps: '6500', liqBonusBps: '500' },
  { symbol: 'NOVA', address: '0xbea7c12cba13eddd8e8ad77ff8f62fcf27736d20', poolId: '2', assetSide: 0, ltvBps: '4000', liqThresholdBps: '5500', liqBonusBps: '500' },
  { symbol: 'PULSE', address: '0x50cb8d861050ad0052959e0f942c5347842346f1', poolId: '3', assetSide: 0, ltvBps: '4000', liqThresholdBps: '5500', liqBonusBps: '500' },
  { symbol: 'ZEPH', address: '0xde4480220ba5793bff42fd9162954fa3fdb1acd3', poolId: '4', assetSide: 0, ltvBps: '4000', liqThresholdBps: '5500', liqBonusBps: '500' },
  { symbol: 'ORB', address: '0xe91421ecfe12f18814dc8c0635267fb2dc86ac6f', poolId: '5', assetSide: 0, ltvBps: '4000', liqThresholdBps: '5500', liqBonusBps: '500' },
];
const ORACLE_DEFAULTS = {
  minWindowMs: '300000',
  maxStalenessMs: '7200000',
  maxDeviationBps: '500',
};
const WAD = 10n ** 18n;

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const contractsDir = resolve(root, 'contracts');
const manifestPath = resolve(root, 'deployments', 'testnet.json');

function env(name, fallback = '') {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env ${name}`);
  return value;
}

function source(name) {
  return readFileSync(resolve(contractsDir, name), 'utf8');
}

// Keep byte size and semantics aligned with the browser deployment path.
function compactSource(sourceText) {
  let out = '';
  let quote = '';
  let escaped = false;
  let pendingSpace = false;
  const word = (c) => /[A-Za-z0-9_$]/.test(c);
  const mergeOperator = (a, b) =>
    (a === '+' && b === '+') || (a === '-' && b === '-') ||
    (a === '&' && b === '&') || (a === '|' && b === '|') ||
    (a === '<' && (b === '<' || b === '=')) ||
    (a === '>' && (b === '>' || b === '=')) ||
    (a === '=' && (b === '=' || b === '>')) ||
    (a === '!' && b === '=') || (a === '?' && (b === '?' || b === '.')) ||
    (a === '*' && b === '*') || (a === '/' && (b === '/' || b === '*'));
  for (let i = 0; i < sourceText.length; i++) {
    const c = sourceText[i];
    if (quote) {
      out += c;
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      if (pendingSpace && out && word(out[out.length - 1])) out += ' ';
      pendingSpace = false;
      quote = c;
      out += c;
      continue;
    }
    if (c === '/' && sourceText[i + 1] === '/') {
      while (i < sourceText.length && sourceText[i] !== '\n') i++;
      pendingSpace = true;
      continue;
    }
    if (c === '/' && sourceText[i + 1] === '*') {
      i += 2;
      while (i < sourceText.length && !(sourceText[i] === '*' && sourceText[i + 1] === '/')) i++;
      i++;
      pendingSpace = true;
      continue;
    }
    if (/\s/.test(c)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && out) {
      const prev = out[out.length - 1];
      // Keep the space before a slash after a word: `return /re/.test(x)` must
      // not become `return/re/.test(x)`. The Asentum node rewrites a regex
      // literal to a `__aseRegExp__(...)` call, and without the space it lexes
      // as `return__aseRegExp__`, which fails at run time.
      if ((word(prev) && (word(c) || c === '/')) || mergeOperator(prev, c)) out += ' ';
    }
    pendingSpace = false;
    out += c;
  }
  return out;
}

function sourceFingerprint(sourceText) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < sourceText.length; i++) {
    hash ^= sourceText.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function num(value) {
  return value.toLocaleString('en-US');
}

function loadSavedManifest() {
  if (process.env.VEYRA_RESET === '1' || !existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

async function sendAndWait(label, sentTx) {
  process.stdout.write(`  → ${label} (${sentTx.hash.slice(0, 14)}…) `);
  const receipt = await sentTx.wait({ until: 'final', throwOnFailure: true });
  console.log(`ok, block ${receipt.blockNumber}`);
  return { hash: sentTx.hash, receipt };
}

async function readJson(contract, method, args = []) {
  const raw = await contract.view(method, args);
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

async function main() {
  const rpc = env('ASENTUM_RPC', DEFAULT_RPC);
  const secretKey = requireEnv('ASENTUM_SECRET_KEY');
  const publicKey = requireEnv('ASENTUM_PUBLIC_KEY');
  const collateralEnabled = !process.argv.includes('--no-collateral');

  const client = new AsentumClient(rpc, { expectedChainId: TESTNET_CHAIN_ID });
  const wallet = AsentumWallet.fromSecretKey(client, secretKey, publicKey, { keyless: 'auto' });

  const admin = toHexAddress(wallet.address);
  const auraSwap = env('VEYRA_AURASWAP', 'ase1v0myp2de3dhj3crvkhxqlnjaw2mvp64a9efkpl');
  const supplyCap = env('VEYRA_SUPPLY_CAP', (100_000n * WAD).toString());
  const borrowCap = env('VEYRA_BORROW_CAP', (50_000n * WAD).toString());
  const saved = loadSavedManifest();
  if (saved && (typeof saved.contracts?.core === 'string' || typeof saved.contracts?.oracle === 'string')) {
    throw new Error('Saved manifest uses an older format. Review its addresses, then set VEYRA_RESET=1 to start a fresh deployment manifest.');
  }
  if (saved?.deployer && saved.deployer !== admin) throw new Error(`Saved deployment belongs to ${saved.deployer}; use that deployer or reset the manifest.`);
  const manifest = saved ?? {
    version: 1,
    network: 'asentum-testnet',
    chainId: Number(TESTNET_CHAIN_ID),
    deployer: admin,
    contracts: {},
    startedAt: new Date().toISOString(),
  };
  manifest.contracts ??= {};
  const checkpoint = () => {
    manifest.updatedAt = new Date().toISOString();
    mkdirSync(resolve(root, 'deployments'), { recursive: true });
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  };

  console.log('VEYRA testnet deployment — 2 contracts / 5 transactions');
  console.log(`  rpc      ${rpc}`);
  console.log(`  admin    ${admin}`);
  if (saved) console.log('  resume   deployments/testnet.json found; matching contracts will be reused');

  const balance = await wallet.getBalance();
  console.log(`  balance  ${formatAse(balance)} ASE`);
  if (balance === 0n) {
    throw new Error('Wallet has no test ASE. Get test ASE from the Asentum airdrop dashboard first.');
  }

  const chainId = await client.getChainId();
  console.log(`  chainId  ${chainId}`);

  const coreSource = compactSource(source('VeyraCore.js'));
  const oracleSource = compactSource(source('OracleManager.js'));
  if (coreSource.length >= 30_000 || oracleSource.length >= 30_000) {
    throw new Error('Compacted contract source exceeds the Asentum deployment size safety limit.');
  }

  const ensureContract = async (key, label, src) => {
    const recorded = manifest.contracts?.[key];
    if (recorded?.address) {
      const code = await client.getCode(recorded.address).catch(() => null);
      if (code) {
        const deployed = await client.getContractSource(recorded.address);
        if (typeof deployed === 'string' && deployed.trim() === src.trim()) {
          console.log(`  ${label}: reusing ${recorded.address}`);
          return new AsentumContract(client, recorded.address).connect(wallet);
        }
        throw new Error(
          `${recorded.address} holds different ${label} source. Set VEYRA_RESET=1 to deploy a new contract.`,
        );
      }
      console.log(`  ${label}: recorded address ${recorded.address} has no code, redeploying`);
    }
    const contract = await wallet.deploy(src);
    await contract.waitForDeploy({ until: 'final' });
    manifest.contracts[key] = {
      address: toHexAddress(contract.address),
      sourceFingerprint: sourceFingerprint(src),
      deployTx: contract.deployTx?.hash ?? null,
      initialized: false,
      verified: false,
    };
    checkpoint();
    console.log(`  ${label}: ${contract.address} (tx ${contract.deployTx?.hash?.slice(0, 14) ?? 'n/a'}…)`);
    return contract;
  };

  // 1-2. Deploy both contracts.
  console.log('\n[1/5] VeyraCore');
  const core = await ensureContract('core', 'VeyraCore', coreSource);
  console.log('\n[2/5] OracleManager');
  const oracle = await ensureContract('oracle', 'OracleManager', oracleSource);

  const coreHex = toHexAddress(core.address);
  const oracleHex = toHexAddress(oracle.address);

  // 3. Core init.
  console.log('\n[3/5] Core init');
  const coreConfig = await readJson(core, 'getConfig').catch(() => null);
  if (coreConfig?.admin === admin && coreConfig?.oracle === oracleHex && BigInt(String(coreConfig.supplyCap)) === BigInt(supplyCap) && BigInt(String(coreConfig.borrowCap)) === BigInt(borrowCap)) {
    console.log('  already initialised — reused');
    manifest.contracts.core.initialized = true;
    manifest.contracts.core.initArgs ??= [admin, oracleHex, supplyCap, borrowCap].map(String);
  } else {
    if (coreConfig?.admin) throw new Error(`VeyraCore is already initialised with different parameters. Reset and deploy a fresh Core.`);
    const sent = await sendAndWait(
      'init(admin, oracle, caps)',
      await core.send('init', [admin, oracleHex, supplyCap, borrowCap]),
    );
    manifest.contracts.core.initialized = true;
    manifest.contracts.core.initTx = sent.hash;
    manifest.contracts.core.initArgs = [admin, oracleHex, supplyCap, borrowCap].map(String);
  }
  checkpoint();

  // 4. Oracle init with the core operator.
  console.log('\n[4/5] Oracle init');
  const oracleConfig = await readJson(oracle, 'getConfig').catch(() => null);
  if (oracleConfig?.admin === admin && oracleConfig?.core === coreHex && oracleConfig?.auraSwap === toHexAddress(auraSwap)) {
    console.log('  already initialised — reused');
    manifest.contracts.oracle.initialized = true;
    manifest.contracts.oracle.initArgs ??= [admin, toHexAddress(auraSwap), coreHex].map(String);
  } else {
    if (oracleConfig?.admin) throw new Error(`OracleManager is already initialised with different parameters. Reset and deploy a fresh Oracle.`);
    const sent = await sendAndWait(
      'init(admin, auraSwap, core)',
      await oracle.send('init', [admin, toHexAddress(auraSwap), coreHex]),
    );
    manifest.contracts.oracle.initialized = true;
    manifest.contracts.oracle.initTx = sent.hash;
    manifest.contracts.oracle.initArgs = [admin, toHexAddress(auraSwap), coreHex].map(String);
  }
  checkpoint();

  // 5. Markets in one transaction.
  const minAseReserve = env('VEYRA_ORACLE_MIN_ASE_RESERVE', (10_000n * WAD).toString());
  const requestedCap = env('VEYRA_COLLATERAL_CAP', '');
  const amm = new AsentumContract(client, toHexAddress(auraSwap));
  const liveMarkets = await Promise.all(COLLATERAL_ASSETS.map(async (asset) => {
    const tokenContract = new AsentumContract(client, asset.address);
    // Not every ARC-20 on this testnet exposes symbol()/decimals(). A missing
    // method is "unverified"; only a disagreeing value blocks the deployment.
    const [symbol, decimals, pool] = await Promise.all([
      readJson(tokenContract, 'symbol').catch(() => null),
      readJson(tokenContract, 'decimals').catch(() => null),
      readJson(amm, 'consult', [asset.poolId]),
    ]);
    if (symbol !== null && String(symbol).toUpperCase() !== asset.symbol) {
      throw new Error(`${asset.symbol} token metadata mismatch: on-chain symbol ${symbol}, configured ${asset.symbol}`);
    }
    if (decimals !== null && Number(decimals) !== asset.decimals) {
      throw new Error(`${asset.symbol} token metadata mismatch: on-chain decimals ${decimals}, configured ${asset.decimals}`);
    }
    const reserve0 = BigInt(pool.reserve0);
    const reserve1 = BigInt(pool.reserve1);
    const aseReserve = asset.assetSide === 0 ? reserve1 : reserve0;
    const assetReserve = asset.assetSide === 0 ? reserve0 : reserve1;
    const derivedCap = assetReserve / 10n;
    if (aseReserve < BigInt(minAseReserve)) throw new Error(`${asset.symbol} pool has insufficient ASE-side liquidity`);
    if (derivedCap <= 0n) throw new Error(`${asset.symbol} pool has no usable token-side liquidity`);
    const capWei = requestedCap ? (BigInt(requestedCap) < derivedCap ? BigInt(requestedCap) : derivedCap) : derivedCap;
    return {
      ...asset,
      token: asset.address,
      capWei: capWei.toString(),
      minAssetReserveWei: derivedCap.toString(),
      poolAssetReserveWei: assetReserve.toString(),
      minWindowMs: env('VEYRA_ORACLE_MIN_WINDOW_MS', ORACLE_DEFAULTS.minWindowMs),
      maxStalenessMs: env('VEYRA_ORACLE_MAX_STALENESS_MS', ORACLE_DEFAULTS.maxStalenessMs),
      maxDeviationBps: env('VEYRA_ORACLE_MAX_DEVIATION_BPS', ORACLE_DEFAULTS.maxDeviationBps),
      minAseReserveWei: minAseReserve,
    };
  }));
  const markets = manifest.marketsConfig?.length ? manifest.marketsConfig : liveMarkets;
  for (const expected of markets) {
    const live = liveMarkets.find((entry) => String(entry.token).toLowerCase() === String(expected.token).toLowerCase());
    if (!live || BigInt(String(live.poolAssetReserveWei)) < BigInt(String(expected.minAssetReserveWei))) {
      throw new Error(`Pool token-side liquidity for ${expected.symbol} fell below its registered minimum.`);
    }
  }
  manifest.marketsConfig = markets;
  checkpoint();

  const marketConfigsMatch = async (listed) => {
    if (listed.length !== markets.length) return false;
    for (const expected of markets) {
      const token = String(expected.token ?? expected.address).toLowerCase();
      const cfg = listed.find((entry) => String(entry.token).toLowerCase() === token);
      if (!cfg ||
        BigInt(String(cfg.cap)) !== BigInt(expected.capWei) ||
        BigInt(String(cfg.ltvBps)) !== BigInt(expected.ltvBps) ||
        BigInt(String(cfg.liqThresholdBps)) !== BigInt(expected.liqThresholdBps) ||
        BigInt(String(cfg.liqBonusBps)) !== BigInt(expected.liqBonusBps) ||
        cfg.enabled !== true) return false;
      const tokenMarket = await readJson(core, 'getTokenMarketState', [token]);
      if (!tokenMarket ||
        BigInt(String(tokenMarket.supplyCap)) !== BigInt(expected.capWei) ||
        BigInt(String(tokenMarket.borrowCap)) !== BigInt(expected.capWei)) return false;
    }
    return true;
  };

  const listed = await readJson(core, 'getCollateralTokens');
  if (!collateralEnabled) {
    console.log('\n[5/5] Collateral markets skipped (--no-collateral)');
  } else if (listed.length === 0) {
    console.log('\n[5/5] Collateral markets');
    const marketReceipt = await sendAndWait(
      `initializeMarkets(${COLLATERAL_ASSETS.map((a) => a.symbol).join(', ')})`,
      await core.send('initializeMarkets', [JSON.stringify(markets)]),
    );
    manifest.marketsTx = marketReceipt.hash;
    checkpoint();
  } else if (listed.length === markets.length && await marketConfigsMatch(listed)) {
    console.log(`\n[5/5] Collateral markets — ${listed.length} markets and caps match, reused`);
  } else {
    throw new Error(`Existing collateral markets (${listed.length}) are partial or have different risk/cap settings. Refusing unsafe reuse.`);
  }

  // Verify through free views.
  const market = await readJson(core, 'getMarketState');
  const configured = await readJson(core, 'getCollateralTokens');
  const prices = collateralEnabled
    ? await Promise.all(COLLATERAL_ASSETS.map((asset) => readJson(oracle, 'getPriceData', [asset.address])))
    : [];
  if (!market || market.supplyCap === undefined) throw new Error('core did not return market state');
  if (collateralEnabled && !(await marketConfigsMatch(configured))) throw new Error('on-chain market configuration does not match the deployment plan');
  if (collateralEnabled && prices.some((price) => !price.isValid && price.reason !== 'warming_up')) {
    throw new Error('one or more oracle markets failed validation after registration');
  }
  const warmingFeeds = prices.filter((price) => price.reason === 'warming_up').length;
  if (warmingFeeds > 0) console.log(`  oracle   ${warmingFeeds} feed(s) warming up; wait one full 5-minute TWAP window before first borrow`);
  manifest.contracts.core.verified = true;
  manifest.contracts.oracle.verified = true;

  manifest.network = 'asentum-testnet';
  manifest.chainId = Number(TESTNET_CHAIN_ID);
  manifest.rpc = rpc;
  manifest.deployer = admin;
  manifest.contracts.core.address = coreHex;
  manifest.contracts.oracle.address = oracleHex;
  manifest.transactions = {
    coreDeploy: manifest.contracts.core.deployTx ?? null,
    oracleDeploy: manifest.contracts.oracle.deployTx ?? null,
    coreInit: manifest.contracts.core.initTx ?? null,
    oracleInit: manifest.contracts.oracle.initTx ?? null,
    markets: manifest.marketsTx ?? null,
  };
  manifest.params = {
    supplyCap,
    borrowCap,
    auraSwap: toHexAddress(auraSwap),
    baseRate: '2%',
    optimalUtilization: '80%',
    slope1: '8%',
    slope2: '50%',
    maxBorrowRate: '100%',
    reserveFactorBps: '1000',
  };
  manifest.markets = configured.length;
  manifest.collaterals = collateralEnabled
    ? markets.map((asset) => ({
        symbol: asset.symbol,
        address: asset.address,
        poolId: asset.poolId,
        ltvBps: asset.ltvBps,
        liqThresholdBps: asset.liqThresholdBps,
        liqBonusBps: asset.liqBonusBps,
        capWei: asset.capWei,
        minAssetReserveWei: asset.minAssetReserveWei,
        oracle: {
          minWindowMs: asset.minWindowMs,
          maxStalenessMs: asset.maxStalenessMs,
          maxDeviationBps: asset.maxDeviationBps,
          minAseReserveWei: asset.minAseReserveWei,
        },
      }))
    : [];
  manifest.completedAt = new Date().toISOString();
  checkpoint();
  const result = manifest;

  console.log('\nDeployment verified → deployments/testnet.json');
  console.log('Add these to .env.local, then rebuild the frontend:');
  console.log(`VITE_VEYRA_POOL=${toAse1(result.contracts.core.address)}`);
  console.log(`VITE_VEYRA_ORACLE=${toAse1(result.contracts.oracle.address)}`);
  if (collateralEnabled) {
    console.log(`# collateral markets: ${COLLATERAL_ASSETS.map((asset) => asset.symbol).join(', ')}`);
  }
  console.log(`\nSupply cap ${num(BigInt(supplyCap) / WAD)} ASE · borrow cap ${num(BigInt(borrowCap) / WAD)} ASE`);
}

main().catch((err) => {
  console.error('\nDeployment failed:', err instanceof Error ? err.message : err);
  if (err instanceof Error && err.stack) console.error(err.stack.split('\n').slice(1, 4).join('\n'));
  process.exit(1);
});
