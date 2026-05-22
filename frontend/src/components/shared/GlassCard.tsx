import { ReactNode, useRef, useState, useCallback } from "react";
import { motion } from "framer-motion";
import clsx from "clsx";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  hoverable?: boolean;
  onClick?: () => void;
  title?: string;
  tilt?: boolean;
}

export default function GlassCard({
  children,
  className = "",
  hoverable = true,
  onClick,
  title,
  tilt = true,
}: GlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [rotateX, setRotateX] = useState(0);
  const [rotateY, setRotateY] = useState(0);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!tilt || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const maxDeg = 3;
      const rX = ((y - centerY) / centerY) * -maxDeg;
      const rY = ((x - centerX) / centerX) * maxDeg;
      setRotateX(rX);
      setRotateY(rY);
    },
    [tilt]
  );

  const handleMouseEnter = useCallback(() => {
    // hover handled by framer-motion
  }, []);

  const handleMouseLeave = useCallback(() => {
    // reset
    setRotateX(0);
    setRotateY(0);
  }, []);

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
      whileHover={
        hoverable
          ? {
              y: -4,
              transition: { type: "spring", stiffness: 100, damping: 20 },
            }
          : undefined
      }
      whileTap={onClick ? { scale: 0.98 } : undefined}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        transformStyle: "preserve-3d",
        perspective: 800,
        rotateX: tilt ? rotateX : 0,
        rotateY: tilt ? rotateY : 0,
      }}
      className={clsx(
        "bg-white rounded-[2rem] shadow-[0_20px_40px_-15px_rgba(0,0,0,0.05)] border border-slate-200/50 p-6",
        "transition-shadow duration-200 ease-[cubic-bezier(0.25,1,0.5,1)]",
        hoverable &&
          "hover:shadow-[0_24px_48px_-16px_rgba(14,165,233,0.1)] hover:border-[#0ea5e9]/25",
        onClick && "cursor-pointer",
        className
      )}
    >
      {children}
    </motion.div>
  );
}
