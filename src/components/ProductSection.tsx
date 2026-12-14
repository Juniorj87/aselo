import { useState } from 'react';
import { motion } from 'motion/react';

type Mode = 'supply' | 'borrow';

const PRESETS = [500, 1000, 2000, 5000];

const VIEWS = {
  supply: {
    tab: 'Supply',
    title: 'Supplied balance',
    baseBalance: 12480,
    rateLabel: '4.58% model APR',
    rateValue: 0.045756,
    chartLabel: 'Interest accrued over 30 days',
    path: 'M0 150 C42 148 70 138 106 136 S164 126 202 120 S262 104 300 100 S360 84 400 78 S462 60 500 48 S566 34 620 24',
    action: 'Supply ASE',
    walletBalance: 8420.55,
    collateralPosted: 9600,
  },
  borrow: {
    tab: 'Borrow',
    title: 'Outstanding loan',
    baseBalance: 3200,
    rateLabel: '8.20% model APR',
    rateValue: 0.081,
    chartLabel: 'Health factor over 30 days',
    path: 'M0 120 C48 116 78 122 116 118 S176 128 214 124 S276 138 314 132 S374 146 414 148 S476 142 516 152 S574 156 620 160',
    action: 'Borrow ASE',
    walletBalance: 8420.55,
    collateralPosted: 9600,
  },
} satisfies Record<Mode, unknown>;

function formatAse(value: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ProductSection() {
  const [mode, setMode] = useState<Mode>('supply');
  const [amount, setAmount] = useState<number>(1000);
  const [appliedDelta, setAppliedDelta] = useState<{ supply: number; borrow: number }>({
    supply: 0,
    borrow: 0,
  });

  const view = VIEWS[mode];
  const currentBalance = view.baseBalance + appliedDelta[mode];
  const borrowLimit = (view.collateralPosted + appliedDelta.supply) * 0.75;
  const stillAvailable = Math.max(0, borrowLimit - (VIEWS.borrow.baseBalance + appliedDelta.borrow));
  const monthlyDelta = (amount * view.rateValue) / 12;

  const handleModeChange = (next: Mode) => {
    setMode(next);
    setAmount(next === 'supply' ? 1000 : 500);
  };

  const handleApply = () => {
    setAppliedDelta((prev) => ({
      ...prev,
      [mode]: prev[mode] + amount,
    }));
  };

  const rows: [string, string][] =
    mode === 'supply'
      ? [
          ['Wallet balance', `${formatAse(Math.max(0, view.walletBalance - appliedDelta.supply))} ASE`],
          ['30-day yield on input', `+${formatAse(monthlyDelta)} ASE`],
          ['Borrow limit', `${formatAse(borrowLimit)} ASE`],
        ]
      : [
          ['Collateral', `${formatAse(view.collateralPosted + appliedDelta.supply)} ASE`],
          ['Borrow limit', `${formatAse(borrowLimit)} ASE`],
          ['Still available', `${formatAse(stillAvailable)} ASE`],
        ];

  return (
    <section id="app" className="relative border-y border-white/[0.08] bg-[#0b0d12] py-24 text-[#f2f4f8] lg:py-32">
      <div className="mx-auto max-w-[1240px] px-5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="max-w-[20ch] text-[clamp(2.1rem,4.4vw,3.4rem)] leading-[0.95] text-[#edf3ee]">Two states. One screen.</h2><p className="mt-3 text-[12px] text-[#edf3ee]/50">Interactive scenario — sample balances and rates, not wallet data or a live quote.</p></div>

          <div
            role="group"
            aria-label="Preview supply or borrow state"
            className="inline-flex self-start rounded-full border border-line-light p-0.5 sm:self-auto"
          >
            {(['supply', 'borrow'] as Mode[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => handleModeChange(option)}
                aria-pressed={mode === option}
                className={`cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold transition-colors duration-200 ${
                  mode === option ? 'bg-berry text-[#edf3ee]' : 'text-[#edf3ee]/65 hover:text-[#edf3ee]'
                }`}
              >
                {VIEWS[option].tab}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 overflow-hidden rounded-[22px] border border-white/10 bg-[#10131a] text-[#f2f4f8]">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* readout + chart */}
            <div className="border-b border-line-soft p-6 sm:p-8 lg:border-b-0 lg:border-r">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <div className="stamp text-ink/55">{view.title}</div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="tnum font-display text-[2.4rem] font-semibold leading-none tracking-[-0.04em] sm:text-[3rem]">
                      {formatAse(currentBalance)}
                    </span>
                    <span className="text-[13.5px] text-ink/60">ASE</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(appliedDelta.supply > 0 || appliedDelta.borrow > 0) && (
                    <button
                      type="button"
                      onClick={() => setAppliedDelta({ supply: 0, borrow: 0 })}
                      className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-[12px] font-medium text-ink/65 transition-colors hover:border-ink/40 hover:text-ink"
                    >
                      Reset
                    </button>
                  )}
                  <span className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink/75">
                    {view.rateLabel}
                  </span>
                </div>
              </div>

              <div className="relative mt-7">
                <svg viewBox="0 0 620 180" className="h-[170px] w-full" fill="none" aria-label={view.chartLabel} role="img">
                  <defs>
                    <linearGradient id={`fill-${mode}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {[36, 88, 140].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="620"
                      y1={y}
                      y2={y}
                      stroke="rgba(242,244,248,0.08)"
                      strokeDasharray="2 7"
                    />
                  ))}

                  <motion.path
                    key={`area-${mode}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.4 }}
                    d={`${view.path} L620 180 L0 180 Z`}
                    fill={`url(#fill-${mode})`}
                  />
                  <motion.path
                    key={`line-${mode}`}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    d={view.path}
                    stroke="#f2f4f8"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="flex justify-between text-[11px] uppercase tracking-[0.12em] text-ink/50">
                  <span>Day 1</span>
                  <span>Day 10</span>
                  <span>Day 20</span>
                  <span>Day 30</span>
                </div>
              </div>
            </div>

            {/* action panel */}
            <div className="p-6 sm:p-8">
              <div className="stamp text-ink/55">{view.tab} amount</div>
              <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#06070a] px-4 py-3">
                <span className="tnum font-display text-[1.5rem] font-semibold leading-none">
                  {formatAse(amount)}
                </span>
                <span className="text-[12.5px] text-ink/60">ASE</span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    aria-pressed={amount === preset}
                    className={`cursor-pointer rounded-lg border px-2 py-2 text-[12px] font-medium transition-colors ${
                      amount === preset
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line text-ink/70 hover:border-ink/40 hover:text-ink'
                    }`}
                  >
                    {preset.toLocaleString('en-US')}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleApply}
                className="mt-4 w-full cursor-pointer rounded-xl bg-berry px-4 py-3 text-[14px] font-semibold text-[#f2f4f8] transition-colors hover:bg-berry-deep"
              >
                {view.action}
              </button>

              <dl className="mt-6 space-y-2.5 border-t border-line-soft pt-4">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3">
                    <dt className="text-[12.5px] text-ink/60">{label}</dt>
                    <dd className="tnum text-[13px] font-medium text-ink/85">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
