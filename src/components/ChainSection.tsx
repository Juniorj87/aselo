import { motion } from 'motion/react';

const FACTS = [
  { value: '2 s', label: 'Target slot' },
  { value: '100', label: 'Signing seats per epoch' },
  { value: 'ML-DSA-65', label: 'Signature scheme' },
  { value: '1423', label: 'Chain ID' },
];

export function ChainSection() {
  return (
    <section aria-label="The Asentum network" className="relative overflow-hidden bg-forest text-bone">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-32 h-[420px] w-[420px] rounded-full bg-clay/15 blur-[120px]"
      />

      <div className="relative mx-auto max-w-6xl px-5 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:gap-16">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
              <span className="stamp text-bone/50">The chain underneath</span>
            </div>
            <p className="mt-5 max-w-xl font-display text-[1.75rem] leading-[1.22] text-bone sm:text-[2.1rem]">
              Post-quantum from the genesis block, JavaScript all the way down.
            </p>
          </div>

          <p className="max-w-sm text-[13.5px] leading-relaxed text-bone/55 lg:justify-self-end">
            ASELO settles on Asentum. Every deposit, borrow and repayment is a transaction on that
            network — no bridge, no wrapped custody.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-line-light pt-8 sm:grid-cols-4 lg:gap-x-10">
          {FACTS.map((fact, index) => (
            <motion.div
              key={fact.label}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.5, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="tnum text-[1.7rem] font-medium leading-none text-bone">
                {fact.value}
              </div>
              <div className="mt-2.5 text-[11px] leading-snug text-bone/55">{fact.label}</div>
            </motion.div>
          ))}
        </div>

        <p className="mt-9 text-[11px] text-bone/45">
          Network parameters as published by Asentum. They describe the underlying chain, not ASELO
          protocol metrics.
        </p>
      </div>
    </section>
  );
}
