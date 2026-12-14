import { motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, GitCompareArrows, KeyRound, ShieldCheck } from 'lucide-react';
import { Panel } from './ui/Panel';

const PILLARS = [
  {
    title: 'Source is on-chain',
    detail:
      'Asentum keeps contract source in plain JavaScript and verifies it with a hash compare. What you read is what executes.',
  },
  {
    title: 'Signatures are post-quantum',
    detail:
      'Every transaction is signed with ML-DSA-65 (NIST FIPS 204). No classical fallback, no migration path to plan for.',
  },
  {
    title: 'Reentrancy is structurally impossible',
    detail:
      'Contracts run in a deterministic Hardened JavaScript sandbox, so the classic callback attack has no surface here.',
  },
  {
    title: 'Funds never leave your wallet',
    detail:
      'VEYRA holds no keys. Supplied balances are accounting entries against your address, repayable and withdrawable by you.',
  },
];

interface SecuritySectionProps {
  onOpenModal: (context: string) => void;
}

export function SecuritySection({ onOpenModal }: SecuritySectionProps) {
  return (
    <section id="security" className="relative py-16 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
              <span className="stamp text-ink/50">Risk</span>
            </div>

            <h2 className="mt-5 max-w-lg text-[2.1rem] leading-[1.05] text-ink sm:text-[2.7rem]">
              Safety you can check,
              <br />
              <span className="italic text-clay">not just trust.</span>
            </h2>

            <p className="mt-5 max-w-md text-[15px] leading-[1.65] text-ink/60">
              We are not going to print a badge and call it assurance. These are properties of the
              chain VEYRA is built on, each one verifiable from a block explorer or the deployed
              source.
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => onOpenModal('Security Notes')}
                className="group inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-4 py-2.5 text-[13px] font-medium text-ink transition-colors hover:border-ink/30 hover:bg-ink/[0.04]"
              >
                Read the security notes
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-line pt-6 text-[11.5px] text-ink/45">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-ink/35" aria-hidden="true" />
                Non-custodial by construction
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitCompareArrows className="h-3.5 w-3.5 text-ink/35" aria-hidden="true" />
                Hash-verified source
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            <Panel className="p-6 sm:p-8">
              <div className="flex items-center justify-between border-b border-line-soft pb-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-bone">
                    <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-[13px] font-medium text-ink">Security posture</div>
                    <div className="text-[10.5px] text-ink/40">Chain properties</div>
                  </div>
                </div>
                <span className="rounded-full border border-line px-2.5 py-1 text-[9.5px] uppercase tracking-[0.08em] text-ink/50">
                  Asentum
                </span>
              </div>

              <ul className="mt-5 space-y-1">
                {PILLARS.map((pillar) => (
                  <li
                    key={pillar.title}
                    className="flex items-start gap-3 rounded-lg px-3 py-3.5 transition-colors hover:bg-bone/40"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-clay" aria-hidden="true" />
                    <div>
                      <div className="text-[12.5px] font-medium text-ink">{pillar.title}</div>
                      <div className="mt-1 text-[11.5px] leading-[1.55] text-ink/50">
                        {pillar.detail}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-5 rounded-lg border border-dashed border-line px-4 py-3.5">
                <div className="text-[11px] font-medium text-ink/70">Independent review</div>
                <p className="mt-1 text-[11px] leading-[1.55] text-ink/45">
                  An external audit is not published yet. When it lands, the report is linked here —
                  until then, this page will say so.
                </p>
              </div>
            </Panel>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
