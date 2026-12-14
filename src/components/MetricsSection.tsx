import { useState } from 'react';

const TERMS = [
  { label: 'Collateral LTV', value: '40–50%' },
  { label: 'Liquidation threshold', value: '55–65%' },
  { label: 'Liquidation penalty', value: '5%' },
  { label: 'Reserve factor', value: '10%' },
];

function computeRates(utilisation: number) {
  const u = Math.max(0, Math.min(100, utilisation));
  // Illustrative values from the deployed Core kink model; not live market data.
  const borrow =
    u <= 80
      ? 2 + (u / 80) * 8
      : 10 + ((u - 80) / 20) * 50;

  const supply = borrow * (u / 100) * 0.9;

  return {
    supply: supply.toFixed(2),
    borrow: borrow.toFixed(2),
    utilisation: String(u),
  };
}

export function MetricsSection() {
  const [utilisation, setUtilisation] = useState(62);
  const rates = computeRates(utilisation);

  const figures = [
    {
      value: rates.supply,
      suffix: '%',
      label: 'Supply APR · modelled',
      note: `Illustrative contract formula at ${utilisation}% utilisation; not a live quote.`,
    },
    {
      value: rates.borrow,
      suffix: '%',
      label: 'Borrow APR',
      note: 'Illustrative contract formula; live market rates are read in the app.',
    },
    {
      value: rates.utilisation,
      suffix: '%',
      label: 'Utilisation',
      note: 'Share of supplied ASE currently lent out.',
    },
  ];

  // Build SVG polyline for the kinked borrow curve (0..100 -> x 0..320, y 76..8)
  const curvePoints = Array.from({ length: 21 }, (_, idx) => {
    const u = idx * 5;
    const { borrow } = computeRates(u);
    const x = (u / 100) * 320;
    const y = 76 - Math.min(46, parseFloat(borrow)) * (66 / 46);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const markerX = (utilisation / 100) * 320;
  const markerY = 76 - Math.min(46, parseFloat(rates.borrow)) * (66 / 46);
  const kinkX = (80 / 100) * 320;

  return (
    <section id="numbers" className="relative bg-[#06070a] py-24 lg:py-32">
      <div className="mx-auto max-w-[1240px] px-5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="max-w-[18ch] text-[clamp(2.1rem,4.4vw,3.4rem)] leading-[0.95] text-ink">
            Three numbers explain the market.
          </h2>
          <span className="max-w-[18rem] text-[14px] leading-relaxed text-ink/65">
            ASE is the native market. ARC-20 assets use separate liquidity pools and rate curves.
          </span>
        </div>

        <div className="mt-12 border-t border-line">
          {figures.map((figure) => (
            <div
              key={figure.label}
              className="group grid grid-cols-1 items-baseline gap-2 border-b border-line py-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-8 lg:py-8"
            >
              <div className="flex items-baseline gap-1">
                <span className="tnum font-display text-[clamp(3rem,7vw,5.2rem)] font-semibold leading-[0.82] tracking-[-0.05em] text-ink transition-colors duration-200 group-hover:text-berry">
                  {figure.value}
                </span>
                <span className="font-display text-[clamp(1.3rem,2.4vw,2rem)] font-semibold text-ink/45">
                  {figure.suffix}
                </span>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8">
                <span className="font-display text-[1.1rem] font-semibold text-ink">
                  {figure.label}
                </span>
                <span className="max-w-[19rem] text-[14px] leading-relaxed text-ink/65">
                  {figure.note}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Interactive kinked rate curve explorer */}
        <div className="mt-10 grid grid-cols-1 items-center gap-6 rounded-[20px] border border-white/10 bg-[#0b0d12] px-6 py-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="utilisation-slider"
                className="font-display text-[14px] font-semibold text-ink"
              >
                Test pool utilisation
              </label>
              <div className="flex items-center gap-3">
                <span className="tnum text-[13px] font-semibold text-berry">
                  {utilisation}%
                </span>
                {utilisation !== 62 && (
                  <button
                    type="button"
                    onClick={() => setUtilisation(62)}
                    className="cursor-pointer text-[12px] font-medium text-ink/60 underline hover:text-ink"
                  >
                    Reset to 62%
                  </button>
                )}
              </div>
            </div>
            <input
              id="utilisation-slider"
              type="range"
              min={5}
              max={98}
              value={utilisation}
              onChange={(e) => setUtilisation(Number(e.target.value))}
              className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-ink/15 accent-berry"
            />
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink/65">
              The rate curve kinks at 80% utilisation — borrowing gets steep as the pool thins,
              pulling liquidity back in.
            </p>
          </div>

          <svg
            viewBox="0 0 320 84"
            className="h-[84px] w-full overflow-visible"
            aria-label="Kinked interest rate curve"
            role="img"
          >
            <line
              x1={kinkX}
              y1="6"
              x2={kinkX}
              y2="76"
              stroke="rgba(242,244,248,0.2)"
              strokeDasharray="3 4"
            />
            <text
              x={kinkX - 6}
              y="14"
              textAnchor="end"
              fill="rgba(242,244,248,0.55)"
              fontSize="10"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              80% kink
            </text>
            <polyline
              fill="none"
              stroke="#f2f4f8"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={curvePoints}
            />
            <circle cx={markerX} cy={markerY} r="5.5" fill="#3b82f6" stroke="#06070a" strokeWidth="2.5" />
          </svg>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4 lg:mt-12">
          {TERMS.map((term) => (
            <div key={term.label} className="border-t border-line-soft pt-3">
              <div className="tnum font-display text-[1.4rem] font-semibold leading-none text-ink">
                {term.value}
              </div>
              <div className="mt-2 text-[12.5px] leading-snug text-ink/65">{term.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
