export type Timeframe = '7D' | '30D' | '90D';

export interface MarketParams {
  collateralFactor: number;
  liquidationThreshold: number;
  liquidationPenalty: number;
  reserveFactor: number;
  kink: number;
  chainId: number;
  slotSeconds: number;
}

export const MARKET_PARAMS: MarketParams = {
  collateralFactor: 0.75,
  liquidationThreshold: 0.8,
  liquidationPenalty: 0.05,
  reserveFactor: 0.1,
  kink: 0.8,
  chainId: 1423,
  slotSeconds: 2,
};

export interface UserPositionState {
  walletBalance: number;
  supplied: number;
  collateral: number;
  borrowed: number;
  poolOtherSupplied: number;
  poolOtherBorrowed: number;
}

export const INITIAL_POSITION: UserPositionState = {
  walletBalance: 8420.55,
  supplied: 12480,
  collateral: 9600,
  borrowed: 3200,
  // Calibrated so initial pool utilisation = 62% and available = 8,240 ASE
  poolOtherSupplied: 9204.21,
  poolOtherBorrowed: 10244.21,
};

export function computeRates(utilPct: number): { supplyApy: number; borrowApr: number } {
  const u = Math.max(0.01, Math.min(0.99, utilPct / 100));
  const borrowApr =
    u <= MARKET_PARAMS.kink
      ? 2.0 + (u / MARKET_PARAMS.kink) * 7.87
      : 9.87 + ((u - MARKET_PARAMS.kink) / (1 - MARKET_PARAMS.kink)) * 28.5;
  const supplyApy = borrowApr * u * (1 - MARKET_PARAMS.reserveFactor);
  return {
    supplyApy: Number(supplyApy.toFixed(2)),
    borrowApr: Number(borrowApr.toFixed(2)),
  };
}

export function computePoolMetrics(pos: UserPositionState) {
  const totalSupplied = pos.supplied + pos.poolOtherSupplied;
  const totalBorrowed = pos.borrowed + pos.poolOtherBorrowed;
  const available = Math.max(0, totalSupplied - totalBorrowed);
  const utilisation = totalSupplied > 0 ? Math.min(99, Math.max(5, Math.round((totalBorrowed / totalSupplied) * 100))) : 62;
  const { supplyApy, borrowApr } = computeRates(utilisation);
  const borrowLimit = pos.collateral * MARKET_PARAMS.collateralFactor;
  const freeToBorrow = Math.max(0, borrowLimit - pos.borrowed);
  const borrowUsedPct = borrowLimit > 0 ? Math.min(100, Math.round((pos.borrowed / borrowLimit) * 100)) : 0;
  const healthFactor =
    pos.borrowed > 0
      ? Number(((pos.collateral * MARKET_PARAMS.liquidationThreshold) / pos.borrowed).toFixed(2))
      : 9.99;

  return {
    totalSupplied,
    totalBorrowed,
    available,
    utilisation,
    supplyApy,
    borrowApr,
    borrowLimit,
    freeToBorrow,
    borrowUsedPct,
    healthFactor,
  };
}

export interface ChartPoint {
  day: number;
  label: string;
  supplied: number;
  available: number;
}

export function buildSeries(timeframe: Timeframe, currentSupplied: number, currentAvailable: number): ChartPoint[] {
  const count = timeframe === '7D' ? 7 : timeframe === '30D' ? 30 : 90;
  const points: ChartPoint[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const wave = Math.sin(t * Math.PI * 3.4) * 0.032 + Math.cos(t * Math.PI * 1.7) * 0.018;
    const growth = 0.72 + t * 0.28 + wave * (1 - t * 0.5);
    const supplied = Number((currentSupplied * growth).toFixed(2));
    const availFactor = 0.78 + t * 0.22 + Math.sin(t * Math.PI * 2.5) * 0.025;
    const available = Number((currentAvailable * availFactor).toFixed(2));
    points.push({
      day: i + 1,
      label: `DAY ${i + 1}`,
      supplied,
      available,
    });
  }

  // Anchor the default highlight day on 30D (day 24) and final day cleanly
  if (timeframe === '30D' && points[23]) {
    points[23].available = Math.round(currentAvailable);
  }
  points[count - 1].supplied = Number(currentSupplied.toFixed(2));
  points[count - 1].available = Math.round(currentAvailable);

  return points;
}

export function formatAse(value: number, decimals = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
