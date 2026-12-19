import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Calculator, Coins, HelpCircle, Layers, ListChecks, ShieldCheck, Wallet } from 'lucide-react';
import AuroraNoiseBackdrop from './landing/AuroraNoiseBackdrop';
import { GUARD_ADDRESS, PROTOCOL_ADDRESSES } from '../lib/protocolConfig';

type SectionId =
  | 'overview'
  | 'how-to'
  | 'faq'
  | 'architecture'
  | 'accounting'
  | 'rates'
  | 'accrual'
  | 'supply'
  | 'collateral'
  | 'borrow'
  | 'liquidation'
  | 'oracle'
  | 'split'
  | 'parameters'
  | 'transactions'
  | 'automation';

const sections: Array<{ id: SectionId; label: string; icon: typeof BookOpen }> = [
  { id: 'overview', label: 'Overview', icon: BookOpen },
  { id: 'how-to', label: 'How it works', icon: ListChecks },
  { id: 'faq', label: 'FAQ', icon: HelpCircle },
  { id: 'architecture', label: 'Architecture', icon: Layers },
  { id: 'accounting', label: 'Shares & indices', icon: Calculator },
  { id: 'rates', label: 'Interest model', icon: Calculator },
  { id: 'accrual', label: 'Accrual math', icon: Calculator },
  { id: 'supply', label: 'Supply & withdraw', icon: Coins },
  { id: 'collateral', label: 'Collateral', icon: ShieldCheck },
  { id: 'borrow', label: 'Borrow & repay', icon: Wallet },
  { id: 'liquidation', label: 'Liquidation', icon: ShieldCheck },
  { id: 'oracle', label: 'Oracle', icon: ShieldCheck },
  { id: 'split', label: 'Split Supply / Borrow', icon: Layers },
  { id: 'parameters', label: 'Parameters', icon: Calculator },
  { id: 'transactions', label: 'Transactions', icon: Wallet },
  { id: 'automation', label: 'Keeper & limits', icon: Calculator },
];

export function DocsPage({ onBack, onOpenApp }: { onBack: () => void; onOpenApp: () => void }) {
  const [active, setActive] = useState<SectionId>(() => {
    const fromHash = window.location.hash.split('/')[2];
    return sections.some((item) => item.id === fromHash) ? (fromHash as SectionId) : 'overview';
  });
  const current = sections.find((item) => item.id === active) ?? sections[0];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [active]);

  const go = (id: SectionId) => {
    setActive(id);
    window.location.hash = `#/docs/${id}`;
  };

  return (
    <div className="landing-quantum relative min-h-screen bg-[#0A0A0F] text-[#F5F3EE] overflow-x-clip">
      <AuroraNoiseBackdrop />

      <header className="sticky top-0 z-40 border-b border-[#B87A5A]/20 bg-[#0A0A0F]/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1220px] items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <div className="flex items-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 border border-[#B87A5A]/30 px-3 py-1.5 font-mono text-xs text-[#9E9A93] transition-colors hover:border-[#B87A5A] hover:text-[#F5F3EE] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#B87A5A]" />
              <span>Site</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="text-base font-medium tracking-[0.22em] text-[#F5F3EE] whitespace-nowrap cursor-pointer"
            >
              ASELO
            </button>
            <span className="hidden border-l border-[#B87A5A]/25 pl-4 font-mono text-[11px] uppercase tracking-[0.18em] text-[#6E6A64] sm:inline">
              Protocol Docs
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenApp}
            className="inline-flex items-center gap-1.5 border border-[#B87A5A]/45 px-3.5 py-1.5 font-mono text-xs text-[#F5F3EE] transition-colors hover:border-[#B87A5A] hover:bg-[#B87A5A]/10 cursor-pointer"
          >
            <span>Open App</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#B87A5A]" />
          </button>
        </div>
      </header>

      <div className="relative z-10 mx-auto grid w-full max-w-[1220px] px-6 sm:px-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
        <aside className="border-b border-[#B87A5A]/20 py-6 lg:sticky lg:top-[73px] lg:h-[calc(100vh-73px)] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:pr-6 lg:py-10">
          <div className="mb-4 px-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#6E6A64]">
            Documentation
          </div>
          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {sections.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 border-l-2 px-3 py-2 text-left font-mono text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#B87A5A] bg-[#B87A5A]/10 text-[#F5F3EE]'
                      : 'border-transparent text-[#9E9A93] hover:border-[#B87A5A]/30 hover:text-[#F5F3EE]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#B87A5A]' : 'text-[#6E6A64]'}`} />
                  <span className="min-w-0 truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="mt-8 hidden border-t border-[#B87A5A]/20 pt-5 font-mono text-[11px] leading-5 text-[#6E6A64] lg:block">
            Asentum Testnet · Chain 1423
            <br />
            Post-quantum ML-DSA-65
          </div>
        </aside>

        <main className="min-w-0 py-10 sm:py-12 lg:py-12">
          <article className="max-w-3xl">
            <h1 className="max-w-2xl text-3xl sm:text-5xl font-light leading-[1.06] tracking-[-0.03em] text-[#F5F3EE]">
              {titles[current.id]}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#9E9A93]">{intros[current.id]}</p>
            <div className="docs-prose mt-10 space-y-5 text-sm leading-7 text-[#9E9A93]">{bodies[current.id]}</div>
          </article>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-[#B87A5A]/20 pt-6 font-mono text-[11px] text-[#6E6A64]">
            <span>Aselo Protocol Docs · Testnet specification</span>
            <span>Two-contract architecture · synced with Core parameters</span>
          </div>
        </main>
      </div>
    </div>
  );
}

const titles: Record<SectionId, string> = {
  overview: 'Lending with transparent mechanics.',
  'how-to': 'Step-by-step guide to using Aselo.',
  faq: 'Frequently asked questions.',
  architecture: 'Two contracts, no hidden parties.',
  accounting: 'Positions are shares, not stored balances.',
  rates: 'Rates respond to utilization.',
  accrual: 'Interest is accrued lazily, by time.',
  supply: 'Supply earns only from its own borrowers.',
  collateral:
    'Aselo has no separate collateral balance. The tokens you supply to a market are your collateral: their value, LTV and liquidation threshold decide how much you can borrow. Supplied tokens keep earning the market supply rate while they secure the debt.',
  borrow: 'Debt is capped by collateral and cash.',
  liquidation: 'Liquidation restores the Health Factor.',
  oracle: 'TWAP snapshots with staleness and deviation guards.',
  split: 'Split is a planner, not a product.',
  parameters: 'Every number that governs the pool.',
  transactions: 'Wallet signatures and transaction flow.',
  automation: 'Keeper, caps and circuit breakers.',
};

const intros: Record<SectionId, string> = {
  overview:
    'Aselo is a non-custodial lending protocol on Asentum. Suppliers provide liquidity to separate asset markets, and the supplied balance is the collateral. Borrowers pay interest, and every rate comes from the market state, not from a promise.',
  'how-to':
    'Everything happens in four actions: connect a wallet, supply collateral, borrow against your Health Factor, and repay or withdraw at any time.',
  faq:
    'Direct answers on how Supply doubles as collateral, handles Split transactions, refreshes TWAP prices, and protects solvency.',
  architecture:
    'The protocol is two contracts: AseloCore keeps balances, indices, collateral and liquidation state. OracleManager stores validated AuraSwap price snapshots. The frontend only reads them and asks the wallet to sign.',
  accounting:
    'A supplier does not hold a fixed number. A supplier holds shares of a pool. A borrower holds debt shares. Indices translate shares into amounts, and those indices grow with accrued interest.',
  rates:
    'Each market computes its own utilization and APR from its own cash and debt. AURA borrowers never pay ASE suppliers. The model is kinked: cheap below 80% utilization, steep above it.',
  accrual:
    'Interest is not pushed by a cron. It is projected from elapsed time on the next read or write of the market, then written back as a new borrow index and supply index.',
  supply:
    'Supply adds cash to one market and gives the supplier shares. Withdraw burns shares and returns cash. Both are limited by the supply cap and the cash actually available.',
  collateral:
    'Collateral is your supplied balance. It keeps earning the market supply rate, and its value, LTV and liquidation threshold decide how much you can borrow.',
  borrow:
    'A borrow moves cash out of one market and creates debt shares. The contract checks cash, borrow cap, the 90% utilization breaker, LTV and the Health Factor, in that order.',
  liquidation:
    'When the Health Factor falls below 1.0 anyone can repay debt and seize collateral with a bonus. The contract computes the exact repayment that brings the position back to 1.10.',
  oracle:
    'OracleManager reads the AuraSwap pool cumulative price and stores a time-weighted average with staleness and deviation guards. An invalid price blocks risk-increasing actions.',
  split:
    'Split Supply and Split Borrow distribute one ASE-equivalent value across markets by weight. They are planning tools: each row is its own transaction, its own rate and its own liquidity.',
  parameters:
    'These are the values in the current deployment. They are configuration, not constants of the design, and the admin can change them.',
  transactions:
    'The connected wallet signs everything. Aselo never holds keys. ARC-20 actions may need an exact-amount approval before the protocol call.',
  automation:
    'There is no scheduler on Asentum. Price freshness comes from the Refresh buttons, the keeper script and the keeper endpoint (Vercel cron or an external cron ping). Interest accrual does not need a keeper.',
};

const bodies: Record<SectionId, ReactNode> = {
  'how-to': (
    <>
      <h3>1. Connect your wallet</h3>
      <p>
        Open the app and connect your Asentum wallet (ML-DSA-65). Make sure you hold a small amount of native ASE for
        transaction gas, plus any ARC-20 token you want to supply as collateral.
      </p>
      <h3>2. Supply liquidity (earn yield)</h3>
      <ol className="ml-4 list-decimal space-y-1">
        <li>Go to <b>Earn / Borrow</b> (or <b>Split</b> to allocate across several markets).</li>
        <li>Enter an amount of ASE or an ARC-20 token (such as PULSE or AURA).</li>
        <li>For ARC-20 tokens, sign the exact-amount <b>approve</b> transaction first, then sign <b>supplyToken</b>.</li>
        <li>Your position mints pool shares at the current <b>supplyIndex</b> and earns interest as borrowers pay.</li>
      </ol>
      <h3>3. Borrow against that supply</h3>
      <ol className="ml-4 list-decimal space-y-1">
        <li>Your supplied balance is the collateral — there is no separate deposit step. Supplied tokens back any borrow at 40–50% LTV; supplied ASE backs token borrows at 50% LTV only.</li>
        <li>Borrowing ASE needs supplied ARC-20 tokens (AURA, NOVA, PULSE, ZEPH, ORB). Borrowing a token can use supplied ASE or other supplied tokens as collateral.</li>
        <li>If the asset oracle shows <b>stale_price</b>, click <b>Refresh price</b> first to update the TWAP snapshot.</li>
        <li>Borrow up to your <b>maxBorrowAse</b> (40–50% LTV depending on the supplied asset); the cash in that market must cover the loan.</li>
        <li>Keep <b>Health Factor ≥ 1.0</b>. If it drops below 1.0, partial liquidation can repay debt down to HF 1.10.</li>
      </ol>
      <h3>4. Repay and withdraw</h3>
      <p>
        Repay debt at any time via <b>repay</b> (ASE) or <b>repayToken</b> (ARC-20). Any overpayment on ASE is refunded in
        the same transaction. Once debt is zero (or remaining HF ≥ 1.0), withdraw your supplied balances (your collateral).
      </p>
    </>
  ),
  faq: (
    <>
      <h3>Where do I post collateral?</h3>
      <p>
        Nowhere separately: Supply is the collateral. A supplied balance earns that market&apos;s Supply APR and, at the
        same time, backs your borrow limit at the asset LTV. Native ASE supply counts at 50% LTV, but only for ARC-20
        borrows — an ASE borrow against ASE supply would be backed by itself, so Core leaves ASE supply out of that check.
      </p>
      <h3>Why do I need two transactions for ARC-20 deposits or repayments?</h3>
      <p>
        ARC-20 tokens require an explicit <b>approve(pool, amount)</b> allowance before the core contract can pull tokens
        via <b>transferFrom</b>. Native ASE is sent directly with the transaction value, so it needs only one signature.
      </p>
      <h3>Why did a Split Supply or Split Borrow button stay disabled?</h3>
      <p>
        All weights in Split must sum to 100%, the amount in every non-zero row must be ≤ your wallet balance (for
        Supply) or ≤ market liquidity (for Borrow), and every selected market&apos;s oracle feed must be valid and not
        stale. Set unused markets to 0% weight and refresh any stale oracle feed.
      </p>
      <h3>Why does Borrow or withdraw fail with stale_price?</h3>
      <p>
        Asentum has no on-chain cron scheduler, so OracleManager caches AuraSwap TWAP prices for 2 hours. Any
        risk-increasing call (borrow, withdraw with debt, liquidation) reverts if the cached price is older than 2 hours.
        Click <b>Refresh price</b> in the app, or let the keeper script / Vercel keeper endpoint refresh it, to record a
        fresh TWAP snapshot.
      </p>
      <h3>Can I lose all my collateral in one liquidation?</h3>
      <p>
        No, unless the position is deeply underwater. The contract solves for the exact partial repayment that restores
        your Health Factor to <b>1.10</b>, plus a 5% liquidation bonus on the seized collateral.
      </p>
    </>
  ),
  overview: (
    <>
      <Callout>
        Testnet software. Rates are variable estimates, not guaranteed returns. Contracts, oracle feeds and liquidation
        paths have not been independently audited for production use.
      </Callout>
      <h3>Two different positions</h3>
      <ul>
        <li>
          <b>Supply:</b> lend an asset into that asset&apos;s market and earn a share of the interest paid by borrowers in
          the same market. The supplied balance is also your collateral.
        </li>
        <li>
          <b>Borrow:</b> take an asset from its market against your supplied balance. The debt grows with that market&apos;s
          Borrow APR.
        </li>
      </ul>
      <h3>Separation of markets</h3>
      <p>
        Every asset has a market with its own cash, debt, utilization, caps, reserves and rate. Supplied AURA funds AURA
        loans only. Aggregate risk is calculated across the whole account, but liquidity is never pooled across assets.
      </p>
      <h3>What the user can trust</h3>
      <p>
        Balances, rates, indices, caps and collateral values are read from chain state. If the app cannot read a value,
        it shows it as unavailable instead of inventing a number.
      </p>
    </>
  ),
  architecture: (
    <>
      <h3>AseloCore</h3>
      <p>
        One contract holds the native ASE market plus a market per configured ARC-20 asset. It keeps supply shares, debt
        shares, supply and borrow indices, collateral balances, per-asset risk configuration, caps, reserves, the safety
        fund, bad debt, liquidation and emergency controls.
      </p>
      <h3>OracleManager</h3>
      <p>
        Stores one feed per asset: AuraSwap pool id, asset side, TWAP window, staleness limit, deviation limit, minimum
        reserves and the last validated snapshot. Core caches the snapshot it reads, so views never make a cross-contract
        call.
      </p>
      <h3>Why two contracts</h3>
      <p>
        Core must stay below the 30,000-byte deploy limit (gas = 1000 × compacted bytes, node cap 30,000,000). Separating
        price logic keeps both contracts deployable and lets the oracle be replaced without moving user balances.
      </p>
      <h3>Current deployment</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <tbody>
            {[
              ['Network', 'Asentum Testnet, chain ID 1423'],
              ['RPC', 'https://testnet.asentum.com'],
              ['Core', PROTOCOL_ADDRESSES.pool || 'not set'],
              ['Oracle', PROTOCOL_ADDRESSES.oracle || 'not set'],
              ['AseloGuard', GUARD_ADDRESS || 'not set'],
              ['AuraSwap AMM', '0x63f640a9b98b6f28e06cb5cc0fce5d72b6c0eabd'],
              ['Token decimals', '18 for ASE and every supported ARC-20'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-[#B87A5A]/15">
                <td className="py-2 pr-3 text-[#9E9A93]">{label}</td>
                <td className="py-2 break-all font-mono text-[11px] text-[#F5F3EE]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Callout>
        Prices are cached per asset in Core storage under a price key. A view returns the cached snapshot plus a staleness
        check; it never calls the oracle contract.
      </Callout>
    </>
  ),
  accounting: (
    <>
      <h3>Supply shares</h3>
      <p>A supply deposit buys shares at the current supply index. The balance is always shares × index.</p>
      <Formula>shares = amount × 1e18 / supplyIndex</Formula>
      <Formula>suppliedBalance = shares × supplyIndex / 1e18</Formula>
      <p>
        The index only grows. Interest paid by borrowers raises it, so every supplier's balance grows in proportion to
        their share of the pool. No separate payout transaction exists.
      </p>
      <h3>Debt shares</h3>
      <p>Borrowing mints debt shares, rounded up so the protocol never under-charges.</p>
      <Formula>debtShares = ceil(amount × 1e18 / borrowIndex)</Formula>
      <Formula>debt = ceil(debtShares × borrowIndex / 1e18)</Formula>
      <h3>Why indices</h3>
      <p>
        Updating every supplier on every block would be too expensive. An index updates once per accrual, and each user
        balance is derived on read. This is the same accounting model used by Compound-style markets.
      </p>
      <h3>Rounding rules</h3>
      <ul>
        <li>Borrowed amounts and debt balances round up.</li>
        <li>Supplied amounts and shares burned round down, except the burn needed for an exact withdrawal, which rounds up.</li>
        <li>A deposit or borrow that would round to zero shares is rejected.</li>
      </ul>
    </>
  ),
  rates: (
    <>
      <h3>Utilization</h3>
      <Formula>U = totalBorrows / (availableLiquidity + totalBorrows)</Formula>
      <p>Available liquidity is the cash still in the market. Total borrows is debt including accrued interest.</p>
      <h3>Borrow APR below the kink</h3>
      <Formula>borrowAPR = baseRate + (U / optimal) × slope1</Formula>
      <h3>Borrow APR above the kink</h3>
      <Formula>borrowAPR = baseRate + slope1 + ((U − optimal) / (1 − optimal)) × slope2</Formula>
      <Formula>borrowAPR = min(borrowAPR, maxBorrowRate)</Formula>
      <h3>Supply APR</h3>
      <Formula>supplyAPR = borrowAPR × U × (1 − reserveFactor)</Formula>
      <p>
        Only a part of borrower interest goes to suppliers. The reserve factor is taken first. Because supply APR is
        multiplied by utilization, an empty market pays nothing no matter how high the borrow rate is.
      </p>
      <h3>Worked values with current parameters</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#B87A5A]/25">
              {['Utilization', 'Borrow APR', 'Supply APR'].map((head) => (
                <th key={head} className="py-2 pr-3 text-[9px] uppercase tracking-wide text-[#6E6A64]">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['0%', '2.00%', '0.00%'],
              ['40%', '6.00%', '2.16%'],
              ['80% (kink)', '10.00%', '7.20%'],
              ['90%', '35.00%', '28.35%'],
              ['100%', '60.00%', '54.00%'],
            ].map((row) => (
              <tr key={row[0]} className="border-b border-[#B87A5A]/15">
                {row.map((cell, index) => (
                  <td key={cell} className={`py-2 pr-3 ${index === 0 ? 'text-[#9E9A93]' : 'font-semibold text-[#F5F3EE]'}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>At the kink, step by step</h3>
      <p>U = 80%: borrow APR = 2% + 8% = 10%. Supply APR = 10% × 0.80 × (1 − 0.10) = 7.20% nominal APR.</p>
      <h3>What changes a rate</h3>
      <ul>
        <li>Every supply, withdraw, borrow and repay changes cash or debt, so it changes U.</li>
        <li>Accrued interest raises debt and lowers cash, so U drifts up even with no transactions.</li>
        <li>Reserves taken from interest do not return to the pool, so supply APR does not capture them.</li>
      </ul>
      <Callout>
        APR is a nominal annualized rate at the current utilization, not a guaranteed APY. The UI estimate assumes the
        rate stays constant, which it will not.
      </Callout>
    </>
  ),
  accrual: (
    <>
      <h3>Lazy accrual</h3>
      <p>
        The market stores a borrow index, a supply index and the timestamp of the last accrual. Before any state change,
        and in projected views, the contract computes how much interest the elapsed time produces.
      </p>
      <Formula>dt = now − lastAccrualTs (milliseconds)</Formula>
      <Formula>borrowFactor = borrowAPR × dt / 31,536,000,000</Formula>
      <Formula>newBorrowIndex = borrowIndex × (1 + borrowFactor)</Formula>
      <Formula>interestAccrued = totalBorrows × borrowFactor</Formula>
      <Formula>reserveAdded = interestAccrued × reserveFactor</Formula>
      <Formula>supplierInterest = interestAccrued − reserveAdded</Formula>
      <Formula>newSupplyIndex = supplyIndex × (1 + supplierInterest / totalSupplied)</Formula>
      <h3>Reserve and safety fund split</h3>
      <p>Half of each reserve accrual goes to protocol reserves, half to a segregated safety fund.</p>
      <Formula>safetyFundAdded = reserveAdded / 2</Formula>
      <h3>Properties</h3>
      <ul>
        <li>Time based, not block based: the chain timestamp drives interest.</li>
        <li>No debt in the market means no interest and no change to indices beyond the stored timestamp.</li>
        <li>A write after a long idle period charges exactly the elapsed time, once.</li>
        <li>A view projects the same math without saving it, so displayed debt is always current.</li>
      </ul>
      <h3>Example</h3>
      <p>
        Market with 10,000 ASE borrowed at 10% APR, borrow index 1.00, reserve factor 10%, after one full year:
      </p>
      <Formula>interestAccrued = 10,000 × 0.10 = 1,000 ASE</Formula>
      <Formula>reserves = 100 ASE (50 reserves + 50 safety fund)</Formula>
      <Formula>supplier interest = 900 ASE</Formula>
      <Formula>new borrow index = 1.10, new debt = 11,000 ASE</Formula>
      <p>
        If total supplied shares were 10,000 ASE of value, the supply index grows so the total claim becomes 10,900 ASE.
        The 900 ASE exists only after a borrower pays; the claim is accounting until then.
      </p>
      <Callout>
        Accrued supply interest is a claim, not cash. Withdrawing it requires cash in the pool, which is why utilization
        near 100% can block withdrawals.
      </Callout>
    </>
  ),
  supply: (
    <>
      <h3>Supply (native ASE)</h3>
      <Formula>shares = amount × 1e18 / supplyIndex</Formula>
      <p>Checks in order: positive amount, market not paused, supply cap, non-zero shares.</p>
      <h3>Supply (ARC-20)</h3>
      <p>Same math in that asset's market. The token must first be approved to Core with an exact allowance.</p>
      <h3>Withdraw</h3>
      <Formula>balance = shares × supplyIndex / 1e18</Formula>
      <p>Checks: amount ≤ balance, amount ≤ available liquidity. Shares burned are rounded up so the pool never loses.</p>
      <h3>Why a withdrawal can fail</h3>
      <p>
        Supplied cash may be borrowed. If the market is near 100% utilization, its free cash is small and a withdrawal
        above that cash reverts. The rate model makes borrowing expensive at that point, but it cannot force repayment.
      </p>
      <h3>Supply cap</h3>
      <p>
        Current cap: 100,000 ASE for the native market, per-asset caps set at deployment for ARC-20 markets. A supply
        above the remaining cap is rejected.
      </p>
    </>
  ),
  collateral: (
    <>
      <h3>Collateral = supplied balance</h3>
      <p>
        Supplying an ARC-20 token adds cash to that token&apos;s market and records shares for you. Those shares are your
        collateral: they keep earning the market Supply APR and back your borrow limit. There is no second deposit and no
        locked collateral balance. Native ASE supply works the same way at 50% LTV, with one exception: it backs ARC-20
        borrows only, never an ASE borrow.
      </p>
      <h3>Value</h3>
      <Formula>collateralValue (ASE) = amount × price / 1e18</Formula>
      <Formula>borrowCapacity = Σ collateralValue × LTV</Formula>
      <Formula>liquidationPower = Σ collateralValue × liquidationThreshold</Formula>
      <h3>Withdrawing supply</h3>
      <p>
        With no debt, withdrawal is free. With debt, Core requires the remaining Health Factor ≥ 1.0 and total debt ≤
        remaining borrow capacity, and reverts otherwise.
      </p>
      <h3>Risk parameters</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#B87A5A]/25">
              {['Asset', 'LTV', 'Liquidation threshold', 'Liquidation bonus'].map((head) => (
                <th key={head} className="py-2 pr-3 text-[9px] uppercase tracking-wide text-[#6E6A64]">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['ASE (native supply, token borrows only)', '50%', '65%', '5%'],
              ['AURA', '50%', '65%', '5%'],
              ['NOVA', '40%', '55%', '5%'],
              ['PULSE', '40%', '55%', '5%'],
              ['ZEPH', '40%', '55%', '5%'],
              ['ORB', '40%', '55%', '5%'],
            ].map((row) => (
              <tr key={row[0]} className="border-b border-[#B87A5A]/15">
                {row.map((cell, index) => (
                  <td key={cell} className={`py-2 pr-3 ${index === 0 ? 'font-semibold text-[#F5F3EE]' : 'text-[#F5F3EE]/70'}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Callout>
        The contract rejects a configuration where liquidation threshold × (1 + bonus) exceeds 100%, because liquidation
        must stay possible. It also rejects LTV above the liquidation threshold.
      </Callout>
    </>
  ),
  borrow: (
    <>
      <h3>Borrow</h3>
      <p>Checks in this order:</p>
      <ol className="ml-4 list-decimal space-y-1">
        <li>Positive amount, market and borrow not paused.</li>
        <li>Amount ≤ available liquidity of the selected market.</li>
        <li>Total borrows + amount ≤ borrow cap.</li>
        <li>Resulting utilization ≤ 90% (circuit breaker).</li>
        <li>Debt value ≤ borrow capacity and Health Factor ≥ 1.0 after the borrow.</li>
      </ol>
      <Formula>debtShares = ceil(amount × 1e18 / borrowIndex)</Formula>
      <Formula>totalDebtValue (ASE) = Σ debt_i × price_i / 1e18</Formula>
      <h3>Repay</h3>
      <p>
        Repayment reduces debt shares at the current index. If the sent amount exceeds the debt, only the debt is taken
        and the rest is refunded in the same transaction.
      </p>
      <Formula>repaid = min(sent, debt)</Formula>
      <Formula>sharesBurned = repaid × 1e18 / borrowIndex</Formula>
      <p>A full repayment burns all shares, so no dust of debt remains.</p>
      <h3>Cross-market debt</h3>
      <p>
        A user can owe ASE and several tokens at once. The Health Factor uses all of it, valued in ASE, but each debt
        market accrues its own rate.
      </p>
    </>
  ),
  liquidation: (
    <>
      <h3>Health Factor</h3>
      <Formula>HF = Σ (collateralValue × liquidationThreshold) / totalDebtValue</Formula>
      <p>Above or equal to 1.0 the position is healthy. Below 1.0 anyone except the borrower can liquidate it.</p>
      <h3>How much can be repaid</h3>
      <Formula>k = liquidationThreshold × (1 + liquidationBonus)</Formula>
      <Formula>maxRepay = (1.10 × debt − liquidationPower) / (1.10 − k)</Formula>
      <p>
        The contract solves for the repayment that brings HF back to the 1.10 target, then caps it at the outstanding
        debt. A position just below 1.0 loses only a small part of its collateral; a deeply underwater position can be
        closed completely.
      </p>
      <p>For AURA collateral: k = 0.65 × 1.05 = 0.6825. For NOVA, PULSE, ZEPH and ORB: k = 0.55 × 1.05 = 0.5775.</p>
      <h3>Collateral seized</h3>
      <Formula>seized = repaid × (1 + liquidationBonus) × 1e18 / collateralPrice</Formula>
      <p>Seizure is capped by the collateral held, and the repayment is reduced to match if the cap binds.</p>
      <h3>Bad debt</h3>
      <p>If the borrower's collateral is fully seized and debt remains, the rest is recorded as bad debt and absorbed in order:</p>
      <ol className="ml-4 list-decimal space-y-1">
        <li>Protocol reserves.</li>
        <li>Segregated safety fund.</li>
        <li>Supplier claims, pro rata through the supply index (a socialized loss).</li>
        <li>Anything left marks the market insolvent and pauses new supply and borrowing.</li>
      </ol>
      <h3>Price choice during liquidation</h3>
      <p>
        Liquidation can proceed when a feed reports an excessive spot/TWAP deviation: it then uses the less favorable of
        spot and TWAP for the seized collateral, and the more expensive of the two for the debt. This stops a manipulator
        from profiting on the wrong side of the band.
      </p>
      <h3>Slippage-adjusted Effective Health Factor</h3>
      <p>
        Standard lending protocols value collateral at <b>amount × spotPrice</b>, ignoring AMM exit slippage. In{' '}
        <b>Earn / Borrow</b> and <b>Risk</b>, Aselo also reads live AuraSwap pool reserves via <b>consult()</b> and
        computes an exit-adjusted Health Factor using constant-product AMM depth:
      </p>
      <Formula>realizableASE = amount × aseReserve / (assetReserve + amount)</Formula>
      <p>
        When full collateral exit slippage exceeds <b>5%</b>, the app flags thin AMM depth so borrowers can reduce
        concentration before a liquidation occurs.
      </p>
      <h3>Soft-Landing Guard (AseloGuard)</h3>
      <p>
        <b>AseloGuard</b> is an external peripheral contract that wraps <b>AseloCore.liquidate</b>. Instead of losing
        the full 5% liquidation bonus, a keeper calling <b>protect()</b> takes a micro-fee (default <b>0.2%</b>,
        configurable up to 2.5% via <b>setGuard</b>) and rebates the remaining <b>~4.8%</b> bonus back to the borrower.
        In the <b>Risk</b> tab, borrowers below their warning threshold can also click <b>Heal to HF 1.30</b> to repay
        the exact debt needed before liquidation is triggered.
      </p>
      <Callout>
        Nothing on-chain finds borrowers for you. The Risk tab lets you check any address and liquidate manually, and the
        keeper script can do it from a list of addresses (use <b>--guard</b> for Soft-Landing Guard protection).
      </Callout>
    </>
  ),
  oracle: (
    <>
      <h3>Spot price</h3>
      <Formula>spot = aseReserve × 1e18 / assetReserve</Formula>
      <h3>TWAP</h3>
      <p>
        AuraSwap accumulates a price cumulative. On update, the delta over the elapsed window becomes the new TWAP.
      </p>
      <Formula>twap = (cumulative_now − cumulative_last) / (now − lastTs)</Formula>
      <p>
        The window advances only on a valid update, so a manipulated block cannot roll the average forward. Until one
        full 5-minute window has passed, the feed reports <b>warming_up</b> and is not usable.
      </p>
      <h3>Guards</h3>
      <ul>
        <li><b>Staleness:</b> a snapshot older than 2 hours is rejected as stale.</li>
        <li><b>Deviation:</b> if spot differs from TWAP by more than 5%, the feed is marked invalid.</li>
        <li><b>Liquidity:</b> the pool must hold a minimum ASE reserve and a minimum asset reserve.</li>
        <li><b>Decimals:</b> only 18-decimal tokens can be registered.</li>
        <li><b>Pause:</b> admin can pause one asset or all feeds.</li>
      </ul>
      <h3>What an invalid price blocks</h3>
      <p>
        Risk-increasing actions fail closed: borrow and withdraw with debt. Supply and repay
        do not need a price and stay open. Reads show the cached snapshot with the reason code, for example
        <b> stale_price</b> or <b>deviation_exceeded</b>.
      </p>
      <h3>Refreshing</h3>
      <p>
        Anyone may call <b>updatePrice</b>. Core exposes <b>refreshPrice</b> and the app has a Refresh button per asset.
        A transaction is required, because a view cannot call another contract on Asentum.
      </p>
    </>
  ),
  split: (
    <>
      <p>
        Split Supply and Split Borrow do not add a new position type. They convert one ASE-equivalent total into one
        amount per market and show what each market would cost or pay at its current rate.
      </p>
      <h3>Allocation math</h3>
      <Formula>valueASE_i = total × weight_i / 10,000</Formula>
      <Formula>amount_i = valueASE_i × 10^decimals_i / price_i</Formula>
      <h3>Interest estimate</h3>
      <Formula>annualSupplyInterest_i = valueASE_i × supplyAPR_i</Formula>
      <Formula>annualBorrowCost_i = valueASE_i × borrowAPR_i</Formula>
      <Formula>weightedAPR = Σ (valueASE_i × APR_i) / Σ valueASE_i</Formula>
      <p>
        Every APR comes from that market's own utilization at read time. There is no blended rate on-chain; the weighted
        number is a UI average of separate positions.
      </p>
      <h3>Split Supply</h3>
      <ul>
        <li>Each row supplies into its own market and earns that market's rate in that asset.</li>
        <li>Every row also adds borrowing power, because the supplied balance is the collateral.</li>
        <li>An empty market shows 0% Supply APR, because nobody is paying interest there.</li>
      </ul>
      <h3>Split Borrow</h3>
      <ul>
        <li>Debt is one obligation against all supplied balances, but each borrowed asset accrues its own index and rate.</li>
        <li>Each row is limited by the selected market's cash and borrow cap.</li>
        <li>The planner keeps 10% of free borrowing capacity unused, for price movement and rounding.</li>
        <li>Core re-checks the Health Factor on every borrow, so an estimate can still revert.</li>
      </ul>
      <h3>Checks before a row can run</h3>
      <p>
        Mode enabled, valid non-stale price, amount above token precision, enough wallet balance for supply, enough cash
        and cap for borrow, and weights that add up to exactly 100%.
      </p>
      <h3>Post-trade rate-impact optimizer</h3>
      <p>
        Click <b>Auto-optimize (post-trade APR)</b> in Split Supply or Split Borrow to allocate weights in 5% steps
        using Core&apos;s exact kinked rate curve <b>calcR</b> <i>after</i> your own transaction&apos;s impact on pool
        utilization. For borrows, the solver avoids crossing the <b>80% kink</b> whenever another market has cheaper
        headroom, and each row displays <b>pre → post APR</b>.
      </p>
      <h3>Execution</h3>
      <p>
        Each row is signed separately. A split is not atomic: if row three fails, rows one and two stay on-chain. The
        planner is deliberately manual so a partial result cannot look like a full success.
      </p>
      <Callout>
        Do not choose weights by the highest displayed APR alone. High utilization means high rate and thin cash, which
        makes withdrawal and repayment harder.
      </Callout>
    </>
  ),
  parameters: (
    <>
      <h3>Rate model</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <tbody>
            {[
              ['Base borrow APR', '2%'],
              ['Optimal utilization', '80%'],
              ['Slope 1 (below kink)', '8%'],
              ['Slope 2 (above kink)', '50%'],
              ['Maximum borrow APR', '100%'],
              ['Reserve factor', '10% (half to reserves, half to safety fund)'],
              ['Utilization circuit breaker', '90% for new borrowing'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-[#B87A5A]/15">
                <td className="py-2 pr-3 text-[#9E9A93]">{label}</td>
                <td className="py-2 font-semibold text-[#F5F3EE]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Caps</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <tbody>
            {[
              ['Native ASE supply cap', '100,000 ASE'],
              ['Native ASE borrow cap', '50,000 ASE'],
              ['Token markets', 'caps set per asset at deployment'],
              ['Supply caps (also the collateral limits)', 'per asset at deployment'],
              ['Maximum markets', '16'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-[#B87A5A]/15">
                <td className="py-2 pr-3 text-[#9E9A93]">{label}</td>
                <td className="py-2 font-semibold text-[#F5F3EE]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Liquidation</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <tbody>
            {[
              ['Target Health Factor after liquidation', '1.10'],
              ['Liquidation bonus', '5%'],
              ['Self-liquidation', 'blocked'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-[#B87A5A]/15">
                <td className="py-2 pr-3 text-[#9E9A93]">{label}</td>
                <td className="py-2 font-semibold text-[#F5F3EE]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Oracle</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <tbody>
            {[
              ['TWAP window', '5 minutes minimum'],
              ['Maximum staleness', '2 hours'],
              ['Maximum spot/TWAP deviation', '5%'],
              ['Minimum pool reserves', 'per asset at deployment'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-[#B87A5A]/15">
                <td className="py-2 pr-3 text-[#9E9A93]">{label}</td>
                <td className="py-2 font-semibold text-[#F5F3EE]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Callout>
        The admin key can change caps, risk parameters, pauses and the oracle. It is a single key, not a multisig or
        timelock. Treat that as a testnet limitation.
      </Callout>
    </>
  ),
  transactions: (
    <>
      <h3>Signatures per action</h3>
      <ul>
        <li>Native ASE supply, withdraw, borrow, repay: one transaction each.</li>
        <li>ARC-20 supply, withdraw, repay, token borrow: one transaction, plus an exact-amount approval when the allowance is too low.</li>
        <li>ARC-20 withdraw: one transaction.</li>
        <li>Price refresh: one transaction per asset, callable by anyone.</li>
        <li>Liquidation: one transaction.</li>
        <li>Reads: no signature.</li>
      </ul>
      <h3>Approvals</h3>
      <p>
        Core pulls ARC-20 tokens with <b>transferFrom</b>. The app requests only the exact amount for the operation, not an
        unlimited allowance. Do not approve an unknown spender.
      </p>
      <h3>Failure behaviour</h3>
      <p>
        A reverted transaction changes nothing. Common revert reasons: supply cap exceeded, insufficient pool liquidity,
        utilization above 90%, insufficient collateral LTV, oracle invalid, market paused, withdrawal breaches health
        factor.
      </p>
      <h3>Before mainnet</h3>
      <p>
        Independent audit, multisig plus timelock, oracle fallback and incident procedure, keeper monitoring, stress
        testing and a written bad-debt policy are required. Mainnet is not approved by this documentation.
      </p>
    </>
  ),
  automation: (
    <>
      <h3>No scheduler on Asentum</h3>
      <p>
        The network has no cron or job service. Nothing calls the contracts on a timer. Interest still accrues, because it
        is computed from elapsed time whenever the market is touched or read.
      </p>
      <h3>What freshness depends on</h3>
      <p>A transaction does not update the oracle: it reads the cached snapshot and fails if that snapshot is stale.</p>
      <ul>
        <li>The <b>Refresh price</b> buttons in the Supply and Borrow panels.</li>
        <li>The keeper script <b>scripts/keeper.mjs</b>.</li>
        <li>The Vercel keeper endpoint <b>/api/keeper</b>, triggered by Vercel cron or an external cron ping.</li>
      </ul>
      <h3>Keeper</h3>
      <p>
        <b>scripts/keeper.mjs</b> refreshes stale or invalid feeds, logs to <b>logs/keeper.log</b>, and uses a PID lock so
        two copies cannot run at once. With <b>--liquidate</b> it also liquidates addresses from <b>borrowers.txt</b> when
        their Health Factor is below 1.0.
      </p>
      <Formula>npm run keeper -- --once</Formula>
      <Formula>npm run keeper -- --liquidate</Formula>
      <Formula>npm run keeper -- --guard</Formula>
      <p>The keeper needs a funded testnet key in the environment. Without it, the script stops with a clear message.</p>
      <p>
        <b>/api/keeper</b> does the same refresh on Vercel using the keeper key from the environment. The Vercel Hobby
        plan allows one cron run per day, so set an external scheduler to call it every 30 minutes to stay inside the
        2-hour price window.
      </p>
      <h3>What the keeper cannot do</h3>
      <ul>
        <li>It cannot find borrowers by scanning logs: the node rejects wide log scans.</li>
        <li>It cannot guarantee profit: a liquidation needs a healthy price and enough collateral to seize.</li>
        <li>It does not move user funds and does not withdraw reserves.</li>
      </ul>
    </>
  ),
};

function Formula({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto border-l-2 border-[#B87A5A] bg-[#F5F3EE]/[0.03] px-4 py-3 font-mono text-[12px] text-[#F5F3EE]">
      {children}
    </div>
  );
}

function Callout({ children }: { children: ReactNode }) {
  return (
    <div className="border border-[#B87A5A]/20 bg-[#F5F3EE]/[0.03] px-4 py-3 text-[12px] leading-6 text-[#9E9A93]">
      {children}
    </div>
  );
}
