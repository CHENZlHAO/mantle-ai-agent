import { memo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, TrendUp, TrendDown, Minus, Circle, CaretDown } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";
import { formatTimeAgo } from "../../utils/format";
import LLMReasoning from "../Strategy/LLMReasoning";
import StrategyChat from "../Strategy/StrategyChat";

const signalConfig: Record<string, { icon: typeof TrendUp; bg: string; text: string; border: string }> = {
  BUY: { icon: TrendUp, bg: "bg-[#059669]/10", text: "text-[#059669]", border: "border-[#059669]/20" },
  SELL: { icon: TrendDown, bg: "bg-[#dc2626]/10", text: "text-[#dc2626]", border: "border-[#dc2626]/20" },
  HOLD: { icon: Minus, bg: "bg-slate-100", text: "text-[#6b7280]", border: "border-slate-200" },
};

function ConfidenceBar({ value, isActive }: { value: number; isActive: boolean }) {
  return (
    <div className="w-full h-2 bg-[#fafafa] rounded-full overflow-hidden relative">
      <motion.div
        className="h-full bg-[#0ea5e9] rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ type: "spring", stiffness: 100, damping: 20, delay: 0.2 }}
      />
      {isActive && (
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#0ea5e9]"
          animate={{ scale: [1, 1.5, 1], opacity: [1, 0.6, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          style={{ right: `${100 - value}%` }}
        />
      )}
    </div>
  );
}

const StrategyPanel = memo(function StrategyPanel() {
  const signals = useAgentStore((s) => s.strategySignals);
  const sendStrategyChat = useAgentStore((s) => s.sendStrategyChatMessage);
  const strategyChats = useAgentStore((s) => s.strategyChats);
  const llmLoading = useAgentStore((s) => s.llmLoading);
  const { t } = useI18n();
  const [expandedSignal, setExpandedSignal] = useState<string | null>(null);

  const getDecisionsForSignal = (signal: (typeof signals)[0]) => {
    if (signal.signal === "BUY") {
      return [
        { icon: "data" as const, text: "RSI(14) = 42，处于超卖反弹区间" },
        { icon: "data" as const, text: "MACD 金叉确认，DIF 上穿 DEA" },
        { icon: "insight" as const, text: "成交量放大 2.3x，市场参与度显著提升" },
        { icon: "check" as const, text: "支撑位 $1.18 已确认，止损设在 $1.15（-2.5%）" },
      ];
    }
    if (signal.signal === "SELL") {
      return [
        { icon: "data" as const, text: "价格触及布林带上轨，RSI 超买（78）" },
        { icon: "insight" as const, text: "成交量萎缩 45%，上涨动能衰竭" },
        { icon: "check" as const, text: "建议止盈 50% 仓位，锁定利润" },
      ];
    }
    return [{ icon: "insight" as const, text: "当前市场方向不明，等待更明确信号" }];
  };

  if (signals.length === 0) {
    return (
      <div className="py-10 text-center">
        <Brain weight="duotone" className="w-10 h-10 text-slate-200 mx-auto mb-3" />
        <p className="text-sm text-[#6b7280]">
          {t("hero.demo")}或{t("wallet.connect")}以接收 AI 策略信号
        </p>
      </div>
    );
  }

  return (
    <div>
      <div>
        <div className="space-y-3">
          {signals.map((signal, i) => {
            const sc = signalConfig[signal.signal] || signalConfig.HOLD;
            const SigIcon = sc.icon;
            const isActive = signal.signal !== "HOLD";
            const isExpanded = expandedSignal === signal.id;
            const chat = strategyChats.find((c) => c.strategyId === signal.id);

            return (
              <motion.div
                key={signal.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 100, damping: 20, delay: i * 0.08 }}
                whileHover={{ borderColor: "rgba(14,165,233,0.3)", scale: 1.01 }}
                className="p-4 rounded-xl bg-[#fafafa] border border-slate-200/50 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative w-8 h-8 rounded-lg bg-[#0ea5e9]/10 flex items-center justify-center">
                      <SigIcon className="w-4 h-4 text-[#0ea5e9]" weight="fill" />
                      {isActive && (
                        <motion.div
                          className="absolute -top-0.5 -right-0.5"
                          animate={{ scale: [1, 1.3, 1], opacity: [1, 0.5, 1] }}
                          transition={{ duration: 1.2, repeat: Infinity }}
                        >
                          <Circle className="w-2 h-2 text-[#059669]" weight="fill" />
                        </motion.div>
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-[#1d1d1f]">{signal.strategy}</h4>
                      <span className="text-xs text-[#6b7280]">{formatTimeAgo(signal.timestamp)}</span>
                    </div>
                  </div>

                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full border ${sc.bg} ${sc.text} ${sc.border}`}>
                    <SigIcon className="w-3 h-3" weight="fill" />
                    {signal.signal === "BUY" ? t("strategy.buy") : signal.signal === "SELL" ? t("strategy.sell") : t("strategy.hold")}
                  </span>
                </div>

                <div className="flex items-center gap-3 mb-3">
                  <span className="text-xs text-[#6b7280]">{t("strategy.confidence")}</span>
                  <div className="flex-1"><ConfidenceBar value={signal.confidence} isActive={isActive} /></div>
                  <span className="text-xs font-mono font-bold text-[#1d1d1f]">{signal.confidence}%</span>
                </div>

                <p className="text-xs text-[#6b7280] leading-relaxed mb-2">{signal.reasoning}</p>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedSignal(isExpanded ? null : signal.id);
                  }}
                  className="flex items-center gap-1 text-xs text-[#0ea5e9] hover:text-sky-600 font-medium transition-colors"
                >
                  {isExpanded ? "Collapse reasoning" : "View AI reasoning"}
                  <motion.span animate={{ rotate: isExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <CaretDown weight="bold" className="w-3 h-3" />
                  </motion.span>
                </button>

                <AnimatePresence>
                  {isExpanded && (
                    <>
                      <LLMReasoning
                        strategy={signal.strategy}
                        confidence={signal.confidence}
                        signal={signal.signal}
                        reasoning={signal.reasoning}
                        decisions={getDecisionsForSignal(signal)}
                        aiDecision={signal.aiDecision}
                      />
                      <StrategyChat
                        strategyName={signal.strategy}
                        messages={chat?.messages || []}
                        onSend={(msg) => sendStrategyChat(signal.id, msg)}
                        loading={llmLoading}
                      />
                    </>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

export default StrategyPanel;
