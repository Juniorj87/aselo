interface HealthGaugeProps {
  healthFactor: number;
}

export function HealthGauge({ healthFactor }: HealthGaugeProps) {
  const size = 128;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  // Map health factor 1.0..3.5 -> 0.15..0.92 of circle
  const clamped = Math.max(0.8, Math.min(3.5, healthFactor));
  const progress = Math.max(0.12, Math.min(0.92, (clamped - 0.8) / 2.7));
  const dashOffset = circumference * (1 - progress);

  const ringColor =
    healthFactor >= 1.75 ? 'var(--color-ink)' : healthFactor >= 1.25 ? '#d97706' : '#e02a6b';

  return (
    <div className="relative mx-auto flex h-[128px] w-[128px] items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-label={`Health factor ${healthFactor.toFixed(2)}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-line-soft)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-300 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tnum font-[family-name:var(--font-display)] text-[1.65rem] font-semibold leading-none tracking-[-0.03em] text-ink">
          {healthFactor >= 9.9 ? '9.9+' : healthFactor.toFixed(2)}
        </span>
        <span className="stamp mt-1.5 text-[9.5px] text-ink/45">Health</span>
      </div>
    </div>
  );
}
