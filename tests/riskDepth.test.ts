import { describe, expect, it } from 'vitest';
import { computeSlippageAdjustedRisk, realizableAseOut, WAD_ONE } from '../src/lib/riskDepth';

describe('slippage-adjusted AMM depth risk', () => {
  it('computes constant-product exit value below spot value', () => {
    const out = realizableAseOut(100n * WAD_ONE, 1_000n * WAD_ONE, 2_000n * WAD_ONE);
    // spot = 200 ASE; AMM out = 100 * 2000 / 1100 = 181.818... ASE
    expect(out).toBe((100n * 2_000n * WAD_ONE) / 1_100n);
  });

  it('reduces effective health factor when collateral is large relative to AuraSwap pool', () => {
    const summary = computeSlippageAdjustedRisk(
      0n,
      6500n,
      [
        {
          symbol: 'ORB',
          supplied: 2_000n * WAD_ONE,
          liqThresholdBps: 5500n,
          ammAssetReserve: 10_000n * WAD_ONE,
          ammAseReserve: 2_000n * WAD_ONE, // spot = 0.2 ASE -> 400 ASE collateral
        },
      ],
      180n * WAD_ONE,
    );
    // Nominal LT power = 400 * 0.55 = 220 ASE -> nominal HF = 1.22
    // Realizable = 2000 * 2000 / 12000 = 333.33 ASE -> effective LT power = 183.33 -> HF ~1.01
    expect(summary.effectiveHealthFactor).not.toBeNull();
    expect(summary.effectiveHealthFactor!).toBeLessThan(1.1);
    expect(summary.maxSlippagePct).toBeCloseTo(16.67, 1);
    expect(summary.constrainedAsset).toBe('ORB');
  });
});
