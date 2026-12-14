interface SparklineProps {
  points: number[];
  className?: string;
  stroke?: string;
}

export function Sparkline({ points, className = '', stroke = '#c2542c' }: SparklineProps) {
  const width = 96;
  const height = 28;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const stepX = width / (points.length - 1);

  const coords = points.map((value, index) => {
    const x = index * stepX;
    const y = height - 4 - ((value - min) / span) * (height - 8);
    return { x, y };
  });

  const path = coords
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
  const area = `${path} L${width} ${height} L0 ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden="true" fill="none">
      <path d={area} fill={stroke} opacity="0.1" />
      <path d={path} stroke={stroke} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={coords[coords.length - 1].x} cy={coords[coords.length - 1].y} r="1.7" fill={stroke} />
    </svg>
  );
}
