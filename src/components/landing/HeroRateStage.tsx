'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useSpring, useTransform } from 'motion/react';
import MagneticLink from './MagneticLink';
import { type MarketActionMode, type MarketRates } from '../../lib/aselo-market';

interface HeroRateStageProps {
  mode: MarketActionMode;
  onModeChange: (mode: MarketActionMode) => void;
  rates: MarketRates;
  utilisationPct: number;
  onUtilisationChange: (pct: number) => void;
  onActionSelect: (mode: MarketActionMode) => void;
}

const SAMPLE_BALANCE = 1000; // ASE used for the live accrual readout
const TICKS = Array.from({ length: 41 }, (_, i) => i);

/**
 * The market as the hero, not a card next to it:
 * a giant rate figure, a ruler you drag to move pool usage,
 * and a counter that ticks while you read.
 */
export default function HeroRateStage({
  mode,
  onModeChange,
  rates,
  utilisationPct,
  onUtilisationChange,
  onActionSelect,
}: HeroRateStageProps) {
  const isSupply = mode === 'supply';
  const ratePct = isSupply ? rates.supplyAprPct : rates.borrowAprPct;

  // Spring keeps the figure from snapping when the ruler moves.
  const spring = useSpring(ratePct, { stiffness: 140, damping: 22, mass: 0.6 });
  const [shown, setShown] = useState(ratePct);
  const shownText = useTransform(spring, (v) => v.toFixed(2));

  useEffect(() => {
    spring.set(ratePct);
  }, [ratePct, spring]);

  useEffect(() => {
    const stop = shownText.on('change', (v) => setShown(Number(v)));
    return () => stop();
  }, [shownText]);

  // Live accrual on a 1,000 ASE position.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const id = window.setInterval(() => {
      setElapsed((performance.now() - started) / 1000);
    }, 120);
    return () => window.clearInterval(id);
  }, []);

  const perSecond = (SAMPLE_BALANCE * (rates.supplyAprPct / 100)) / 365 / 86400;
  const accrued = perSecond * elapsed;

  const whole = String(shown).split('.')[0] ?? '0';
  const frac = (shown.toFixed(2).split('.')[1] ?? '00').toString();
  const activeTick = Math.round((utilisationPct / 100) * (TICKS.length - 1));

  const dragRef = useRef<HTMLDivElement>(null);

  return (
    <section
      id="live-market"
      className="relative mx-auto max-w-[1220px] scroll-mt-8 px-6 sm:px-10 pt-10 sm:pt-14 pb-20 sm:pb-24"
    >
      {/* Instrument glow behind the figure (native-resolution smooth falloff) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[42%] top-[26%] -z-10 h-[540px] w-[540px] -translate-x-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(184,122,90,0.16) 0%, rgba(184,122,90,0.08) 25%, rgba(184,122,90,0.025) 48%, transparent 70%)',
        }}
      />

      {/* Row of live facts, not tiles */}
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#B87A5A]/15 pb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#6E6A64]">
        <span className="text-[#B87A5A]">Live ASE market</span>
        <span>Asentum testnet · chain 1423</span>
      </div>

      {/* Headline stays small so the number can be the picture */}
      <div className="mt-8 sm:mt-10 max-w-[640px]">
        <h2 className="text-[34px] sm:text-[52px] font-light tracking-[-0.035em] leading-[1.04] text-[#F5F3EE] [text-wrap:balance]">
          Put your ASE to work.
        </h2>
      </div>

      <div className="mt-8 sm:mt-10 grid grid-cols-1 lg:grid-cols-12 items-end gap-x-10 gap-y-10">
        {/* The figure */}
        <div className="lg:col-span-8 flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="flex items-end leading-[0.78]">
            <motion.span
              key={mode}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="font-light tabular-nums tracking-[-0.06em] text-[#F5F3EE] text-[clamp(96px,15vw,220px)]"
            >
              {whole}
            </motion.span>
            <span
              aria-hidden="true"
              className="font-light tabular-nums tracking-[-0.06em] text-[clamp(96px,15vw,220px)] text-transparent [-webkit-text-stroke:1.5px_rgba(184,122,90,0.85)]"
            >
              .{frac}
            </span>
            <span className="ml-2 mb-3 sm:mb-6 font-mono text-sm sm:text-base uppercase tracking-[0.16em] text-[#B87A5A]">
              % apr
            </span>
          </div>

          {/* Mode as plain words, sitting on the figure */}
          <div className="flex w-full sm:w-auto items-center gap-5 pb-0 sm:pb-8 font-mono text-[11px] uppercase tracking-[0.16em]">
            {(['supply', 'borrow'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModeChange(tab)}
                  className={`cursor-pointer pb-1 transition-colors focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A] ${
                    active
                      ? 'text-[#F5F3EE] border-b border-[#B87A5A]'
                      : 'text-[#6E6A64] hover:text-[#9E9A93]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Explanation lives beside the figure, not above it */}
        <div className="lg:col-span-4 space-y-6">
          <p className="text-sm sm:text-base font-light text-[#9E9A93] leading-relaxed">
            Supply ASE, earn yield. Supply tokens as collateral to borrow ASE, or borrow tokens against your ASE. The rate is real: move the pool usage and watch it
            react.
          </p>

          <p className="font-mono text-[11px] leading-relaxed tracking-[0.06em] text-[#9E9A93]">
            <span className="tabular-nums text-[#B87A5A]">1,000 ASE</span> supplied earns{' '}
            <span className="tabular-nums text-[#F5F3EE]">{accrued.toFixed(7)} ASE</span>
            <span className="text-[#6E6A64]"> while you read this</span>
          </p>

          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <MagneticLink onClick={() => onActionSelect(mode)} showArrow className="text-lg font-normal">
              {isSupply ? 'Supply ASE' : 'Borrow ASE'}
            </MagneticLink>
            <MagneticLink
              href="#rates"
              lineColor="bone"
              className="text-base font-light text-[#9E9A93]"
            >
              Explore Markets
            </MagneticLink>
          </div>
        </div>
      </div>

      {/* The ruler: drag pool usage, the figure follows */}
      <div className="mt-10 sm:mt-12" ref={dragRef}>
        <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-[#6E6A64]">
          <span>Pool usage</span>
          <span className="tabular-nums text-[#F5F3EE]">{utilisationPct.toFixed(0)}%</span>
        </div>

        <div className="relative mt-2">
          {/* Marker that shows the value, not just a hidden slider */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-1 bottom-0 z-10 w-[1px] bg-[#F5F3EE]"
            style={{ left: `calc(${utilisationPct}% - 0.5px)` }}
          >
            <span className="absolute -left-[3px] -top-[3px] h-[7px] w-[7px] rounded-full bg-[#F5F3EE]" />
          </div>

          <div aria-hidden="true" className="flex h-9 items-end justify-between">
            {TICKS.map((tick) => {
              const major = tick % 5 === 0;
              const passed = tick <= activeTick;
              return (
                <span
                  key={tick}
                  className={`w-[1px] transition-colors duration-200 ${
                    major ? 'h-5' : 'h-2.5'
                  } ${passed ? 'bg-[#B87A5A]' : 'bg-[#B87A5A]/20'}`}
                />
              );
            })}
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={utilisationPct}
            aria-label="Pool usage percentage"
            onChange={(e) => onUtilisationChange(Number(e.target.value))}
            className="absolute inset-0 h-9 w-full cursor-ew-resize appearance-none bg-transparent opacity-0 focus-visible:opacity-0"
          />
          <div aria-hidden="true" className="h-[1px] w-full bg-[#B87A5A]/20" />
        </div>

        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E6A64]">
          {rates.isAboveKink ? 'Above the kink — borrow rate climbs fast' : 'Below the kink — rate rises gently'}
        </p>
      </div>
    </section>
  );
}
