import { memo } from "react";
import { motion } from "framer-motion";
import { CaretDown, Wallet, Play, Rocket, Globe, GraduationCap } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import { useAgentStore } from "../../hooks/useAgent";
import { formatUSD } from "../../utils/format";
import type { WalletConfig } from "../../types";

interface HeroSectionProps {
  demoMode: boolean;
  walletConfig: WalletConfig | null;
  hasChosen: boolean;
  onStartDemo: () => void;
  onStartBeginner: () => void;
  onOpenWalletSelector: () => void;
  onEnterDashboard: () => void;
  lang: string;
  onToggleLang: () => void;
}

const HeroSection = memo(function HeroSection(props: HeroSectionProps) {
  const { demoMode, walletConfig, hasChosen, onStartDemo, onStartBeginner, onOpenWalletSelector, onEnterDashboard, lang, onToggleLang } = props;
  const { t } = useI18n();
  const isZh = lang === "zh";
  const agentStatus = useAgentStore((s) => s.agentStatus);
  const totalPnl = agentStatus.totalPnl;
  const running = agentStatus.running;
  const hasWallet = !!walletConfig;

  const heroBalance = demoMode ? 32814.56 : hasWallet ? 0 : null;
  const heroChange = demoMode ? 8.24 : 0;

  return (
    <section className="relative min-h-[100dvh] flex flex-col overflow-hidden" style={{ backgroundColor: "#f0f2f5" }}>
      <div className="absolute top-6 right-6 z-20">
        <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={onToggleLang}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 backdrop-blur-sm border border-slate-200/50 text-sm font-medium text-slate-500 hover:text-slate-700 hover:bg-white transition-colors shadow-sm">
          <Globe weight="regular" className="w-4 h-4" />
          {lang === "zh" ? "EN" : "中文"}
        </motion.button>
      </div>

      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-[40rem] h-[40rem] bg-[#0ea5e9]/[0.03] rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-[32rem] h-[32rem] bg-slate-200/30 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.25, 1, 0.5, 1] }}
        className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-8"
      >
        <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} className="mb-10">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#0ea5e9]/10 to-[#0ea5e9]/5 flex items-center justify-center border border-[#0ea5e9]/10">
            <Wallet weight="duotone" className="w-12 h-12 text-[#0ea5e9]" />
          </div>
        </motion.div>

        <h1 className="text-4xl font-bold text-[#1d1d1f] tracking-tight mb-3">Mantle AI</h1>
        <p className="text-base text-[#6b7280] mb-16 max-w-md leading-relaxed">
          {isZh ? "AI 驱动的自动化 DeFi 交易助手" : "AI-powered automated DeFi trading assistant"}
        </p>

        {(demoMode || hasWallet) ? (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.2 }} className="mb-16">
            <p className="text-6xl font-light font-mono text-[#1d1d1f] tracking-tight tabular-nums">{formatUSD(heroBalance!)}</p>
            <p className="text-base text-[#6b7280] mt-3">{isZh ? "资产估值" : "Portfolio Value"}</p>
            <div className="flex items-center justify-center gap-5 mt-4">
              <span className={`text-base font-mono font-medium ${totalPnl >= 0 ? "text-[#059669]" : "text-[#dc2626]"}`}>{totalPnl >= 0 ? "+" : ""}{heroChange}% {isZh ? "收益率" : "return"}</span>
              <span className="w-1 h-1 rounded-full bg-slate-300" />
              <span className="flex items-center gap-2 text-base text-[#6b7280]">
                <span className="relative flex h-2.5 w-2.5">
                  {running && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#059669] opacity-30" />}
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${running ? "bg-[#059669]" : "bg-slate-300"}`} />
                </span>
                {running ? (isZh ? "代理运行中" : "Agent running") : (isZh ? "代理已停止" : "Agent stopped")}
              </span>
            </div>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.2 }} className="mb-16">
            <p className="text-xl text-[#6b7280] font-light">{t("hero.connectPrompt")}</p>
          </motion.div>
        )}

        {!hasChosen ? (
          <div className="flex flex-col items-center gap-3 mb-20">
            <div className="flex items-center gap-4">
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={onOpenWalletSelector}
                className="flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-[#0ea5e9] text-white text-base font-medium hover:bg-sky-600 transition-colors shadow-[0_12px_32px_-12px_rgba(14,165,233,0.35)]">
                <Rocket weight="fill" className="w-5 h-5" />{isZh ? "开始使用" : "Get Started"}
              </motion.button>
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={onStartDemo}
                className="flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-white border border-slate-200 text-[#1d1d1f] text-base font-medium hover:bg-[#fafafa] hover:border-[#0ea5e9]/30 transition-colors shadow-sm">
                <Play weight="fill" className="w-5 h-5 text-[#0ea5e9]" />{isZh ? "演示模式" : "Demo"}
              </motion.button>
            </div>
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={onStartBeginner}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium text-[#6b7280] hover:text-[#1d1d1f] hover:bg-white/60 transition-colors">
              <GraduationCap weight="regular" className="w-4 h-4" />
              {isZh ? "我是新手，带我了解功能" : "I'm new, show me around"}
            </motion.button>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-20">
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={onEnterDashboard}
              className="flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-[#0ea5e9] text-white text-base font-medium hover:bg-sky-600 transition-colors shadow-[0_12px_32px_-12px_rgba(14,165,233,0.35)]">
              {isZh ? "进入交易面板" : "Enter Dashboard"}
            </motion.button>
          </motion.div>
        )}

        {hasChosen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, y: [0, 8, 0] }}
            transition={{ opacity: { duration: 0.6, delay: 0.4 }, y: { duration: 2, repeat: Infinity, ease: "easeInOut" } }}
            className="absolute bottom-12 flex flex-col items-center gap-2">
            <CaretDown weight="bold" className="w-6 h-6 text-slate-300" />
            <span className="text-sm text-slate-400 font-medium">{t("hero.scrollHint")}</span>
          </motion.div>
        )}
      </motion.div>
    </section>
  );
});

export default HeroSection;
