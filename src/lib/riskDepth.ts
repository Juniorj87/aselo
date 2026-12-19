// Slippage-adjusted collateral & Health Factor math using live AuraSwap pool depth.

const WAD = 10n ** 18n;
const BPS = 10_000n;

export interface DepthCollateralInput {
  symbol: string;
  supplied: bigint;
  liqThresholdBps: bigint;
  ammAssetReserve: bigint;
  ammAseReserve: bigint;
}

export interface DepthRiskSummary {
  nominalLiqPowerAse: bigint;
  effectiveLiqPowerAse: bigint;
  effectiveHealthFactor: number | null;
  maxSlippagePct: number;
  maxPoolSharePct: number;
  constrainedAsset: string | null;
  hasDepthData: boolean;
}

/**
 * Constant-product AMM exit value: selling `amount` into `(assetReserve, aseReserve)`
 * yields `amount * aseReserve / (assetReserve + amount)` ASE.
 */
export function realizableAseOut(amount: bigint, assetReserve: bigint, aseReserve: bigint): bigint {
  if (amount <= 0n || assetReserve <= 0n || aseReserve <= 0n) return 0n;
  return (amount * aseReserve) / (assetReserve + amount);
}

export function computeSlippageAdjustedRisk(
  aseSupplied: bigint,
  aseLiqThresholdBps: bigint,
  collaterals: DepthCollateralInput[],
  debtAse: bigint,
): DepthRiskSummary {
  let nominalLiqPowerAse = (aseSupplied * aseLiqThresholdBps) / BPS;
  let effectiveLiqPowerAse = nominalLiqPowerAse;
  let maxSlippagePct = 0;
  let maxPoolSharePct = 0;
  let constrainedAsset: string | null = null;
  let hasDepthData = aseSupplied > 0n;

  for (const item of collaterals) {
    if (item.supplied <= 0n) continue;
    if (item.ammAssetReserve <= 0n || item.ammAseReserve <= 0n) continue;
    hasDepthData = true;

    const spotAse = (item.supplied * item.ammAseReserve) / item.ammAssetReserve;
    const realAse = realizableAseOut(item.supplied, item.ammAssetReserve, item.ammAseReserve);

    nominalLiqPowerAse += (spotAse * item.liqThresholdBps) / BPS;
    effectiveLiqPowerAse += (realAse * item.liqThresholdBps) / BPS;

    const slippagePct =
      (Number(item.supplied) / Number(item.ammAssetReserve + item.supplied)) * 100;
    const poolSharePct = (Number(item.supplied) / Number(item.ammAssetReserve)) * 100;

    if (slippagePct > maxSlippagePct) {
      maxSlippagePct = slippagePct;
      maxPoolSharePct = poolSharePct;
      constrainedAsset = item.symbol;
    }
  }

  const effectiveHealthFactor =
    debtAse > 0n
      ? Number((effectiveLiqPowerAse * 100n) / debtAse) / 100
      : null;

  return {
    nominalLiqPowerAse,
    effectiveLiqPowerAse,
    effectiveHealthFactor,
    maxSlippagePct: Number(maxSlippagePct.toFixed(2)),
    maxPoolSharePct: Number(maxPoolSharePct.toFixed(2)),
    constrainedAsset,
    hasDepthData,
  };
}

export function formatWadFactor(hf: number | null): string {
  if (hf === null || !Number.isFinite(hf)) return '∞';
  return hf.toFixed(2);
}

export const DEPTH_WARNING_SLIPPAGE_PCT = 5;
export const WAD_ONE = WAD;
