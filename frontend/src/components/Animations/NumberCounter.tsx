import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { formatNumber } from "../../utils/format";

interface NumberCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}

export default function NumberCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 2,
  duration = 1000,
  className = "",
}: NumberCounterProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevValueRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startValue = prevValueRef.current;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const current = startValue + (value - startValue) * eased;

      setDisplayValue(current);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      }
    };

    if (value !== prevValueRef.current) {
      setFlash(value > prevValueRef.current ? "up" : "down");
      const timer = setTimeout(() => setFlash(null), 600);
      rafRef.current = requestAnimationFrame(animate);
      prevValueRef.current = value;
      return () => clearTimeout(timer);
    }

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [value, duration]);

  const flashColor = flash === "up" ? "text-emerald-400" : flash === "down" ? "text-red-400" : "";

  return (
    <span className={`font-mono tabular-nums transition-colors duration-300 ${flashColor} ${className}`}>
      <AnimatePresence mode="wait">
        <motion.span
          key={Math.round(displayValue * Math.pow(10, decimals))}
          initial={{ opacity: 0.8, y: flash === "up" ? 4 : flash === "down" ? -4 : 0 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          {prefix}
          {formatNumber(displayValue, decimals)}
          {suffix}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
