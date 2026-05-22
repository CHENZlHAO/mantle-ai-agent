import { useState, useRef, useEffect, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PaperPlaneTilt, Spinner } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

interface ChatMessage {
  role: "user" | "ai";
  content: string;
  timestamp: number;
}

interface StrategyChatProps {
  strategyName: string;
  messages: ChatMessage[];
  onSend: (message: string) => void;
  loading?: boolean;
}

const StrategyChat = memo(function StrategyChat({
  strategyName,
  messages,
  onSend,
  loading,
}: StrategyChatProps) {
  const { t } = useI18n();
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || loading) return;
    onSend(input.trim());
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mt-4 border-t border-slate-100 pt-4"
    >
      <div ref={scrollRef} className="max-h-[200px] overflow-y-auto space-y-3 mb-3">
        <AnimatePresence>
          {messages.map((msg, i) => (
            <motion.div
              key={msg.timestamp}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#0ea5e9] text-white rounded-br-md"
                    : "bg-[#fafafa] border border-slate-200/50 text-[#1d1d1f] rounded-bl-md"
                }`}
              >
                {msg.content}
              </div>
            </motion.div>
          ))}
          {loading && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex justify-start"
            >
              <div className="bg-[#fafafa] border border-slate-200/50 rounded-2xl rounded-bl-md px-4 py-3">
                <Spinner weight="bold" className="w-4 h-4 text-[#0ea5e9] animate-spin" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t("strategy.askQuestion") as string}
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
        />
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleSend}
          disabled={!input.trim() || loading}
          className="w-10 h-10 rounded-xl bg-[#0ea5e9] text-white flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
        >
          <PaperPlaneTilt weight="fill" className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.div>
  );
});

export default StrategyChat;
