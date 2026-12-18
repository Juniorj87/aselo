import { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import MagneticLink from './MagneticLink';
import { COLLATERAL_ASSETS } from '../../lib/assets';
import {
  calculateSupplyProjection,
  calculateBorrowPosition,
  formatAseAmount,
  type MarketActionMode,
  type MarketRates,
} from '../../lib/aselo-market';

interface QuantumSimulatorProps {
  mode: MarketActionMode;
  onModeChange: (mode: MarketActionMode) => void;
  rates: MarketRates;
  onOpenApp: () => void;
}

const PRESETS = [500, 1000, 2000, 5000] as const;
const INITIAL_BALANCE_ASE = 0;
// Example ASE value of supplied ARC-20 collateral. Borrowing ASE needs token
// collateral: native ASE supply backs token borrows only, not an ASE borrow.
const DEMO_COLLATERAL_ASE = 12480;

export default function QuantumSimulator({
  mode,
  onModeChange,
  rates,
  onOpenApp,
}: QuantumSimulatorProps) {
  const [balanceAse, setBalanceAse] = useState(INITIAL_BALANCE_ASE);
  const [borrowedAse, setBorrowedAse] = useState(0);
  const [selectedSymbol, setSelectedSymbol] = useState(COLLATERAL_ASSETS[0]?.symbol ?? 'AURA');
  const [amountInput, setAmountInput] = useState('1,000.00');
  const [receipt, setReceipt] = useState<string | null>(null);

  const selectedAsset = useMemo(
    () => COLLATERAL_ASSETS.find((a) => a.symbol === selectedSymbol) ?? COLLATERAL_ASSETS[0],
    [selectedSymbol]
  );

  const ltvPct = selectedAsset ? selectedAsset.ltvBps / 100 : 50;
  const liqThresholdPct = selectedAsset ? selectedAsset.liqThresholdBps / 100 : 65;

  const numericAmount = useMemo(() => {
    const cleaned = Number(amountInput.replace(/,/g, '').trim());
    return Number.isFinite(cleaned) && cleaned > 0 ? cleaned : 0;
  }, [amountInput]);

  const projectedSupplyTotal = balanceAse + (mode === 'supply' ? numericAmount : 0);

  const supplyProj = useMemo(
    () => calculateSupplyProjection(projectedSupplyTotal, rates.supplyAprPct, 30),
    [projectedSupplyTotal, rates.supplyAprPct]
  );

  const annualSupplyYieldAse = useMemo(
    () => Math.round(projectedSupplyTotal * (rates.supplyAprPct / 100) * 100) / 100,
    [projectedSupplyTotal, rates.supplyAprPct]
  );

  const borrowPos = useMemo(
    () => calculateBorrowPosition(DEMO_COLLATERAL_ASE, ltvPct, liqThresholdPct, borrowedAse),
    [ltvPct, liqThresholdPct, borrowedAse]
  );

  const availableBorrowAse = Math.max(0, borrowPos.maxBorrowAse - borrowedAse);
  const projectedDebtAse = borrowedAse + (mode === 'borrow' ? numericAmount : 0);
  const remainingBorrowAse = Math.max(0, borrowPos.maxBorrowAse - projectedDebtAse);
  const projectedHf =
    projectedDebtAse > 0
      ? Math.round((borrowPos.liquidationThresholdAse / projectedDebtAse) * 100) / 100
      : 99.9;
  const annualBorrowCostAse =
    Math.round(projectedDebtAse * (rates.borrowAprPct / 100) * 100) / 100;

  const sparkPath = useMemo(() => {
    const s = supplyProj.dailySeries;
    if (s.length < 2) return '';
    const first = s[0];
    const last = s[s.length - 1];
    const span = Math.max(1, last - first);
    const w = 540;
    const h = 76;

    return s
      .map((val, idx) => {
        const x = (idx / (s.length - 1)) * w;
        const y = h - 10 - ((val - first) / span) * (h - 22);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [supplyProj.dailySeries]);

  const handleAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) return;

    if (mode === 'supply') {
      setBalanceAse((prev) => prev + numericAmount);
      setReceipt(
        `+${formatAseAmount(numericAmount)} ASE supplied · +${formatAseAmount(
          Math.round(numericAmount * (rates.supplyAprPct / 100) * 100) / 100
        )} ASE/yr`
      );
    } else {
      const draw = Math.min(numericAmount, availableBorrowAse);
      if (draw <= 0) {
        setReceipt(`Borrow ceiling reached at ${ltvPct.toFixed(0)}% LTV (supplied ${selectedSymbol} collateral)`);
        return;
      }
      const nextDebt = borrowedAse + draw;
      const nextHf = borrowPos.liquidationThresholdAse / nextDebt;
      setBorrowedAse(nextDebt);
      setReceipt(
        `${formatAseAmount(draw)} ASE drawn · Health ${nextHf.toFixed(2)}`
      );
    }
  };

  const handleReset = () => {
    setBalanceAse(INITIAL_BALANCE_ASE);
    setBorrowedAse(0);
    setAmountInput('1,000.00');
    setReceipt(null);
  };

  return (
    <section id="simulator" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-3">
            <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE]">
              Two states. One screen.
            </h2>
            <p className="text-sm text-[#9E9A93]">
              Interactive calculator — exact contract formulas ({rates.utilisationPct}% utilisation,{' '}
              {selectedSymbol} {ltvPct.toFixed(0)}% LTV / {liqThresholdPct.toFixed(0)}% LT). Supply is
              collateral: borrowing ASE uses supplied token value; supplied ASE backs token borrows at 50% LTV only.
            </p>
          </div>

          {/* Horizontal Glowing Typographic State Switcher */}
          <div
            role="tablist"
            aria-label="Market simulation state"
            className="relative inline-flex items-center gap-10 border-b border-[#B87A5A]/20 pb-3"
          >
            {(['supply', 'borrow'] as const).map((item) => {
              const active = mode === item;
              return (
                <button
                  key={item}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => {
                    onModeChange(item);
                    setReceipt(null);
                  }}
                  className={`relative font-mono text-sm uppercase tracking-[0.14em] transition-all duration-300 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A] ${
                    active
                      ? 'text-[#F5F3EE] drop-shadow-[0_0_14px_rgba(184,122,90,0.65)]'
                      : 'text-[#6E6A64] hover:text-[#9E9A93]'
                  }`}
                >
                  {item}
                  {active && (
                    <motion.span
                      layoutId="quantum-mode-indicator"
                      transition={{ duration: 0.22 }}
                      className="absolute -bottom-[13px] left-0 right-0 h-[1.5px] bg-[#B87A5A] shadow-[0_0_10px_rgba(184,122,90,0.8)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Open Architectural Simulator Canvas */}
        <div className="space-y-12 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4">
            <div className="space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9E9A93]">
                {mode === 'supply'
                  ? 'Projected Supplied Balance'
                  : 'Remaining Borrow Capacity'}
              </p>
              <p
                data-testid="simulator-balance"
                className="font-mono text-4xl sm:text-6xl font-light tracking-tight text-[#F5F3EE] tabular-nums"
              >
                {mode === 'supply'
                  ? formatAseAmount(projectedSupplyTotal)
                  : formatAseAmount(remainingBorrowAse)}
                <span className="ml-2 text-base text-[#B87A5A]">ASE</span>
              </p>
              {mode === 'borrow' && projectedDebtAse > borrowPos.maxBorrowAse && (
                <p className="font-mono text-[11px] text-rose-400">
                  Exceeds {ltvPct.toFixed(0)}% LTV limit (max {formatAseAmount(borrowPos.maxBorrowAse)} ASE)
                </p>
              )}
            </div>

            <div className="sm:text-right space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9E9A93]">
                {mode === 'supply' ? 'Model Supply APR' : 'Model Borrow APR'}
              </p>
              <p className="font-mono text-2xl text-[#B87A5A] tabular-nums">
                {mode === 'supply'
                  ? `${rates.supplyAprPct.toFixed(2)}%`
                  : `${rates.borrowAprPct.toFixed(2)}%`}
              </p>
            </div>
          </div>

          {/* Minimal Borderless Projection Line / Borrow Metrics */}
          {mode === 'supply' ? (
            <div className="space-y-2">
              <svg
                viewBox="0 0 540 76"
                className="w-full h-16 overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="simLineGrad"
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
                  d={sparkPath}
                  fill="none"
                  stroke="url(#simLineGrad)"
                  strokeWidth="1.5"
                />
              </svg>
              <div className="flex flex-wrap justify-between gap-4 font-mono text-[11px] text-[#6E6A64]">
                <span>DAY 1 · {formatAseAmount(projectedSupplyTotal)} ASE</span>
                <span className="text-[#B87A5A]">
                  30D +{formatAseAmount(supplyProj.estimatedInterestAse)} ASE · 1Y +
                  {formatAseAmount(annualSupplyYieldAse)} ASE
                </span>
                <span>DAY 30 · {formatAseAmount(supplyProj.projectedBalanceAse)} ASE</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                <span className="text-[#6E6A64] uppercase tracking-wider">Supplied collateral:</span>
                {COLLATERAL_ASSETS.map((asset) => {
                  const active = asset.symbol === selectedSymbol;
                  return (
                    <button
                      key={asset.symbol}
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(asset.symbol);
                        setReceipt(null);
                      }}
                      className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#B87A5A] text-[#F5F3EE] bg-[#B87A5A]/15'
                          : 'border-[#B87A5A]/20 text-[#9E9A93] hover:text-[#F5F3EE]'
                      }`}
                    >
                      {asset.symbol} · {(asset.ltvBps / 100).toFixed(0)}% LTV
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-y border-[#B87A5A]/20 py-5 font-mono text-xs">
                <div>
                  <span className="block text-[#6E6A64] uppercase tracking-wider">
                    Collateral ({selectedSymbol})
                  </span>
                  <span className="mt-1 block text-sm text-[#F5F3EE] tabular-nums">
                    {formatAseAmount(DEMO_COLLATERAL_ASE)} ASE
                  </span>
                </div>
                <div>
                  <span className="block text-[#6E6A64] uppercase tracking-wider">Projected Debt</span>
                  <span className="mt-1 block text-sm text-[#F5F3EE] tabular-nums">
                    {formatAseAmount(projectedDebtAse)} ASE
                  </span>
                </div>
                <div>
                  <span className="block text-[#6E6A64] uppercase tracking-wider">Health Factor</span>
                  <span
                    className={`mt-1 block text-sm tabular-nums ${
                      projectedDebtAse > borrowPos.maxBorrowAse
                        ? 'text-rose-400'
                        : projectedHf < 1.3
                          ? 'text-[#B87A5A]'
                          : 'text-[#F5F3EE]'
                    }`}
                  >
                    {projectedDebtAse > 0 ? projectedHf.toFixed(2) : '∞'}
                  </span>
                </div>
                <div>
                  <span className="block text-[#6E6A64] uppercase tracking-wider">Annual Cost</span>
                  <span className="mt-1 block text-sm text-[#B87A5A] tabular-nums">
                    {formatAseAmount(annualBorrowCostAse)} ASE/yr
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Transparent Bottom-Border Input + Magnetic Typographic Action */}
          <form
            onSubmit={handleAction}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-10"
          >
            <div className="flex-1 max-w-md space-y-4">
              <label
                htmlFor="quantum-amount-input"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#9E9A93]"
              >
                {mode === 'supply' ? 'Supply Amount' : 'Borrow Amount'}
              </label>

              <div className="flex items-baseline border-b border-[#B87A5A]/35 focus-within:border-[#B87A5A] pb-2.5 transition-colors">
                <input
                  id="quantum-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setReceipt(null);
                  }}
                  className="w-full bg-transparent font-mono text-3xl sm:text-4xl font-light text-[#F5F3EE] tabular-nums outline-none"
                />
                <span className="font-mono text-xs text-[#9E9A93] pl-3">
                  ASE
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-6 font-mono text-xs">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmountInput(formatAseAmount(preset));
                      setReceipt(null);
                    }}
                    className="text-[#6E6A64] hover:text-[#B87A5A] transition-colors tabular-nums cursor-pointer"
                  >
                    {preset.toLocaleString('en-US')}
                  </button>
                ))}
                {(balanceAse !== INITIAL_BALANCE_ASE || borrowedAse > 0) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="ml-auto text-[#B87A5A] hover:text-[#F5F3EE] transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-3">
              <MagneticLink
                type="submit"
                showArrow
                className="text-xl sm:text-2xl font-light tracking-tight"
              >
                {mode === 'supply' ? 'Supply ASE' : 'Borrow ASE'}
              </MagneticLink>

              {receipt && (
                <p
                  role="status"
                  className="font-mono text-xs text-[#B87A5A]"
                >
                  {receipt}
                </p>
              )}
            </div>
          </form>

          {/* Floating Glass Bottom Bar */}
          <div className="mt-10 flex items-center justify-between px-6 py-4 backdrop-blur-xl bg-[#F5F3EE]/[0.03] shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
            <span className="text-sm font-medium tracking-[0.2em] text-[#F5F3EE]">
              ASELO
            </span>
            <MagneticLink
              onClick={onOpenApp}
              showArrow
              className="font-mono text-xs uppercase tracking-wider"
            >
              Open the app
            </MagneticLink>
          </div>
        </div>
      </div>
    </section>
  );
}
