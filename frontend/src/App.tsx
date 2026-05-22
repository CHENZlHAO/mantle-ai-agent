import { useState, useCallback, useRef, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { I18nProvider, useI18n } from "./i18n";
import AppShell from "./components/Layout/AppShell";
import WalletSelector from "./components/Wallet/WalletSelector";
import SettingsPanel from "./components/Settings/SettingsPanel";
import SocialIntegrations from "./components/Settings/SocialIntegrations";
import GlassCard from "./components/shared/GlassCard";
import PnLChart from "./components/Dashboard/PnLChart";
import TradeHistory from "./components/Dashboard/TradeHistory";
import Holdings from "./components/Dashboard/Holdings";
import OnChainResume from "./components/Dashboard/OnChainResume";
import PriceMonitor from "./components/Console/PriceMonitor";
import StrategyPanel from "./components/Console/StrategyPanel";
import RiskAlerts from "./components/Console/RiskAlerts";
import AgentStatus from "./components/Console/AgentStatus";
import { useAgentStore } from "./hooks/useAgent";
import { useWebSocket } from "./hooks/useWebSocket";
import type { WalletConfig } from "./types";

const BACKEND_URL = "http://localhost:8000";



async function postWalletSession(address: string, chainId: number, walletId: string): Promise<string | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/wallet/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, chain_id: chainId, wallet_id: walletId }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.session_token;
    }
  } catch {}
  return null;
}

async function callBackendAgent(action: "start" | "stop"): Promise<boolean> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/agent/${action}`, { method: "POST" });
    return res.ok;
  } catch { return false; }
}

function AppContent() {
  const { lang, setLang } = useI18n();
  const setDemoMode = useAgentStore((s) => s.setDemoMode);
  const demoMode = useAgentStore((s) => s.demoMode);
  const sendLlm = useAgentStore((s) => s.sendLlmMessage);
  const llmMessages = useAgentStore((s) => s.llmMessages);
  const llmLoading = useAgentStore((s) => s.llmLoading);

  const [hasChosen, setHasChosen] = useState(false);
  const [showWalletSelector, setShowWalletSelector] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSocial, setShowSocial] = useState(false);
  const [walletConfig, setWalletConfig] = useState<WalletConfig | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const dashboardRef = useRef<HTMLDivElement>(null);

  // ---- WebSocket: only active when dashboard is shown (not in demo mode) ----
  const { connected: wsConnected } = useWebSocket();

  const scrollToDashboard = useCallback(() => {
    setTimeout(() => {
      dashboardRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  }, []);

  // ---- Demo mode: frontend mock data only, no backend agent ----
  const handleStartDemo = useCallback(() => {
    setDemoMode(true);
    setHasChosen(true);
    scrollToDashboard();
  }, [setDemoMode, scrollToDashboard]);

  const handleStartBeginner = useCallback(() => {
    setDemoMode(true);
    setHasChosen(true);
    scrollToDashboard();
    setTimeout(() => setShowTutorial(true), 600);
  }, [setDemoMode, scrollToDashboard]);

  const handleOpenWalletSelector = useCallback(() => setShowWalletSelector(true), []);

  // ---- Wallet connect: save config + start backend agent ----
  const handleWalletConnect = useCallback((
    walletId: string, address: string, privateKey: string, rpcUrl: string, chainId: number
  ) => {
    const c: WalletConfig = { privateKey, rpcUrl, chainId, walletId };
    setWalletConfig(c);
    postWalletSession(address, chainId, walletId);
    setDemoMode(false);
    setShowWalletSelector(false);
    setHasChosen(true);
    // Start the backend agent now that wallet is connected
    callBackendAgent("start");
    scrollToDashboard();
  }, [setDemoMode, scrollToDashboard]);

  const handleManualConnect = useCallback((pk: string, rpc: string, cid: number) => {
    const c: WalletConfig = { privateKey: pk, rpcUrl: rpc, chainId: cid, walletId: "manual" };
    setWalletConfig(c);
    postWalletSession("", cid, "manual");
    setDemoMode(false);
    setShowWalletSelector(false);
    setHasChosen(true);
    callBackendAgent("start");
    scrollToDashboard();
  }, [setDemoMode, scrollToDashboard]);

  // ---- Exit demo: stop backend agent, open wallet selector ----
  const handleDemoToggle = useCallback((v: boolean) => {
    if (!v) {
      setDemoMode(false);
      callBackendAgent("stop");
      setShowWalletSelector(true);
    } else {
      setDemoMode(true);
    }
  }, [setDemoMode]);

  const handleToggleLang = () => setLang(lang === "zh" ? "en" : "zh");

  return (
    <div className="relative bg-[#f0f2f5]">
      <AnimatePresence>
        {showWalletSelector && (
          <WalletSelector
            onClose={() => setShowWalletSelector(false)}
            onWalletConnect={handleWalletConnect}
            onManualConnect={handleManualConnect}
            savedPrivateKey={walletConfig?.walletId === "manual" ? walletConfig.privateKey : ""}
            savedRpcUrl={walletConfig?.rpcUrl}
          />
        )}
      </AnimatePresence>

      <SettingsPanel isOpen={showSettings} onClose={() => setShowSettings(false)} />
      <SocialIntegrations isOpen={showSocial} onClose={() => setShowSocial(false)} />

      <AppShell
        demoMode={demoMode}
        walletConfig={walletConfig}
        llmMessages={llmMessages}
        llmLoading={llmLoading}
        hasChosen={hasChosen}
        dashboardRef={dashboardRef}
        showTutorial={showTutorial}
        wsConnected={wsConnected}
        onStartDemo={handleStartDemo}
        onStartBeginner={handleStartBeginner}
        onOpenWalletSelector={handleOpenWalletSelector}
        onScrollToDashboard={scrollToDashboard}
        onDemoToggle={handleDemoToggle}
        onLlmSend={sendLlm}
        onCloseTutorial={() => setShowTutorial(false)}
        onSettingsClick={() => setShowSettings(true)}
        onSocialClick={() => setShowSocial(true)}
        lang={lang}
        onToggleLang={handleToggleLang}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Agent status pipeline - full width */}
          <div className="lg:col-span-3" id="card-agent">
            <GlassCard hoverable={false}>
              <AgentStatus />
            </GlassCard>
          </div>
          <div className="lg:col-span-2" id="card-portfolio">
            <GlassCard hoverable={false}>
              <PnLChart />
            </GlassCard>
          </div>
          <div id="card-holdings">
            <GlassCard hoverable={false}>
              <Holdings />
            </GlassCard>
          </div>
          <div className="lg:col-span-2" id="card-strategy">
            <GlassCard hoverable={false}>
              <StrategyPanel />
            </GlassCard>
          </div>
          <div id="card-price">
            <GlassCard hoverable={false}>
              <PriceMonitor />
            </GlassCard>
          </div>
          <div className="lg:col-span-2" id="card-trades">
            <GlassCard hoverable={false}>
              <TradeHistory />
            </GlassCard>
          </div>
          <div id="card-risk">
            <GlassCard hoverable={false}>
              <RiskAlerts />
            </GlassCard>
          </div>
          {/* On-chain resume - full width */}
          <div className="lg:col-span-3" id="card-onchain">
            <GlassCard hoverable={false}>
              <OnChainResume />
            </GlassCard>
          </div>
        </div>
      </AppShell>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider defaultLang="zh">
      <AppContent />
    </I18nProvider>
  );
}
