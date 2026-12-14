import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { ActionButton } from './ui/ActionButton';
import { Sparkline } from './ui/Sparkline';

interface MarketsPreviewProps {
  onOpenModal: (context: string) => void;
}

const PARAMETERS = [
  { label: 'Collateral LTV', value: '40–50%', note: 'Asset-specific borrowing power' },
  { label: 'Liquidation threshold', value: '55–65%', note: 'Asset-specific liquidation boundary' },
  { label: 'Liquidation penalty', value: '5%', note: 'Paid to the liquidator from collateral' },
  { label: 'Reserve factor', value: '10%', note: 'Share of borrower interest to the treasury' },
  { label: 'Borrow APR', value: 'Utilisation curve', note: 'Changes with market utilisation and accrued block time' },
  { label: 'Supply APR', value: 'Variable', note: 'Borrow APR × utilization × 90% after reserve factor' },
];

const UTILISATION = [34, 38, 36, 41, 44, 42, 48, 52, 49, 55, 58, 62];

export function MarketsPreview({ onOpenModal }: MarketsPreviewProps) {
  return (
    <section id="markets" className="relative py-16 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="lg:sticky lg:top-28 lg:self-start"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
              <span className="stamp text-ink/50">Market</span>
            </div>

            <h2 className="mt-5 text-[2.1rem] leading-[1.05] text-ink sm:text-[2.7rem]">
              The ASE market,
              <br />
              <span className="italic text-clay">opened first.</span>
            </h2>

            <p className="mt-5 max-w-sm text-[15px] leading-[1.65] text-ink/60">
              The native ASE market is paired with separate ARC-20 markets. The terms below describe the current contract defaults; rates move with each market’s utilization.
            </p>

            <div className="mt-7 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest text-[12px] font-medium text-bone">
                A
              </span>
              <div>
                <div className="text-[13px] font-medium text-ink">ASE</div>
                <div className="text-[11px] text-ink/45">Native token · Asentum</div>
              </div>
              <div className="ml-auto">
                <Sparkline points={UTILISATION} className="h-6 w-20" />
              </div>
            </div>

            <div className="mt-7">
              <ActionButton onClick={() => onOpenModal('ASE Market')}>Open ASE market</ActionButton>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-2xl border border-line bg-paper"
          >
            <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5 sm:px-6">
              <span className="stamp text-ink/45">Market terms</span>
              <span className="flex items-center gap-1.5 text-[10.5px] text-ink/40">
                <span className="blip h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
                Testnet parameters
              </span>
            </div>

            <dl>
              {PARAMETERS.map((parameter) => (
                <div
                  key={parameter.label}
                  className="group flex items-center justify-between gap-4 border-b border-line-soft px-5 py-4 transition-colors last:border-b-0 hover:bg-bone/35 sm:px-6"
                >
                  <div className="min-w-0">
                    <dt className="text-[13px] font-medium text-ink">{parameter.label}</dt>
                    <dd className="mt-0.5 text-[11px] leading-snug text-ink/45">{parameter.note}</dd>
                  </div>
                  <span className="tnum shrink-0 text-[13px] text-ink/80 transition-colors group-hover:text-clay">
                    {parameter.value}
                  </span>
                </div>
              ))}
            </dl>

            <div className="flex flex-col gap-3 border-t border-line bg-bone/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span className="text-[11px] leading-relaxed text-ink/45">
                Risk parameters are configured on-chain; live market rates are shown in the app.
              </span>
              <button
                type="button"
                onClick={() => onOpenModal('Market Documentation')}
                className="group inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11.5px] font-medium text-ink/60 transition-colors hover:text-clay"
              >
                Parameter docs
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
