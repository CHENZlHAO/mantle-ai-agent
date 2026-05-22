import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type Lang = "zh" | "en";

const translations = {
  // ---- Hero ----
  "hero.title": { zh: "Mantle AI", en: "Mantle AI" },
  "hero.subtitle": { zh: "AI 驱动的自动化 DeFi 交易助手", en: "AI-powered automated DeFi trading assistant" },
  "hero.balance": { zh: "资产估值", en: "Portfolio Value" },
  "hero.return": { zh: "收益率", en: "return" },
  "hero.agentRunning": { zh: "代理运行中", en: "Agent running" },
  "hero.agentStopped": { zh: "代理已停止", en: "Agent stopped" },
  "hero.getStarted": { zh: "开始使用", en: "Get Started" },
  "hero.demo": { zh: "演示模式", en: "Demo" },
  "hero.beginner": { zh: "新手教学", en: "Tutorial" },
  "hero.enterDashboard": { zh: "进入交易面板", en: "Enter Dashboard" },
  "hero.scrollHint": { zh: "向下滑动探索", en: "Scroll to explore" },
  "hero.scrollMore": { zh: "继续下滑查看更多", en: "Scroll for more" },
  "hero.exitDemo": { zh: "退出演示", en: "Exit Demo" },
  "hero.connectPrompt": { zh: "连接钱包或启动演示以开始", en: "Connect wallet or start demo to begin" },

  // ---- Wallet ----
  "wallet.connect": { zh: "连接钱包", en: "Connect Wallet" },
  "wallet.choosePrompt": { zh: "选择一个钱包开始交易", en: "Choose a wallet to get started" },
  "wallet.manualEntry": { zh: "或手动输入私钥", en: "or enter private key" },
  "wallet.network": { zh: "链网络", en: "Network" },
  "wallet.privateKey": { zh: "钱包私钥", en: "Private Key" },
  "wallet.walletAddress": { zh: "钱包地址", en: "Wallet Address" },
  "wallet.connectLaunch": { zh: "连接并启动", en: "Connect & Launch" },
  "wallet.localOnly": { zh: "私钥仅保存在浏览器本地，不会上传", en: "Private key stored locally only. Never uploaded." },
  "wallet.connectWith": { zh: "连接", en: "Connect with" },
  "wallet.enterDetails": { zh: "请输入您的钱包信息以完成连接", en: "Enter your wallet details to connect" },

  // ---- TopBar ----
  "agent.running": { zh: "代理运行中", en: "Agent Running" },
  "agent.stopped": { zh: "代理已停止", en: "Agent Stopped" },
  "winRate": { zh: "胜率", en: "Win Rate" },
  "live": { zh: "在线", en: "Live" },
  "offline": { zh: "离线", en: "Offline" },

  // ---- Dashboard ----
  "dashboard.portfolioPerformance": { zh: "资产表现", en: "Portfolio" },
  "dashboard.holdings": { zh: "持仓", en: "Holdings" },
  "dashboard.tradeHistory": { zh: "交易历史", en: "Trade History" },
  "dashboard.totalPnl": { zh: "累计盈亏", en: "Total P&L" },
  "dashboard.totalTrades": { zh: "总交易", en: "Total Trades" },
  "dashboard.winRate": { zh: "胜率", en: "Win Rate" },
  "dashboard.value": { zh: "估值", en: "Value" },

  // ---- Trade History ----
  "trade.strategy": { zh: "策略", en: "Strategy" },
  "trade.pair": { zh: "交易对", en: "Pair" },
  "trade.signal": { zh: "信号", en: "Signal" },
  "trade.pnl": { zh: "盈亏", en: "P&L" },
  "trade.status": { zh: "状态", en: "Status" },
  "trade.txHash": { zh: "交易哈希", en: "Tx Hash" },
  "trade.time": { zh: "时间", en: "Time" },
  "trade.confirmed": { zh: "已确认", en: "Confirmed" },
  "trade.pending": { zh: "待确认", en: "Pending" },
  "trade.failed": { zh: "失败", en: "Failed" },
  "trade.noTrades": { zh: "暂无交易记录", en: "No trades yet" },

  // ---- Agent Status ----
  "agent.status": { zh: "代理状态", en: "Agent Status" },
  "agent.start": { zh: "启动代理", en: "Start Agent" },
  "agent.stop": { zh: "停止代理", en: "Stop Agent" },
  "agent.triggerOnce": { zh: "手动触发一次", en: "Trigger Once" },

  // ---- Strategy Panel ----
  "strategy.panel": { zh: "策略面板", en: "Strategy Panel" },
  "strategy.confidence": { zh: "置信度", en: "Confidence" },
  "strategy.buy": { zh: "买入", en: "BUY" },
  "strategy.sell": { zh: "卖出", en: "SELL" },
  "strategy.hold": { zh: "持有", en: "HOLD" },
  "strategy.llmReasoning": { zh: "AI 推理过程", en: "AI Reasoning" },
  "strategy.askQuestion": { zh: "向 AI 提问...", en: "Ask AI a question..." },

  // ---- Risk Alerts ----
  "risk.alerts": { zh: "风控告警", en: "Risk Alerts" },
  "risk.noAlerts": { zh: "暂无告警，系统运行正常", en: "No alerts, system running normally" },

  // ---- Price Monitor ----
  "price.monitor": { zh: "价格监控", en: "Price Monitor" },

  // ---- OnChain Resume ----
  "onchain.title": { zh: "链上履历", en: "On-Chain Resume" },

  // ---- Demo Mode ----
  "demo.on": { zh: "演示模式", en: "Demo" },
  "demo.off": { zh: "真实模式", en: "Live" },

  // ---- Onboarding ----
  "onboarding.help": { zh: "帮助", en: "Help" },
  "onboarding.skip": { zh: "跳过", en: "Skip" },
  "onboarding.next": { zh: "下一步", en: "Next" },
  "onboarding.prev": { zh: "上一步", en: "Prev" },
  "onboarding.done": { zh: "完成", en: "Done" },
  "onboarding.exitTutorial": { zh: "退出教学", en: "Exit Tutorial" },
  "onboarding.step1_title": { zh: "欢迎使用 Mantle AI", en: "Welcome to Mantle AI" },
  "onboarding.step1_desc": { zh: "这是一个 AI 驱动的自动化 DeFi 交易助手。让我带你了解每个功能模块。点击下一步开始。", en: "This is an AI-powered DeFi trading assistant. Let me walk you through each feature. Click Next to begin." },
  "onboarding.step2_title": { zh: "资产表现", en: "Portfolio Performance" },
  "onboarding.step2_desc": { zh: "这里显示你的盈亏走势图。可以切换 1H/24H/7D/30D 查看不同时间范围的收益变化。", en: "Your P&L chart with time range switching: 1H / 24H / 7D / 30D." },
  "onboarding.step3_title": { zh: "AI 策略引擎", en: "AI Strategy Engine" },
  "onboarding.step3_desc": { zh: "AI 分析市场数据并给出交易信号。每条策略都显示置信度和推理过程，点击可展开查看详情并与 AI 对话调整策略。", en: "AI analyzes market data and generates signals. Each strategy shows confidence and reasoning. Tap to expand and chat with AI." },
  "onboarding.step4_title": { zh: "持仓与价格监控", en: "Holdings & Price Monitor" },
  "onboarding.step4_desc": { zh: "查看当前持仓资产和实时价格变化。价格变动有颜色闪烁提示。", en: "View your holdings and real-time prices with color flash alerts on changes." },
  "onboarding.step5_title": { zh: "交易历史与风控", en: "Trade History & Risk" },
  "onboarding.step5_desc": { zh: "完整交易记录，每笔交易可展开查看 AI 决策理由和对话。下方还有实时风控告警。", en: "Full trade history with expandable AI reasoning per trade. Real-time risk alerts below." },
  "onboarding.step6_title": { zh: "AI 助手与参数", en: "AI Assistant & Parameters" },
  "onboarding.step6_desc": { zh: "右下角蓝色按钮打开 AI 对话浮窗。齿轮按钮打开参数配置面板，可直接调整策略参数或通过对话修改。底部滚动条实时播报策略信号。", en: "Blue button = AI chat. Gear button = parameter panel. Bottom ticker = live strategy signals." },

  // ---- Language ----
  "settings.language": { zh: "语言", en: "Language" },
};

type TranslationKey = keyof typeof translations;

interface I18nContextValue {
  lang: Lang;
  t: (key: TranslationKey) => string;
  setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "zh",
  t: () => "",
  setLang: () => {},
});

export function I18nProvider({ children, defaultLang = "zh" }: { children: ReactNode; defaultLang?: Lang }) {
  const [lang, setLang] = useState<Lang>(defaultLang);

  const t = useCallback(
    (key: TranslationKey) => translations[key]?.[lang] ?? key,
    [lang]
  );

  return (
    <I18nContext.Provider value={{ lang, t, setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
