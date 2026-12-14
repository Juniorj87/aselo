import { motion } from 'motion/react';
import { ArrowRight, Code2, Lock, Timer } from 'lucide-react';
import { Panel } from './ui/Panel';
import { SectionHeading } from './ui/SectionHeading';

const CODE = [
  '// market.js — hash-pinned',
  'on borrow(account, amount) {',
  '  assert(collateral(account) > 0);',
  '  accrue(account);',
  '  transfer(account, amount);',
  '}',
];

export function FeaturesGrid() {
  return (
    <section id="features" className="relative py-20 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="The design"
          title={
            <>
              Fewer moving parts,
              <br />
              <span className="italic text-clay">by intention.</span>
            </>
          }
          description="Separate asset-denominated markets, native Asentum contracts and risk parameters enforced on-chain."
        />

        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
          {/* ASE flow */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="md:col-span-2 lg:col-span-4"
          >
            <Panel className="flex h-full flex-col justify-between gap-7 p-6 sm:p-8">
              <div>
                <h3 className="text-[1.3rem] leading-tight text-ink">Each asset has its own market</h3>
                <p className="mt-2.5 max-w-md text-[13.5px] leading-[1.6] text-ink/60">
                  Supply and Borrow are paired by asset. AURA liquidity funds AURA loans; ASE liquidity funds ASE loans. Collateral risk is checked across the connected position.
                </p>

                <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line-soft pt-5">
                  {[
                    ['Supply APR · example', '4.58%'],
                    ['Borrow APR · example', '8.20%'],
                    ['Utilisation · example', '62%'],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[10px] uppercase tracking-[0.08em] text-ink/45">{label}</dt>
                      <dd className="tnum mt-1 text-[15px] text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
                {[
                  { title: 'Supply', body: 'ASE from your wallet', tone: 'sage' },
                  { title: 'Pool', body: 'Market utilization', tone: 'forest' },
                  { title: 'Borrow', body: 'Against ASE collateral', tone: 'clay' },
                ].map((node, index) => (
                  <div key={node.title} className="contents">
                    <div className="rounded-lg border border-line-soft bg-bone/40 px-3.5 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            node.tone === 'clay'
                              ? 'bg-clay'
                              : node.tone === 'forest'
                                ? 'bg-forest'
                                : 'bg-sage'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-[12px] font-medium text-ink">{node.title}</span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-ink/45">{node.body}</div>
                    </div>
                    {index < 2 && (
                      <ArrowRight
                        className="mx-auto h-3.5 w-3.5 rotate-90 text-ink/25 sm:rotate-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          </motion.div>

          {/* collateral stays */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2"
          >
            <Panel className="flex h-full flex-col p-6 sm:p-7">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink/70">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-[1.15rem] leading-tight text-ink">Nothing is sold for you</h3>
              <p className="mt-2 text-[13px] leading-[1.6] text-ink/60">
                Borrowing does not liquidate your ASE to fund the loan. Collateral stays collateral
                until the position falls under the threshold.
              </p>
              <div className="mt-auto space-y-2 pt-6 text-[11px] text-ink/45">
                <div className="flex items-center justify-between border-t border-line-soft pt-2">
                  <span>Auto-selling</span>
                  <span className="text-ink/70">None</span>
                </div>
                <div className="flex items-center justify-between border-t border-line-soft pt-2">
                  <span>Rehypothecation</span>
                  <span className="text-ink/70">None</span>
                </div>
              </div>
            </Panel>
          </motion.div>

          {/* two second slots */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2"
          >
            <Panel className="flex h-full flex-col p-6 sm:p-7">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink/70">
                <Timer className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-[1.15rem] leading-tight text-ink">Rate changes follow blocks</h3>
              <p className="mt-2 text-[13px] leading-[1.6] text-ink/60">
                Asentum targets two-second slots. Utilisation, and therefore the rate, is read fresh
                every block rather than hourly.
              </p>
              <div className="mt-auto pt-6">
                <div className="tnum font-display text-[2.6rem] leading-none text-ink">2.0 s</div>
                <div className="mt-3 flex items-center gap-1" aria-hidden="true">
                  {Array.from({ length: 10 }).map((_, tick) => (
                    <span
                      key={tick}
                      className={`h-3.5 w-px ${tick === 9 ? 'bg-clay' : 'bg-ink/20'}`}
                    />
                  ))}
                </div>
              </div>
            </Panel>
          </motion.div>

          {/* readable contracts */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="md:col-span-2 lg:col-span-4"
          >
            <Panel className="flex h-full flex-col justify-between gap-6 p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-[1.3rem] leading-tight text-ink">Contracts you can actually read</h3>
                  <p className="mt-2.5 max-w-md text-[13.5px] leading-[1.6] text-ink/60">
                    Asentum stores contract source on-chain in plain JavaScript. The code that runs is
                    the code you can open — verified by a single hash comparison.
                  </p>
                </div>
                <Code2 className="hidden h-5 w-5 shrink-0 text-ink/25 sm:block" aria-hidden="true" />
              </div>

              <div className="overflow-x-auto rounded-lg border border-line-soft bg-bone/50 p-4">
                <pre className="text-[10.5px] leading-[1.75] text-ink/65">
                  <code>
                    {CODE.map((line, index) => (
                      <span key={line} className="block">
                        <span className="mr-3 inline-block w-4 select-none text-right text-ink/25">
                          {index + 1}
                        </span>
                        {line}
                      </span>
                    ))}
                  </code>
                </pre>
              </div>
            </Panel>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
