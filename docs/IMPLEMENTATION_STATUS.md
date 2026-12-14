# VEYRA implementation status

Last verified in this working copy: December 2026 review session.

## Implemented and verified

- Product brand is VEYRA. React entry points, logo, landing copy, contract source, deployment script and environment variable names all use the VEYRA name.
- Each ARC-20 market stores its own kink-rate configuration. `setTokenRateParams` updates one token market without changing native ASE or another token market.
- Borrow transactions enforce a hard 90% post-borrow utilization ceiling on top of the cash-liquidity and Borrow Cap checks.
- Accrued reserve income is split 50/50 between protocol reserves (`tRes`) and Safety Fund accounting (`tSafety`). The supplier index gets gross interest less the entire reserve factor.
- Bad debt consumes protocol reserves, then the Safety Fund, then applies a pro-rata supplier-index haircut. Residual insolvency pauses new supply and borrowing in the affected market.
- App risk dashboard shows Safety Fund accounting; the Docs modal and standalone docs explain the waterfall and its limits.
- Landing copy no longer shows example balances or utilization as live values. Example rates are labelled as examples.
- Legacy LENDOS files (old core contract, old app screen, old hook, old logo, placeholder modal) are unreferenced and moved to `archive/legacy-lendos/`. They are not compiled, not bundled and not deployed.

## Verified checks

| Check | Command | Result |
|---|---|---|
| Unit/protocol tests | `npm test` | 44/44 pass (28 harness + 11 risk-model + 5 split-planner) |
| Production build | `npm run build` | passes (one >500 kB chunk warning) |
| Core source size gate | part of `tests/protocol.test.ts` | compacted core 29,104 chars vs the 30,000 limit (about 900 bytes headroom) |
| Oracle source size | same test | ~7.3 KB compacted, well under the limit |
| Syntax | `node --check contracts/VeyraCore.js`, `node --check contracts/OracleManager.js`, `node --check scripts/deploy-testnet.mjs`, `node --check scripts/keeper.mjs` | pass |

Tests run on the repository harness in `tests/harness/asentumVm.ts`, not on the official Asentum VM and not on the public Testnet.

## Liquidation and automation (added)

- `Risk → Liquidation` panel: reads any borrower's position with `getUserPosition`, shows health factor, debt and
  collateral, and sends `liquidate(borrower, collateralToken, debtToken, amount)` from the connected wallet. The
  contract still decides whether the position is unsafe; the panel only previews it.
- `scripts/keeper.mjs` (`npm run keeper`): refreshes every stale/invalid feed, writes `logs/keeper.log`, holds a PID
  lock. `--once` for a single pass, `--liquidate` to liquidate the addresses listed in `borrowers.txt`.
- Asentum has no cron/automation contract and the SDK has no scheduling API: no contract can call itself. Max
  freshness without a runner comes from user transactions (borrow/deposit/liquidate refresh their feeds) and from the
  Refresh price buttons. The keeper is optional, not part of correctness.

## Open items, in priority order

1. **Signed Asentum Testnet run** — no supply, borrow, repay, withdraw or liquidation transaction has been sent with real wallets on the live deployment. One funded wallet is enough: the deploy panel has no guardian field and the connected account becomes the admin. Fill `.env.local` with `ASENTUM_SECRET_KEY` and `ASENTUM_PUBLIC_KEY`. Owner action: keys and faucet funds.
2. **Full collateral isolation** — liquidity, debt, rate and loss accounting are per market, but account health still aggregates collateral and debt across enabled assets. Per-market collateral allowlists are not implemented. This is blocked by the deployment size cap: only about 900 bytes of headroom remain, so nothing can be added to the core without cutting something else first.
3. **Dynamic risk controls** — automatic LTV reduction on volatility, automated Borrow Cap derating, keeper monitoring and circuit-breaker recovery are not implemented. Same size-cap constraint applies to on-chain parts.
4. **Governance and audit** — admin is a single address; no multisig, timelock, keeper service or independent audit. External work, not code in this repo.

## Safety Fund accounting note

`tSafety` is an accounting allocation against market assets and loan receivables held by Core. It is not a separate cash vault. Accrued interest is not necessarily immediately liquid cash; reserve and Safety Fund balances must not be presented as immediately withdrawable funds. The Safety Fund is not insurance and cannot guarantee supplier recovery.
