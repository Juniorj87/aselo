'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';

const CAPITAL_STEPS = [
  {
    index: '01',
    title: 'Supply',
    indentClass: 'md:pl-0',
    description:
      'ASE leaves your wallet and enters the market. Supplied ASE earns variable yield and also backs token borrows at 50% LTV.',
    metric: 'Variable APR',
    caption: 'derived from market utilisation',
  },
  {
    index: '02',
    title: 'Utilise',
    indentClass: 'md:pl-16 lg:pl-28',
    description:
      'Borrowers draw from the shared pool. Pool utilisation sets the rate both sides pay in real time.',
    metric: '90% ceiling',
    caption: 'maximum post-borrow utilisation',
  },
  {
    index: '03',
    title: 'Borrow',
    indentClass: 'md:pl-32 lg:pl-56',
    description:
      'Supplied tokens stay in your position as collateral. Borrowed ASE or tokens settle directly to your wallet, no sale required.',
    metric: '40–50% LTV',
    caption: 'asset-specific loan-to-value',
  },
] as const;

export default function CapitalFlowScroll() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.8', 'end 0.55'],
  });

  const pathLength = useTransform(scrollYProgress, [0, 1], [0.18, 1]);

  return (
    <section
      id="mechanics"
      ref={sectionRef}
      className="relative py-28 sm:py-36"
    >
      <div className="mx-auto max-w-[1220px] px-6 sm:px-10">
        <div className="max-w-2xl space-y-5">
          <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE] [text-wrap:balance]">
            How liquidity moves through the pool.
          </h2>
          <p className="text-base sm:text-lg text-[#9E9A93] leading-relaxed">
            Deposited ASE and ARC-20 tokens move across three on-chain states, so every balance and rate stays verifiable.
          </p>
        </div>

        {/* Continuous Flowing Copper-to-Bone SVG Path */}
        <div className="my-14 sm:my-20 overflow-visible">
          <svg
            viewBox="0 0 1120 140"
            fill="none"
            className="w-full h-24 sm:h-32 overflow-visible"
            role="img"
            aria-label="Continuous capital flow path across Supply, Utilise, and Borrow"
          >
            <defs>
              <linearGradient
                id="copperToBoneGradient"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#B87A5A" />
                <stop offset="55%" stopColor="#D8B69F" />
                <stop offset="100%" stopColor="#F5F3EE" />
              </linearGradient>
            </defs>

            {/* Faint base trace */}
            <path
              d="M 10 96 C 210 18, 340 126, 560 66 C 770 10, 910 116, 1110 38"
              stroke="rgba(184, 122, 90, 0.16)"
              strokeWidth="1"
            />

            {/* Scroll-driven animated copper-to-white path */}
            <motion.path
              d="M 10 96 C 210 18, 340 126, 560 66 C 770 10, 910 116, 1110 38"
              stroke="url(#copperToBoneGradient)"
              strokeWidth="1.75"
              strokeLinecap="round"
              style={{ pathLength }}
            />

            <circle cx="10" cy="96" r="3" fill="#B87A5A" />
            <circle cx="560" cy="66" r="3" fill="#D8B69F" />
            <circle cx="1110" cy="38" r="3" fill="#F5F3EE" />
          </svg>
        </div>

        {/* Stepped Indented Typographic Stages (No bullet markers) */}
        <div className="space-y-14 sm:space-y-16">
          {CAPITAL_STEPS.map((step) => (
            <div
              key={step.index}
              className={`${step.indentClass} transition-all`}
            >
              <div className="max-w-xl space-y-3 border-b border-[#B87A5A]/15 pb-8">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <h3 className="text-2xl sm:text-4xl font-light tracking-tight text-[#F5F3EE]">
                    {step.title}
                  </h3>
                  <div className="text-right">
                    <span className="font-mono text-sm sm:text-base text-[#B87A5A] tabular-nums">
                      {step.metric}
                    </span>
                  </div>
                </div>
                <p className="text-sm sm:text-base text-[#9E9A93] leading-relaxed">
                  {step.description}
                </p>
                <p className="font-mono text-xs text-[#6E6A64]">
                  {step.caption}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
