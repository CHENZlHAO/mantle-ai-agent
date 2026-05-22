import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface SuccessBurstProps {
  trigger?: boolean;
  onComplete?: () => void;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  angle: number;
  distance: number;
  size: number;
  delay: number;
}

export default function SuccessBurst({ trigger = false, onComplete }: SuccessBurstProps) {
  const [visible, setVisible] = useState(false);

  const particles: Particle[] = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        id: i,
        x: 0,
        y: 0,
        angle: (i * 360) / 12,
        distance: 40 + Math.random() * 60,
        size: 4 + Math.random() * 4,
        delay: Math.random() * 0.2,
      })),
    []
  );

  useEffect(() => {
    if (trigger) {
      setVisible(true);
      const timer = setTimeout(() => {
        setVisible(false);
        onComplete?.();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [trigger, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          {/* Expanding ring */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0.8 }}
            animate={{ scale: 2.5, opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="absolute w-32 h-32 rounded-full border-2 border-emerald-400"
          />

          {/* Second ring */}
          <motion.div
            initial={{ scale: 0.3, opacity: 0.6 }}
            animate={{ scale: 3, opacity: 0 }}
            transition={{ duration: 1, ease: "easeOut", delay: 0.1 }}
            className="absolute w-24 h-24 rounded-full border border-emerald-500/50"
          />

          {/* Particles */}
          {particles.map((p) => {
            const rad = (p.angle * Math.PI) / 180;
            const targetX = Math.cos(rad) * p.distance;
            const targetY = Math.sin(rad) * p.distance;

            return (
              <motion.div
                key={p.id}
                initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                animate={{
                  x: targetX,
                  y: targetY,
                  scale: 0,
                  opacity: 0,
                }}
                transition={{
                  duration: 0.6,
                  delay: p.delay,
                  ease: "easeOut",
                }}
                className="absolute rounded-full bg-emerald-400"
                style={{
                  width: p.size,
                  height: p.size,
                }}
              />
            );
          })}

          {/* Center checkmark */}
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 300 }}
            className="absolute w-16 h-16 rounded-full bg-emerald-500/20 backdrop-blur-sm flex items-center justify-center"
          >
            <motion.svg
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.4, duration: 0.3 }}
              className="w-8 h-8 text-emerald-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <motion.path
                d="M5 13l4 4L19 7"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 0.4, duration: 0.4 }}
              />
            </motion.svg>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
