'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react';

interface HeroOrbitalIntroProps {
  onOpenApp: () => void;
}

const PROTOCOL_STEPS = [
  {
    id: 'supply',
    label: 'Supply',
    description: 'Deposit ASE or ARC-20 into the pool to earn variable on-chain yield.',
    href: '#live-market',
  },
  {
    id: 'collateral',
    label: 'Collateral',
    description: 'Your supplied balance automatically backs your borrowing power.',
    href: '#mechanics',
  },
  {
    id: 'borrow',
    label: 'Borrow',
    description: 'Draw liquidity up to 40–50% LTV with transparent rates.',
    href: '#simulator',
  },
] as const;

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * First-screen hero:
 * calm unified backdrop, restrained entrance choreography,
 * and an interactive borderless 3-step flow that explains Aselo at a glance.
 */
export default function HeroOrbitalIntro({ onOpenApp }: HeroOrbitalIntroProps) {
  const [hoveredStep, setHoveredStep] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const enter = (delay: number) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.65, delay, ease: EASE_OUT_EXPO },
        };

  return (
    <section className="relative flex min-h-[calc(100svh-84px)] w-full flex-col items-center justify-center overflow-hidden px-6 sm:px-10 py-16 sm:py-24">
      {/* Subtle centered ambient glow matching the rest of the page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[42%] -z-10 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(184,122,90,0.12) 0%, rgba(120,76,80,0.08) 24%, rgba(46,26,71,0.07) 44%, rgba(46,26,71,0.02) 60%, transparent 72%)',
        }}
      />

      {/* Quiet static architectural calibration lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <svg
          className="h-[640px] w-[640px] sm:h-[760px] sm:w-[1220px] shrink-0"
          viewBox="0 0 1220 760"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="hero-ring-copper"
              x1="250"
              y1="60"
              x2="970"
              y2="700"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#B87A5A" stopOpacity="0.24" />
              <stop offset="45%" stopColor="#F5F3EE" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#B87A5A" stopOpacity="0.20" />
            </linearGradient>
            <linearGradient
              id="hero-axis-fade"
              x1="0"
              y1="380"
              x2="1220"
              y2="380"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#B87A5A" stopOpacity="0" />
              <stop offset="16%" stopColor="#B87A5A" stopOpacity="0.20" />
              <stop offset="30%" stopColor="#B87A5A" stopOpacity="0" />
              <stop offset="70%" stopColor="#B87A5A" stopOpacity="0" />
              <stop offset="84%" stopColor="#B87A5A" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#B87A5A" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Outer precision ring */}
          <circle cx="610" cy="360" r="345" stroke="url(#hero-ring-copper)" strokeWidth="1" />

          {/* Inner dashed calibration ring */}
          <circle
            cx="610"
            cy="360"
            r="278"
            stroke="#F5F3EE"
            strokeOpacity="0.06"
            strokeWidth="1"
            strokeDasharray="2 10"
          />

          {/* Horizontal framing hairlines */}
          <line x1="0" y1="360" x2="1220" y2="360" stroke="url(#hero-axis-fade)" strokeWidth="1" />

          {/* Cardinal calibration ticks */}
          <line x1="610" y1="7" x2="610" y2="23" stroke="#B87A5A" strokeOpacity="0.4" strokeWidth="1" />
          <line x1="257" y1="360" x2="273" y2="360" stroke="#B87A5A" strokeOpacity="0.4" strokeWidth="1" />
          <line x1="947" y1="360" x2="963" y2="360" stroke="#B87A5A" strokeOpacity="0.4" strokeWidth="1" />
        </svg>
      </div>

      {/* Centered Clear Value Proposition & Actions */}
      <div className="relative z-10 mx-auto flex max-w-[820px] flex-col items-center text-center">
        <motion.h1
          {...enter(0)}
          className="mb-6 text-[46px] sm:text-[68px] lg:text-[82px] font-light tracking-[-0.038em] leading-[1.01] text-[#F5F3EE] [text-wrap:balance]"
        >
          Lend and borrow
          <br />
          on{' '}
          <span className="text-[#B87A5A] transition-colors duration-500 hover:text-[#d09070]">
            Asentum.
          </span>
        </motion.h1>

        <motion.p
          {...enter(0.08)}
          className="mb-10 max-w-[540px] text-[16px] sm:text-[18px] leading-[1.6] text-[#ABA69D]"
        >
          Non-custodial lending protocol. Supply ASE or ARC-20 to earn variable yield, and borrow against your supplied balance at 40–50% LTV.
        </motion.p>

        <motion.div
          {...enter(0.16)}
          className="flex flex-wrap items-center justify-center gap-6 sm:gap-8"
        >
          <button
            type="button"
            onClick={onOpenApp}
            className="group inline-flex items-center gap-2 rounded-[6px] bg-[#F5F3EE] px-7 py-3.5 font-mono text-xs font-medium uppercase tracking-[0.06em] text-[#0A0A0F] transition-all duration-300 hover:bg-[#F5F3EE]/95 hover:shadow-[0_8px_28px_rgba(184,122,90,0.22)] cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
          >
            <span>Open App</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </button>

          <a
            href="#live-market"
            className="group inline-flex items-center gap-2 border-b border-[#B87A5A]/50 px-1 py-3.5 font-mono text-xs uppercase tracking-[0.06em] text-[#F5F3EE] transition-colors hover:border-[#B87A5A] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
          >
            <span>See Live Rates</span>
            <ArrowDown
              className="h-3.5 w-3.5 text-[#B87A5A] transition-transform duration-300 group-hover:translate-y-0.5"
              aria-hidden="true"
            />
          </a>
        </motion.div>

        {/* Interactive borderless 3-step flow with gliding copper hairline */}
        <motion.div
          {...enter(0.24)}
          onMouseLeave={() => setHoveredStep(null)}
          className="mt-14 sm:mt-16 grid w-full max-w-[780px] grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-10 border-t border-[#B87A5A]/15 text-left"
        >
          {PROTOCOL_STEPS.map((step, index) => {
            const isHovered = hoveredStep === step.id;
            return (
              <a
                key={step.id}
                href={step.href}
                onMouseEnter={() => setHoveredStep(step.id)}
                onFocus={() => setHoveredStep(step.id)}
                onBlur={() => setHoveredStep(null)}
                className="group relative block pt-7 pb-2 focus-visible:outline-none"
              >
                {isHovered && (
                  <motion.span
                    layoutId="hero-step-trace"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute -top-[1px] left-0 right-0 h-[1.5px] bg-[#B87A5A]"
                  />
                )}

                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[11px] uppercase tracking-[0.16em] transition-colors duration-200 ${
                      isHovered ? 'text-[#F5F3EE]' : 'text-[#B87A5A]'
                    }`}
                  >
                    {step.label}
                  </span>
                  {index < PROTOCOL_STEPS.length - 1 && (
                    <ArrowRight
                      aria-hidden="true"
                      className={`hidden sm:block h-3.5 w-3.5 transition-all duration-200 ${
                        isHovered
                          ? 'translate-x-1 text-[#B87A5A] opacity-100'
                          : 'text-[#9E9A93] opacity-40'
                      }`}
                    />
                  )}
                </div>

                <p className="text-sm leading-relaxed text-[#9E9A93] transition-colors duration-200 group-hover:text-[#D7D2C8]">
                  {step.description}
                </p>
              </a>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
