import { useMemo, useState } from 'react';
import { ChartPoint, Timeframe, formatAse } from './marketModel';

interface OverviewChartProps {
  points: ChartPoint[];
  timeframe: Timeframe;
}

export function OverviewChart({ points, timeframe }: OverviewChartProps) {
  const defaultIdx = timeframe === '30D' ? Math.min(23, points.length - 1) : Math.floor(points.length * 0.78);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const activeIdx = hoveredIdx !== null && points[hoveredIdx] ? hoveredIdx : defaultIdx;

  const width = 680;
  const height = 228;
  const padX = 12;
  const padTop = 34;
  const padBottom = 18;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const { coords, pathD, areaD, yTicks } = useMemo(() => {
    const vals = points.map((p) => p.supplied);
    const min = Math.min(...vals) * 0.94;
    const max = Math.max(...vals) * 1.03;
    const span = Math.max(1, max - min);

    const mapped = points.map((p, i) => {
      const x = padX + (i / Math.max(1, points.length - 1)) * innerW;
      const y = padTop + (1 - (p.supplied - min) / span) * innerH;
      return { x, y, point: p };
    });

    // Smooth cubic path through points
    let d = `M ${mapped[0].x.toFixed(1)} ${mapped[0].y.toFixed(1)}`;
    for (let i = 0; i < mapped.length - 1; i++) {
      const p0 = mapped[i];
      const p1 = mapped[i + 1];
      const mx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }

    const last = mapped[mapped.length - 1];
    const first = mapped[0];
    const area = `${d} L ${last.x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${first.x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

    const ticks = [0.2, 0.5, 0.8].map((t) => padTop + t * innerH);

    return { coords: mapped, pathD: d, areaD: area, yTicks: ticks };
  }, [points, innerW, innerH]);

  const active = coords[activeIdx] ?? coords[coords.length - 1];
  const axisLabels = useMemo(() => {
    if (points.length <= 7) return points.map((p) => p.label);
    const indices = [
      0,
      Math.floor((points.length - 1) * 0.25),
      Math.floor((points.length - 1) * 0.5),
      Math.floor((points.length - 1) * 0.75),
      points.length - 1,
    ];
    return indices.map((idx) => points[idx].label);
  }, [points]);

  // Keep callout inside container horizontally
  const calloutPct = Math.min(82, Math.max(18, (active.x / width) * 100));
  const calloutTopPct = Math.max(4, ((active.y - 54) / height) * 100);

  return (
    <div className="relative select-none">
      <div className="relative h-[228px] w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Supplied ASE and available pool liquidity over time"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="aselo-app-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B87A5A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#B87A5A" stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((y, idx) => (
            <line
              key={idx}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="var(--color-line-soft)"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
          ))}

          <path d={areaD} fill="url(#aselo-app-area)" />
          <path
            d={pathD}
            fill="none"
            stroke="#B87A5A"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={active.x}
            x2={active.x}
            y1={active.y}
            y2={height - padBottom}
            stroke="rgba(224, 42, 107, 0.45)"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />

          <circle
            cx={active.x}
            cy={active.y}
            r="4.5"
            fill="#B87A5A"
            stroke="var(--color-paper)"
            strokeWidth="2"
          />

          {/* Invisible hover columns for smooth scrubbing */}
          {coords.map((c, idx) => {
            const colW = innerW / coords.length;
            return (
              <rect
                key={c.point.day}
                x={c.x - colW / 2}
                y={0}
                width={Math.max(8, colW)}
                height={height}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
              />
            );
          })}
        </svg>

        {/* Floating tooltip callout */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-xl border border-line-soft bg-paper/95 px-3 py-2 shadow-[0_10px_24px_-12px_rgba(13,26,21,0.18)] backdrop-blur-sm transition-[left,top] duration-150"
          style={{
            left: `${calloutPct}%`,
            top: `${Math.min(54, calloutTopPct)}%`,
          }}
        >
          <div className="stamp text-[9.5px] text-ink/48">
            Available · {active.point.label}
          </div>
          <div className="tnum mt-0.5 text-[13px] font-semibold text-ink">
            {formatAse(active.point.available)} ASE
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between px-1">
        {axisLabels.map((lbl) => (
          <span key={lbl} className="stamp text-[10px] text-ink/42">
            {lbl}
          </span>
        ))}
      </div>
    </div>
  );
}
