// VEYRA on-chain configuration.
//
// The deployment is resolved in this order:
//   1. build-time VITE_VEYRA_* env (a deployment made by scripts/deploy-testnet.mjs)
//   2. a deployment saved in this browser by the in-app launcher
// When neither exists the app runs in "not deployed" mode and never invents
// numbers: every metric is shown as unavailable instead of a demo value.

import { AURAS_AMM, COLLATERAL_ASSETS, CollateralAsset } from './assets';
import { DEFAULT_RPC as ASENTUM_DEFAULT_RPC } from '@asentum/sdk';

export const TESTNET_CHAIN_ID = 1423n;
export const DEFAULT_RPC = ASENTUM_DEFAULT_RPC;

export interface ContractManifestEntry {
  address: string;
  /** Non-cryptographic source fingerprint (fnv1a) for the manifest display. */
  sourceFingerprint: string;
  deployTx?: string;
  initTx?: string;
  initArgs?: string[];
  initialized: boolean;
  verified?: boolean;
}

export interface DeployManifest {
  version: 1;
  deployer?: string;
  contracts: {
    core?: ContractManifestEntry;
    oracle?: ContractManifestEntry;
  };
  marketsTx?: string;
  marketsConfig?: Array<Record<string, string | number>>;
  startedAt?: string;
  completedAt?: string;
  updatedAt?: string;
}

export interface Deployment {
  pool: string;
  oracle: string;
  auraSwap: string;
  assets: CollateralAsset[];
  deployedAt: string;
  deployer?: string;
  manifest?: DeployManifest;
}

const STORAGE_KEY = 'veyra.deployment.v1';
const MANIFEST_KEY = 'veyra.deploy.manifest.v1';
const LEGACY_STORAGE_KEY = 'lendos.deployment.v1';
const LEGACY_MANIFEST_KEY = 'lendos.deploy.manifest.v1';

function readEnv(key: string): string {
  const value = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof value === 'string' ? value.trim() : '';
}

function envDeployment(): Deployment | null {
  const pool = readEnv('VITE_VEYRA_POOL');
  const oracle = readEnv('VITE_VEYRA_ORACLE');
  if (!pool || !oracle) return null;
  return {
    pool,
    oracle,
    auraSwap: readEnv('VITE_VEYRA_AURASWAP') || AURAS_AMM,
    assets: COLLATERAL_ASSETS,
    deployedAt: readEnv('VITE_VEYRA_DEPLOYED_AT') || '',
  };
}

// Deploying VEYRA is a one-time owner task, not a user action. The launcher
// appears only in builds that opt in with VITE_VEYRA_ALLOW_DEPLOY=1.
export const DEPLOY_UI_ENABLED = readEnv('VITE_VEYRA_ALLOW_DEPLOY') === '1';

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage);
}

export function loadStoredDeployment(): Deployment | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Deployment;
    if (!parsed || typeof parsed.pool !== 'string' || !parsed.pool) return null;
    if (typeof parsed.oracle !== 'string' || !parsed.oracle) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDeployment(deployment: Deployment): void {
  if (!hasLocalStorage()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(deployment));
}

export function loadManifest(): DeployManifest | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(MANIFEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeployManifest;
    if (!parsed || parsed.version !== 1 || typeof parsed.contracts !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveManifest(manifest: DeployManifest): void {
  if (!hasLocalStorage()) return;
  window.localStorage.setItem(MANIFEST_KEY, JSON.stringify(manifest));
}

export function clearManifest(): void {
  if (!hasLocalStorage()) return;
  window.localStorage.removeItem(MANIFEST_KEY);
  window.localStorage.removeItem(LEGACY_MANIFEST_KEY);
}

export function clearDeployment(): void {
  if (!hasLocalStorage()) return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(MANIFEST_KEY);
  window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_MANIFEST_KEY);
}

export const DEPLOYMENT: Deployment | null = envDeployment() ?? loadStoredDeployment();

export interface ProtocolAddresses {
  pool: string;
  oracle: string;
}

export const PROTOCOL_ADDRESSES: ProtocolAddresses = {
  pool: DEPLOYMENT?.pool ?? '',
  oracle: DEPLOYMENT?.oracle ?? '',
};

export const RPC_URL = readEnv('VITE_ASENTUM_RPC') || DEFAULT_RPC;

export const ACTIVE_ASSETS: CollateralAsset[] =
  DEPLOYMENT && DEPLOYMENT.assets && DEPLOYMENT.assets.length > 0
    ? DEPLOYMENT.assets
    : COLLATERAL_ASSETS;

export const COLLATERAL_DECIMALS = 18;
export const COLLATERAL_SYMBOL = ACTIVE_ASSETS[0]?.symbol ?? 'AURA';

/** True when the core pool address is set, i.e. the app can talk to a deployment. */
export const IS_DEPLOYED = PROTOCOL_ADDRESSES.pool.length > 0 && PROTOCOL_ADDRESSES.oracle.length > 0;

/** Human-readable reason the protocol cannot be used in this build. */
export const NOT_DEPLOYED_REASON =
  'No VEYRA deployment yet. Connect a funded testnet wallet and launch the contracts below, or set VITE_VEYRA_POOL and VITE_VEYRA_ORACLE after running the deploy script.';
