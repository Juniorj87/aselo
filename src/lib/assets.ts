// Collateral assets accepted by ASELO on Asentum testnet.
//
// Addresses and pool IDs are the configured Testnet registry entries. The deploy
// flow re-reads live pool reserves and token decimals before enabling markets.
// Tokens are stored as 0x hex for contract calls/storage keys.

/** Auras AMM (auras.finance) on Asentum testnet: 0x63f640a9b98b6f28e06cb5cc0fce5d72b6c0eabd.
 * Verified by reading getContractSource and consult(1) on testnet. */
export const AURAS_AMM = 'ase1v0myp2de3dhj3crvkhxqlnjaw2mvp64a9efkpl';

export interface CollateralAsset {
  /** 0x-prefixed, lowercase. Contracts compare lc(address) directly. */
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  /** Auras pool id quoted against native ASE. */
  poolId: string;
  /** 0 when the token is token0 in the pool, 1 when it is token1. */
  assetSide: 0 | 1;
  ltvBps: number;
  liqThresholdBps: number;
  liqBonusBps: number;
}

const WAD = 10n ** 18n;
const capWei = (tokens: bigint) => (tokens * WAD).toString();

export const COLLATERAL_ASSETS: CollateralAsset[] = [
  {
    address: '0xc24044dccea3ba8b362e1c85fa16ddc658022269',
    symbol: 'AURA',
    name: 'Aura',
    decimals: 18,
    poolId: '1',
    assetSide: 0,
    ltvBps: 5000,
    liqThresholdBps: 6500,
    liqBonusBps: 500,
  },
  {
    address: '0xbea7c12cba13eddd8e8ad77ff8f62fcf27736d20',
    symbol: 'NOVA',
    name: 'Nova',
    decimals: 18,
    poolId: '2',
    assetSide: 0,
    ltvBps: 4000,
    liqThresholdBps: 5500,
    liqBonusBps: 500,
  },
  {
    address: '0x50cb8d861050ad0052959e0f942c5347842346f1',
    symbol: 'PULSE',
    name: 'Pulse',
    decimals: 18,
    poolId: '3',
    assetSide: 0,
    ltvBps: 4000,
    liqThresholdBps: 5500,
    liqBonusBps: 500,
  },
  {
    address: '0xde4480220ba5793bff42fd9162954fa3fdb1acd3',
    symbol: 'ZEPH',
    name: 'Zephyr',
    decimals: 18,
    poolId: '4',
    assetSide: 0,
    ltvBps: 4000,
    liqThresholdBps: 5500,
    liqBonusBps: 500,
  },
  {
    address: '0xe91421ecfe12f18814dc8c0635267fb2dc86ac6f',
    symbol: 'ORB',
    name: 'Orbit',
    decimals: 18,
    poolId: '5',
    assetSide: 0,
    ltvBps: 4000,
    liqThresholdBps: 5500,
    liqBonusBps: 500,
  },
];

/** Conservative Testnet oracle defaults. Prices are refreshed by risk transactions. */
export const ORACLE_DEFAULTS = {
  minWindowMs: 300_000,
  maxStalenessMs: 2 * 60 * 60 * 1000,
  maxDeviationBps: 500,
  minAseReserveWei: capWei(10_000n),
};

export const MARKET_DEFAULTS = {
  supplyCapWei: capWei(100_000n),
  borrowCapWei: capWei(50_000n),
};

export function assetByAddress(address: string): CollateralAsset | undefined {
  const needle = address.toLowerCase();
  return COLLATERAL_ASSETS.find((asset) => asset.address === needle);
}
