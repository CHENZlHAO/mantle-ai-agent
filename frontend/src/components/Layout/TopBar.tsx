import { useState, useEffect, memo } from "react";
import { motion } from "framer-motion";
import { WifiHigh, WifiX, Wallet, Clock, Question, Gear, ChatCenteredText } from "@phosphor-icons/react";
import clsx from "clsx";
import { useI18n } from "../../i18n";
import { useAgentStore } from "../../hooks/useAgent";
import { useCountUp } from "../../hooks/useCountUp";
import { formatDuration } from "../../utils/format";

interface TopBarProps {
  wsConnected: boolean;
  demoMode?: boolean;
  lang: string;
  onToggleLang: () => void;
  onHelpClick?: () => void;
  onWalletClick?: () => void;
  onSettingsClick?: () => void;
  onSocialClick?: () => void;
}

const TopBar = memo(function TopBar({ wsConnected, demoMode, lang, onToggleLang, onHelpClick, onWalletClick, onSettingsClick, onSocialClick }: TopBarProps) {
  const { t } = useI18n();
  const agentStatus = useAgentStore((s) => s.agentStatus);
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const iv = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(iv);
  }, []);

  const running = agentStatus.running;
  const pnl = agentStatus.totalPnl;
  const pnlPos = pnl >= 0;
  const cPnl = useCountUp(pnl, { duration: 800 });
  const cWR = useCountUp(agentStatus.winRate, { duration: 800 });
  const cTr = useCountUp(agentStatus.totalTrades, { duration: 800 });

  return (
    <header className="h-14 flex items-center justify-between px-6 bg-white/85 backdrop-blur-xl border-b border-slate-200/40 sticky top-0 z-30">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          {running ? (
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0ea5e9] opacity-40" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0ea5e9]" />
            </span>
          ) : <span className="w-2 h-2 rounded-full bg-slate-300" />}
          <span className="text-xs font-medium text-[#1d1d1f]">{running ? t("agent.running") : t("agent.stopped")}</span>
        </div>
        {running && <div className="flex items-center gap-1 text-[11px] text-slate-400 font-mono"><Clock size={12} /><span>{formatDuration(agentStatus.uptime)}</span></div>}
        <span className="w-px h-4 bg-slate-200" />
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1"><span className="text-slate-400">{t("dashboard.totalPnl")}</span><motion.span key={pnl.toFixed(2)} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} className={clsx("font-mono font-medium tabular-nums",pnlPos?"text-emerald-500":"text-red-500")}>{pnlPos?"+":""}${cPnl.toFixed(2)}</motion.span></div>
          <div className="flex items-center gap-1"><span className="text-slate-400">{t("winRate")}</span><span className="font-mono font-medium text-[#1d1d1f] tabular-nums">{cWR.toFixed(1)}%</span></div>
          <div className="flex items-center gap-1"><span className="text-slate-400">{t("dashboard.totalTrades")}</span><span className="font-mono font-medium text-[#1d1d1f] tabular-nums">{Math.round(cTr)}</span></div>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {/* Wallet */}
        {onWalletClick && (
          <motion.button
            whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={onWalletClick}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#0ea5e9] hover:bg-[#0ea5e9]/5 border border-[#0ea5e9]/15 transition-colors"
          >
            <Wallet weight="fill" className="w-3.5 h-3.5" />
            {t("wallet.connect")}
          </motion.button>
        )}

        {/* Social */}
        {onSocialClick && (
          <motion.button
            whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={onSocialClick}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-[#1d1d1f] hover:bg-slate-100 transition-colors"
            title="Telegram / Discord / Slack"
          >
            <ChatCenteredText weight="regular" className="w-3.5 h-3.5" />
          </motion.button>
        )}

        {/* Settings */}
        {onSettingsClick && (
          <motion.button
            whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={onSettingsClick}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-[#1d1d1f] hover:bg-slate-100 transition-colors"
            title="Contract Settings"
          >
            <Gear weight="regular" className="w-3.5 h-3.5" />
          </motion.button>
        )}

        {/* Language */}
        <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={onToggleLang} className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors">{lang==="zh"?"EN":"中文"}</motion.button>

        {/* Help */}
        {onHelpClick && <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={onHelpClick} className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" title={t("onboarding.help" as any)}><Question size={16} /></motion.button>}

        {/* Connection status */}
        <div className="flex items-center gap-1 text-[11px]">{wsConnected?(<><WifiHigh size={14} className="text-emerald-500"/><span className="font-medium text-emerald-500">{t("live")}</span></>):(<><WifiX size={14} className="text-red-500"/><span className="font-medium text-red-500">{t("offline")}</span></>)}</div>
        <span className="text-[11px] text-slate-400 font-mono tabular-nums">{time.toLocaleTimeString("en-US",{hour12:false,hour:"2-digit",minute:"2-digit"})}</span>
      </div>
    </header>
  );
});

export default TopBar;
