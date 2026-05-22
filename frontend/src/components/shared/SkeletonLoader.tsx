import { memo } from "react";
import clsx from "clsx";

type Variant = "card" | "row" | "chart";

interface SkeletonLoaderProps {
  variant?: Variant;
  count?: number;
  className?: string;
}

function SkeletonPulse({ className }: { className?: string }) {
  return (
    <div
      className={clsx(
        "rounded-lg overflow-hidden relative",
        className
      )}
    >
      <div className="absolute inset-0 shimmer-bg" />
    </div>
  );
}

const SkeletonLoader = memo(function SkeletonLoader({
  variant = "card",
  count = 1,
  className = "",
}: SkeletonLoaderProps) {
  const items = Array.from({ length: count }, (_, i) => i);

  if (variant === "card") {
    return (
      <div className={clsx("space-y-4", className)}>
        {items.map((i) => (
          <div key={i} className="bg-white rounded-[2rem] shadow-[0_20px_40px_-15px_rgba(0,0,0,0.05)] border border-slate-200/50 p-6 space-y-3">
            <SkeletonPulse className="h-4 w-1/3" />
            <SkeletonPulse className="h-8 w-2/3" />
            <SkeletonPulse className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "row") {
    return (
      <div className={clsx("space-y-3", className)}>
        {items.map((i) => (
          <div key={i} className="flex items-center gap-4">
            <SkeletonPulse className="h-8 w-8 rounded-full shrink-0" />
            <SkeletonPulse className="h-4 flex-1" />
            <SkeletonPulse className="h-4 w-20" />
            <SkeletonPulse className="h-4 w-16" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={clsx("bg-white rounded-[2rem] shadow-[0_20px_40px_-15px_rgba(0,0,0,0.05)] border border-slate-200/50 p-6", className)}>
      <SkeletonPulse className="h-4 w-1/4 mb-4" />
      <SkeletonPulse className="h-48 w-full" />
    </div>
  );
});

export default SkeletonLoader;
