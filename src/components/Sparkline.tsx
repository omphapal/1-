type SparklineProps = { values: number[]; color?: string; height?: number; fill?: boolean };
export default function Sparkline({ values, color = '#c9a765', height = 52, fill = false }: SparklineProps) {
  const width = 260;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const points = values.map((value, index) => `${(index / Math.max(values.length - 1, 1)) * width},${height - 5 - ((value - min) / range) * (height - 12)}`);
  const path = points.join(' ');
  const area = `0,${height} ${path} ${width},${height}`;
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      {fill && <polygon points={area} fill={color} opacity="0.11" />}
      <polyline points={path} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
