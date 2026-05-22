import { useState, useEffect, useCallback } from "react";

type Section = "hero" | "grid";

export function useScrollSection() {
  const [section, setSection] = useState<Section>("hero");
  const [isTransitioning, setIsTransitioning] = useState(false);

  const scrollToGrid = useCallback(() => {
    setIsTransitioning(true);
    setSection("grid");
    setTimeout(() => {
      window.scrollTo({ top: window.innerHeight, behavior: "smooth" });
      setTimeout(() => setIsTransitioning(false), 600);
    }, 50);
  }, []);

  const scrollToHero = useCallback(() => {
    setIsTransitioning(true);
    setSection("hero");
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setTimeout(() => setIsTransitioning(false), 600);
    }, 50);
  }, []);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          const vh = window.innerHeight;

          if (scrollY > vh * 0.6 && section === "hero") {
            setSection("grid");
          } else if (scrollY < vh * 0.2 && section === "grid") {
            setSection("hero");
          }

          lastScrollY = scrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [section]);

  return { section, isTransitioning, scrollToGrid, scrollToHero };
}
