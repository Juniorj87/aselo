export const WAD = 10n ** 18n;

export interface SplitMarketInput {
  id: string;
  symbol: string;
  decimals: number;
  priceAse: bigint; // token price in ASE, WAD scaled; ASE itself = WAD
  walletBalance: bigint;
  availableLiquidity: bigint;
  remainingSupplyCap: bigint;
  remainingBorrowCap: bigint;
  supplyApr: bigint; // WAD-scaled nominal APR
  borrowApr: bigint; // WAD-scaled nominal APR
  supplyEnabled: boolean;
  borrowEnabled: boolean;
  oracleValid: boolean;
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
