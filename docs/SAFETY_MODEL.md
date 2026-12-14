# VEYRA — Risk and loss-absorption policy

## 1. Borrow capacity

For each supported collateral asset, the configured LTV limits initial borrowing power. Health Factor uses the liquidation threshold, not LTV:

- `Borrow Capacity = Σ(collateral value × LTV)`
- `Health Factor = Σ(collateral value × liquidation threshold) / total debt value`
- New debt is accepted only when the account remains within LTV and Health Factor is at least 1.0.

Current asset defaults are conservative configuration values, not universal constants: AURA uses 50% LTV, 65% liquidation threshold and 5% liquidation bonus; the other listed collateral assets use lower LTV/threshold values. Governance must reassess these values against real volatility, liquidity and oracle depth.

## 2. Utilization circuit breaker

`U = total borrows / (available liquidity + total borrows)`. A new borrow is rejected if post-transaction utilization would exceed 90%. This is an additional hard contract check alongside the market Borrow Cap and available-cash check. It is not a substitute for monitoring or a dynamic LTV controller.

## 1a. Stress check (enforced by `tests/riskModel.test.ts`)

For a position sitting exactly at its LTV limit:

| Asset | LTV | LT | Bonus | HF at max LTV | Drop to HF 1.0 | Drop to bad debt | Repaid at HF 1.0 | Collateral seized |
|---|---|---|---|---|---|---|---|---|
| AURA | 50% | 65% | 5% | 1.30 | −23.1% | −47.5% | 24.0% of debt | 16.3% |
| NOVA / PULSE / ZEPH / ORB | 40% | 55% | 5% | 1.375 | −27.3% | −58.0% | 19.1% of debt | 11.1% |

Reference: Aave V3 Ethereum Core (Dec 2026) runs WETH at 81% LTV / 84% LT / 5% penalty, i.e. a position at max LTV is liquidatable after a 3.6% drop and turns into bad debt near a 15% drop. VEYRA's listed assets are five low-depth Auras testnet pools without Chainlink-grade feeds, so the margins here are deliberately several times wider. A parameter change that closes that gap fails the test suite.

## 2a. Liquidation sizing

A liquidation is not a blanket 50% or 100% close. The contract repays exactly the debt `R` that restores Health Factor to a target of `1.10`, capped at the outstanding debt:

`R = (targetHF × debt − liquidationPower) / (targetHF − liquidationThreshold × (1 + bonus))`

Because `liquidationThreshold × (1 + bonus)` is capped at `1.05` when an asset is configured, the denominator is always positive and `R` is well defined. A position just below `1.0` loses only a fraction of its collateral; a deeply underwater position can be closed completely so the protocol is not left carrying unbacked debt. Partial liquidation is the intended outcome: it removes the bad-debt engine while leaving the borrower a position that can be repaired.

## 3. Variable rates

Each asset market stores its own kink parameters. Below the optimal utilization, borrow APR rises linearly from base rate to the kink. Above the kink, slope 2 applies. Supplier APR is `borrow APR × utilization × (1 − reserve factor)`. The current defaults are 2% base, 80% optimal utilization, 8% slope 1, 50% slope 2, 100% maximum borrow APR and 10% reserve factor. Admin can update native ASE parameters through `setRateParams` and each ARC-20 market through `setTokenRateParams`.

## 4. Reserve and Safety Fund waterfall

Accrued borrower interest is split into supplier interest and the configured reserve factor. The reserve portion is accounted 50/50 between `tRes` (protocol reserves) and `tSafety` (Safety Fund). The Safety Fund is a segregated accounting allocation against market assets and loan receivables, not a separate cash vault. It is not third-party insurance, an external guarantee or a promise of full recovery.

When liquidation leaves bad debt, the affected market applies this order:

1. Consume protocol reserves (`tRes`).
2. Consume Safety Fund balance (`tSafety`).
3. Reduce remaining supplier claims pro rata by lowering that market's supply index.
4. Record any remaining deficit as insolvency and pause new supply/borrowing for that market.

The Safety Fund has no ordinary admin withdrawal path. Reserve withdrawals are limited to `tRes` and available cash.

## 5. Market boundaries and collateral scope

Supply liquidity, borrow debt, interest indices, reserve accounting, Safety Fund accounting and bad-debt loss absorption are tracked per asset market. However, the current account health calculation aggregates enabled collateral and debt values across markets. This is cross-margin collateral accounting, not fully isolated collateral silos. A volatile collateral asset can therefore affect an account's ability to support debt in another market. Do not describe the current system as fully isolated risk pools.

## 6. Oracle and emergency behavior

Risk-increasing actions require valid cached/live oracle observations and fail closed on stale or excessive-deviation data. The admin may pause, unpause and change risk parameters in the current contract. Repayment remains available. Oracle refresh/keeper automation, multisig/timelock governance, independent audit and production monitoring remain deployment prerequisites.

## 7. User disclosure

Supply APR is variable and depends on utilization and borrower interest actually accrued. Deposits are not insured. Liquidation can fail to fully recover debt during gaps, thin liquidity, oracle incidents or chain outages. Supplier index losses are possible after reserves and Safety Fund are exhausted. This specification is not an independent audit.
