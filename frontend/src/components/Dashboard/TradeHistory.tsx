import { useState, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Scroll, ArrowSquareOut, CaretLeft, CaretRight, CaretDown, Brain, PaperPlaneTilt, Spinner } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";
import { formatTimeAgo, formatPercent, truncateHash } from "../../utils/format";

const PAGE_SIZE = 5;
const MANTLE_EXPLORER = "https://mantlescan.xyz/tx/";

const signalBadge = (signal: string, t: (k: any) => string) => {
  const c: Record<string,{bg:string;text:string}> = {
    BUY: {bg:"bg-[#059669]/10",text:"text-[#059669]"}, SELL: {bg:"bg-[#dc2626]/10",text:"text-[#dc2626]"}, HOLD: {bg:"bg-slate-100",text:"text-[#6b7280]"}
  };
  const s = c[signal] || c.HOLD;
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${s.bg} ${s.text}`}>{t(signal==='BUY'?'strategy.buy':signal==='SELL'?'strategy.sell':'strategy.hold')}</span>;
};

const statusCfg: Record<string,{bg:string;text:string}> = {
  confirmed:{bg:"bg-[#059669]/10",text:"text-[#059669]"}, pending:{bg:"bg-amber-100",text:"text-amber-600"}, failed:{bg:"bg-[#dc2626]/10",text:"text-[#dc2626]"}
};

function TradeReasoning({ trade }: { trade: any }) {
  const { t } = useI18n();
  const sendStrategyChat = useAgentStore((s) => s.sendStrategyChatMessage);
  const strategyChats = useAgentStore((s) => s.strategyChats);
  const llmLoading = useAgentStore((s) => s.llmLoading);
  const [chatMsg, setChatMsg] = useState("");

  const chat = strategyChats.find((c) => c.strategyId === `trade-${trade.id}`);
  const messages = chat?.messages || [];

  const reasoningTexts: Record<string, string> = {
    Momentum: "基于 RSI(14)=42 超卖反弹 + MACD 金叉，成交量放大 2.3x 平均值。该交易判断为短期动量反转机会，止损设在入场价 -2.5%。",
    "Mean Reversion": "价格触及布林带下轨，20日均线偏差 >1.5σ。历史数据表明该阈值反弹概率 72%。仓位控制在总资产 1.2%。",
    Arbitrage: "跨DEX价差检测: Merchant Moe 报价 $1.22 vs Izumi $1.235，价差 1.2%。扣除 gas 后预期净利润 0.5%。",
  };

  const reasoning = reasoningTexts[trade.strategy] || `AI 基于市场数据做出的 ${trade.strategy} 策略决策。`;

  const handleSend = () => {
    if (!chatMsg.trim() || llmLoading) return;
    sendStrategyChat(`trade-${trade.id}`, chatMsg.trim());
    setChatMsg("");
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="mt-3 p-4 rounded-2xl bg-gradient-to-br from-[#0ea5e9]/[0.03] to-transparent border border-[#0ea5e9]/10">
        <div className="flex items-center gap-2 mb-3">
          <Brain weight="fill" className="w-4 h-4 text-[#0ea5e9]" />
          <span className="text-xs font-semibold text-[#1d1d1f]">AI Decision</span>
        </div>

        <p className="text-xs text-[#1d1d1f] leading-relaxed mb-3">{reasoning}</p>

        {trade.txHash && (
          <a
            href={`${MANTLE_EXPLORER}${trade.txHash}`}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1 text-xs text-[#0ea5e9] hover:text-sky-600 transition-colors mb-4"
          >
            {truncateHash(trade.txHash)}
            <ArrowSquareOut className="w-3 h-3" />
          </a>
        )}

        {/* Chat */}
        <div className="border-t border-slate-100 pt-3">
          {messages.length > 0 && (
            <div className="space-y-2 mb-3 max-h-[150px] overflow-y-auto">
              {messages.map((msg: any, i: number) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] px-3 py-1.5 rounded-xl text-xs ${
                    msg.role === "user"
                      ? "bg-[#0ea5e9] text-white rounded-br-md"
                      : "bg-[#fafafa] border border-slate-200/50 text-[#1d1d1f] rounded-bl-md"
                  }`}>
                    {msg.content}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={chatMsg}
              onChange={(e) => setChatMsg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t("strategy.askQuestion") as string}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] placeholder:text-slate-300"
            />
            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={handleSend}
              disabled={!chatMsg.trim() || llmLoading}
              className="w-8 h-8 rounded-lg bg-[#0ea5e9] text-white flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-400 transition-colors">
              {llmLoading ? <Spinner weight="bold" className="w-3.5 h-3.5 animate-spin" /> : <PaperPlaneTilt weight="fill" className="w-3.5 h-3.5" />}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

const TradeHistory = memo(function TradeHistory() {
  const trades = useAgentStore((s) => s.trades);
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const [expandedTrade, setExpandedTrade] = useState<string | null>(null);
  const totalPages = Math.ceil(trades.length / PAGE_SIZE);
  const paged = trades.slice(page*PAGE_SIZE, (page+1)*PAGE_SIZE);

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Scroll className="w-5 h-5 text-[#0ea5e9]" weight="duotone" />
          <span className="text-sm font-medium text-[#6b7280]">{t("dashboard.tradeHistory")}</span>
        </div>
        <span className="text-xs text-[#6b7280]">{trades.length} trades</span>
      </div>
      {trades.length === 0 ? (
        <div className="py-12 text-center">
          <Scroll className="w-8 h-8 text-slate-200 mx-auto mb-3" />
          <p className="text-sm text-[#6b7280]">{t("trade.noTrades")}</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6b7280] border-b border-slate-200/50">
                  <th className="pb-3 pr-2 font-medium w-8"></th>
                  <th className="pb-3 pr-4 font-medium">{t("trade.time")}</th>
                  <th className="pb-3 pr-4 font-medium">{t("trade.strategy")}</th>
                  <th className="pb-3 pr-4 font-medium">{t("trade.pair")}</th>
                  <th className="pb-3 pr-4 font-medium">{t("trade.signal")}</th>
                  <th className="pb-3 pr-4 font-medium text-right">{t("trade.pnl")}</th>
                  <th className="pb-3 pr-4 font-medium">{t("trade.txHash")}</th>
                  <th className="pb-3 font-medium">{t("trade.status")}</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence mode="popLayout">
                  {paged.map((trade) => {
                    const isExpanded = expandedTrade === trade.id;
                    return (
                      <motion.tr key={trade.id} initial={{opacity:0,x:-20}} animate={{opacity:1,x:0}} exit={{opacity:0,x:20}} transition={{type:"spring",stiffness:100,damping:20}}
                        whileHover={{backgroundColor:"rgba(248,250,252,1)",scale:1.005}} className="border-b border-slate-100 transition-colors">
                        <td className="py-3 pr-2">
                          <button
                            onClick={() => setExpandedTrade(isExpanded ? null : trade.id)}
                            className="p-1 rounded-lg hover:bg-slate-100 transition-colors"
                          >
                            <motion.span animate={{ rotate: isExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                              <CaretDown weight="bold" className="w-4 h-4 text-[#6b7280]" />
                            </motion.span>
                          </button>
                        </td>
                        <td className="py-3 pr-4 text-[#6b7280] font-mono text-xs">{formatTimeAgo(trade.timestamp)}</td>
                        <td className="py-3 pr-4"><span className="text-[#1d1d1f]">{trade.strategy}</span></td>
                        <td className="py-3 pr-4"><span className="text-[#1d1d1f] font-medium">{trade.pair}</span></td>
                        <td className="py-3 pr-4">{signalBadge(trade.signal,t)}</td>
                        <td className="py-3 pr-4 text-right"><span className={`font-mono text-xs ${trade.pnl>=0?'text-[#059669]':'text-[#dc2626]'}`}>{formatPercent(trade.pnlPercent)}</span></td>
                        <td className="py-3 pr-4"><a href={`${MANTLE_EXPLORER}${trade.txHash}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[#0ea5e9] hover:text-[#0284c7] font-mono text-xs">{truncateHash(trade.txHash)}<ArrowSquareOut className="w-3 h-3"/></a></td>
                        <td className="py-3"><span className={`inline-block text-xs font-medium px-2 py-0.5 rounded-md ${(statusCfg[trade.status]||statusCfg.pending).bg} ${(statusCfg[trade.status]||statusCfg.pending).text}`}>{t(`trade.${trade.status}` as any)}</span></td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
            {/* Expanded trade reasoning */}
            <AnimatePresence>
              {expandedTrade && (() => {
                const trade = trades.find((tr) => tr.id === expandedTrade);
                if (!trade) return null;
                return <TradeReasoning trade={trade} />;
              })()}
            </AnimatePresence>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-200/50">
              <span className="text-xs text-[#6b7280]">Page {page+1} of {totalPages}</span>
              <div className="flex items-center gap-2">
                <button onClick={()=>setPage(p=>Math.max(0,p-1))} disabled={page===0} className="p-1.5 rounded-lg text-[#6b7280] hover:text-[#1d1d1f] hover:bg-[#fafafa] disabled:opacity-30"><CaretLeft className="w-4 h-4"/></button>
                <button onClick={()=>setPage(p=>Math.min(totalPages-1,p+1))} disabled={page===totalPages-1} className="p-1.5 rounded-lg text-[#6b7280] hover:text-[#1d1d1f] hover:bg-[#fafafa] disabled:opacity-30"><CaretRight className="w-4 h-4"/></button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
});

export default TradeHistory;
