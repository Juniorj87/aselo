# ASELO — Protocol Architecture & Financial Model

## 1. Network and contract topology

- Network: Asentum public Testnet, chain ID `1423`.
- Public RPC: SDK default `https://testnet.asentum.com` (exported as `DEFAULT_RPC` by `@asentum/sdk`).
- Contracts are native Asentum JavaScript contracts. The `0x...` strings in this repository are Asentum hex-form addresses, not evidence of Ethereum/EVM deployment. Wallet accounts use `ase1...`.
- Native account balance reads must use the canonical `ase1...` address. Contract storage keys and ARC-20 calls use the normalized hex address where required by the SDK.

The protocol currently uses two contracts:

1. **`contracts/AseloCore.js`**
   - Native ASE lending market.
   - ARC-20 supply/borrow markets for each configured token.
   - ARC-20 collateral accounting.
   - Supply, withdraw, borrow, repay and partial repay.
   - Kink rate model, lazy accrual and share indices.
   - LTV, liquidation threshold, Health Factor and liquidation.
   - Bad-debt waterfall: protocol reserves, then Safety Fund, then supplier-index loss; residual insolvency pauses the affected market.
   - Supply/borrow caps, single admin role and emergency pause.
2. **`contracts/OracleManager.js`**
   - AuraSwap pool registration and TWAP snapshots.
   - Spot/TWAP deviation, staleness, liquidity, zero-price and decimals guards.
   - Oracle pause controls and cached read-only price data.

Rate model, reserves, risk, liquidation and governance controls do not require separate contracts.

## 2. The three distinct user operations

### Supply liquidity

Supply places an asset into that asset's lending market.

- Supply ASE funds the ASE market; borrowers can borrow ASE.
- Supply AURA funds the AURA market; borrowers can borrow AURA.
- Supply NOVA funds the NOVA market; borrowers can borrow NOVA.

Suppliers earn interest only from borrowers of the same asset. AURA suppliers do not earn from ASE borrowers. A market with no borrowing activity has zero supply APR.

### Borrow liquidity

Borrow takes an asset from its own market. It requires both available liquidity in that market and sufficient collateral value.

The account's debts across native ASE and ARC-20 markets are valued in ASE for LTV and Health Factor checks.

### Deposit collateral

Collateral is pledged to secure borrowing. It is not a yield-bearing Supply deposit.

Depositing AURA as collateral increases borrowing capacity but does not earn AURA Supply APR. To earn AURA lending interest, the user must separately Supply AURA to the AURA market. The two balances are tracked independently.

## 3. View-context restriction and E()

The node rejects cross-contract `E()` calls in read-only view context:

`cross-contract calls not available in this context`

Therefore:
- `getMarketState`, `getTokenMarketState`, `getUserPosition` and `getPriceData` read local stored state only.
- Oracle pool consultation occurs in state-changing transactions.
- Core caches the Oracle result when an operation refreshes a feed.
- Borrow and collateral withdrawals re-check the live oracle through `E()` and revert when the price is not valid. Liquidation can use conservative prices during a spot/TWAP deviation.
- The test harness explicitly rejects `E()` in view mode.

This fixes the previous `getMarketState` view failure structurally; it does not suppress the failed check.

## 4. Interest model

All rate values are nominal APR. The UI labels APR as APR; it must not present the contract's nominal APR as a guaranteed APY.

Test defaults:

| Parameter | Value |
|---|---:|
| Base Borrow APR | 2% |
| Optimal Utilization | 80% |
| Slope 1 | 8% |
| Slope 2 | 50% |
| Maximum Borrow APR | 100% |
| Reserve Factor | 10% |

For each market:

`U = totalBorrowed / (availableLiquidity + totalBorrowed)`

For `U <= Optimal`:

`Borrow APR = Base + (U / Optimal) × Slope 1`

For `U > Optimal`:

`Borrow APR = Base + Slope 1 + ((U - Optimal) / (1 - Optimal)) × Slope 2`

`Gross Interest = Borrowed × Borrow APR × elapsedTime / year`

`Reserve Portion = Gross Interest × Reserve Factor`

`Protocol Reserve = Reserve Portion × 50%`

`Safety Fund = Reserve Portion × 50%`

`Supplier Interest = Gross Interest − Reserve Portion`

`Supplier Interest = Gross Interest − Reserve Portion`

`Supply APR = Borrow APR × U × (1 − Reserve Factor)`

At 80% utilization:
- Borrow APR = 2% + 8% = 10%.
- Supply APR = 10% × 80% × 90% = 7.2%.

The supplier index receives only `Supplier Interest`; the remaining reserve portion is split equally between protocol reserves and Safety Fund. Crediting suppliers with gross interest and also crediting reserves would double-count claims. The Core subtracts the full reserve portion before increasing the supplier index.

## 5. Lazy accrual and precision

- Interest is projected from `chain.blockTimestamp`.
- `supplyIndex` and `borrowIndex` track market accrual.
- Reads project the current index without writing.
- State-changing operations persist the projection before applying the operation.
- No loop over users and no periodic per-user payout transaction.
- Cron is not required for interest correctness.
- Financial amounts use `BigInt` and decimal strings; fixed-point scale is `1e18`.
- Supply shares round down; debt shares round up; withdrawal shares round up; repayment shares round down.

`APR` is the nominal annualized rate. Realized return depends on utilization over time, compounding/accrual frequency, borrower repayments, available liquidity and losses. It is not fixed or guaranteed.

## 6. Oracle policy

Current Testnet defaults in `src/lib/assets.ts`:

| Parameter | Value |
|---|---:|
| TWAP minimum window | 5 minutes |
| Maximum cached staleness | 2 hours |
| Maximum spot/TWAP deviation | 5% |
| Minimum ASE reserve | 10,000 ASE |
| Minimum token-side reserve | 10% of token-side reserve at market registration |
| Initial collateral/supply/borrow cap | 10% of token-side reserve at market registration |

At deployment, the Core reads each AuraSwap pool's live reserves. The collateral cap and that token market's supply/borrow caps are set to 10% of the token-side reserve; OracleManager also rejects the feed if the token-side reserve later falls below 10% of its registration reserve. The ASE-side reserve must remain at least 10,000 ASE. Token `symbol()` and `decimals()` are checked against the configured registry before market registration. Pool ID and token-side ordering still require an independent live `getPool` verification.

At registration, the initial spot is **not** treated as a trusted TWAP. The feed starts in `warming_up` and remains invalid until a full TWAP window has elapsed and a valid update is observed.

Consequences:
- Supply can proceed while a feed warms up.
- Borrow and collateral-risk operations remain blocked until the feed is valid.
- The first valid price requires a full 5-minute TWAP window.
- A price that is stale, too far from spot, has insufficient pool liquidity, has invalid decimals or is zero must fail closed.

The app and deploy scripts treat `warming_up` as an expected initial state, not as a failed contract deployment.

For liquidation during `deviation_exceeded`, Core uses the lower of spot/TWAP for collateral and the higher of spot/TWAP for debt. Borrow and collateral withdrawal remain blocked. If the feed fails because of missing data, zero price or insufficient pool liquidity, liquidation remains blocked; a secondary feed and documented incident process are required before production.

## 7. Liquidation and liquidity accounting

- Health Factor is liquidation power divided by total debt value.
- A position is liquidatable below `1.0`.
- A liquidation repays only as much debt as is needed to lift Health Factor back to the target of `1.10`, capped at the full debt. Repayment `R` solves `(liquidationPower − R × k) / (debt − R) = 1.10`, where `k = liquidationThreshold × (1 + liquidationBonus)`.
- Near-threshold positions are therefore partially closed and keep most of their collateral; deeply underwater positions can be closed down to the last unit of debt.
- The liquidator repays debt and receives collateral plus the configured bonus.
- Repaid ASE and ARC-20 debt assets must be credited back to the corresponding market's available liquidity. Regression tests assert this for both native and token debt liquidations.
- Bad debt is recorded cumulatively per market. The loss waterfall consumes accrued protocol reserves, then Safety Fund, then applies a pro-rata supplier-index haircut.
- `socializedLoss` reports cumulative supplier losses; `insolvent` reports residual loss beyond reserves and all supplier claims. If residual insolvency remains, new supply and borrowing are paused for that market; withdrawals and repayments remain available subject to liquidity.
- The previous bookkeeping-only `coverBadDebt` / `coverTokenBadDebt` methods have been removed. They changed counters without transferring assets and must not be treated as actual loss coverage.
- Reserve accounting is not insurance and does not guarantee full loss coverage.

## 8. Admin

- One role: the admin configures markets and rates, pauses and unpauses, and manages reserves.
- The guardian role and the old inert `0x...0001` fallback have been removed. `init` takes no guardian argument on either contract.
- Deployment needs one wallet: the connected account is the admin, and no second address is entered.
- The current design has no multisig/timelock implementation. Mainnet requires independent governance controls.

## 9. User transaction counts

Five signatures are for initial protocol deployment only:

1. Deploy Core.
2. Deploy Oracle.
3. Initialize Core.
4. Initialize Oracle.
5. Register the markets.

For normal usage:
- Native ASE Supply / Withdraw / Borrow / Repay: one protocol transaction each.
- ARC-20 Supply / collateral deposit / ARC-20 Repay: normally an exact-amount `approve` plus the protocol transaction if allowance is insufficient.
- ARC-20 Withdraw / Borrow: one protocol transaction.
- Free views do not require a signature.

The current ARC-20 flow has no permit implementation. Exact allowance is preferred to unlimited approval. Do not remove allowance checks to reduce clicks. `wallet.sendBatch()` only batches already-signed submissions and is not atomic; the installed wallet-connect adapter does not expose it.

## 10. Verification status

`npm test` runs a project-local JavaScript harness (`tests/harness/asentumVm.ts`) that models the contract globals and transaction rollback. It is useful for deterministic unit/invariant tests, but it is **not** the official Asentum VM and does not prove behavior on the live network.

The project has not completed a signed end-to-end Testnet run in this review environment. Mainnet is not approved.

See:
- `docs/USER_GUIDE_AND_FINANCIAL_MODEL.md`
- `docs/AUDIT_AND_ORACLE_REPORT.md`
- `docs/DEPLOYMENT.md`


## ASELO risk controls — implementation scope

- Each ARC-20 lending market stores its own kink-rate configuration. Admin updates use `setTokenRateParams`; the native ASE market retains `setRateParams`.
- The reserve factor is split equally between `tRes` (protocol reserves) and `tSafety` (segregated Safety Fund accounting). Both are accrued from actual borrower interest; the Safety Fund is not an external insurance policy.
- Bad-debt waterfall: protocol reserves → Safety Fund → pro-rata supplier index reduction → residual insolvency pause.
- New borrowing is rejected if post-borrow utilization would exceed 90%, even if the configured Borrow Cap is higher.
- Existing collateral parameters in `src/lib/assets.ts` are conservative configuration inputs (AURA 50% LTV / 65% liquidation threshold / 5% bonus; other listed assets currently lower).
- Important architecture boundary: liquidity/debt accounting and interest rates are asset-market-specific, but the current account health calculation aggregates enabled collateral and debt values in ASE. Therefore this is **not full collateral isolation**. Cross-collateral use remains enabled and must be explicitly disclosed. Do not market it as fully isolated risk pools until per-market collateral allowlists and independent account health are implemented.
- The 90% utilization ceiling is a fixed contract-level circuit breaker. It does not automatically lower LTV in response to volatility. Oracle staleness/deviation checks reject risk-increasing actions; dynamic LTV governance automation remains future work.
