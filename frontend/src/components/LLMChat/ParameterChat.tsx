import { useState, useRef, useEffect, memo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Gear, X, PaperPlaneTilt, Spinner } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";

interface ParameterChatProps {
  lang: string;
}

interface ModifiableParam {
  key: string;
  labelZh: string;
  labelEn: string;
  value: string;
  type: "number" | "toggle" | "select";
  options?: string[];
}

const defaultParams: ModifiableParam[] = [
  { key: "stopLossPct", labelZh: "止损百分比", labelEn: "Stop Loss %", value: "2.5", type: "number" },
  { key: "positionSize", labelZh: "仓位大小(USD)", labelEn: "Position Size (USD)", value: "5000", type: "number" },
  { key: "momentumEnabled", labelZh: "Momentum 策略", labelEn: "Momentum Strategy", value: "true", type: "toggle" },
  { key: "meanReversionEnabled", labelZh: "均值回归策略", labelEn: "Mean Reversion", value: "true", type: "toggle" },
  { key: "arbitrageEnabled", labelZh: "套利策略", labelEn: "Arbitrage Strategy", value: "false", type: "toggle" },
  { key: "cycleInterval", labelZh: "交易周期(秒)", labelEn: "Cycle Interval (s)", value: "300", type: "number" },
  { key: "gasLimit", labelZh: "Gas 上限 (Gwei)", labelEn: "Gas Limit (Gwei)", value: "500", type: "number" },
  { key: "slippagePct", labelZh: "滑点容忍度", labelEn: "Slippage Tolerance", value: "1.0", type: "number" },
];

const spring = { type: "spring" as const, stiffness: 100, damping: 20 };

const ParameterChat = memo(function ParameterChat({ lang }: ParameterChatProps) {
  const isZh = lang === "zh";
  const sendLlm = useAgentStore((s) => s.sendLlmMessage);
  const llmLoading = useAgentStore((s) => s.llmLoading);

  const [isOpen, setIsOpen] = useState(false);
  const [params, setParams] = useState<ModifiableParam[]>(defaultParams);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "ai"; content: string }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleToggle = useCallback((key: string) => {
    setParams((prev) =>
      prev.map((p) => (p.key === key ? { ...p, value: p.value === "true" ? "false" : "true" } : p))
    );
  }, []);

  const handleChange = useCallback((key: string, val: string) => {
    setParams((prev) => prev.map((p) => (p.key === key ? { ...p, value: val } : p)));
  }, []);

  const handleSend = useCallback(() => {
    if (!chatInput.trim() || llmLoading) return;
    const msg = chatInput.trim();
    setMessages((prev) => [...prev, { role: "user", content: msg }]);
    setChatInput("");
    sendLlm(msg);

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: isZh
          ? "已接收到参数修改请求。我会分析当前市场状况后给出最佳参数建议。您也可以直接在上方手动调整参数值。"
          : "Parameter change request received. I'll analyze current market conditions and suggest optimal values. You can also manually adjust parameters above."
        },
      ]);
    }, 1200);
  }, [chatInput, llmLoading, sendLlm, isZh]);

  return (
    <>
      {!isOpen && (
        <motion.button
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => setIsOpen(true)}
          className="fixed bottom-16 right-24 z-50 w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.08)] flex items-center justify-center hover:border-[#0ea5e9]/30 transition-colors"
        >
          <Gear weight="fill" className="w-5 h-5 text-[#6b7280]" />
        </motion.button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={spring}
            className="fixed bottom-16 right-6 z-50 w-[420px] h-[560px] bg-white rounded-[2rem] shadow-[0_32px_64px_-24px_rgba(0,0,0,0.15)] border border-slate-200/50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Gear weight="fill" className="w-5 h-5 text-[#6b7280]" />
                <div>
                  <h4 className="text-sm font-semibold text-[#1d1d1f]">
                    {isZh ? "参数配置" : "Parameters"}
                  </h4>
                  <p className="text-[11px] text-[#6b7280]">
                    {isZh ? "调整策略或与 AI 对话修改" : "Adjust or chat with AI"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
              >
                <X weight="bold" className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Parameters list */}
            <div className="overflow-y-auto flex-shrink-0 max-h-[220px] border-b border-slate-100">
              <div className="p-4 space-y-2">
                {params.map((param) => (
                  <div
                    key={param.key}
                    className="flex items-center justify-between p-3 rounded-xl bg-[#fafafa] border border-slate-200/50"
                  >
                    <span className="text-xs font-medium text-[#1d1d1f]">
                      {isZh ? param.labelZh : param.labelEn}
                    </span>
                    {param.type === "toggle" ? (
                      <button
                        onClick={() => handleToggle(param.key)}
                        className={`relative w-10 h-5 rounded-full transition-colors ${
                          param.value === "true" ? "bg-[#0ea5e9]" : "bg-slate-300"
                        }`}
                      >
                        <motion.span
                          animate={{ x: param.value === "true" ? 20 : 2 }}
                          transition={{ type: "spring", stiffness: 200, damping: 20 }}
                          className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm"
                        />
                      </button>
                    ) : (
                      <input
                        type="text"
                        value={param.value}
                        onChange={(e) => handleChange(param.key, e.target.value)}
                        className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-mono text-[#1d1d1f] text-right focus:outline-none focus:border-[#0ea5e9]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Chat area */}
            <div className="flex-1 flex flex-col min-h-0">
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="text-center py-2">
                  <p className="text-xs text-[#6b7280]">
                    {isZh
                      ? "💬 在下方对话修改参数，例如：\"调整止损到3%\""
                      : "💬 Chat below to modify, e.g.: \"Set stop loss to 3%\""}
                  </p>
                </div>
                {messages.map((msg, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[#0ea5e9] text-white rounded-br-md"
                          : "bg-[#fafafa] border border-slate-200/50 text-[#1d1d1f] rounded-bl-md"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </motion.div>
                ))}
                {llmLoading && (
                  <div className="flex justify-start">
                    <div className="bg-[#fafafa] border border-slate-200/50 rounded-2xl rounded-bl-md px-4 py-3">
                      <Spinner weight="bold" className="w-4 h-4 text-[#0ea5e9] animate-spin" />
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
                        handleSend();
                      }
                    }}
                    placeholder={isZh ? "输入参数修改指令..." : "Enter parameter change..."}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#fafafa] text-xs text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
                  />
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleSend}
                    disabled={!chatInput.trim() || llmLoading}
                    className="w-8 h-8 rounded-lg bg-[#0ea5e9] text-white flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
                  >
                    <PaperPlaneTilt weight="fill" className="w-3.5 h-3.5" />
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export default ParameterChat;
