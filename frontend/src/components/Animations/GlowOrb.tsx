import { useEffect, useState } from "react";
import { motion, useSpring } from "framer-motion";

export default function GlowOrb() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const springX = useSpring(0, { stiffness: 50, damping: 30 });
  const springY = useSpring(0, { stiffness: 50, damping: 30 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  useEffect(() => {
    springX.set(mousePos.x - 150);
    springY.set(mousePos.y - 150);
  }, [mousePos, springX, springY]);

  return (
    <motion.div
      className="fixed w-[300px] h-[300px] rounded-full pointer-events-none -z-[5]"
      style={{
        x: springX,
        y: springY,
        background:
          "radial-gradient(circle, rgba(99, 102, 241, 0.08) 0%, rgba(139, 92, 246, 0.04) 40%, transparent 70%)",
        filter: "blur(40px)",
      }}
    />
  );
}
