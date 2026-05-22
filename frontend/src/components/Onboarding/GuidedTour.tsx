import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, ArrowLeft, GraduationCap } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

interface TourStep {
  targetId: string;
  titleKey: string;
  descKey: string;
  position: "top" | "bottom" | "left" | "right";
}

interface GuidedTourProps {
  onComplete: () => void;
  lang: string;
}

const spring = { type: "spring" as const, stiffness: 100, damping: 20 };

const steps: TourStep[] = [
  {
    targetId: "",
    titleKey: "onboarding.step1_title",
    descKey: "onboarding.step1_desc",
    position: "bottom",
  },
  {
    targetId: "card-portfolio",
    titleKey: "onboarding.step2_title",
    descKey: "onboarding.step2_desc",
    position: "bottom",
  },
  {
    targetId: "card-strategy",
    titleKey: "onboarding.step3_title",
    descKey: "onboarding.step3_desc",
    position: "bottom",
  },
  {
    targetId: "card-holdings",
    titleKey: "onboarding.step4_title",
    descKey: "onboarding.step4_desc",
    position: "left",
  },
  {
    targetId: "card-trades",
    titleKey: "onboarding.step5_title",
    descKey: "onboarding.step5_desc",
    position: "bottom",
  },
  {
    targetId: "",
    titleKey: "onboarding.step6_title",
    descKey: "onboarding.step6_desc",
    position: "bottom",
  },
];

export default function GuidedTour({ onComplete, lang }: GuidedTourProps) {
  const { t } = useI18n();
  const [currentStep, setCurrentStep] = useState(0);
  const [tooltipPos, setTooltipPos] = useState({ top: 100, left: 100 });
  const tooltipRef = useRef<HTMLDivElement>(null);
  const prevTargetRef = useRef<Element | null>(null);

  const updatePosition = useCallback(() => {
    const step = steps[currentStep];
    const el = step.targetId ? document.getElementById(step.targetId) : null;

    if (!el) {
      setTooltipPos({
        top: window.innerHeight / 2 - 90,
        left: window.innerWidth / 2 - 180,
      });
      return;
    }

    const rect = el.getBoundingClientRect();
    const tooltipW = 360;
    const tooltipH = 200;
    let top = 0, left = 0;

    switch (step.position) {
      case "bottom":
        top = rect.bottom + 16;
        left = rect.left + rect.width / 2 - tooltipW / 2;
        break;
      case "top":
        top = rect.top - tooltipH - 16;
        left = rect.left + rect.width / 2 - tooltipW / 2;
        break;
      case "left":
        top = rect.top + rect.height / 2 - tooltipH / 2;
        left = rect.left - tooltipW - 16;
        break;
      case "right":
        top = rect.top + rect.height / 2 - tooltipH / 2;
        left = rect.right + 16;
        break;
    }

    top = Math.max(16, Math.min(top, window.innerHeight - tooltipH - 80));
    left = Math.max(16, Math.min(left, window.innerWidth - tooltipW - 16));

    setTooltipPos({ top, left });
  }, [currentStep]);

  useEffect(() => {
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
    };
  }, [updatePosition]);

  // Keyboard controls
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onComplete();
      if (e.key === "ArrowRight" && currentStep < steps.length - 1) {
        setCurrentStep((s) => s + 1);
      }
      if (e.key === "ArrowLeft" && currentStep > 0) {
        setCurrentStep((s) => s - 1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [currentStep, onComplete]);

  // Highlight target + scroll
  useEffect(() => {
    // Restore previous highlight
    if (prevTargetRef.current) {
      const p = prevTargetRef.current as HTMLElement;
      p.style.boxShadow = "";
      p.style.zIndex = "";
      p.style.position = "";
      p.style.transition = "";
      p.style.outline = "";
      prevTargetRef.current = null;
    }

    const step = steps[currentStep];
    if (!step.targetId) return;

    const el = document.getElementById(step.targetId);
    if (!el) return;

    el.scrollIntoView({ behavior: "smooth", block: "center" });

    setTimeout(() => {
      el.style.position = "relative";
      el.style.zIndex = "201";
      el.style.outline = "3px solid #0ea5e9";
      el.style.boxShadow = "0 0 0 8px rgba(14,165,233,0.15), 0 0 60px rgba(14,165,233,0.2)";
      el.style.transition = "all 0.3s ease";
      el.style.borderRadius = "8px";
      prevTargetRef.current = el;
    }, 400);

    return () => {
      if (el) {
        el.style.boxShadow = "";
        el.style.zIndex = "";
        el.style.position = "";
        el.style.transition = "";
        el.style.outline = "";
        el.style.borderRadius = "";
      }
    };
  }, [currentStep]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      onComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) setCurrentStep((s) => s - 1);
  };

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[199] bg-black/30 backdrop-blur-sm"
      />

      {/* Tooltip */}
      <motion.div
        ref={tooltipRef}
        key={currentStep}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={spring}
        className="fixed z-[202] w-[380px] bg-white rounded-2xl shadow-[0_32px_64px_-24px_rgba(0,0,0,0.25)] border border-slate-200/50 p-6"
        style={{ top: tooltipPos.top, left: tooltipPos.left }}
      >
        {/* Step indicator */}
        <div className="flex items-center gap-1.5 mb-4">
          {steps.map((_, i) => (
            <motion.div
              key={i}
              animate={{
                width: i === currentStep ? 24 : 8,
                backgroundColor: i <= currentStep ? "#0ea5e9" : "#e5e7eb",
              }}
              className="h-1.5 rounded-full transition-all"
            />
          ))}
        </div>

        <div className="flex items-center gap-2 mb-3">
          <GraduationCap weight="fill" className="w-5 h-5 text-[#0ea5e9]" />
          <h3 className="text-base font-semibold text-[#1d1d1f]">
            {t((steps[currentStep]?.titleKey || "onboarding.step1_title") as any)}
          </h3>
        </div>

        <p className="text-sm text-[#6b7280] leading-relaxed mb-6">
          {t((steps[currentStep]?.descKey || "onboarding.step1_desc") as any)}
        </p>

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {currentStep + 1} / {steps.length}
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onComplete} className="text-xs text-slate-400 hover:text-slate-600 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors">
              {t("onboarding.skip" as any)}
            </button>
            {currentStep > 0 && (
              <button onClick={handlePrev} className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors">
                <ArrowLeft weight="bold" className="w-4 h-4" />
                {t("onboarding.prev" as any)}
              </button>
            )}
            <button
              onClick={handleNext}
              className="flex items-center gap-1 text-sm font-medium text-white bg-[#0ea5e9] hover:bg-sky-600 px-4 py-2 rounded-xl transition-colors"
            >
              {currentStep < steps.length - 1 ? t("onboarding.next" as any) : t("onboarding.done" as any)}
              {currentStep < steps.length - 1 && <ArrowRight weight="bold" className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
