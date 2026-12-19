// Resumable one-click testnet launcher.
//
// ASELO ships exactly two contracts:
//   1. AseloCore  — market, collateral, kink rate model, liquidation, reserves,
//                    caps, pause and role controls.
//   2. OracleManager — AuraSwap TWAP snapshots, deviation/staleness guards.
//
// Deployment is a manifest, not a blind sequence. Every step is recorded, and a
// relaunch checks the chain before acting:
//   * code exists at the recorded address and its source matches → reuse it;
//   * admin/oracle already match → skip init;
//   * markets already listed → skip registration;
//   * a recorded address with foreign code → stop, never deploy a duplicate.
// A fresh 5-transaction run is: deploy core, deploy oracle, init core,
// init oracle, initializeMarkets. Reads go through free views.

import { AsentumClient as ReadClient } from '@asentum/sdk';
import { AsentumClient } from '@asentum/connect';
import { toHexAddress } from '@asentum/sdk';
import { COLLATERAL_ASSETS, AURAS_AMM, MARKET_DEFAULTS, ORACLE_DEFAULTS } from './assets';
import { Deployment, DeployManifest, RPC_URL, loadManifest, saveDeployment, saveManifest, saveStoredGuard } from './protocolConfig';
import coreSourceRaw from '../../contracts/AseloCore.js?raw';
import oracleSourceRaw from '../../contracts/OracleManager.js?raw';
import guardSourceRaw from '../../contracts/AseloGuard.js?raw';
import { compactSource } from './contractSource';
import { viewUntil } from './viewRetry';

// Deploy the compact form: deploy gas and the wallet's gas limit scale with
// source bytes, and the merged core is close to the 30M block cap raw.
const coreSource = compactSource(coreSourceRaw);
const oracleSource = compactSource(oracleSourceRaw);
const guardSource = compactSource(guardSourceRaw);

export type StepStatus = 'pending' | 'active' | 'done' | 'error';

export interface DeployStep {
  id: string;
  label: string;
  detail?: string;
  status: StepStatus;
  txHash?: string;
  error?: string;
}

export const DEPLOY_ACTIONS = 5;

export function initialSteps(): DeployStep[] {
  return [
    { id: 'core', label: 'AseloCore', detail: 'Deploy the market + rate model contract', status: 'pending' },
    { id: 'oracle', label: 'OracleManager', detail: 'Deploy the Auras TWAP oracle', status: 'pending' },
    { id: 'coreInit', label: 'Core init', detail: `Admin, oracle, caps (${DEPLOY_ACTIONS}th tx)`, status: 'pending' },
    { id: 'oracleInit', label: 'Oracle init', detail: 'Auras AMM + core operator', status: 'pending' },
    { id: 'markets', label: 'Collateral markets', detail: COLLATERAL_ASSETS.map((a) => a.symbol).join(', '), status: 'pending' },
    { id: 'verify', label: 'Verify deployment', detail: 'Read market state through free views', status: 'pending' },
  ];
}

export function createDeployClient(): AsentumClient {
  return new AsentumClient({ rpc: RPC_URL });
}

/** Small non-cryptographic source fingerprint for the manifest. */
export function sourceFingerprint(source: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function sameSource(a: string | null, b: string): boolean {
  return typeof a === 'string' && a.trim() === b.trim();
}

interface LauncherOptions {
  onProgress: (steps: DeployStep[]) => void;
}

class StepTracker {
  private steps: DeployStep[];
  private activeId: string | null = null;
  constructor(private readonly onProgress: LauncherOptions['onProgress']) {
    this.steps = initialSteps();
    this.onProgress(this.steps);
  }

  start(id: string, detail?: string): void {
    this.activeId = id;
    this.patch(id, { status: 'active', ...(detail ? { detail } : {}) });
  }

  done(id: string, extra: Partial<DeployStep> = {}): void {
    this.activeId = null;
    this.patch(id, { status: 'done', ...extra });
  }

  failActive(error: string): void {
    if (this.activeId) this.patch(this.activeId, { status: 'error', error });
  }

  private patch(id: string, patch: Partial<DeployStep>): void {
    this.steps = this.steps.map((step) => (step.id === id ? { ...step, ...patch } : step));
    this.onProgress(this.steps);
  }
}

export async function deployGuard(
  client: AsentumClient,
  coreAddress: string,
  onStatus?: (message: string) => void,
): Promise<string> {
  if (!coreAddress) throw new Error('AseloCore address is not configured.');
  onStatus?.('Connecting wallet for AseloGuard deploy…');
  const connectedAddress = await client.connect();
  const adminHex = toHexAddress(connectedAddress).toLowerCase();
  const coreHex = toHexAddress(coreAddress).toLowerCase();

  onStatus?.('1/2 · Sign AseloGuard contract deployment…');
  const { txHash, contractAddress } = await client.deploy(guardSource);
  const deployReceipt = await client.waitReceipt(txHash);
  if (!deployReceipt.success) {
    throw new Error(deployReceipt.error ? String(deployReceipt.error) : 'AseloGuard deploy failed');
  }
  const guardHex = toHexAddress(contractAddress).toLowerCase();

  onStatus?.('2/2 · Sign AseloGuard init(admin, core, 20 bps)…');
  const initHash = await client.call(guardHex, 'init', [adminHex, coreHex, '20']);
  const initReceipt = await client.waitReceipt(initHash);
  if (!initReceipt.success) {
    throw new Error(initReceipt.error ? String(initReceipt.error) : 'AseloGuard init failed');
  }

  saveStoredGuard(guardHex);
  return guardHex;
}

async function marketsPayload(readJson: <T>(contract: string, method: string, args?: unknown[]) => Promise<T>) {
  return Promise.all(COLLATERAL_ASSETS.map(async (asset) => {
    // Not every ARC-20 on this testnet exposes symbol()/decimals(). Treat a
    // missing method as "unverified" and keep the configured metadata; only a
    // value that disagrees with the registry blocks the deployment.
    const [symbol, decimals, pool] = await Promise.all([
      readJson<string>(asset.address, 'symbol').catch(() => null),
      readJson<number | string>(asset.address, 'decimals').catch(() => null),
      readJson<{ reserve0: string; reserve1: string }>(toHexAddress(AURAS_AMM), 'consult', [asset.poolId]),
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
    const minAssetReserve = assetReserve / 10n;
    if (aseReserve < BigInt(ORACLE_DEFAULTS.minAseReserveWei)) {
      throw new Error(`${asset.symbol} pool has less than the required ASE-side reserve`);
    }
    if (assetReserve <= 0n || minAssetReserve <= 0n) {
      throw new Error(`${asset.symbol} pool has no usable token-side liquidity`);
    }
    return {
      token: asset.address,
      poolId: asset.poolId,
      assetSide: asset.assetSide,
      ltvBps: String(asset.ltvBps),
      liqThresholdBps: String(asset.liqThresholdBps),
      liqBonusBps: String(asset.liqBonusBps),
      // Cap collateral and the token lending market at 10% of current pool token reserves.
      capWei: minAssetReserve.toString(),
      minAssetReserveWei: minAssetReserve.toString(),
      poolAssetReserveWei: assetReserve.toString(),
      minWindowMs: String(ORACLE_DEFAULTS.minWindowMs),
      maxStalenessMs: String(ORACLE_DEFAULTS.maxStalenessMs),
      maxDeviationBps: String(ORACLE_DEFAULTS.maxDeviationBps),
      minAseReserveWei: ORACLE_DEFAULTS.minAseReserveWei,
    };
  }));
}

export async function launchProtocol(client: AsentumClient, options: LauncherOptions): Promise<Deployment> {
  if (new TextEncoder().encode(coreSource).length >= 30_000 || new TextEncoder().encode(oracleSource).length >= 30_000) {
    throw new Error('Compacted contract source exceeds the Asentum deployment size safety limit. Reduce the source before deploying.');
  }
  const tracker = new StepTracker(options.onProgress);

  const connected = await client.connect();
  // One wallet does everything: the connected account is the admin, and there
  // is no separate guardian role.
  const admin = toHexAddress(connected);

  const reader = new ReadClient(RPC_URL);
  const manifest: DeployManifest = loadManifest() ?? {
    version: 1,
    contracts: {},
    updatedAt: new Date().toISOString(),
  };
  // A manifest from another admin cannot be resumed: that admin still controls
  // the contracts. Refuse instead of silently deploying a second protocol.
  if (manifest.deployer && manifest.deployer !== admin) {
    throw new Error(
      `A saved deployment belongs to ${manifest.deployer}. Reset the deployment manifest to start a new protocol.`,
    );
  }
  manifest.deployer = admin;

  // If a saved oracle was initialised with another AMM address, the saved pair
  // cannot serve this build. With no markets registered nothing depends on it,
  // so drop the record and deploy a fresh pair instead of failing every resume.
  if (manifest.contracts.oracle?.address) {
    const saved = await reader
      .view<Record<string, unknown>>(manifest.contracts.oracle.address, 'getConfig')
      .then((value) => (typeof value === 'string' ? (JSON.parse(value) as Record<string, unknown>) : value))
      .catch(() => null);
    const wantAmm = toHexAddress(AURAS_AMM).toLowerCase();
    const savedAmm = saved && typeof saved.auraSwap === 'string' ? saved.auraSwap.toLowerCase() : '';
    if (saved && savedAmm && savedAmm !== wantAmm && !manifest.marketsTx) {
      manifest.contracts = {};
      delete manifest.marketsConfig;
      delete manifest.marketsTx;
      saveManifest(manifest);
    }
  }

  const checkpoint = () => {
    manifest.updatedAt = new Date().toISOString();
    saveManifest(manifest);
  };

  const send = async (contract: string, method: string, args: unknown[]) => {
    const hash = await client.call(contract, method, args);
    const receipt = await client.waitReceipt(hash);
    if (!receipt.success) throw new Error(receipt.error ? String(receipt.error) : `${method} reverted`);
    return receipt;
  };

  const readJson = async <T>(contract: string, method: string, args: unknown[] = []): Promise<T> => {
    const raw = await reader.view<unknown>(contract, method, args);
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
  };

  // Reuse a recorded contract only when the code at its address is byte-for-byte
  // the source we are about to deploy. Anything else is a hard stop.
  const ensureContract = async (
    id: 'core' | 'oracle',
    source: string,
    acceptedAlternates: string[] = [],
  ): Promise<{ address: string; txHash?: string; reused: boolean }> => {
    const recorded = manifest.contracts[id];
    if (recorded?.address) {
      const code = await reader.getCode(recorded.address).catch(() => null);
      if (code) {
        const deployed = await reader.getContractSource(recorded.address).catch(() => null);
        const matches =
          sameSource(deployed, source) || acceptedAlternates.some((alt) => sameSource(deployed, alt));
        if (!matches) {
          // A recorded copy with an older source is safe to replace only when it
          // was never initialised: nobody points at it and it holds no state.
          // A foreign contract, or an initialised one, is a hard stop.
          // Core's getConfig reverts before init, so an uninitialised Core is
          // recognised by its empty collateral list instead.
          const probe = await readJson<unknown>(
            recorded.address,
            id === 'core' ? 'getCollateralTokens' : 'getConfig',
          ).catch(() => undefined);
          const uninitialised = probe === undefined
            ? false
            : id === 'core'
              ? Array.isArray(probe)
              : !(probe as Record<string, unknown>).admin;
          if (!uninitialised) {
            throw new Error(
              probe === undefined
                ? `Address ${recorded.address} holds foreign code. Reset the deployment manifest to deploy a new one.`
                : `Address ${recorded.address} holds an initialised ${id} with different source. Reset the deployment manifest only if that protocol is disposable.`,
            );
          }
          tracker.done(id, { detail: 'Old empty copy replaced — deploying a fresh one' });
        } else {
          tracker.done(id, { detail: 'Already deployed — reused', txHash: recorded.deployTx });
          return { address: recorded.address, txHash: recorded.deployTx, reused: true };
        }
      }
      // Recorded address is empty: fall through and redeploy, replacing it.
    }

    tracker.start(id);
    const { txHash, contractAddress } = await client.deploy(source);
    const receipt = await client.waitReceipt(txHash);
    if (!receipt.success) throw new Error(receipt.error ? String(receipt.error) : `${id} deploy failed`);
    const address = toHexAddress(contractAddress);
    manifest.contracts[id] = {
      address,
      sourceFingerprint: sourceFingerprint(source),
      deployTx: txHash,
      initialized: false,
    };
    checkpoint();
    tracker.done(id, { txHash });
    return { address, txHash, reused: false };
  };

  const ensureInit = async (
    id: 'core' | 'oracle',
    address: string,
    viewMethod: string,
    isInitialized: (config: Record<string, unknown>) => boolean,
    initMethod: string,
    initArgs: unknown[],
  ): Promise<void> => {
    const recorded = manifest.contracts[id];
    const config = await readJson<Record<string, unknown>>(address, viewMethod).catch(() => null);
    if (config && isInitialized(config)) {
      if (recorded) {
        recorded.initialized = true;
        if (!recorded.initArgs) recorded.initArgs = initArgs.map((arg) => String(arg));
      }
      checkpoint();
      tracker.done(id === 'core' ? 'coreInit' : 'oracleInit', {
        detail: recorded?.address ? 'Already initialised — reused' : 'Already initialised',
      });
      return;
    }
    if (config && typeof config.admin === 'string') {
      if (config.admin !== admin) {
        throw new Error(`${id} is already initialised by ${config.admin}. Do not reuse it with another deployer.`);
      }
      throw new Error(`${id} is already initialised with different parameters (admin, oracle, or linked contract). This deployment cannot be safely resumed with the requested configuration.`);
    }

    tracker.start(id === 'core' ? 'coreInit' : 'oracleInit');
    let receipt;
    try {
      receipt = await send(address, initMethod, initArgs);
    } catch (err) {
      // A read can fail transiently right after another transaction, which makes
      // the contract look uninitialised and sends `init` a second time. If the
      // chain says "already initialised", re-read and accept the live config
      // when it matches, instead of leaving the run half done.
      if (/already initialis/i.test(String((err as Error)?.message ?? err))) {
        const live = await readJson<Record<string, unknown>>(address, viewMethod).catch(() => null);
        if (live && isInitialized(live)) {
          if (recorded) {
            recorded.initialized = true;
            if (!recorded.initArgs) recorded.initArgs = initArgs.map((arg) => String(arg));
          }
          checkpoint();
          tracker.done(id === 'core' ? 'coreInit' : 'oracleInit', {
            detail: 'Already initialised on chain — reused',
          });
          return;
        }
      }
      throw err;
    }
    if (recorded) {
      recorded.initialized = true;
      recorded.initTx = receipt.txHash;
      recorded.initArgs = initArgs.map((arg) => String(arg));
      recorded.verified = false;
    }
    checkpoint();
    tracker.done(id === 'core' ? 'coreInit' : 'oracleInit', { txHash: receipt.txHash });
  };

  try {
    // Order matters: the oracle is initialized with the core address so the core
    // can register markets without a separate `setCore` transaction.
    // Accept a contract deployed from the pre-compaction source as well, so a
    // partially completed earlier run can be resumed instead of duplicated.
    const core = await ensureContract('core', coreSource, [coreSourceRaw]);
    const oracle = await ensureContract('oracle', oracleSource, [oracleSourceRaw]);

    await ensureInit(
      'core',
      core.address,
      'getConfig',
      (config) => config.admin === admin && config.oracle === oracle.address && BigInt(String(config.supplyCap)) === BigInt(MARKET_DEFAULTS.supplyCapWei) && BigInt(String(config.borrowCap)) === BigInt(MARKET_DEFAULTS.borrowCapWei),
      'init',
      [
        admin,
        oracle.address,
        MARKET_DEFAULTS.supplyCapWei,
        MARKET_DEFAULTS.borrowCapWei,
      ],
    );

    await ensureInit(
      'oracle',
      oracle.address,
      'getConfig',
      (config) => config.admin === admin && config.core === core.address && config.auraSwap === toHexAddress(AURAS_AMM),
      'init',
      [admin, toHexAddress(AURAS_AMM), core.address],
    );

    // Freeze the live pool-derived configuration in the manifest before sending.
    // A resumed deployment must use the same caps, not silently recalculate them.
    const liveMarkets = await marketsPayload(readJson);
    const desiredMarkets = manifest.marketsConfig ?? liveMarkets;
    for (const expected of desiredMarkets) {
      const live = liveMarkets.find((entry) => String(entry.token).toLowerCase() === String(expected.token).toLowerCase());
      if (!live || BigInt(String(live.poolAssetReserveWei)) < BigInt(String(expected.minAssetReserveWei))) {
        throw new Error(`Pool token-side liquidity for ${String(expected.token)} fell below its registered minimum.`);
      }
    }
    manifest.marketsConfig = desiredMarkets;
    checkpoint();

    const marketConfigsMatch = async (listed: Array<Record<string, unknown>>) => {
      if (listed.length !== desiredMarkets.length) return false;
      for (const expected of desiredMarkets) {
        const token = String(expected.token).toLowerCase();
        const config = listed.find((entry) => String(entry.token).toLowerCase() === token);
        if (!config ||
          BigInt(String(config.cap)) !== BigInt(String(expected.capWei)) ||
          BigInt(String(config.ltvBps)) !== BigInt(String(expected.ltvBps)) ||
          BigInt(String(config.liqThresholdBps)) !== BigInt(String(expected.liqThresholdBps)) ||
          BigInt(String(config.liqBonusBps)) !== BigInt(String(expected.liqBonusBps)) ||
          config.enabled !== true) return false;
        const tokenMarket = await readJson<Record<string, unknown> | null>(core.address, 'getTokenMarketState', [token]);
        if (!tokenMarket ||
          BigInt(String(tokenMarket.supplyCap)) !== BigInt(String(expected.capWei)) ||
          BigInt(String(tokenMarket.borrowCap)) !== BigInt(String(expected.capWei))) return false;
      }
      return true;
    };

    const listed = await readJson<Array<Record<string, unknown>>>(core.address, 'getCollateralTokens');
    if (listed.length === 0) {
      tracker.start('markets', 'Registering markets in core + oracle');
      const receipt = await send(core.address, 'initializeMarkets', [JSON.stringify(desiredMarkets)]);
      manifest.marketsTx = receipt.txHash;
      checkpoint();
      tracker.done('markets', { txHash: receipt.txHash });
    } else if (listed.length !== desiredMarkets.length) {
      throw new Error(`Only ${listed.length}/${desiredMarkets.length} markets are registered. Refusing an unsafe partial-market resume; inspect the chain and deploy a fresh Core if needed.`);
    } else if (await marketConfigsMatch(listed)) {
      tracker.done('markets', { detail: `${listed.length} markets and caps already match — reused`, txHash: manifest.marketsTx });
    } else {
      throw new Error('Existing market parameters do not match the deployment manifest. Refusing to silently reuse or overwrite caps.');
    }

    tracker.start('verify');
    const market = await viewUntil(
      () => readJson<Record<string, unknown>>(core.address, 'getMarketState'),
      (m) => !!(m && m.supplyCap !== undefined),
    );
    if (!market || market.supplyCap === undefined) throw new Error('core did not return market state');
    const configured = await viewUntil(
      () => readJson<Array<Record<string, unknown>>>(core.address, 'getCollateralTokens'),
      (list) => list.length === COLLATERAL_ASSETS.length,
    );
    if (configured.length !== COLLATERAL_ASSETS.length) {
      throw new Error(`expected ${COLLATERAL_ASSETS.length} markets, core reports ${configured.length}`);
    }
    if (!(await marketConfigsMatch(configured))) {
      throw new Error('On-chain collateral/token-market caps or risk parameters differ from the deployment manifest.');
    }
    const prices = await Promise.all(
      COLLATERAL_ASSETS.map((asset) => readJson<Record<string, unknown>>(oracle.address, 'getPriceData', [asset.address])),
    );
    const invalid = prices.filter((price) => !price.isValid && price.reason !== 'warming_up');
    if (invalid.length > 0) throw new Error(`${invalid.length} oracle market(s) failed validation after registration`);
    const warming = prices.filter((price) => price.reason === 'warming_up').length;
    tracker.done('verify', { detail: warming ? `Contracts and markets verified; ${warming} oracle feed(s) need a full 5-minute TWAP window before borrowing.` : 'Contracts, markets and oracle feeds verified.' });

    if (manifest.contracts.core) {
      manifest.contracts.core.initialized = true;
      manifest.contracts.core.verified = true;
    }
    if (manifest.contracts.oracle) {
      manifest.contracts.oracle.initialized = true;
      manifest.contracts.oracle.verified = true;
    }
    manifest.completedAt = new Date().toISOString();
    manifest.updatedAt = manifest.completedAt;
    saveManifest(manifest);

    const deployment: Deployment = {
      pool: core.address,
      oracle: oracle.address,
      auraSwap: AURAS_AMM,
      assets: COLLATERAL_ASSETS,
      deployedAt: new Date().toISOString(),
      deployer: admin,
      manifest,
    };
    saveDeployment(deployment);
    return deployment;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    tracker.failActive(message);
    throw err;
  }
}

