'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface HowItWorksAndFaqProps {
  onOpenApp: () => void;
  onOpenDocsSection: (section: string) => void;
}

const STEPS = [
  {
    step: 'Connect wallet',
    detail:
      'Connect your Asentum ML-DSA-65 wallet. Aselo never holds private keys and never requests off-chain custody.',
  },
  {
    step: 'Supply — it is your collateral',
    detail:
      'Supply ASE or ARC-20 tokens into their own market. Every supplied balance earns that market\'s Supply APR and backs your borrow limit at the asset LTV: AURA 50%, other tokens 40%. Native ASE supply counts at 50% for token borrows only — it cannot back an ASE borrow.',
  },
  {
    step: 'Borrow or Split across markets',
    detail:
      'Draw ASE or ARC-20 liquidity up to your borrow limit (40–50% LTV), or use Split Supply / Split Borrow to distribute one ASE-equivalent amount across markets by percentage weight. Borrowing ASE needs supplied ARC-20 collateral. Borrowing a token also accepts supplied ASE as collateral.',
  },
  {
    step: 'Track Health Factor and repay',
    detail:
      'Interest accrues by timestamp via pool indices. Keep Health Factor above 1.0 to avoid partial liquidation, and repay any portion at any time to free your supplied collateral.',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'Is my supplied balance also collateral?',
    a: 'Yes. There is no separate collateral balance. An ARC-20 you supply earns that market\'s variable Supply APR and backs your borrow limit at its LTV. Native ASE you supply earns the ASE Supply APR and backs token borrows at 50% LTV, but never an ASE borrow.',
  },
  {
    q: 'How does Split Supply / Split Borrow work?',
    a: 'Split converts one ASE-equivalent target amount into per-market allocations using your percentage weights (summing to 100%). Each row executes as its own signed transaction so a failure in one market cannot leave partial state disguised as an atomic batch.',
  },
  {
    q: 'Why can a Borrow or withdrawal fail when the oracle is stale?',
    a: 'Asentum has no on-chain cron scheduler, so OracleManager caches AuraSwap TWAP snapshots for up to 2 hours. Borrow and withdraw require a valid snapshot; click Refresh price in the app, or let the keeper refresh it, if a feed shows stale.',
  },
  {
    q: 'How does liquidation work if Health Factor drops below 1.0?',
    a: 'Anyone can repay just enough debt to restore the borrower Health Factor to 1.10 (partial liquidation, capped at full debt) and seize supplied collateral worth the repaid amount plus a 5% liquidation bonus.',
  },
  {
    q: 'Why might a withdrawal fail even when my balance is positive?',
    a: 'If most of the pool is currently borrowed (high utilisation), free cash may be lower than your accrued claim. Borrowers pay steep rates above the 80% kink to incentivise repayment and new supply.',
  },
] as const;

export default function HowItWorksAndFaq({
  onOpenApp,
  onOpenDocsSection,
}: HowItWorksAndFaqProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <>
      <section id="how-it-works" className="relative py-24 sm:py-32">
        <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-14">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE] max-w-lg [text-wrap:balance]">
              How it works.
            </h2>
            <div className="flex flex-wrap items-center gap-6 font-mono text-xs">
              <button
                type="button"
                onClick={() => onOpenDocsSection('how-to')}
                className="text-[#9E9A93] hover:text-[#F5F3EE] transition-colors cursor-pointer"
              >
                Read full guide →
              </button>
              <button
                type="button"
                onClick={onOpenApp}
                className="text-[#B87A5A] hover:text-[#F5F3EE] transition-colors cursor-pointer"
              >
                Launch app →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-12 border-t border-[#B87A5A]/20 pt-12">
            {STEPS.map((item, idx) => (
              <div key={item.step} className="space-y-3 border-b border-[#B87A5A]/15 pb-8">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-[#B87A5A] tabular-nums">
                    {idx + 1}.
                  </span>
                  <h3 className="text-xl sm:text-2xl font-light tracking-tight text-[#F5F3EE]">
                    {item.step}
                  </h3>
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-[#9E9A93]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE] max-w-lg [text-wrap:balance]">
              Questions &amp; answers.
            </h2>
            <button
              type="button"
              onClick={() => onOpenDocsSection('faq')}
              className="self-start md:self-auto font-mono text-xs text-[#9E9A93] hover:text-[#F5F3EE] transition-colors cursor-pointer"
            >
              All FAQ in Docs →
            </button>
          </div>

          <div className="border-t border-[#B87A5A]/20 divide-y divide-[#B87A5A]/20">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-base sm:text-lg font-light text-[#F5F3EE]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#B87A5A] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#9E9A93]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
