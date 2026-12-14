import { PROTOCOL_ADDRESSES } from './protocolConfig';

export type MarketActionMode = 'supply' | 'borrow';
export type CapitalStageId = 'supply' | 'utilise' | 'borrow';

export interface MarketRates {
  utilisationPct: number;
  borrowAprPct: number;
  supplyAprPct: number;
  isAboveKink: boolean;
}

export interface KinkCurvePoint {
  utilisationPct: number;
  borrowAprPct: number;
  supplyAprPct: number;
}

const FALLBACK_POOL = 'ase17h5k88glvz20wkx7v0pf4ev87cuquj9gc90fle';
export const CORE_POOL_ADDRESS = PROTOCOL_ADDRESSES.pool || FALLBACK_POOL;
export const CORE_POOL_SHORT =
  CORE_POOL_ADDRESS.length > 14
    ? `${CORE_POOL_ADDRESS.slice(0, 8)}...${CORE_POOL_ADDRESS.slice(-4)}`
    : CORE_POOL_ADDRESS;

/**
 * Exact rate & risk parameters from contracts/VeyraCore.js and src/lib/assets.ts.
 * Base 2%, optimal utilisation 80%, slope1 8%, slope2 50%, reserve factor 10%.
 */
export const PROTOCOL_PARAMS = {
  baseRatePct: 2.0,
  slope1Pct: 8.0,
  slope2Pct: 50.0,
  kinkUtilisationPct: 80,
  reserveFactorPct: 10,
  collateralLtvMinPct: 40,
  collateralLtvMaxPct: 50,
  defaultLtvPct: 50, // AURA: 50% LTV, 65% LT; NOVA/PULSE/ZEPH/ORB: 40% LTV, 55% LT
  defaultLiqThresholdPct: 65,
  liquidationThresholdMinPct: 55,
  liquidationThresholdMaxPct: 65,
  liquidationPenaltyPct: 5,
  liquidationTargetHf: 1.1,
  maxBorrowUtilisationPct: 90,
} as const;

export function calculateMarketRates(utilisationPct: number): MarketRates {
  const clamped = Math.max(0, Math.min(100, utilisationPct));
  const kink = PROTOCOL_PARAMS.kinkUtilisationPct;
  const u = clamped / 100;
  const uKink = kink / 100;

  let borrowAprPct: number;
  if (clamped <= kink) {
    borrowAprPct =
      PROTOCOL_PARAMS.baseRatePct + (u / uKink) * PROTOCOL_PARAMS.slope1Pct;
  } else {
    const excessRatio = (u - uKink) / (1 - uKink);
    borrowAprPct =
      PROTOCOL_PARAMS.baseRatePct +
      PROTOCOL_PARAMS.slope1Pct +
      excessRatio * PROTOCOL_PARAMS.slope2Pct;
  }

  const reserveRetention = 1 - PROTOCOL_PARAMS.reserveFactorPct / 100;
  const supplyAprPct = borrowAprPct * u * reserveRetention;

  return {
    utilisationPct: Math.round(clamped * 10) / 10,
    borrowAprPct: Math.round(borrowAprPct * 100) / 100,
    supplyAprPct: Math.round(supplyAprPct * 100) / 100,
    isAboveKink: clamped > kink,
  };
}

export function generateKinkCurvePoints(step = 5): KinkCurvePoint[] {
  const points: KinkCurvePoint[] = [];
  for (let u = 0; u <= 100; u += step) {
    const rates = calculateMarketRates(u);
    points.push({
      utilisationPct: u,
      borrowAprPct: rates.borrowAprPct,
      supplyAprPct: rates.supplyAprPct,
    });
  }
  return points;
}

export function calculateSupplyProjection(
  principalAse: number,
  supplyAprPct: number,
  days = 30
): {
  projectedBalanceAse: number;
  estimatedInterestAse: number;
  dailySeries: number[];
} {
  const safePrincipal = Math.max(0, Number.isFinite(principalAse) ? principalAse : 0);
  const annualRate = Math.max(0, supplyAprPct) / 100;
  const dailySeries: number[] = [];

  for (let d = 0; d <= days; d += 5) {
    const accrued = safePrincipal * (1 + annualRate * (d / 365));
    dailySeries.push(Math.round(accrued * 100) / 100);
  }

  const projectedBalanceAse =
    Math.round(safePrincipal * (1 + annualRate * (days / 365)) * 100) / 100;
  const estimatedInterestAse =
    Math.round((projectedBalanceAse - safePrincipal) * 100) / 100;

  return {
    projectedBalanceAse,
    estimatedInterestAse,
    dailySeries,
  };
}

export function calculateBorrowPosition(
  collateralAse: number,
  ltvPct: number = PROTOCOL_PARAMS.defaultLtvPct,
  liqThresholdPct: number = PROTOCOL_PARAMS.defaultLiqThresholdPct,
  debtAse = 0
): {
  maxBorrowAse: number;
  liquidationThresholdAse: number;
  healthFactor: number;
} {
  const safeCollateral = Math.max(0, Number.isFinite(collateralAse) ? collateralAse : 0);
  const clampedLtv = Math.max(1, Math.min(85, ltvPct));
  const clampedLt = Math.max(clampedLtv, Math.min(95, liqThresholdPct));
  const maxBorrowAse = Math.round(safeCollateral * (clampedLtv / 100) * 100) / 100;
  const liquidationThresholdAse =
    Math.round(safeCollateral * (clampedLt / 100) * 100) / 100;
  const effectiveDebt = debtAse > 0 ? debtAse : maxBorrowAse;
  const healthFactor =
    effectiveDebt > 0
      ? Math.round((liquidationThresholdAse / effectiveDebt) * 100) / 100
      : 99.9;

  return {
    maxBorrowAse,
    liquidationThresholdAse,
    healthFactor,
  };
}

export function formatAseAmount(value: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
