import { describe, expect, it } from 'vitest';
import {
  optimizeSplitWeights,
  postTradeMarketRates,
  splitAmountByWeights,
  splitTotals,
  WAD,
  SplitMarketInput,
} from '../src/lib/splitPlanner';

const markets: SplitMarketInput[] = [
  { id: 'ASE', symbol: 'ASE', decimals: 18, priceAse: WAD, walletBalance: 2_000n * WAD, availableLiquidity: 5_000n * WAD, remainingSupplyCap: 10_000n * WAD, remainingBorrowCap: 4_000n * WAD, supplyApr: 5n * WAD / 100n, borrowApr: 10n * WAD / 100n, supplyEnabled: true, borrowEnabled: true, oracleValid: true },
  { id: 'AURA', symbol: 'AURA', decimals: 18, priceAse: 2n * WAD, walletBalance: 1_000n * WAD, availableLiquidity: 500n * WAD, remainingSupplyCap: 1_000n * WAD, remainingBorrowCap: 300n * WAD, supplyApr: 8n * WAD / 100n, borrowApr: 12n * WAD / 100n, supplyEnabled: true, borrowEnabled: true, oracleValid: true },
];

describe('split allocation planner', () => {
  it('splits ASE-equivalent value by weights and uses each market price', () => {
    const rows = splitAmountByWeights(1_000n * WAD, markets, { ASE: 5000, AURA: 5000 }, 'supply');
    expect(rows[0].amount).toBe(500n * WAD);
    expect(rows[1].amount).toBe(250n * WAD);
    expect(splitTotals(rows, 'supply').weightBps).toBe(10_000);
  });
  it('computes weighted supply APR and annual interest', () => {
    const rows = splitAmountByWeights(1_000n * WAD, markets, { ASE: 5000, AURA: 5000 }, 'supply');
    const totals = splitTotals(rows, 'supply');
    expect(totals.annual).toBe(65n * WAD);
    expect(totals.weightedApr).toBe(65n * WAD / 1000n);
  });
  it('rejects an allocation that exceeds wallet balance, market cap or oracle availability', () => {
    const bad = [{ ...markets[1], walletBalance: 10n * WAD }];
    const rows = splitAmountByWeights(100n * WAD, bad, { AURA: 10_000 }, 'supply');
    expect(rows[0].error).toBe('Insufficient wallet balance');
    const stale = [{ ...markets[1], oracleValid: false }];
    expect(splitAmountByWeights(100n * WAD, stale, { AURA: 10_000 }, 'borrow')[0].error).toBe('Oracle price unavailable or stale');
  });
  it('rejects a split debt above aggregate collateral capacity', () => {
    const rows = splitAmountByWeights(1_000n * WAD, markets, { ASE: 5000, AURA: 5000 }, 'borrow');
    expect(splitTotals(rows, 'borrow', 900n * WAD).borrowOverLimit).toBe(true);
  });
  it('requires exactly 100 percent allocation', () => {
    const rows = splitAmountByWeights(100n * WAD, markets, { ASE: 4000, AURA: 4000 }, 'supply');
    expect(splitTotals(rows, 'supply').valid).toBe(false);
  });

  it('optimizes borrow weights by post-trade APR and avoids crossing the 80% kink', () => {
    const deepPool: SplitMarketInput = {
      id: 'ASE',
      symbol: 'ASE',
      decimals: 18,
      priceAse: WAD,
      walletBalance: 10_000n * WAD,
      availableLiquidity: 10_000n * WAD,
      totalBorrows: 0n,
      remainingSupplyCap: 50_000n * WAD,
      remainingBorrowCap: 50_000n * WAD,
      supplyApr: 0n,
      borrowApr: (2n * WAD) / 100n,
      supplyEnabled: true,
      borrowEnabled: true,
      oracleValid: true,
    };
    const nearKinkPool: SplitMarketInput = {
      id: 'ORB',
      symbol: 'ORB',
      decimals: 18,
      priceAse: WAD,
      walletBalance: 1_000n * WAD,
      availableLiquidity: 250n * WAD,
      totalBorrows: 750n * WAD, // already at 75% util
      remainingSupplyCap: 5_000n * WAD,
      remainingBorrowCap: 5_000n * WAD,
      supplyApr: 0n,
      borrowApr: (95n * WAD) / 1000n,
      supplyEnabled: true,
      borrowEnabled: true,
      oracleValid: true,
    };
    const weights = optimizeSplitWeights(200n * WAD, [deepPool, nearKinkPool], 'borrow');
    expect(weights.ASE).toBeGreaterThan(weights.ORB);
    expect(weights.ASE + weights.ORB).toBe(10_000);
    expect(postTradeMarketRates(nearKinkPool, 100n * WAD, 'borrow').crossesKink).toBe(true);
  });
});
