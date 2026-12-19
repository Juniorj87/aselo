# ASELO — Product & Financial Mechanics

## Network and addresses

- Network: Asentum public Testnet.
- Chain ID: `1423`.
- Public RPC used by the application: `https://testnet.asentum.com`.
- Wallet account addresses use Asentum's native `ase1...` form.
- Contract/token addresses in the current project configuration are normalized `0x` hex strings for contract storage keys and calls. These are Asentum addresses, not proof of Ethereum/EVM deployment.
- Asentum exposes an Ethereum-compatible **read** RPC surface, but it is not EVM bytecode compatible. Contracts remain native JavaScript contracts and writes require Asentum's native wallet/signature flow.

Native ASE balance reads must use the wallet's canonical `ase1...` address. Do not convert it to `0x...` for `getBalance`. The hex form is retained separately for contract calls and per-user contract storage keys.

## The three different operations

These must never be described as interchangeable:

### 1. Supply (lending liquidity)

Supply places an asset into that asset's lending market. The asset is available for other users to borrow.

- Supply ASE → funds the native ASE lending market. Borrowers can borrow ASE.
- Supply AURA → funds the AURA lending market. Borrowers can borrow AURA.
- Supply NOVA → funds the NOVA lending market, and so on.

A supplier earns interest only from borrowing activity in the **same asset market**. AURA suppliers do not earn from ASE borrowers. If nobody borrows AURA, the AURA market's supply APR is zero even if the ASE market has a positive APR.

The contract tracks supplier shares and a market supply index. Interest accrues in accounting; users do not receive a separate periodic payout transaction. The displayed balance grows as the index grows.

### 2. Borrow (take liquidity)

Borrow withdraws an asset from that same asset's lending market.

- Borrow ASE requires available ASE liquidity supplied by ASE suppliers.
- Borrow AURA requires available AURA liquidity supplied by AURA suppliers.

Borrowing also requires sufficient collateral value. The protocol values all supported collateral in ASE and converts token-denominated debts into ASE value before checking the account's total LTV and Health Factor.

A market with no supplied liquidity cannot lend, regardless of the collateral value.

### 3. Deposit collateral (secure a loan)

Collateral is pledged to support borrowing. It is not the same as supplying liquidity.

- Deposit AURA as collateral → increases borrowing capacity.
- This collateral deposit does **not** earn the AURA Supply APR.
- To earn AURA lending interest, use the AURA Supply market separately.
- The same asset can be used as collateral and separately supplied as liquidity, but those balances are accounted for independently.

The UI now labels the collateral panel as collateral rather than yield-bearing supply.

## Interest model

Rates are nominal APR, not guaranteed APY. The frontend labels the contract's `supplyApr` as APR and does not relabel it as APY.

For each market:

`U = totalBorrowed / (availableLiquidity + totalBorrowed)`

Current test defaults:

| Parameter | Value |
|---|---:|
| Base Borrow APR | 2% |
| Optimal Utilization | 80% |
| Slope 1 | 8% |
| Slope 2 | 50% |
| Maximum Borrow APR | 100% |
| Reserve Factor | 10% |

For `U <= 80%`:

`Borrow APR = Base + (U / Optimal Utilization) × Slope 1`

For `U > 80%`:

`Borrow APR = Base + Slope 1 + ((U - Optimal) / (1 - Optimal)) × Slope 2`

`Supply APR = Borrow APR × U × (1 - Reserve Factor)`

Example at 80% utilization:

- Borrow APR = 2% + 8% = 10%.
- Supply APR = 10% × 80% × 90% = 7.2%.

This is a nominal APR illustration. Realized supplier return depends on utilization through time, debt repayment, rounding, and market losses. It is not a fixed yield promise.

The contract uses lazy accrual and supply/borrow indices. Reads project the current index from `chain.blockTimestamp`; state-changing calls persist the projection. There is no per-user payout loop and no cron dependency for correctness.

## Fees and wallet confirmations

The five transactions shown in the initial deployment are **protocol setup**, not a recurring fee to deposit:

1. Deploy Core.
2. Deploy Oracle.
3. Initialize Core.
4. Initialize Oracle.
5. Register the configured markets.

After deployment:

- Native ASE Supply: one signed transaction.
- Native ASE Withdraw: one signed transaction.
- Native ASE Borrow: one signed transaction.
- Native ASE Repay: one signed transaction.
- ARC-20 Supply, collateral deposit, or ARC-20 Repay: usually an `approve` transaction followed by the protocol action if allowance is insufficient.
- ARC-20 Withdraw and Borrow: one protocol transaction.

The current ARC-20 interface has no permit flow wired into this app. Exact-amount approval is safer than silently granting unlimited allowance, but it can mean an additional signature. An existing sufficient allowance avoids another approval. Do not remove allowance checks to reduce clicks.

## Risk controls

- Supply and Borrow caps limit each market.
- Borrow is limited by both available market liquidity and collateral capacity.
- LTV and liquidation threshold are separate limits.
- Health Factor below 1 makes a position eligible for liquidation.
- Oracle freshness and deviation checks block risk-increasing operations when prices are unsafe.
- The admin can pause and unpause and can change parameters in the current contract.
- Repay remains available during pause.
- Bad debt is recorded cumulatively. First, accrued protocol reserves and then the Safety Fund are consumed. Any remaining loss reduces suppliers' claims in that market pro rata through the supply index. `socializedLoss` reports this haircut. `insolvent` reports any residual loss beyond all reserves and supplier claims; that market pauses new supply and borrowing. Reserves are not deposit insurance and do not guarantee full loss coverage.

## UI behavior and data integrity

- Supply and Borrow are presented on one workspace, in separate panels.
- The APR shown belongs to the selected asset's own market. If that market is missing, the app shows “rate unavailable” rather than borrowing the ASE rate.
- Collateral is a separate panel and explicitly states it does not earn Supply interest.
- Amount parsing/formatting uses each token's configured decimals.
- Health Factor is shown as the current on-chain position metric; the contract remains authoritative and rechecks the full account on every borrow/withdrawal.
- Native ASE balance reads use the canonical wallet `ase1...` address. Contract reads use the hex address as appropriate.
- Temporary RPC failures must not be interpreted as a zero balance or a successful transaction.

## Known limitations — not production ready

This codebase is not independently audited and has not completed a real end-to-end Testnet transaction run in this review environment. Before real users or mainnet:

1. Move the admin role to a controlled owner key, such as a multisig, before real funds touch the protocol.
2. Validate every token's live ARC-20 metadata and decimals on the target network.
3. Validate Oracle pool IDs, asset side, TWAP behavior, reserve thresholds and price units on-chain.
4. Exercise Supply → Borrow → Repay → Withdraw with at least two wallets.
5. Exercise stale/deviant oracle, partial collateral withdrawal, liquidation and bad-debt scenarios.
6. Verify all contract balances against internal accounting.
7. Add monitoring and a keeper/operational plan for Oracle freshness.
8. Obtain an independent smart-contract and economic audit.
9. Do not use mainnet or real-value funds before all gates pass.

## Sources

- Asentum account setup and RPC: https://www.asentum.com/docs/getting-started/account-setup
- Asentum wallet integration and read-only EVM compatibility: https://www.asentum.com/docs/getting-started/wallet-integration
- Asentum RPC endpoints: https://www.asentum.com/docs/guides/run-your-own-rpc
- ARC-20 token guide: https://www.asentum.com/docs/guides/token-tutorial
- Project implementation: `contracts/AseloCore.js`, `contracts/OracleManager.js`, `src/lib/protocol.ts`, `src/lib/useAseloProtocol.ts`.

## 11. Split Supply and Split Borrow planner

The Split planner is an off-chain allocation and estimation tool. It does not create a pooled basket token, cross-market position, or atomic multi-market transaction.

- The user enters a total portfolio/debt value denominated in ASE-equivalent value and assigns weights that must sum to exactly 100%.
- Each allocation is converted into the market token's units using the current oracle price and that token's configured decimals.
- Split Supply estimates annual interest as each allocation's ASE-equivalent value multiplied by that market's current Supply APR.
- Split Borrow estimates annual interest cost using each market's current Borrow APR. The planner applies a 10% headroom to the currently displayed remaining collateral capacity, then checks each market's liquidity and remaining Borrow Cap. The Core contract independently checks aggregate account collateral and Health Factor for every borrow.
- Supply rows also check wallet balance and remaining Supply Cap.
- A token with no valid price, a stale oracle, or an unconfigured market cannot be included in a split allocation.
- Rates and prices are snapshots and can change before execution. The contract is authoritative and may reject a transaction if state changes.
- Every market row is executed and signed separately. There is no cross-market atomicity in the current wallet adapter. If a later row fails, earlier confirmed rows remain on-chain. Users must refresh the account and review each receipt before continuing.
- ARC-20 Supply may require an exact-amount approval transaction followed by the Supply transaction.

The planner is not an auto-rebalancer or investment recommendation. It does not account for token price volatility, correlation, slippage, gas costs, market depth beyond configured liquidity, or the user's tax position. A higher displayed APR is not necessarily a better risk-adjusted allocation.


## 12. Features added 2026-12-19 — how to use

### Post-trade rate-impact optimizer (`SplitSupply` / `SplitBorrow`)

- Open **Earn / Borrow** → **Split Supply** or **Split Borrow**.
- Set the total and click **Auto-optimize (post-trade APR)**. The solver uses `AseloCore.calcR` on the utilisation *after* your amount lands, in 5% steps. Borrowing avoids the 80% kink when another market has cheaper headroom.
- Each row shows **pre → post APR**. Rows are signed one by one; a failure in a later row does not undo earlier rows.

### Slippage-adjusted Effective Health Factor

- Connect the wallet and open **Earn / Borrow** or **Risk**.
- **Effective HF (exit-adjusted)** replaces spot valuation with the AuraSwap constant-product exit: `realizableASE = amount × aseReserve / (assetReserve + amount)`.
- A slippage above 5% is flagged as thin AMM depth. Use it to reduce concentration before liquidation.

### Soft-Landing Guard (`AseloGuard`)

- Open **Risk** → **Soft-Landing Guard** panel.
- If no guard address is configured, the panel deploys and initialises the guard (2 transactions, 0.2% keeper fee). The address is stored locally and in `VITE_ASELO_GUARD`.
- Below the warning Health Factor, click **Heal to HF 1.30** to repay the exact debt that restores the target before liquidation.
- A keeper runs `npm run keeper -- --guard` with `ASELO_GUARD` (or `VITE_ASELO_GUARD`) set. It calls `protect()` instead of `liquidate()`; the keeper keeps the fee and the borrower receives the rebate. Use `--liquidate` for the direct, ungurded path.
- Admin: `setGuard(enabled, feeBps)` switches the guard on/off and sets the fee (max 2.5%, default 0.2%).

Live guard on Testnet: `ase1s87hajfqnkheh4rs7lzp4knj4j66naa40e6sdg`.

## ASELO Safety Fund and dynamic borrowing ceiling

The market reserve factor is split 50/50 between protocol reserves and a separately tracked Safety Fund balance. Both balances are funded only by accrued borrower interest. Bad debt consumes protocol reserves first, Safety Fund second, and then reduces supplier claims pro rata through the supply index. Any remaining deficit is recorded as insolvency and pauses new supply/borrowing for that market. The Safety Fund is not a guarantee or insurance promise.

Borrow transactions also enforce a hard 90% post-transaction utilization ceiling. This sits alongside the market Borrow Cap, cash liquidity check and account collateral checks. Each ARC-20 market now has its own rate parameters; changing the native ASE rate does not silently overwrite token-market rate configurations.

Collateral/debt health is currently cross-margined across enabled assets. Asset liquidity pools are separate, but collateral risk is not fully isolated per debt market.
