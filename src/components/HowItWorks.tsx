import { motion } from 'motion/react';
import { ArrowLeftRight, PiggyBank, Wallet } from 'lucide-react';
import { SectionHeading } from './ui/SectionHeading';
import { Panel } from './ui/Panel';

const STEPS = [
  {
    number: '01',
    title: 'Connect a wallet',
    description:
      'Connect an Asentum-native wallet. Contract execution and signatures use the native Asentum runtime.',
    detail: 'Native wallet · ML-DSA-65 signing',
    icon: Wallet,
  },
  {
    number: '02',
    title: 'Supply or borrow',
    description:
      'Supply an asset to its own lending market, or post a supported asset as collateral and borrow available liquidity from another market.',
    detail: '40–50% LTV · 55–65% liquidation threshold',
    icon: ArrowLeftRight,
  },
  {
    number: '03',
    title: 'Repay or withdraw',
    description:
      'Interest accrues with block time. Repay whenever you like, withdraw what is free, and keep your keys the whole time.',
    detail: 'No lockups · no custody',
    icon: PiggyBank,
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="ground-sage relative border-y border-line-soft py-20 lg:py-28"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 border-b border-line pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)] lg:items-end lg:gap-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <SectionHeading
              eyebrow="Mechanics"
              title={
                <>
                  Three moves,
                  <br />
                  <span className="italic text-clay">one market per asset.</span>
                </>
              }
            />
          </motion.div>

          <p className="max-w-sm text-[15px] leading-[1.65] text-ink/60">
            Each asset has its own lending market. The mechanics stay legible: what you supply, what
            you owe, and what you can withdraw are always on one screen.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.55, delay: index * 0.07, ease: [0.16, 1, 0.3, 1] }}
              >
                <Panel interactive className="group h-full p-6 sm:p-7">
                  <div className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-forest text-bone">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span className="tnum font-display text-[1.6rem] italic leading-none text-ink/15 transition-colors duration-300 group-hover:text-clay/40">
                      {step.number}
                    </span>
                  </div>

                  <h3 className="mt-6 text-[1.2rem] leading-tight text-ink">{step.title}</h3>
                  <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink/60">{step.description}</p>

                  <div className="mt-6 border-t border-line-soft pt-3.5 text-[10.5px] uppercase tracking-[0.08em] text-ink/40">
                    {step.detail}
                  </div>
                </Panel>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
