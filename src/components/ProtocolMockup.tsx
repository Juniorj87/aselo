import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  ChevronDown,
  CircleDollarSign,
  LayoutDashboard,
  Lock,
  Settings,
  Wallet,
} from 'lucide-react';

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: 'Overview', active: true },
  { icon: Activity, label: 'Market' },
  { icon: ArrowUpFromLine, label: 'Supplied' },
  { icon: ArrowDownToLine, label: 'Borrowed' },
  { icon: Settings, label: 'Settings' },
];

export function ProtocolMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[1060px]">
      <div className="relative overflow-hidden rounded-[20px] border border-line bg-paper shadow-[0_50px_90px_-60px_rgba(21,37,30,0.9),0_2px_0_0_rgba(255,255,255,0.6)_inset]">
        {/* window chrome */}
        <div className="flex items-center justify-between gap-3 bg-forest px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-clay" />
              <span className="h-2 w-2 rounded-full bg-sage/70" />
              <span className="h-2 w-2 rounded-full bg-bone/30" />
            </div>
            <span className="hidden items-center gap-1.5 truncate rounded-md bg-bone/[0.08] px-2 py-1 text-[10.5px] text-bone/55 sm:inline-flex">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              app.veyra.protocol
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-bone/[0.08] px-2.5 py-1 text-[10px] text-bone/60 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" aria-hidden="true" />
              Asentum · connected
            </span>
            <span className="rounded-full bg-bone/[0.08] px-2.5 py-1 text-[10px] text-bone/55">
              0x7a…f3c9
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_264px] lg:grid-cols-[178px_minmax(0,1fr)_264px]">
          {/* sidebar */}
          <aside className="hidden flex-col border-r border-line-soft p-4 lg:flex">
            <div className="mb-6 flex items-center gap-2 px-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest text-bone">
                <CircleDollarSign className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-[12.5px] font-semibold tracking-[0.12em] text-ink">VEYRA</span>
            </div>

            <nav className="flex flex-col gap-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <span
                    key={item.label}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[11.5px] ${
                      item.active ? 'bg-ink/[0.06] text-ink' : 'text-ink/45'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.label}
                  </span>
                );
              })}
            </nav>

            <div className="mt-auto rounded-lg border border-line-soft p-3">
              <div className="flex items-center justify-between">
                <span className="stamp text-[9px] text-ink/40">Wallet</span>
                <Wallet className="h-3 w-3 text-ink/35" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="tnum text-[13px] font-medium text-ink">8,420.55</span>
                <span className="text-[10px] text-ink/45">ASE</span>
              </div>
            </div>
          </aside>

          {/* main */}
          <div className="min-w-0 p-4 sm:p-5 lg:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[13.5px] font-medium text-ink">ASE market</p>
                <p className="mt-0.5 text-[10.5px] text-ink/40">
                  Utilization 62% · reserve factor 10%
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-line-soft px-2.5 py-1.5 text-[10.5px] text-ink/55">
                30D
                <ChevronDown className="h-3 w-3 text-ink/35" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="tnum text-[27px] font-medium leading-none tracking-[-0.02em] text-ink sm:text-[32px]">
                12,480.00
              </span>
              <span className="text-[12px] text-ink/45">ASE supplied</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-forest/[0.08] px-2 py-0.5 text-[10.5px] font-medium text-forest">
                <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />
                4.58% APR
              </span>
            </div>

            {/* chart */}
            <div className="relative mt-4">
              <svg
                viewBox="0 0 620 168"
                className="h-[142px] w-full sm:h-[168px]"
                fill="none"
                role="img"
                aria-label="Available liquidity in the ASE market over 30 days"
              >
                <defs>
                  <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c2542c" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#c2542c" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[34, 84, 134].map((y) => (
                  <line
                    key={y}
                    x1="0"
                    x2="620"
                    y1={y}
                    y2={y}
                    stroke="rgba(21,37,30,0.09)"
                    strokeDasharray="2 6"
                  />
                ))}

                <path
                  d="M0 138 C44 132 66 118 104 121 S162 104 204 108 S258 78 300 86 S356 62 396 66 S452 78 492 52 S560 40 620 26 L620 168 L0 168 Z"
                  fill="url(#areaFill)"
                />
                <path
                  d="M0 138 C44 132 66 118 104 121 S162 104 204 108 S258 78 300 86 S356 62 396 66 S452 78 492 52 S560 40 620 26"
                  stroke="#a5421f"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="draw-line"
                  style={{ ['--dash' as string]: '900' }}
                />

                <line
                  x1="492"
                  x2="492"
                  y1="52"
                  y2="168"
                  stroke="rgba(194,84,44,0.35)"
                  strokeDasharray="2 5"
                />
                <circle cx="492" cy="52" r="6.5" fill="rgba(194,84,44,0.16)" />
                <circle cx="492" cy="52" r="3" fill="#c2542c" />

                <g>
                  <rect
                    x="404"
                    y="6"
                    width="128"
                    height="36"
                    rx="8"
                    fill="#f7f2e9"
                    stroke="rgba(21,37,30,0.14)"
                  />
                  <text x="416" y="21" fill="rgba(21,37,30,0.45)" fontSize="8" letterSpacing="1">
                    AVAILABLE · DAY 24
                  </text>
                  <text
                    x="416"
                    y="35"
                    fill="#15251e"
                    fontSize="12"
                    fontWeight="600"
                    fontFamily="Archivo, sans-serif"
                  >
                    8,240.00 ASE
                  </text>
                </g>
              </svg>

              <div className="mt-1 flex justify-between text-[9.5px] uppercase tracking-[0.08em] text-ink/30">
                <span>Day 1</span>
                <span className="hidden sm:inline">Day 8</span>
                <span>Day 15</span>
                <span className="hidden sm:inline">Day 22</span>
                <span>Day 30</span>
              </div>
            </div>

            {/* position rows */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="stamp text-[9.5px] text-ink/40">Your position</span>
                <span className="text-[10px] text-ink/35">ASE only</span>
              </div>

              <div className="divide-y divide-line-soft rounded-lg border border-line-soft">
                {[
                  { label: 'Supplied', amount: '12,480.00 ASE', rate: '4.58%', tone: 'ink' },
                  { label: 'Collateral', amount: '9,600.00 ASE', rate: '50% LTV', tone: 'ink' },
                  { label: 'Borrowed', amount: '3,200.00 ASE', rate: '8.20%', tone: 'clay' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] text-ink/75">{row.label}</div>
                      <div className="tnum text-[10px] text-ink/40">{row.amount}</div>
                    </div>
                    <span
                      className={`tnum text-[11px] ${
                        row.tone === 'clay' ? 'text-clay' : 'text-ink/55'
                      }`}
                    >
                      {row.rate}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* right rail */}
          <div className="border-t border-line-soft p-4 sm:p-5 md:border-l md:border-t-0">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-ink">Borrowing power</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-forest/[0.07] px-2 py-0.5 text-[9.5px] text-forest">
                Healthy
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4 md:flex-col md:gap-2">
              <div className="relative h-[100px] w-[100px] shrink-0">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" fill="none" aria-hidden="true">
                  <circle cx="60" cy="60" r="48" stroke="rgba(21,37,30,0.1)" strokeWidth="6" />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    stroke="#17352a"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray="204 302"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="tnum text-xl font-medium leading-none text-ink">2.34</span>
                  <span className="mt-1 text-[8px] uppercase tracking-[0.12em] text-ink/40">
                    Health
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2 md:w-full md:flex-none">
                {[
                  ['Collateral', '9,600 ASE'],
                  ['Borrow limit', '7,200 ASE'],
                  ['Borrowed', '3,200 ASE'],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-2">
                    <span className="text-[10.5px] text-ink/45">{label}</span>
                    <span className="tnum text-[11px] text-ink/80">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08]">
              <div className="h-full rounded-full bg-clay/80" style={{ width: '44%' }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[9.5px] text-ink/40">
              <span>Used 44%</span>
              <span>4,000 ASE free</span>
            </div>

            <div className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-clay py-2.5 text-[11.5px] font-medium text-bone">
              Borrow ASE
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>

            <p className="mt-3 text-[9.5px] leading-relaxed text-ink/35">
              Liquidation threshold 65% · penalty 5%
            </p>

            <div className="mt-5 space-y-2 border-t border-line-soft pt-4">
              {[
                ['Utilisation', '62%'],
                ['Available', '8,240 ASE'],
                ['Reserve factor', '10%'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-2">
                  <span className="text-[10.5px] text-ink/45">{label}</span>
                  <span className="tnum text-[11px] text-ink/70">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-2.5 sm:px-5">
          <span className="text-[10px] text-ink/50">
            Interface concept — sample figures only. Live balances and rates come from Asentum Testnet.
          </span>
          <span className="text-[10px] text-ink/45">Settled on Asentum</span>
        </div>
      </div>
    </div>
  );
}
