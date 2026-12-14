import { useState } from 'react';

type Mode = 'supply' | 'borrow';

const STATES: Record<
  Mode,
  { tab: string; label: string; value: string; unit: string; note: string; ringNote: string }
> = {
  supply: {
    tab: 'Supply',
    label: 'ASE supplied',
    value: '12,480.00',
    unit: 'ASE',
    note: 'earning variable Supply APR',
    ringNote: 'Your ASE enters the pool and starts accruing interest per block.',
  },
  borrow: {
    tab: 'Borrow',
    label: 'ASE borrowed',
    value: '3,200.00',
    unit: 'ASE',
    note: 'of 7,200.00 limit · 8.20% APR',
    ringNote: 'Borrowed ASE leaves the pool against 9,600.00 ASE of collateral.',
  },
};

export function CapitalLoop() {
  const [mode, setMode] = useState<Mode>('supply');
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const state = STATES[mode];

  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[540px]"
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((event.clientY - rect.top) / rect.height - 0.5) * 2,
        });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `perspective(1100px) rotateX(${(-tilt.y * 4).toFixed(2)}deg) rotateY(${(
            tilt.x * 5
          ).toFixed(2)}deg)`,
        }}
      >
        <svg viewBox="0 0 480 480" className="h-full w-full" fill="none" aria-hidden="true">
          {/* orbit guides */}
          <circle cx="240" cy="240" r="230" stroke="var(--color-line)" strokeDasharray="2 10" />
          <circle
            cx="240"
            cy="240"
            r="222"
            stroke="var(--color-line)"
            strokeDasharray="34 26"
            className="orbit-dash"
          />

          {/* flow track */}
          <circle cx="240" cy="240" r="196" stroke="var(--color-line-soft)" strokeWidth="18" />

          {/* supply arc */}
          <circle
            cx="240"
            cy="240"
            r="196"
            stroke="var(--color-ink)"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray="300 932"
            transform="rotate(-96 240 240)"
          />
          {/* yield arc */}
          <circle
            cx="240"
            cy="240"
            r="196"
            stroke="#bfe6d3"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray="250 982"
            transform="rotate(-6 240 240)"
          />
          {/* borrow arc */}
          <circle
            cx="240"
            cy="240"
            r="196"
            stroke="#e02a6b"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray="210 1022"
            transform="rotate(104 240 240)"
          />

          {/* travelling capital */}
          <circle r="6" fill="#e02a6b">
            <animateMotion
              dur="9s"
              repeatCount="indefinite"
              path="M 240,44 A 196,196 0 1 1 239.4,44"
            />
          </circle>
          <circle r="4" fill="var(--color-ink)">
            <animateMotion
              dur="13s"
              begin="1.5s"
              repeatCount="indefinite"
              path="M 240,44 A 196,196 0 1 0 240.6,44"
            />
          </circle>
          <circle r="4.5" fill="#bfe6d3" stroke="rgba(13,26,21,0.35)" strokeWidth="1">
            <animateMotion
              dur="16s"
              begin="4s"
              repeatCount="indefinite"
              path="M 240,44 A 196,196 0 1 1 239.4,44"
            />
          </circle>

          {/* inner disc */}
          <circle cx="240" cy="240" r="152" fill="var(--color-paper)" fillOpacity="0.92" stroke="var(--color-line-soft)" />
        </svg>
      </div>

      {/* ring labels */}
      <span className="stamp absolute left-1/2 top-[3%] hidden -translate-x-1/2 text-ink/45 sm:block">
        Supply
      </span>
      <span className="stamp absolute right-[2%] top-[62%] hidden text-ink/45 sm:block">Yield</span>
      <span className="stamp absolute bottom-[7%] left-[14%] hidden text-ink/45 sm:block">Borrow</span>

      {/* centre readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        <span className="stamp text-ink/45">{state.label}</span>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span
            key={state.value}
            className="tnum font-display text-[2.1rem] font-semibold leading-none tracking-[-0.04em] text-ink sm:text-[2.5rem]"
            style={{ animation: 'rise 0.45s cubic-bezier(0.16,1,0.3,1) both' }}
          >
            {state.value}
          </span>
          <span className="text-[13px] font-medium text-ink/50">{state.unit}</span>
        </div>
        <span className="mt-2 text-[12px] text-ink/55">{state.note}</span>

        <div
          role="group"
          aria-label="Choose position"
          className="mt-4 inline-flex rounded-full border border-ink/15 bg-mist/70 p-0.5"
        >
          {(Object.keys(STATES) as Mode[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMode(option)}
              aria-pressed={mode === option}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-colors duration-200 ${
                mode === option ? 'bg-ink text-paper' : 'text-ink/55 hover:text-ink'
              }`}
            >
              {STATES[option].tab}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only">{state.ringNote}</p>
    </div>
  );
}
