// ASELO on-chain configuration.
//
// The deployment is resolved in this order:
//   1. build-time VITE_ASELO_* env (a deployment made by scripts/deploy-testnet.mjs)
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

const STORAGE_KEY = 'aselo.deployment.v1';
const MANIFEST_KEY = 'aselo.deploy.manifest.v1';
const LEGACY_STORAGE_KEY = 'lendos.deployment.v1';
const LEGACY_MANIFEST_KEY = 'lendos.deploy.manifest.v1';

function readEnv(key: string): string {
  const value = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof value === 'string' ? value.trim() : '';
}

function envDeployment(): Deployment | null {
  const pool = readEnv('VITE_ASELO_POOL');
  const oracle = readEnv('VITE_ASELO_ORACLE');
  if (!pool || !oracle) return null;
  return {
    pool,
    oracle,
    auraSwap: readEnv('VITE_ASELO_AURASWAP') || AURAS_AMM,
    assets: COLLATERAL_ASSETS,
    deployedAt: readEnv('VITE_ASELO_DEPLOYED_AT') || '',
  };
}

// Deploying ASELO is a one-time owner task, not a user action. The launcher
// appears only in builds that opt in with VITE_ASELO_ALLOW_DEPLOY=1.
export const DEPLOY_UI_ENABLED = readEnv('VITE_ASELO_ALLOW_DEPLOY') === '1';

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

const GUARD_STORAGE_KEY = 'aselo.guard.v1';

export function loadStoredGuard(): string {
  if (!hasLocalStorage()) return '';
  return (window.localStorage.getItem(GUARD_STORAGE_KEY) || '').trim();
}

export function saveStoredGuard(address: string): void {
  if (!hasLocalStorage()) return;
  window.localStorage.setItem(GUARD_STORAGE_KEY, address.trim());
}

// Live Testnet guard (deployed 2026-12-19, defaultFeeBps = 20). Used when no
// build-time or browser-saved guard address exists, so production builds show it.
export const DEFAULT_GUARD_ADDRESS = 'ase1s87hajfqnkheh4rs7lzp4knj4j66naa40e6sdg';

export const GUARD_ADDRESS: string =
  readEnv('VITE_ASELO_GUARD') || loadStoredGuard() || DEFAULT_GUARD_ADDRESS;

export const RPC_URL = readEnv('VITE_ASENTUM_RPC') || DEFAULT_RPC;

export const DEFAULT_PROJECT_FEE_RECIPIENT = 'ase1jkmwzs4udxr429ka9yu664q9c0a88tplv3lu6p';
export const PROJECT_FEE_RECIPIENT =
  readEnv('VITE_ASELO_FEE_RECIPIENT') || DEFAULT_PROJECT_FEE_RECIPIENT;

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
  'No ASELO deployment yet. Connect a funded testnet wallet and launch the contracts below, or set VITE_ASELO_POOL and VITE_ASELO_ORACLE after running the deploy script.';
