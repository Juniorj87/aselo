# Aselo

**Asset-denominated lending markets for digital capital on Asentum.**

Aselo is a non-custodial lending protocol. Every supported asset has its own market. Suppliers provide that asset, borrowers take it, and the interest rate is set by how much of the market is in use. A supplied balance is also the collateral: one deposit gives both the lending rate and the borrow limit.

| | |
|---|---|
| Network | Asentum public Testnet, chain ID `1423` |
| Contracts | Native Asentum JavaScript contracts (not EVM bytecode) |
| Markets | Native `ASE` + five `ARC-20` assets (AURA, NOVA, PULSE, ZEPH, ORB) |
| Status | Testnet. No audits for production. Mainnet not approved. |

---

## 1. What the protocol does

Aselo has two operations:

| Operation | Effect | Earns interest |
|---|---|---|
| **Supply** | Places an asset into that asset's market, available to borrowers. The supplied balance is the collateral | Yes, from borrowers of the same asset |
| **Borrow** | Takes an asset out of that asset's market against the supplied balance | No, the borrower pays it |

Two rules follow from this design:

1. **Markets are asset-denominated.** Supplying `AURA` funds the `AURA` market only. AURA suppliers do not earn from ASE borrowers. A market without borrowing activity has a supply APR of zero, whatever the other markets are doing.
2. **Debt and health are aggregated.** Liquidity and debt are tracked per market, but account health values every supplied balance and all debt in ASE. Aselo is therefore **not** a set of isolated risk pools, and it is not presented as one.

Native `ASE` supply backs **token** borrows at 50% LTV, but it never backs an ASE borrow: ASE is the unit every other asset is priced in, so borrowing ASE against ASE supply would be self-collateralised and could never be liquidated. `borrow` therefore values the account without the ASE supply; `borrowToken` includes it.

---

## 2. Topology

```
Account
  |-- supply / withdraw ------> Asset market ---- utilisation U ---> Kink rate model
  |-- borrow / repay --------> Asset market <--- Borrow APR -------- Kink rate model
  |                             |                                     |
  |                             |-- Supply APR --------------------> Supplier index
  |                             |-- debt value at ASE price -------> Health factor
  |-- supplied shares --------> Liquidation power -------------------> Health factor
                                OracleManager --- TWAP + guards ---> Health factor
                                OracleManager --- price ----------> Asset market
                                Health factor --- HF below 1.0 ---> Partial liquidation
                                Partial liquidation --- repaid debt back to market
                                Partial liquidation --- shortfall ---> Bad-debt waterfall
```

Two contracts carry the whole protocol:

- **`AseloCore`** — markets, supply-backed collateral, indices, rate model, caps, health factor, liquidation, bad-debt waterfall, reserves, pause.
- **`OracleManager`** — Auras pool registration, TWAP snapshots, deviation/staleness/liquidity guards, cached price data.

---

## 3. Interest rate model

The rate is a function of utilisation only. All published values are **nominal APR**; the interface must not present the contract APR as a guaranteed APY.

Utilisation of a market:

$$
U=\frac{\text{totalBorrowed}}{\text{availableLiquidity}+\text{totalBorrowed}}
$$

Two slopes with a kink at the optimal utilisation $U^{*}=80\%$:

For $U \le U^{*}$ (below the kink):

$$
\text{Borrow APR}(U) = \text{Base} + \frac{U}{U^{*}} \cdot S_1
$$

For $U > U^{*}$ (above the kink):

$$
\text{Borrow APR}(U) = \text{Base} + S_1 + \frac{U - U^{*}}{1 - U^{*}} \cdot S_2
$$

| Parameter | Symbol | Value |
|---|---|---:|
| Base borrow APR | Base | 2.00% |
| Optimal utilisation | $U^{*}$ | 80% |
| Slope 1 | $S_1$ | 8.00% |
| Slope 2 | $S_2$ | 50.00% |
| Maximum borrow APR | — | 100% |
| Reserve factor | $r$ | 10% |
| Borrow-utilisation circuit breaker | — | 90% |

Supplier rate:

$$
\text{Supply APR}= \text{Borrow APR}\cdot U\cdot (1-r)
$$

Worked examples with the test parameters:

| $U$ | Borrow APR | Supply APR |
|---:|---:|---:|
| 40% | 2% + 8%·0.50 = **6.00%** | 6.00% · 0.40 · 0.90 = **2.16%** |
| 80% | 2% + 8%·1.00 = **10.00%** | 10.00% · 0.80 · 0.90 = **7.20%** |
| 90% | 2% + 8% + 50%·0.50 = **35.00%** | 35.00% · 0.90 · 0.90 = **28.35%** |
| 100% | 2% + 8% + 50%·1.00 = **60.00%** | 60.00% · 1.00 · 0.90 = **54.00%** |

The curve is the whole risk design: below the kink the rate rises gently and borrowing stays cheap; above the kink it rises steeply, which pays suppliers for the added liquidity risk and pushes borrowers to repay. A hard ceiling at 90% utilisation stops new borrowing before a market can be drained.

Interest is split before it reaches suppliers:

$$
\text{Gross} = \text{Borrowed} \cdot \text{Borrow APR} \cdot \frac{\Delta t}{\text{year}}
$$

$$
\text{ReservePortion} = \text{Gross} \cdot r
$$

$$
\text{SupplierInterest} = \text{Gross} - \text{ReservePortion}
$$

The reserve portion is divided equally between protocol reserves and a segregated Safety Fund. Suppliers are credited only with `SupplierInterest`; crediting gross interest and the reserve at the same time would double-count the same claim.

---

## 4. Accrual and precision

Interest is computed from `chain.blockTimestamp` and stored in two indices, `supplyIndex` and `borrowIndex`. There is no per-user loop and no scheduled payout transaction: a balance grows because the index grows.

- Read calls project the current index without writing state.
- State-changing calls persist the projection first, then apply the operation.
- The protocol does not need a scheduler or cron job to be correct.
- Amounts are `BigInt` decimal strings on a fixed-point scale of $10^{18}$.
- Rounding always favours the protocol: supply shares down, debt shares up, withdrawal shares up, repayment shares down.

---

## 5. Collateral, LTV and health factor

There is no separate collateral ledger. For each market $i$, the collateral amount $c_i$ is the account's supplied balance, so the same tokens earn the supply APR and carry the risk:

$$
c_i=\text{shares}_i\cdot\text{supplyIndex}_i
$$

Liquidation power of an account is the sum of those values, each weighted by its liquidation threshold $\lambda_i$:

$$
\text{LiqPower}=\sum_i c_i\cdot p_i\cdot \lambda_i
\qquad
\text{Debt}=\sum_j d_j\cdot p_j
\qquad
\text{HF}=\frac{\text{LiqPower}}{\text{Debt}}
$$

Borrowing is allowed while $\text{HF} \ge 1$ and the requested amount does not exceed the LTV-weighted capacity:

$$
\text{MaxBorrow}=\sum_i c_i\cdot p_i\cdot \text{LTV}_i
$$

| Asset | LTV | Liquidation threshold $\lambda$ | Liquidation bonus | Max drop before liquidation | Max drop before bad debt |
|---|---:|---:|---:|---:|---:|
| ASE (native supply, token borrows only) | 50% | 65% | 5% | 23% | 47% |
| AURA | 50% | 65% | 5% | 23% | 47% |
| NOVA | 40% | 55% | 5% | 27% | 58% |
| PULSE | 40% | 55% | 5% | 27% | 58% |
| ZEPH | 40% | 55% | 5% | 27% | 58% |
| ORB | 40% | 55% | 5% | 27% | 58% |

The drop columns are computed from the parameters, not measured: a position at maximum LTV survives a price fall of $1-\text{LTV}/\lambda$ before it becomes liquidatable, and $1-\text{LTV}/(\lambda(1+\text{bonus}))$ before the collateral no longer covers the debt.

---

## 6. Liquidation

A position is liquidatable when $\text{HF} < 1.0$. Aselo does not use a blanket 50% or 100% close factor. It repays only the debt needed to lift the health factor back to the target $\tau = 1.10$, capped at the full debt.

With $k=\lambda\,(1+\text{bonus})$, the repayment $R$ solves:

$$
\frac{\text{LiqPower}-R\cdot k}{\text{Debt}-R}=\tau
\qquad\Longrightarrow\qquad
R=\frac{\text{LiqPower}-\tau\cdot \text{Debt}}{k-\tau}
$$

Consequences:

- A position just below the threshold is only partly closed and keeps most of its collateral.
- A deeply underwater position can be closed down to the last unit of debt.
- The liquidator repays the debt and receives collateral worth $R\cdot k$, i.e. the repaid value plus the bonus.
- Repaid principal returns to that market's available liquidity, so suppliers can withdraw again. Regression tests assert this for native and token debt separately.

---

## 7. Prices and oracle guards

Prices come from Auras AMM pools quoted against native ASE. A spot price alone is not accepted as a price feed.

| Guard | Testnet value |
|---|---:|
| Minimum TWAP window | 5 minutes |
| Maximum cached staleness | 2 hours |
| Maximum spot/TWAP deviation | 5% |
| Minimum ASE-side reserve | 10,000 ASE |
| Minimum token-side reserve | 10% of the reserve at registration |
| Initial supply / borrow cap | 10% of the token-side reserve at registration |

Rules that follow:

- A new feed starts in `warming_up` and is **not** valid until one full TWAP window has passed. Supply works during warm-up; borrowing and collateral-risk actions stay blocked.
- Every feed failure fails closed: stale, zero, wrong decimals, thin pool, or deviation too large.
- During `deviation_exceeded`, liquidation values collateral at the **lower** of spot and TWAP and debt at the **higher** of the two. Borrow and supply withdrawal stay blocked.
- Transactions do not update the oracle: borrow, withdraw with debt and liquidation read the cached snapshot and fail while it is stale. Anyone may call `refreshPrice(asset)` (permissionless); the app has a Refresh button per asset, and the keeper script plus the Vercel endpoint `/api/keeper` refresh feeds automatically.
- Asentum has no on-chain scheduler. A contract cannot wake itself, so freshness comes from explicit price refreshes; view calls read cached state only and never call across contracts in view context. Vercel Hobby cron runs once per day, so use an external scheduler (for example every 30 minutes) to call `/api/keeper` inside the 2-hour window.

---

## 8. Bad-debt waterfall

If a liquidation cannot cover the debt, the loss is absorbed in a fixed order:

1. Accrued **protocol reserves**.
2. The **Safety Fund**.
3. A pro-rata **supplier-index haircut**.
4. Residual insolvency — new supply and borrowing for that market pause; withdrawals and repayments stay available subject to liquidity.

`socializedLoss` reports cumulative supplier losses, `insolvent` reports the residual. Reserves are accounting, not insurance, and do not guarantee full coverage.

---

## 9. Contracts and repository layout

| Path | Contents |
|---|---|
| `contracts/AseloCore.js` | Markets, collateral, indices, kink rate model, caps, health factor, liquidation, reserves, pause |
| `contracts/OracleManager.js` | Pool registration, TWAP snapshots, deviation/staleness/liquidity guards |
| `contracts/AseloGuard.js` | Soft-Landing Guard: wraps `AseloCore.liquidate`, 0.2% keeper fee, rebates the rest of the bonus to the borrower |
| `src/lib/splitPlanner.ts` | Post-trade rate-impact solver (`calcR`) for Split Supply / Split Borrow |
| `src/lib/riskDepth.ts` | AuraSwap constant-product slippage model for the Effective (exit) Health Factor |
| `src/lib/aselo-market.ts` | Rate model, projections, health math shared by interface and tests |
| `src/lib/assets.ts` | Market registry: addresses, pool ids, decimals, LTV / threshold / bonus |
| `src/components/landing/` | Market page: live rate, capital flow, simulator, security notes |
| `src/components/app/` | Supply, borrow, collateral, risk and liquidation workspace |
| `docs/PROTOCOL_ARCHITECTURE.md` | Full architecture and financial model |
| `docs/SAFETY_MODEL.md` | Risk controls and failure behaviour |
| `docs/AUDIT_AND_ORACLE_REPORT.md` | Code audit and Asentum integration review |

---

## 10. Live Testnet deployment

Deployed 2026-12-14 on Asentum public Testnet, chain ID `1423` (supply-as-collateral model).

| Contract | Address |
|---|---|
| Core pool | `ase1jdyykr7hpkzqd835e3fnrsdwqq7p8kmpf0fgnc` |
| OracleManager | `ase1zkg00xhpkp99z7j3x4gext5yu5vjfgrh3xyqfa` |
| AseloGuard | `ase1s87hajfqnkheh4rs7lzp4knj4j66naa40e6sdg` (`defaultFeeBps = 20`) |
| Auras AMM | `ase1v0myp2de3dhj3crvkhxqlnjaw2mvp64a9efkpl` |

Hex form of the core pool, used for contract calls and storage keys: `0x93484b0fd70d84069e34cc5331c1ae003c13db61` (admin `ase1jkmwzs4udxr429ka9yu664q9c0a88tplv3lu6p` is `0x95b6e142bc69875516dd2939ad5405c3fa73ac3f`). The previous deployment (2026-12-13, old model) was pool `ase17h5k88glvz20wkx7v0pf4ev87cuquj9gc90fle` / oracle `ase1q97l2t53e75mttu3w7xuvj0x4am622e4fn7h8t`. Asentum addresses are native `ase1...` accounts; the `0x...` strings are normalised Asentum addresses, not Ethereum deployments.

---

## 11. Limitations

Stated plainly, because a lending protocol that hides its assumptions is a trap.

- **Not audited for production.** Parameters are conservative Testnet defaults.
- **Mainnet not approved.** Governance is a single admin role; there is no multisig or timelock.
- **Cross-collateral is enabled.** Debt and collateral are valued account-wide in ASE, so markets are not isolated.
- **One price source.** A single AMM family per asset. There is no secondary feed and no documented incident process for a sustained feed failure.
- **No on-chain scheduler.** Oracle freshness depends on transactions and explicit refreshes.
- **Test harness, not the network.** Protocol tests run against a project-local VM model. They do not prove behaviour on the live chain.
- **APR is not APY.** Realised return depends on utilisation over time, repayments, available liquidity and losses.

---

## 12. Features added 2026-12-19

Three additions on top of the supply-as-collateral model. Full descriptions are on the Docs page (`#/docs`).

### Post-trade rate-impact optimizer (Split)

- **What:** the Split planner now solves weights in 5% steps with the exact `calcR` kink curve *after* your own transaction changes utilisation. Each row shows **pre → post APR**.
- **How to use:** app → **Earn / Borrow** → **Split Supply** or **Split Borrow** → click **Auto-optimize (post-trade APR)** → review rows → execute each row (each row is a separate signed transaction).
- Borrows avoid crossing the 80% kink when another market has cheaper headroom.

### Slippage-adjusted Effective Health Factor

- **What:** values collateral at the live AuraSwap `consult()` reserves (`realizableASE = amount × aseReserve / (assetReserve + amount)`) instead of spot price only.
- **How to use:** connect the wallet. **Earn / Borrow** and **Risk** show **Effective HF (exit-adjusted)** next to the standard Health Factor, with the exit slippage %. Above 5% slippage the app flags thin AMM depth.

### Soft-Landing Guard (`AseloGuard`)

- **What:** peripheral contract that wraps `AseloCore.liquidate`. A keeper calling `protect()` keeps a micro-fee (default 0.2%) instead of the full 5% liquidation bonus and rebates the rest (~4.8%) to the borrower.
- **How to use:** app → **Risk** → **Soft-Landing Guard** panel. It shows the guard address, can deploy and init it if missing, and offers **Heal to HF 1.30** to repay the debt needed before liquidation. Without a guard address, operators use `npm run keeper -- --guard` (needs `ASELO_GUARD` or `VITE_ASELO_GUARD`), or `--liquidate` for the direct path.
- Guard fee and on/off switch are set by the guard admin with `setGuard(enabled, feeBps)` (max 2.5%).

---

## 13. Further reading

- [`docs/PROTOCOL_ARCHITECTURE.md`](docs/PROTOCOL_ARCHITECTURE.md) — contracts, rate model, oracle policy, liquidation accounting
- [`docs/SAFETY_MODEL.md`](docs/SAFETY_MODEL.md) — risk controls and what happens when they fire
- [`docs/USER_GUIDE_AND_FINANCIAL_MODEL.md`](docs/USER_GUIDE_AND_FINANCIAL_MODEL.md) — operations and financial mechanics
- [`docs/AUDIT_AND_ORACLE_REPORT.md`](docs/AUDIT_AND_ORACLE_REPORT.md) — audit findings
- [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) — what is implemented and verified
- [`docs/USER_GUIDE_AND_FINANCIAL_MODEL.md`](docs/USER_GUIDE_AND_FINANCIAL_MODEL.md) — how to use the 2026-12-19 features (section 12)
