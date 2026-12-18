'use client';

import { ArrowDown, ArrowUpRight } from 'lucide-react';

interface HeroOrbitalIntroProps {
  onOpenApp: () => void;
}

/**
 * First-screen centered hero with static precision orbital geometry.
 * Sits above HeroRateStage (#live-market) without altering the site's palette or typography.
 */
export default function HeroOrbitalIntro({ onOpenApp }: HeroOrbitalIntroProps) {
  return (
    <section className="relative flex min-h-[calc(100svh-84px)] w-full items-center justify-center overflow-hidden px-6 sm:px-10 py-16 sm:py-20">
      {/* Subtle centered instrument glow (native-resolution smooth falloff) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[660px] w-[660px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(184,122,90,0.11) 0%, rgba(120,76,80,0.09) 22%, rgba(46,26,71,0.08) 42%, rgba(46,26,71,0.03) 58%, transparent 72%)',
        }}
      />

      {/* Static Precision Orbital Decoration */}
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
              <stop offset="0%" stopColor="#B87A5A" stopOpacity="0.28" />
              <stop offset="45%" stopColor="#F5F3EE" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#B87A5A" stopOpacity="0.22" />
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
              <stop offset="18%" stopColor="#B87A5A" stopOpacity="0.22" />
              <stop offset="32%" stopColor="#B87A5A" stopOpacity="0" />
              <stop offset="68%" stopColor="#B87A5A" stopOpacity="0" />
              <stop offset="82%" stopColor="#B87A5A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#B87A5A" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Outer precision ring */}
          <circle cx="610" cy="380" r="345" stroke="url(#hero-ring-copper)" strokeWidth="1" />

          {/* Inner dashed calibration ring */}
          <circle
            cx="610"
            cy="380"
            r="278"
            stroke="#F5F3EE"
            strokeOpacity="0.07"
            strokeWidth="1"
            strokeDasharray="2 10"
          />

          {/* Subtle diagonal arc */}
          <path
            d="M 165 510 A 475 475 0 0 1 1055 250"
            stroke="#B87A5A"
            strokeOpacity="0.14"
            strokeWidth="1"
          />

          {/* Horizontal framing hairlines */}
          <line x1="0" y1="380" x2="1220" y2="380" stroke="url(#hero-axis-fade)" strokeWidth="1" />

          {/* Static cardinal calibration ticks */}
          <line x1="610" y1="27" x2="610" y2="43" stroke="#B87A5A" strokeOpacity="0.45" strokeWidth="1" />
          <line x1="610" y1="717" x2="610" y2="733" stroke="#B87A5A" strokeOpacity="0.45" strokeWidth="1" />
          <line x1="257" y1="380" x2="273" y2="380" stroke="#B87A5A" strokeOpacity="0.45" strokeWidth="1" />
          <line x1="947" y1="380" x2="963" y2="380" stroke="#B87A5A" strokeOpacity="0.45" strokeWidth="1" />

          {/* Static orbital nodes */}
          <circle cx="854" cy="136" r="3" fill="#B87A5A" fillOpacity="0.85" />
          <circle cx="854" cy="136" r="8" stroke="#B87A5A" strokeOpacity="0.25" strokeWidth="1" />

          <circle cx="322" cy="570" r="2.5" fill="#F5F3EE" fillOpacity="0.55" />
          <circle cx="322" cy="570" r="7" stroke="#F5F3EE" strokeOpacity="0.14" strokeWidth="1" />
        </svg>
      </div>

      {/* Centered Hero Copy & Actions */}
      <div className="relative z-10 mx-auto flex max-w-[780px] flex-col items-center text-center">
        <div className="mb-6 inline-flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.22em] text-[#B87A5A]">
          <span
            aria-hidden="true"
            className="h-[5px] w-[5px] rounded-full bg-[#B87A5A] shadow-[0_0_10px_rgba(184,122,90,0.8)]"
          />
          <span>Asentum Testnet · Chain 1423</span>
        </div>

        <h1 className="mb-6 text-[44px] sm:text-[62px] lg:text-[68px] font-light tracking-[-0.038em] leading-[1.03] text-[#F5F3EE] [text-wrap:balance]">
          Markets for
          <br />
          <span className="text-[#B87A5A]">digital</span> capital.
        </h1>

        <p className="mb-9 max-w-[540px] text-[16px] sm:text-[17px] leading-[1.6] text-[#9E9A93]">
          Non-custodial lending on Asentum. Supply ASE or ARC-20 assets for variable yield — your supplied balance is the collateral. Borrow against it at 40–50% LTV with deterministic on-chain rates.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-7">
          <button
            type="button"
            onClick={onOpenApp}
            className="inline-flex items-center gap-2 rounded-[6px] bg-[#F5F3EE] px-6 py-3 font-mono text-xs font-medium uppercase tracking-[0.06em] text-[#0A0A0F] transition-colors hover:bg-[#F5F3EE]/90 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
          >
            <span>Open App</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <a
            href="#live-market"
            className="inline-flex items-center gap-2 border-b border-[#B87A5A]/45 px-1 py-3 font-mono text-xs uppercase tracking-[0.06em] text-[#F5F3EE] transition-colors hover:border-[#B87A5A] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
          >
            <span>Live ASE Market</span>
            <ArrowDown className="h-3.5 w-3.5 text-[#B87A5A]" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
