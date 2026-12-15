'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  generateKinkCurvePoints,
  type MarketRates,
} from '../../lib/aselo-market';

interface MarketTypographyStatsProps {
  utilisationPct: number;
  onUtilisationChange: (value: number) => void;
  rates: MarketRates;
}

export default function MarketTypographyStats({
  utilisationPct,
  onUtilisationChange,
  rates,
}: MarketTypographyStatsProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const showSparkline = hovered || pinned;

  const curvePoints = useMemo(() => generateKinkCurvePoints(4), []);

  const sparkline = useMemo(() => {
    const w = 360;
    const h = 58;
    const maxApr = 60;

    const coords = curvePoints.map((pt) => {
      const x = (pt.utilisationPct / 100) * w;
      const y = h - 6 - (Math.min(maxApr, pt.borrowAprPct) / maxApr) * (h - 14);
      return { x, y };
    });

    const path = coords
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const activeX = (rates.utilisationPct / 100) * w;
    const activeY =
      h - 6 - (Math.min(maxApr, rates.borrowAprPct) / maxApr) * (h - 14);

    return { w, h, path, activeX, activeY };
  }, [curvePoints, rates]);

  return (
    <section id="rates" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-16 sm:space-y-20">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE] max-w-lg [text-wrap:balance]">
            Rate model and utilisation.
          </h2>
          <p className="max-w-sm text-sm text-[#9E9A93] leading-relaxed">
            ASE is the native market. ARC-20 assets have their own liquidity pools and rate curves, and supplied tokens also back your borrow limit.
          </p>
        </div>

        {/* Dominant Pure Typography Numbers */}
        <div className="space-y-12 sm:space-y-14">
          {/* 1. Supply APR */}
          <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4 border-b border-[#B87A5A]/20 pb-10">
            <p
              data-testid="supply-apr-value"
              className="font-mono text-5xl sm:text-7xl lg:text-[84px] font-light tracking-tight text-[#F5F3EE] tabular-nums"
            >
              {rates.supplyAprPct.toFixed(2)}
              <span className="text-2xl sm:text-3xl text-[#B87A5A] ml-1">%</span>
            </p>
            <div className="md:text-right space-y-1 max-w-sm">
              <p className="text-sm font-medium text-[#F5F3EE]">
                Supply APR · modelled
              </p>
              <p className="text-xs text-[#9E9A93]">
                Contract formula at {rates.utilisationPct}% utilisation; not a live quote.
              </p>
            </div>
          </div>

          {/* 2. Borrow APR */}
          <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4 border-b border-[#B87A5A]/20 pb-10">
            <p
              data-testid="borrow-apr-value"
              className="font-mono text-5xl sm:text-7xl lg:text-[84px] font-light tracking-tight text-[#F5F3EE] tabular-nums"
            >
              {rates.borrowAprPct.toFixed(2)}
              <span className="text-2xl sm:text-3xl text-[#B87A5A] ml-1">%</span>
            </p>
            <div className="md:text-right space-y-1 max-w-sm">
              <p className="text-sm font-medium text-[#F5F3EE]">Borrow APR</p>
              <p className="text-xs text-[#9E9A93]">
                {rates.isAboveKink
                  ? 'Above 80% kink — steep borrowing slope active.'
                  : 'Below 80% kink; live market rates are read in the app.'}
              </p>
            </div>
          </div>

          {/* 3. Utilisation — Hover / Tap reveals borderless interactive sparkline */}
          <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className="border-b border-[#B87A5A]/20 pb-10"
          >
            <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4">
              <button
                type="button"
                onClick={() => setPinned((prev) => !prev)}
                aria-expanded={showSparkline}
                aria-label="Inspect pool utilisation sparkline"
                className="group text-left cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
              >
                <span
                  data-testid="utilisation-value"
                  className={`font-mono text-5xl sm:text-7xl lg:text-[84px] font-light tracking-tight tabular-nums transition-colors duration-300 ${
                    showSparkline ? 'text-[#B87A5A]' : 'text-[#F5F3EE]'
                  }`}
                >
                  {rates.utilisationPct}
                  <span className="text-2xl sm:text-3xl text-[#B87A5A] ml-1">%</span>
                </span>
                <span className="mt-2 block font-mono text-[11px] text-[#6E6A64] group-hover:text-[#B87A5A] transition-colors">
                  {showSparkline
                    ? 'Utilisation curve active · scrub below'
                    : 'Hover or tap to inspect utilisation curve'}
                </span>
              </button>

              <div className="md:text-right space-y-1 max-w-sm">
                <p className="text-sm font-medium text-[#F5F3EE]">Utilisation</p>
                <p className="text-xs text-[#9E9A93]">
                  Share of supplied ASE currently lent out across the core pool.
                </p>
              </div>
            </div>

            {/* Borderless Background-less Sparkline revealed on hover or tap */}
            <AnimatePresence>
              {showSparkline && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.2 }}
                  className="mt-8 max-w-md space-y-3"
                >
                  <svg
                    viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}
                    className="w-full h-14 overflow-visible"
                    role="img"
                    aria-label="Utilisation rate sparkline showing 80% kink"
                  >
                    <defs>
                      <linearGradient
                        id="sparklineGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#B87A5A" />
                        <stop offset="100%" stopColor="#F5F3EE" />
                      </linearGradient>
                    </defs>
                    <path
                      d={sparkline.path}
                      fill="none"
                      stroke="url(#sparklineGrad)"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={sparkline.activeX}
                      cy={sparkline.activeY}
                      r="3.5"
                      fill="#F5F3EE"
                      stroke="#B87A5A"
                      strokeWidth="1.5"
                    />
                  </svg>

                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[11px] text-[#9E9A93]">
                      <label htmlFor="utilisation-slider">
                        Test utilisation
                      </label>
                      <span className="text-[#B87A5A] tabular-nums">
                        {rates.utilisationPct}% (80% kink)
                      </span>
                    </div>
                    <input
                      id="utilisation-slider"
                      type="range"
                      min={5}
                      max={95}
                      step={1}
                      value={utilisationPct}
                      onChange={(e) =>
                        onUtilisationChange(Number(e.target.value))
                      }
                      className="copper-scrub w-full"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Minimal Risk Parameters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 pt-2">
          <div>
            <p className="font-mono text-lg sm:text-xl text-[#F5F3EE] tabular-nums">
              40–50%
            </p>
            <p className="mt-1 text-xs text-[#6E6A64]">Supply LTV (ASE 50% for token borrows)</p>
          </div>
          <div>
            <p className="font-mono text-lg sm:text-xl text-[#F5F3EE] tabular-nums">
              55–65%
            </p>
            <p className="mt-1 text-xs text-[#6E6A64]">Liquidation threshold</p>
          </div>
          <div>
            <p className="font-mono text-lg sm:text-xl text-[#F5F3EE] tabular-nums">
              5%
            </p>
            <p className="mt-1 text-xs text-[#6E6A64]">Liquidation penalty</p>
          </div>
          <div>
            <p className="font-mono text-lg sm:text-xl text-[#F5F3EE] tabular-nums">
              10%
            </p>
            <p className="mt-1 text-xs text-[#6E6A64]">Reserve factor</p>
          </div>
        </div>
      </div>
    </section>
  );
}
