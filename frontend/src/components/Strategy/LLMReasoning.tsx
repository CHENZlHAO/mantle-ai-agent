import { memo } from "react";
import { motion } from "framer-motion";
import { Brain, Lightbulb, ChartBar, CheckCircle } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

interface ReasoningPoint {
  icon: "data" | "insight" | "check";
  text: string;
}

interface LLMReasoningProps {
  strategy: string;
  confidence: number;
  signal: string;
  reasoning: string;
  decisions?: ReasoningPoint[];
  aiDecision?: string;
}

const iconMap = {
  data: ChartBar,
  insight: Lightbulb,
  check: CheckCircle,
};

const iconColors = {
  data: "text-[#0ea5e9]",
  insight: "text-amber-500",
  check: "text-[#059669]",
};

const LLMReasoning = memo(function LLMReasoning({
  strategy,
  confidence,
  signal,
  reasoning,
  decisions = [],
  aiDecision,
}: LLMReasoningProps) {
  const { t } = useI18n();

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
      className="overflow-hidden"
    >
      <div className="mt-4 p-5 rounded-2xl bg-gradient-to-br from-[#0ea5e9]/[0.04] to-[#0ea5e9]/[0.01] border border-[#0ea5e9]/10">
        {/* Header */}
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#0ea5e9]/10 flex items-center justify-center">
            <Brain weight="fill" className="w-4 h-4 text-[#0ea5e9]" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[#1d1d1f]">
              {t("strategy.llmReasoning")}
            </h4>
            <p className="text-xs text-[#6b7280]">
              {strategy} · {confidence}% {t("strategy.confidence")}
            </p>
          </div>
          <span className={`ml-auto text-xs font-bold px-2 py-1 rounded-lg ${
            signal === "BUY" ? "bg-[#059669]/10 text-[#059669]" :
            signal === "SELL" ? "bg-[#dc2626]/10 text-[#dc2626]" :
            "bg-slate-100 text-[#6b7280]"
          }`}>
            {signal}
          </span>
        </div>

        {/* Reasoning text */}
        <div className="mb-4 p-4 rounded-xl bg-white/60 border border-slate-200/50">
          <p className="text-sm text-[#1d1d1f] leading-relaxed whitespace-pre-wrap">
            {reasoning}
          </p>
        </div>

        {/* Decision points */}
        {decisions.length > 0 && (
          <div className="space-y-2.5 mb-4">
            {decisions.map((d, i) => {
              const Icon = iconMap[d.icon];
              const iconColor = iconColors[d.icon];
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-start gap-3"
                >
                  <div className="w-6 h-6 rounded-lg bg-white border border-slate-200/50 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon weight="fill" className={`w-3.5 h-3.5 ${iconColor}`} />
                  </div>
                  <p className="text-sm text-[#1d1d1f] leading-relaxed">{d.text}</p>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* AI Decision summary */}
        {aiDecision && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-4 rounded-xl bg-[#059669]/5 border border-[#059669]/15"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <CheckCircle weight="fill" className="w-4 h-4 text-[#059669]" />
              <span className="text-xs font-semibold text-[#059669]">
                AI Decision
              </span>
            </div>
            <p className="text-sm text-[#1d1d1f] leading-relaxed">
              {aiDecision}
            </p>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
});

export default LLMReasoning;
