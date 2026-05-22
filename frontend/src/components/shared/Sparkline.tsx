import { memo, useMemo } from "react";

interface SparklineProps {
  data: number[];
  color?: string;
  width?: number;
  height?: number;
  fill?: boolean;
  className?: string;
}

const Sparkline = memo(function Sparkline({
  data,
  color = "#6366f1",
  width = 120,
  height = 40,
  fill = true,
  className = "",
}: SparklineProps) {
  const pathData = useMemo(() => {
    if (!data || data.length < 2) return { line: "", area: "" };

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const padding = 2;
    const w = width - padding * 2;
    const h = height - padding * 2;

    const points = data.map((val, i) => ({
      x: padding + (i / (data.length - 1)) * w,
      y: padding + h - ((val - min) / range) * h,
    }));

    const line = points
      .map((p, i) => (i === 0 ? `M ${p.x},${p.y}` : `L ${p.x},${p.y}`))
      .join(" ");

    const area = `${line} L ${points[points.length - 1].x},${height} L ${points[0].x},${height} Z`;

    return { line, area };
  }, [data, width, height]);

  const gradientId = useMemo(
    () => `sparkline-grad-${Math.random().toString(36).slice(2)}`,
    []
  );

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>

      {fill && pathData.area && (
        <path d={pathData.area} fill={`url(#${gradientId})`} />
      )}

      {pathData.line && (
        <path
          d={pathData.line}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1000"
          strokeDashoffset="1000"
          style={{
            animation: "dash-flow 1.5s ease-out forwards",
          }}
        />
      )}
    </svg>
  );
});

export default Sparkline;
