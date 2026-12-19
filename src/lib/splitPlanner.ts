export const WAD = 10n ** 18n;
const BPS = 10_000n;
const BASE_RATE = (2n * WAD) / 100n;
const OPTIMAL_UTIL = (80n * WAD) / 100n;
const SLOPE1 = (8n * WAD) / 100n;
const SLOPE2 = (50n * WAD) / 100n;
const MAX_BORROW_RATE = WAD;
const RESERVE_FACTOR_BPS = 1_000n;

export interface SplitMarketInput {
  id: string;
  symbol: string;
  decimals: number;
  priceAse: bigint; // token price in ASE, WAD scaled; ASE itself = WAD
  walletBalance: bigint;
  availableLiquidity: bigint;
  totalBorrows?: bigint; // optional for post-trade rate-impact calculation
  remainingSupplyCap: bigint;
  remainingBorrowCap: bigint;
  supplyApr: bigint; // WAD-scaled nominal APR
  borrowApr: bigint; // WAD-scaled nominal APR
  supplyEnabled: boolean;
  borrowEnabled: boolean;
  oracleValid: boolean;
}

/** Exact kinked rate formula matching contracts/AseloCore.js calcR(). */
export function calcKinkRates(availableLiquidity: bigint, totalBorrows: bigint): {
  utilization: bigint;
  borrowApr: bigint;
  supplyApr: bigint;
} {
  const total = availableLiquidity + totalBorrows;
  if (total <= 0n || totalBorrows <= 0n) {
    return { utilization: 0n, borrowApr: BASE_RATE, supplyApr: 0n };
  }
  const utilization = (totalBorrows * WAD) / total;
  let borrowApr: bigint;
  if (utilization <= OPTIMAL_UTIL) {
    borrowApr = BASE_RATE + (utilization * SLOPE1) / OPTIMAL_UTIL;
  } else {
    borrowApr = BASE_RATE + SLOPE1 + ((utilization - OPTIMAL_UTIL) * SLOPE2) / (WAD - OPTIMAL_UTIL);
  }
  if (borrowApr > MAX_BORROW_RATE) borrowApr = MAX_BORROW_RATE;
  const supplyApr = (borrowApr * utilization * (BPS - RESERVE_FACTOR_BPS)) / (WAD * BPS);
  return { utilization, borrowApr, supplyApr };
}

export function postTradeMarketRates(
  market: SplitMarketInput,
  deltaAmount: bigint,
  mode: 'supply' | 'borrow',
): { utilization: bigint; borrowApr: bigint; supplyApr: bigint; crossesKink: boolean } {
  const baseBorrows = market.totalBorrows ?? 0n;
  const nextLiq =
    mode === 'supply'
      ? market.availableLiquidity + deltaAmount
      : market.availableLiquidity > deltaAmount
        ? market.availableLiquidity - deltaAmount
        : 0n;
  const nextBorrows = mode === 'borrow' ? baseBorrows + deltaAmount : baseBorrows;
  const rates = calcKinkRates(nextLiq, nextBorrows);
  return { ...rates, crossesKink: rates.utilization > OPTIMAL_UTIL };
}

function maxBorrowableForMarket(market: SplitMarketInput): bigint {
  const borrows = market.totalBorrows ?? 0n;
  const total = market.availableLiquidity + borrows;
  let utilHeadroom = market.availableLiquidity;
  if (total > 0n) {
    const maxTotal = (total * 90n) / 100n;
    utilHeadroom = maxTotal > borrows ? maxTotal - borrows : 0n;
  }
  let cap = market.availableLiquidity < utilHeadroom ? market.availableLiquidity : utilHeadroom;
  if (market.remainingBorrowCap < cap) cap = market.remainingBorrowCap;
  return cap;
}

/**
 * Allocates 20 chunks (5% each = 100%) greedily by post-trade APR impact
 * so borrow cost is minimized (avoiding the 80% kink) or supply yield is maximized.
 */
export function optimizeSplitWeights(
  totalValueAse: bigint,
  markets: SplitMarketInput[],
  mode: 'supply' | 'borrow',
): Record<string, number> {
  const weights: Record<string, number> = Object.fromEntries(markets.map((m) => [m.id, 0]));
  const eligible = markets.filter((m) => {
    if (!m.oracleValid || m.priceAse <= 0n) return false;
    if (mode === 'supply') {
      return m.supplyEnabled && m.walletBalance > 0n && m.remainingSupplyCap > 0n;
    }
    return m.borrowEnabled && maxBorrowableForMarket(m) > 0n;
  });

  if (eligible.length === 0 || totalValueAse <= 0n) return weights;

  const STEP_BPS = 500;
  const STEPS = 20;

  for (let step = 0; step < STEPS; step++) {
    let bestId: string | null = null;
    let bestScore: bigint | null = null;

    for (const m of eligible) {
      const nextBps = (weights[m.id] ?? 0) + STEP_BPS;
      const nextValueAse = (totalValueAse * BigInt(nextBps)) / 10_000n;
      const nextAmt = (nextValueAse * (10n ** BigInt(m.decimals))) / m.priceAse;
      if (nextAmt <= 0n) continue;

      if (mode === 'supply') {
        if (nextAmt > m.walletBalance || nextAmt > m.remainingSupplyCap) continue;
        const post = postTradeMarketRates(m, nextAmt, 'supply');
        if (bestScore === null || post.supplyApr > bestScore) {
          bestScore = post.supplyApr;
          bestId = m.id;
        }
      } else {
        if (nextAmt > maxBorrowableForMarket(m)) continue;
        const post = postTradeMarketRates(m, nextAmt, 'borrow');
        if (bestScore === null || post.borrowApr < bestScore) {
          bestScore = post.borrowApr;
          bestId = m.id;
        }
      }
    }

    if (bestId === null) break;
    weights[bestId] = (weights[bestId] ?? 0) + STEP_BPS;
  }

  return weights;
}

export interface SplitAllocation {
  market: SplitMarketInput;
  weightBps: number;
  amount: bigint;
  valueAse: bigint;
  annualSupplyInterestAse: bigint;
  annualBorrowCostAse: bigint;
  error: string | null;
}

export function splitAmountByWeights(totalValueAse: bigint, markets: SplitMarketInput[], weightsBps: Record<string, number>, mode: 'supply' | 'borrow'): SplitAllocation[] {
  return markets.map((market) => {
    const weightBps = Math.max(0, Math.min(10_000, Math.round(weightsBps[market.id] ?? 0)));
    const valueAse = (totalValueAse * BigInt(weightBps)) / 10_000n;
    const amount = market.priceAse > 0n ? (valueAse * (10n ** BigInt(market.decimals))) / market.priceAse : 0n;
    const annualSupplyInterestAse = (valueAse * market.supplyApr) / WAD;
    const annualBorrowCostAse = (valueAse * market.borrowApr) / WAD;
    let error: string | null = null;
    if (weightBps > 0 && !(mode === 'supply' ? market.supplyEnabled : market.borrowEnabled)) error = 'Market is not enabled';
    else if (weightBps > 0 && !market.oracleValid) error = 'Oracle price unavailable or stale';
    else if (weightBps > 0 && market.priceAse <= 0n) error = 'Invalid token price';
    else if (weightBps > 0 && amount === 0n) error = 'Allocation is below token precision';
    else if (mode === 'supply' && amount > market.walletBalance) error = 'Insufficient wallet balance';
    else if (mode === 'supply' && amount > market.remainingSupplyCap) error = 'Supply cap would be exceeded';
    else if (mode === 'borrow' && amount > market.availableLiquidity) error = 'Insufficient market liquidity';
    else if (mode === 'borrow' && amount > market.remainingBorrowCap) error = 'Borrow cap would be exceeded';
    return { market, weightBps, amount, valueAse, annualSupplyInterestAse, annualBorrowCostAse, error };
  });
}

export function splitTotals(rows: SplitAllocation[], mode: 'supply' | 'borrow', freeBorrowAse = 0n) {
  const weightBps = rows.reduce((sum, row) => sum + row.weightBps, 0);
  const totalValueAse = rows.reduce((sum, row) => sum + row.valueAse, 0n);
  const annual = rows.reduce((sum, row) => sum + (mode === 'supply' ? row.annualSupplyInterestAse : row.annualBorrowCostAse), 0n);
  const invalid = rows.some((row) => row.weightBps > 0 && row.error !== null);
  const borrowOverLimit = mode === 'borrow' && totalValueAse > freeBorrowAse;
  const weightedApr = totalValueAse > 0n ? (annual * WAD) / totalValueAse : 0n;
  return { weightBps, totalValueAse, annual, weightedApr, invalid, borrowOverLimit, valid: totalValueAse > 0n && weightBps === 10_000 && !invalid && !borrowOverLimit };
}
