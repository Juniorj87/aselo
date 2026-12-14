# VEYRA — Asentum Testnet Deployment & Operations

## Network

- Asentum public Testnet.
- Chain ID: `1423`.
- RPC: `https://testnet.asentum.com`.
- Native wallet accounts use `ase1...`.
- Native contract code is JavaScript, not EVM bytecode.

## Current deployment

Two contracts / five signed transactions:

1. Deploy `VeyraCore`.
2. Deploy `OracleManager`.
3. Initialize Core with admin, oracle and caps.
4. Initialize Oracle with admin, AuraSwap and Core.
5. Register all configured collateral/token markets in one `initializeMarkets` call.

`@asentum/sdk` has `wallet.sendBatch()` for submitting already-signed transactions in one request, but it is not atomic: one transaction can fail while later transactions are still submitted. The installed `@asentum/connect` adapter does not expose batch signing. The browser therefore asks for the five setup signatures separately. The five on-chain transactions are a one-time deployment cost, not a per-user deposit cost.

## Admin

Deployment needs one wallet and has no second role. The connected account is the admin: it can pause, unpause, change parameters and manage reserves. Connect, sign the five setup transactions, done.

The old inert `0x...0001` guardian fallback and the separate guardian role have been removed. `init` takes `(admin, oracle, supplyCap, borrowCap)` on Core and `(admin, auraSwap, core)` on Oracle. There is no `guardian`, `setGuardian` or `VEYRA_GUARDIAN`.

## Oracle warm-up

New collateral feeds start in `warming_up`. The initial spot price is not trusted as a TWAP.

- Minimum TWAP window: 5 minutes.
- Maximum cached staleness: 2 hours.
- Maximum spot/TWAP deviation: 5%.
- Minimum ASE pool reserve: 10,000 ASE.

After the full window has elapsed, the next `updatePrice` call can establish the first valid TWAP. Risk-increasing operations call the Oracle and remain blocked until the price is valid. Supply can be performed before the collateral feed is ready.

This means the deploy panel may report contracts and markets as deployed while the collateral feeds are still warming up. That is expected.

## Deployment from the app

The launcher is owner-only. It appears in Settings only when the build sets `VITE_VEYRA_ALLOW_DEPLOY=1`; a user build leaves it out. Deploy once, then ship `VITE_VEYRA_POOL` and `VITE_VEYRA_ORACLE` so users only connect a wallet and trade.

1. Install/use an Asentum-native wallet.
2. Fund it with testnet ASE from the official faucet/airdrop dashboard.
3. Connect the deployer wallet.
4. Press Deploy / Resume and approve the five setup transactions.
5. Keep the browser open until each receipt is confirmed.
6. Wait for the Oracle warm-up window before attempting Borrow.

The deployment manifest is stored locally in the browser. It records addresses, source fingerprints, deployment and init transaction hashes, init arguments and verification state.

A resume checks code and configuration before continuing. Resetting the local manifest does not delete contracts from the chain.

## Deployment from a script

Copy `.env.example` to `.env.local` and set:

```bash
ASENTUM_SECRET_KEY=...
ASENTUM_PUBLIC_KEY=...
ASENTUM_RPC=https://testnet.asentum.com
```

Then:

```bash
npm run deploy:testnet
```

The script writes `deployments/testnet.json`. Never commit `.env.local` or private keys.

## User operations and transaction count

| Operation | Expected signatures |
|---|---:|
| Supply native ASE | 1 |
| Withdraw native ASE | 1 |
| Borrow native ASE | 1 |
| Repay native ASE | 1 |
| Supply ARC-20 | 1 approval if needed + 1 supply |
| Deposit ARC-20 collateral | 1 approval if needed + 1 deposit |
| Repay ARC-20 | 1 approval if needed + 1 repay |
| Withdraw ARC-20 | 1 |
| Borrow ARC-20 | 1 |

The app uses exact-amount approvals rather than silently requesting unlimited allowance. If the existing allowance is sufficient, the approval transaction is skipped.

## Testnet acceptance checklist

Do not consider deployment complete until these steps have been performed with real wallets and receipts:

1. Read `getMarketState` and `getTokenMarketState` for each market.
2. Confirm all token `symbol()`, `decimals()`, `balanceOf()` and `allowance()` values.
3. Confirm Oracle pool IDs, asset side, TWAP units and minimum reserves.
4. Supply ASE and confirm the market's available liquidity increases.
5. Supply AURA and confirm only the AURA market's liquidity increases.
6. Deposit AURA collateral and confirm it increases collateral/borrowing power, not AURA supply balance.
7. Borrow ASE from the ASE market and confirm debt is valued in ASE.
8. Borrow AURA only when AURA market liquidity exists.
9. Repay each debt type and confirm available liquidity is restored.
10. Withdraw supplied assets and confirm balances and indices.
11. Test interest accrual over elapsed block time and reconcile borrower interest, supplier interest and reserves.
12. Test partial collateral withdrawal while debt remains.
13. Test liquidation with native ASE debt and ARC-20 debt; confirm repayment restores the matching market's available liquidity.
14. Test oracle warm-up, stale feed, spot/TWAP deviation, low liquidity and zero price.
15. Test pause, admin permissions, reserve-first bad-debt absorption, supplier-index haircut and insolvency pause.

## Important remaining blockers

- No signed end-to-end Testnet run has been performed as part of this code review.
- The local test suite uses a custom harness, not the official Asentum VM.
- Oracle hard failures (missing feed, zero price or insufficient pool liquidity) still block liquidation; a secondary source and incident process are required.
- No multisig/timelock, keeper/monitoring or independent audit is included.
- Do not use Mainnet or real-value funds until the above work is complete.
