import { memo } from "react";

interface PulseRingProps {
  size?: number;
  color?: string;
  className?: string;
}

const PulseRing = memo(function PulseRing({
  size = 12,
  color = "bg-emerald-400",
  className = "",
}: PulseRingProps) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <span
        className={`absolute inline-flex h-full w-full rounded-full ${color} opacity-75 animate-ping`}
        style={{ animationDuration: "1.5s" }}
      />
      <span
        className={`relative inline-flex rounded-full ${color}`}
        style={{ width: size, height: size }}
      />
    </span>
  );
});

export default PulseRing;
