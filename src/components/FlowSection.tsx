import { useState } from 'react';
import { CapitalTrackCanvas } from './CapitalTrackCanvas';

const STATIONS = [
  {
    id: 'supply',
    dotClass: 'bg-[#f2f4f8]',
    title: 'Supply',
    body: 'ASE leaves your wallet and enters the market. It keeps accruing interest every block.',
    metric: 'Variable APR',
    meta: 'derived from market utilization',
  },
  {
    id: 'utilise',
    dotClass: 'bg-[#60a5fa]',
    title: 'Utilise',
    body: 'Borrowers draw from the same pool. Utilisation sets the rate both sides pay.',
    metric: '90% ceiling',
    meta: 'maximum post-borrow utilization',
  },
  {
    id: 'borrow',
    dotClass: 'bg-[#3b82f6]',
    title: 'Borrow',
    body: 'Collateral stays in your position. Borrowed ASE arrives in the wallet, no sale required.',
    metric: '40–50%',
    meta: 'asset-specific LTV',
  },
];

export function FlowSection() {
  const [activeStation, setActiveStation] = useState<number | null>(null);

  return (
    <section id="flow" className="relative border-y border-white/[0.08] bg-[#0b0d12] py-24 lg:py-32">
      <div className="mx-auto max-w-[1240px] px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:gap-16">
          <h2 className="max-w-[16ch] text-[clamp(2.1rem,4.4vw,3.4rem)] leading-[0.95] text-ink">
            Capital doesn&rsquo;t sit still.
          </h2>
          <p className="max-w-sm text-[15.5px] leading-[1.6] text-ink/70 lg:justify-self-end">
            Every ASE you deposit has three possible states. The market is designed so you can always
            see which one your capital is in.
          </p>
        </div>

        <div className="mt-8 lg:mt-10">
          <CapitalTrackCanvas activeStation={activeStation} />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-12">
          {STATIONS.map((station, index) => (
            <div
              key={station.id}
              onMouseEnter={() => setActiveStation(index)}
              onMouseLeave={() => setActiveStation(null)}
              className="group relative border-t border-line pt-6 transition-colors duration-200 hover:border-ink/40"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-full ${station.dotClass}`}
                />
                <h3 className="text-[1.55rem] leading-none text-ink">{station.title}</h3>
              </div>

              <p className="mt-3.5 max-w-[26rem] text-[15px] leading-[1.6] text-ink/70">
                {station.body}
              </p>

              <div className="mt-6 flex items-baseline gap-2.5 border-t border-line-soft pt-4">
                <span className="tnum font-display text-[1.55rem] font-semibold leading-none text-ink transition-colors duration-200 group-hover:text-berry">
                  {station.metric}
                </span>
                <span className="text-[12.5px] leading-snug text-ink/55">{station.meta}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
