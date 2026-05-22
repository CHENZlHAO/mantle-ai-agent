import { useState, useRef, useEffect, memo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChatCircleText, X, PaperPlaneTilt, Spinner } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

interface ChatMessage {
  role: "user" | "ai";
  content: string;
  timestamp: number;
}

interface FloatingChatProps {
  messages: ChatMessage[];
  onSend: (message: string) => void;
  loading?: boolean;
}

const spring = { type: "spring" as const, stiffness: 100, damping: 20 };

const FloatingChat = memo(function FloatingChat({
  messages,
  onSend,
  loading,
}: FloatingChatProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const handleSend = useCallback(() => {
    if (!input.trim() || loading) return;
    onSend(input.trim());
    setInput("");
  }, [input, loading, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Toggle button */}
      {!isOpen && (
        <motion.button
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => setIsOpen(true)}
          className="fixed bottom-16 right-6 z-50 w-14 h-14 rounded-2xl bg-[#0ea5e9] text-white shadow-[0_12px_32px_-12px_rgba(14,165,233,0.4)] flex items-center justify-center hover:bg-sky-600 transition-colors"
        >
          <ChatCircleText weight="fill" className="w-6 h-6" />
          {messages.length > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#dc2626] text-white text-[10px] font-bold flex items-center justify-center">
              {messages.filter((m) => m.role === "ai").length}
            </span>
          )}
        </motion.button>
      )}

      {/* Chat panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={spring}
            className="fixed bottom-16 right-6 z-50 w-[400px] h-[520px] bg-white rounded-[2rem] shadow-[0_32px_64px_-24px_rgba(0,0,0,0.15)] border border-slate-200/50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0ea5e9]/10 flex items-center justify-center">
                  <ChatCircleText weight="fill" className="w-4 h-4 text-[#0ea5e9]" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[#1d1d1f]">AI Assistant</h4>
                  <p className="text-[11px] text-[#6b7280]">
                    {t("strategy.askQuestion")}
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

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              <AnimatePresence>
                {messages.length === 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center py-8"
                  >
                    <ChatCircleText weight="duotone" className="w-8 h-8 text-slate-200 mx-auto mb-2" />
                    <p className="text-sm text-[#6b7280]">
                      {t("strategy.askQuestion")}
                    </p>
                  </motion.div>
                )}
                {messages.map((msg, i) => (
                  <motion.div
                    key={msg.timestamp}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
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
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex justify-start"
                  >
                    <div className="bg-[#fafafa] border border-slate-200/50 rounded-2xl rounded-bl-md px-4 py-3">
                      <Spinner weight="bold" className="w-4 h-4 text-[#0ea5e9] animate-spin" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Input */}
            <div className="p-4 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t("strategy.askQuestion") as string}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-[#fafafa] text-sm text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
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
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export default FloatingChat;
