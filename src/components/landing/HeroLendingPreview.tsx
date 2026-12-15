'use client';

import { motion, AnimatePresence } from 'motion/react';
import MagneticLink from './MagneticLink';
import { type MarketActionMode, type MarketRates } from '../../lib/aselo-market';

interface HeroLendingPreviewProps {
  mode: MarketActionMode;
  onModeChange: (mode: MarketActionMode) => void;
  rates: MarketRates;
  onActionSelect: (mode: MarketActionMode) => void;
}

export default function HeroLendingPreview({
  mode,
  onModeChange,
  rates,
  onActionSelect,
}: HeroLendingPreviewProps) {
  const isSupply = mode === 'supply';
  const ratePct = isSupply ? rates.supplyAprPct : rates.borrowAprPct;

  return (
    <div className="w-full max-w-[420px] lg:ml-auto rounded-xl border border-[#B87A5A]/25 bg-[#121018]/70 p-6 sm:p-7 space-y-6 backdrop-blur-sm">
      {/* One label: what market this is */}
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#6E6A64]">
        ASE market
      </p>

      {/* Small segmented switch keeps the two numbers apart without a table */}
      <div
        role="tablist"
        aria-label="Lending operations"
        className="inline-flex rounded-full border border-[#B87A5A]/25 p-0.5"
      >
        {(['supply', 'borrow'] as const).map((tab) => {
          const active = mode === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(tab)}
              className={`relative rounded-full px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#B87A5A] ${
                active ? 'text-[#0A0A0F]' : 'text-[#9E9A93] hover:text-[#F5F3EE]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="hero-lending-pill"
                  transition={{ duration: 0.22 }}
                  className="absolute inset-0 rounded-full bg-[#B87A5A]"
                />
              )}
              <span className="relative">{tab}</span>
            </button>
          );
        })}
      </div>

      {/* One number. The benefit, not a data table. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="space-y-2"
        >
          <p className="text-base font-light text-[#9E9A93]">
            {isSupply ? 'Earn on the ASE you hold' : 'Borrow tokens against your ASE'}
          </p>
          <p className="font-mono text-4xl sm:text-5xl font-light tracking-tight tabular-nums text-[#F5F3EE]">
            {ratePct.toFixed(2)}%
            <span className="ml-2 align-middle text-xs uppercase tracking-[0.14em] text-[#6E6A64]">
              APY
            </span>
          </p>
          <p className="text-xs text-[#6E6A64]">Rate moves with pool usage.</p>
        </motion.div>
      </AnimatePresence>

      <div className="pt-1">
        <MagneticLink
          onClick={() => onActionSelect(mode)}
          showArrow
          className="text-base font-normal"
        >
          {isSupply ? 'Supply ASE' : 'Borrow ASE'}
        </MagneticLink>
      </div>
    </div>
  );
}
