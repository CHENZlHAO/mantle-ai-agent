import { memo, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, X, PaperPlaneTilt, Spinner } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import { useAgentStore } from "../../hooks/useAgent";
import type { StrategySignal } from "../../types";

interface LlmTickerProps {
  signals: StrategySignal[];
}

const spring = { type: "spring" as const, stiffness: 100, damping: 20 };

function generateBroadcast(signal: StrategySignal, isZh: boolean): string {
  const reasons: Record<string, string> = {
    Momentum: isZh
      ? "MACD金叉+成交量放大2.3x"
      : "MACD crossover + 2.3x volume surge",
    "Mean Reversion": isZh
      ? "RSI触及超卖反弹区间"
      : "RSI hit oversold bounce zone",
    Arbitrage: isZh
      ? "跨DEX价差检测到0.8%套利机会"
      : "Cross-DEX 0.8% arbitrage detected",
  };

  const reason = reasons[signal.strategy] || (isZh ? "市场数据分析" : "market data analysis");
  const action = signal.signal === "BUY"
    ? (isZh ? "买入" : "buying")
    : signal.signal === "SELL"
    ? (isZh ? "卖出" : "selling")
    : (isZh ? "暂停" : "holding");

  const pair = signal.strategy === "Momentum" ? "MNT/USDT"
    : signal.strategy === "Mean Reversion" ? "WETH/USDC"
    : "MNT/WETH";

  if (signal.signal === "HOLD") {
    return isZh
      ? `因${reason}，${signal.strategy}策略暂停${pair}交易，等待更明确信号`
      : `${signal.strategy} holding ${pair}: ${reason}, awaiting clearer signal`;
  }

  return isZh
    ? `因${reason}，${signal.strategy}策略进行了${pair}${action}（置信度${signal.confidence}%）`
    : `${signal.strategy} ${signal.signal} ${pair}: ${reason} (${signal.confidence}% confidence)`;
}

const LlmTicker = memo(function LlmTicker({ signals }: LlmTickerProps) {
  const { t, lang } = useI18n();
  const isZh = lang === "zh";
  const sendStrategyChat = useAgentStore((s) => s.sendStrategyChatMessage);
  const strategyChats = useAgentStore((s) => s.strategyChats);
  const llmLoading = useAgentStore((s) => s.llmLoading);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");

  const handleSend = useCallback((strategyId: string) => {
    if (!chatInput.trim() || llmLoading) return;
    sendStrategyChat(strategyId, chatInput.trim());
    setChatInput("");
  }, [chatInput, llmLoading, sendStrategyChat]);

  const broadcasts = signals.map((s) => generateBroadcast(s, isZh));

  return (
    <>
      {/* Ticker bar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="fixed bottom-0 left-0 right-0 z-30 h-12 bg-white/90 backdrop-blur-xl border-t border-slate-200/50 flex items-center overflow-hidden"
      >
        {/* Label */}
        <div className="flex items-center gap-3 px-4 shrink-0 border-r border-slate-200/50 h-full">
          <Brain weight="fill" className="w-4 h-4 text-[#0ea5e9]" />
          <span className="text-xs font-medium text-[#1d1d1f]">
            {isZh ? "AI 实时播报" : "AI Live Feed"}
          </span>
        </div>

        {/* Scrolling broadcast */}
        <div className="flex-1 overflow-hidden relative">
          <div className="flex whitespace-nowrap">
            <motion.div
              animate={{ x: ["0%", "-100%"] }}
              transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
              className="flex items-center gap-8 px-4"
            >
              {broadcasts.length > 0 ? broadcasts.map((text, i) => (
                <span key={i} className="flex items-center gap-2 text-xs min-w-max">
                  <span className="text-[#1d1d1f]">{text}</span>
                  <span className="w-1 h-1 rounded-full bg-[#0ea5e9] shrink-0" />
                </span>
              )) : (
                <span className="text-xs text-[#6b7280]">
                  {isZh ? "等待 AI 策略信号..." : "Awaiting AI strategy signals..."}
                </span>
              )}
            </motion.div>
            {/* Duplicate for seamless loop */}
            {broadcasts.length > 0 && (
              <motion.div
                animate={{ x: ["0%", "-100%"] }}
                transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                className="flex items-center gap-8 px-4"
              >
                {broadcasts.map((text, i) => (
                  <span key={`dup-${i}`} className="flex items-center gap-2 text-xs min-w-max">
                    <span className="text-[#1d1d1f]">{text}</span>
                    <span className="w-1 h-1 rounded-full bg-[#0ea5e9] shrink-0" />
                  </span>
                ))}
              </motion.div>
            )}
          </div>
        </div>

        {/* Expand buttons */}
        <div className="flex items-center gap-1 px-3 shrink-0">
          {signals.map((s) => (
            <button
              key={s.id}
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                expandedId === s.id
                  ? "bg-[#0ea5e9] text-white"
                  : "bg-slate-100 text-[#6b7280] hover:bg-slate-200"
              }`}
            >
              {s.strategy}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Expandable detail card */}
      <AnimatePresence>
        {expandedId && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={spring}
            className="fixed bottom-14 right-6 z-[45] w-[420px] max-h-[520px] bg-white rounded-[2rem] shadow-[0_32px_64px_-24px_rgba(0,0,0,0.15)] border border-slate-200/50 overflow-hidden flex flex-col"
          >
            {(() => {
              const signal = signals.find((s) => s.id === expandedId);
              const chat = strategyChats.find((c) => c.strategyId === expandedId);
              if (!signal) return null;

              return (
                <>
                  <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <Brain weight="fill" className="w-4 h-4 text-[#0ea5e9]" />
                      <div>
                        <h4 className="text-sm font-semibold text-[#1d1d1f]">{signal.strategy}</h4>
                        <span className={`text-xs font-bold ${
                          signal.signal === "BUY" ? "text-[#059669]" :
                          signal.signal === "SELL" ? "text-[#dc2626]" : "text-[#6b7280]"
                        }`}>
                          {signal.signal} · {signal.confidence}% {t("strategy.confidence")}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => setExpandedId(null)}
                      className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
                    >
                      <X weight="bold" className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-5 border-b border-slate-100">
                    <p className="text-xs text-[#6b7280] mb-2 font-medium">
                      {isZh ? "AI 推理" : "AI Reasoning"}
                    </p>
                    <p className="text-sm text-[#1d1d1f] leading-relaxed">{signal.reasoning}</p>
                    {signal.aiDecision && (
                      <div className="mt-3 p-3 rounded-xl bg-[#059669]/5 border border-[#059669]/15">
                        <p className="text-xs font-semibold text-[#059669] mb-1">AI Decision</p>
                        <p className="text-sm text-[#1d1d1f]">{signal.aiDecision}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[180px]">
                      {chat?.messages.map((msg, i) => (
                        <motion.div
                          key={msg.timestamp}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                        >
                          <div className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                            msg.role === "user"
                              ? "bg-[#0ea5e9] text-white rounded-br-md"
                              : "bg-[#fafafa] border border-slate-200/50 text-[#1d1d1f] rounded-bl-md"
                          }`}>
                            {msg.content}
                          </div>
                        </motion.div>
                      ))}
                      {llmLoading && (
                        <div className="flex justify-start">
                          <div className="bg-[#fafafa] border border-slate-200/50 rounded-2xl rounded-bl-md px-3 py-2">
                            <Spinner weight="bold" className="w-3.5 h-3.5 text-[#0ea5e9] animate-spin" />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-3 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSend(expandedId);
                            }
                          }}
                          placeholder={t("strategy.askQuestion") as string}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#fafafa] text-xs text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
                        />
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleSend(expandedId)}
                          disabled={!chatInput.trim() || llmLoading}
                          className="w-8 h-8 rounded-lg bg-[#0ea5e9] text-white flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
                        >
                          <PaperPlaneTilt weight="fill" className="w-3.5 h-3.5" />
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export default LlmTicker;
