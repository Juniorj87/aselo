# ASELO — Code Audit & Asentum Integration Review

**Review date:** 2026-12-11  
**Scope:** Uploaded project archive, contracts, frontend, deployment scripts, docs and local tests.  
**Network:** Asentum public Testnet, chain ID 1423.  
**Important:** No wallet was connected and no signed Testnet transaction was performed during this review. Statements about live pool reserves, token metadata or current contract deployment from older notes are historical project notes and were not independently verified here.

## 1. Findings in the uploaded code

### High — native balance reads used a normalized hex address and failed as one combined refresh

The configured RPC host matched the SDK default (`https://testnet.asentum.com`); it was not the source of the mismatch. The app converted the wallet address to `0x...` for contract storage and also reused that value for the native `/balance` read. The SDK accepts both address forms, but the canonical wallet/RPC form is `ase1...`.

**Correction made:**
- Native balance reads now convert the wallet address to canonical `ase1...`.
- Contract storage keys and ARC-20 owner arguments continue to use normalized hex.
- Native balance reads are isolated from contract-state reads. A 502 no longer discards otherwise successful market/position data.
- If the balance read fails, the app shows `Balance unavailable` and disables ASE Supply/Repay actions that require a known wallet balance; it does not silently treat the balance as zero.
- The balance is read even before ASELO contracts are deployed, so the user can confirm testnet ASE for gas.

A 502 may still occur if the public gateway is temporarily unavailable. The SDK retries 5xx responses; the UI now handles a persistent failure safely.

This matches Asentum's SDK and wallet documentation:
- https://www.npmjs.com/package/@asentum/sdk
- https://www.npmjs.com/package/@asentum/connect
- https://www.asentum.com/docs/getting-started/account-setup
### High — the UI mixed up three different operations

Supply liquidity, Borrow liquidity and Deposit collateral were not explained as separate concepts.

**Correction made:**
- Supply and Borrow are now displayed in one `Earn / Borrow` workspace, in separate panels.
- The collateral panel remains separate and explicitly states that collateral deposits do not earn Supply interest.
- The selected asset's own market rate is displayed. The app no longer falls back to the ASE Supply APR when a token market is missing.
- Borrow APR is taken from the selected debt-asset market, not always from ASE.
- Missing token markets display `rate unavailable` and disable the operation.

### High — nominal APR was labelled APY

The contract returns nominal APR, not an APY guarantee.

**Correction made:** frontend labels use APR. The portfolio's estimated carry is computed from the ASE market plus token markets when the relevant oracle prices are valid. If prices are incomplete, the aggregate portfolio estimate is withheld.

### High — token decimals were hard-coded in transaction inputs

**Correction made:** selected ARC-20 asset decimals are now passed to amount parsing/formatting for supply, borrow, repay and collateral operations.

### High — reserve interest was double-counted

The previous Core accrual path credited the supplier index with all accrued borrower interest and also credited the Reserve Factor to protocol reserves. This could create more supplier and reserve claims than the interest earned.

**Correction made:** supplier index accrues only `grossInterest - reserveAdd`; reserves accrue `grossInterest × Reserve Factor`. Added a regression test for the 80% utilization / 10% Borrow APR / 10% Reserve Factor example.

### High — liquidation repayments did not restore market liquidity

The previous native and ARC-20 liquidation paths reduced borrower debt and transferred repayment assets, but did not add those received assets back to the corresponding market's available liquidity.

**Correction made:** native ASE liquidation repayments increase ASE market liquidity; ARC-20 liquidation repayments increase that token market's liquidity. Added regression assertions for both paths.

### High — previous bad-debt coverage was accounting-only

The previous `coverBadDebt` and `coverTokenBadDebt` methods reduced reserve and bad-debt counters without transferring assets or reducing supplier claims. They could falsely imply that a loss had been funded.

**Correction made:** these methods were removed. The liquidation write-off now consumes accrued protocol reserves, then the Safety Fund, and then reduces the supplier index pro rata. Any loss beyond all reserves and supplier claims is exposed as `insolvent` and pauses new supply/borrowing for the affected market.

### High — inert emergency guardian

The previous deployment flow silently defaulted to `0x...0001`, an address with no known signing key. That meant the guardian pause path would not be usable.

**Status update:** the guardian role was removed entirely. `init` takes no guardian argument, there is no `setGuardian`, and the admin is the only privileged key. The deployer is therefore always a real, controllable key; no second wallet is entered.

### Oracle initial-price issue

The previous Oracle registration treated the initial spot price as valid immediately, without observing a complete TWAP window.

**Correction made:** a newly registered feed starts as `warming_up`. It becomes valid only after a full 5-minute TWAP window and a valid update. The deployment verification accepts `warming_up` as an expected initial state; Borrow remains disabled until a valid price exists.

Current Testnet defaults:
- 5-minute TWAP minimum window.
- 2-hour maximum cached staleness.
- 5% maximum spot/TWAP deviation.
- 10,000 ASE minimum pool reserve.

These are conservative test defaults, not independently calibrated production risk parameters.

### Critical — Auras AMM and AURA token addresses were swapped

An earlier correction in this report was backwards: it moved `AURAS_AMM` to `ase14ycvzl7sssdhrs6kxhfk75ejt9n0c4d8pe0k2p` and AURA to `0x63f640a9b98b6f28e06cb5cc0fce5d72b6c0eabd`. A live check of chain 1423 on 13.12.2026 shows the opposite:

- `0x63f640a9b98b6f28e06cb5cc0fce5d72b6c0eabd` (`ase1v0myp2de3dhj3crvkhxqlnjaw2mvp64a9efkpl`) holds the AuraSwap source and answers `getPool`/`consult`. It is the **AMM**.
- `0xa930c17fd0841b71c35635d36f53325966fc55a7` (`ase14ycvz…`) has no code.
- `0xc24044dccea3ba8b362e1c85fa16ddc658022269` answers `symbol() = AURA`, `decimals() = 18`. It is the **AURA token** and is `token0` of pool 1.
- Pools 1–5 pair each token with the native ASE sentinel (`0xeeee…`) on `token1`, and every pool holds more than the 10,000 ASE oracle minimum.

**Correction made (13.12.2026):**
- `AURAS_AMM` = `ase1v0myp2de3dhj3crvkhxqlnjaw2mvp64a9efkpl`.
- AURA collateral = `0xc24044dccea3ba8b362e1c85fa16ddc658022269`.
- The deployment script, `.env.example`, `PROJECT.md` and this report use these verified addresses.
- `symbol()`/`decimals()` are checked only when the token exposes them; a missing method no longer blocks deployment.
- Resume drops a saved contract pair when its `OracleManager.auraSwap` differs from this build and no markets are registered, so a stale pair is replaced instead of blocking every retry.

This is a material configuration error. Any old Oracle contract initialized with the token address cannot be repaired by changing frontend configuration; deploy a new Oracle and Core after reviewing the old addresses. The old Testnet contracts remain on-chain but should not be used.

Source: https://www.asentum.com/ecosystem/auras

### High — pool-derived caps and token metadata were not validated at deployment

The previous deployment accepted configured decimals and a million-token cap without checking live token metadata or current pool depth.

**Correction made:**
- Before market registration, the browser and CLI deployment paths read each token's on-chain `symbol()` and `decimals()` and require an exact match with the registry.
- They read live Auras `consult(poolId)` reserves.
- The initial collateral, Supply and Borrow cap is limited to 10% of the token-side pool reserve.
- OracleManager stores a minimum token-side reserve equal to 10% of the registration reserve and rejects the feed if liquidity falls below it.
- The ASE-side pool reserve must be at least 10,000 ASE.

This is a conservative launch guard, not a substitute for independently verifying each pool's token pair and token-side ordering on Testnet.

## 2. Current product semantics

- Supply ASE → lends ASE to the ASE market.
- Borrow ASE → borrows ASE from the ASE market, if liquidity exists.
- Supply AURA → lends AURA to the AURA market.
- Borrow AURA → borrows AURA from the AURA market, if liquidity exists.
- Deposit AURA collateral → pledges AURA to support borrowing; it does not earn Supply APR.

The same token can be supplied and separately deposited as collateral. The two balances are not interchangeable.

## 3. Current deployment shape

A fresh deployment requires five signed setup transactions:
1. Deploy Core.
2. Deploy Oracle.
3. Initialize Core.
4. Initialize Oracle.
5. Register all configured markets.

These are one-time protocol setup operations, not a fee charged every time a user supplies. ARC-20 actions may need a separate approval transaction because the current app does not implement a permit flow.

The SDK exposes `wallet.sendBatch()` for submitting already-signed transactions together, but this is not atomic. The installed `@asentum/connect` adapter does not expose batch signing. The app therefore uses five separately signed setup transactions; it does not claim that deploy+init can be combined into one signature.

## 4. Test results in this review

- `npm test`: 22/22 passed.
- `npm run build`: passed.
- TypeScript build: passed.
- Vite warning: generated JS chunk is larger than 500 kB.

Tests run against the repository's custom `tests/harness/asentumVm.ts`, not the official Asentum VM and not the public Testnet. They do not substitute for real network integration.

## 5. Remaining production blockers

1. **Oracle hard failure:** if the price feed is unavailable, has zero price or falls below the minimum pool liquidity, liquidation is blocked. A secondary price source and documented emergency process are required.
2. **Live Testnet transaction run:** no signed deploy, Supply, Borrow, Repay, Withdraw or Liquidation was performed in this review.
3. **Live asset verification:** token metadata, decimals, pool IDs, token side, actual reserves and TWAP units must be re-read on the target Testnet before deployment.
4. **Keeper / operations:** no automated oracle monitoring or keeper is configured. Risk operations refresh feeds, but there is no alerting or service-level monitoring.
5. **Governance:** admin is still a single address; multisig and timelock are not implemented.
6. **Independent audit:** no third-party contract/economic audit has been completed.
7. **Bad-debt policy:** reserve coverage is explicit but does not guarantee solvency if losses exceed reserves.

Do not deploy real-value assets or launch Mainnet until these blockers are addressed.


## Additional critical accounting finding — bad-debt absorption

**Finding:** the earlier implementation removed defaulted debt shares and incremented `totalBadDebt`, but it did not reduce supplier claims when reserves were insufficient. This could leave the displayed supplier balances above the assets remaining in the market.

**Correction in the reviewed source:** the liquidation write-off now applies a loss waterfall per affected market:

1. Consume accrued protocol reserves (`tRes`).
2. Consume Safety Fund (`tSafety`).
3. Reduce remaining supplier claims pro rata by lowering the market `sIdx`.
4. Record cumulative `socializedLoss`.
5. If loss exceeds both reserve buckets and all supplier claims, record residual `insolvent` and pause new supply/borrowing for the affected market. Withdrawals and repayments remain callable, subject to available liquidity.

The old `coverBadDebt` and `coverTokenBadDebt` bookkeeping-only methods were removed. They did not transfer assets and must not be represented as a real reserve recapitalization mechanism.

**Required validation:** independently review the loss waterfall, test native and ARC-20 market insolvency, verify total on-chain token balances against `availableLiquidity`, and perform a live Testnet liquidation before any real-value use. This correction is not an independent audit.


## ASELO implementation review notes

- Token markets now persist their own kink-rate configuration and expose an admin `setTokenRateParams` method.
- Reserve accrual is divided equally between protocol reserves and a segregated Safety Fund accounting balance. Bad debt consumes both before supplier-index socialization.
- Borrowing has a hard 90% post-borrow utilization ceiling.
- This does not constitute full collateral isolation: account health still aggregates enabled collateral and debt across markets. Per-market collateral allowlists are required before claiming isolated collateral risk.
- The Safety Fund is an internal reserve-accounting allocation against market assets and loan receivables; it is not a separate cash vault, external insurance or a guarantee. Independent review of token balances and reserve accounting is required.
