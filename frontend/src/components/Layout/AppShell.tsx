import { ReactNode, memo, RefObject } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SignOut } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";
import AmbientBackground from "../Animations/AmbientBackground";
import FloatingChat from "../LLMChat/FloatingChat";
import ParameterChat from "../LLMChat/ParameterChat";
import HeroSection from "../Hero/HeroSection";
import TopBar from "./TopBar";
import LlmTicker from "../LLMChat/LlmTicker";
import GuidedTour from "../Onboarding/GuidedTour";
import type { WalletConfig } from "../../types";
import type { ChatMessage } from "../../hooks/useAgent";

interface AppShellProps {
  demoMode: boolean;
  walletConfig: WalletConfig | null;
  llmMessages: ChatMessage[];
  llmLoading: boolean;
  hasChosen: boolean;
  showTutorial: boolean;
  wsConnected: boolean;
  dashboardRef: RefObject<HTMLDivElement | null>;
  onStartDemo: () => void;
  onStartBeginner: () => void;
  onOpenWalletSelector: () => void;
  onScrollToDashboard: () => void;
  onDemoToggle: (v: boolean) => void;
  onLlmSend: (msg: string) => void;
  onCloseTutorial: () => void;
  onSettingsClick: () => void;
  onSocialClick: () => void;
  lang: string;
  onToggleLang: () => void;
  children: ReactNode;
}

const AppShell = memo(function AppShell(props: AppShellProps) {
  const {
    demoMode, walletConfig, llmMessages, llmLoading, hasChosen, showTutorial, wsConnected, dashboardRef,
    onStartDemo, onStartBeginner, onOpenWalletSelector, onScrollToDashboard, onDemoToggle, onLlmSend,
    onCloseTutorial, onSettingsClick, onSocialClick, lang, onToggleLang, children,
  } = props;
  const isZh = lang === "zh";
  const signals = useAgentStore((s) => s.strategySignals);

  return (
    <div className="relative">
      <AmbientBackground />

      <HeroSection
        demoMode={demoMode}
        walletConfig={walletConfig}
        hasChosen={hasChosen}
        onStartDemo={onStartDemo}
        onStartBeginner={onStartBeginner}
        onOpenWalletSelector={onOpenWalletSelector}
        onEnterDashboard={onScrollToDashboard}
        lang={lang}
        onToggleLang={onToggleLang}
      />

      <AnimatePresence>
        {hasChosen && (
          <motion.section
            ref={dashboardRef as any}
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.25, 1, 0.5, 1] }}
            className="relative min-h-[100dvh] bg-[#f0f2f5]"
          >
            <TopBar
              wsConnected={wsConnected}
              demoMode={demoMode}
              lang={lang}
              onToggleLang={onToggleLang}
              onWalletClick={onOpenWalletSelector}
              onSettingsClick={onSettingsClick}
              onSocialClick={onSocialClick}
              onHelpClick={() => {}}
            />

            <main className="pt-16 pb-28 px-6 max-w-7xl mx-auto">
              {children}
            </main>

            {demoMode && (
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onDemoToggle(false)}
                className="fixed bottom-16 left-6 z-40 flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#dc2626] text-white text-sm font-medium shadow-[0_12px_32px_-12px_rgba(220,38,38,0.4)] hover:bg-red-700 transition-colors"
              >
                <SignOut weight="bold" className="w-4 h-4" />
                {isZh ? "退出演示" : "Exit Demo"}
              </motion.button>
            )}

            <LlmTicker signals={signals} />

            <FloatingChat messages={llmMessages} onSend={onLlmSend} loading={llmLoading} />

            <ParameterChat lang={lang} />
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showTutorial && (
          <GuidedTour onComplete={onCloseTutorial} lang={lang} />
        )}
      </AnimatePresence>
    </div>
  );
});

export default AppShell;
