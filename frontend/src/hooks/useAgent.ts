import { create } from "zustand";
import type {
  TradeRecord,
  AgentStatus,
  RiskAlert,
  StrategySignal,
  PriceData,
} from "../types";

export interface ChatMessage {
  role: "user" | "ai";
  content: string;
  timestamp: number;
}

interface StrategyChat {
  strategyId: string;
  messages: ChatMessage[];
}

interface AgentState {
  demoMode: boolean;
  prices: Record<string, PriceData>;
  trades: TradeRecord[];
  agentStatus: AgentStatus;
  riskAlerts: RiskAlert[];
  strategySignals: StrategySignal[];
  llmMessages: ChatMessage[];
  strategyChats: StrategyChat[];
  llmLoading: boolean;
  wsSendFn: ((data: Record<string, unknown>) => void) | null;

  setDemoMode: (v: boolean) => void;
  updatePrices: (prices: Record<string, PriceData>) => void;
  addTrade: (trade: TradeRecord) => void;
  updateAgentStatus: (status: Partial<AgentStatus>) => void;
  addRiskAlert: (alert: RiskAlert) => void;
  removeRiskAlert: (id: string) => void;
  updateStrategySignal: (signal: StrategySignal) => void;
  setWsSend: (fn: (data: Record<string, unknown>) => void) => void;
  addLlmResponse: (data: { role: string; content: string }) => void;
  sendLlmMessage: (message: string) => void;
  sendStrategyChatMessage: (strategyId: string, message: string) => void;
  setLlmLoading: (v: boolean) => void;
  fetchDashboardData: () => Promise<void>;
}

const defaultAgentStatus: AgentStatus = {
  running: false,
  currentNode: "idle",
  uptime: 0,
  totalTrades: 0,
  successfulTrades: 0,
  totalPnl: 0,
  winRate: 0,
  lastUpdate: Date.now(),
};

const mockPrices: Record<string, PriceData> = {
  MNT: {
    price: 1.24, change24h: 3.45, timestamp: Date.now(),
    history: [1.18, 1.2, 1.19, 1.22, 1.21, 1.23, 1.24, 1.22, 1.25, 1.24],
  },
  WETH: {
    price: 3842.5, change24h: -1.23, timestamp: Date.now(),
    history: [3900, 3880, 3860, 3870, 3850, 3840, 3855, 3830, 3845, 3842],
  },
  USDT: {
    price: 1.0, change24h: 0.01, timestamp: Date.now(),
    history: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  },
  USDC: {
    price: 1.0, change24h: -0.02, timestamp: Date.now(),
    history: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  },
};

const mockTrades: TradeRecord[] = [
  { id: "1", timestamp: Date.now() - 120000, strategy: "Momentum", pair: "MNT/USDT", signal: "BUY", amount: 5000, price: 1.22, pnl: 124.5, pnlPercent: 2.04, txHash: "0xabcd1234567890abcdef1234567890abcdef1234", status: "confirmed", tokenA: "USDT", tokenB: "MNT" },
  { id: "2", timestamp: Date.now() - 300000, strategy: "Mean Reversion", pair: "WETH/USDC", signal: "SELL", amount: 0.5, price: 3860, pnl: -45.2, pnlPercent: -2.34, txHash: "0xefgh5678901234567890abcdef567890abcdef5678", status: "confirmed", tokenA: "WETH", tokenB: "USDC" },
  { id: "3", timestamp: Date.now() - 600000, strategy: "Arbitrage", pair: "MNT/WETH", signal: "BUY", amount: 10000, price: 0.000322, pnl: 89.3, pnlPercent: 4.12, txHash: "0xijkl901234567890abcdef901234567890abcdef90", status: "confirmed", tokenA: "WETH", tokenB: "MNT" },
  { id: "4", timestamp: Date.now() - 900000, strategy: "Momentum", pair: "MNT/USDT", signal: "BUY", amount: 3000, price: 1.19, pnl: 165.0, pnlPercent: 4.6, txHash: "0xmnop34567890abcdef34567890abcdef34567890ab", status: "confirmed", tokenA: "USDT", tokenB: "MNT" },
  { id: "5", timestamp: Date.now() - 1500000, strategy: "Mean Reversion", pair: "WETH/USDT", signal: "SELL", amount: 0.3, price: 3890, pnl: -22.8, pnlPercent: -1.96, txHash: "0xqrst7890abcdef7890abcdef7890abcdef7890abcd", status: "failed", tokenA: "WETH", tokenB: "USDT" },
];

const mockAlerts: RiskAlert[] = [
  { id: "a1", severity: "high", title: "High Volatility Detected", message: "MNT/USDT pair showing 8.2% volatility in last 15 minutes.", timestamp: Date.now() - 60000, metric: "volatility", value: 8.2, threshold: 5 },
  { id: "a2", severity: "medium", title: "Drawdown Warning", message: "Portfolio drawdown at 3.4%, approaching 5% limit.", timestamp: Date.now() - 180000, metric: "drawdown", value: 3.4, threshold: 5 },
];

const mockSignals: StrategySignal[] = [
  { id: "s1", strategy: "Momentum", confidence: 87, signal: "BUY", reasoning: "Strong upward momentum on MNT with RSI at 42, MACD crossover confirmed. Volume increasing 2.3x average.", timestamp: Date.now() - 30000, aiDecision: "Executing buy order: 5000 MNT at market price." },
  { id: "s2", strategy: "Mean Reversion", confidence: 72, signal: "HOLD", reasoning: "WETH/USDC pair trading within 1 std dev of 20-period mean. No clear entry signal.", timestamp: Date.now() - 45000 },
  { id: "s3", strategy: "Arbitrage", confidence: 94, signal: "BUY", reasoning: "0.8% price discrepancy detected between MNT/USDT on Merchant Moe and Izumi Finance.", timestamp: Date.now() - 15000, aiDecision: "Executing cross-DEX arbitrage: Buy on Merchant Moe, sell on Izumi. Expected profit: 0.5% after fees." },
];

const mockLlmMessages: ChatMessage[] = [
  { role: "ai", content: "👋 Hi! I'm your AI trading assistant. I monitor MNT, WETH, and USDT pairs in real time. Ask me anything about strategies, risk, or market conditions.", timestamp: Date.now() - 60000 },
];

const mockAgentStatus: AgentStatus = {
  ...defaultAgentStatus, running: true, currentNode: "strategist", uptime: 7200000,
  totalTrades: 47, successfulTrades: 38, totalPnl: 2847.32, winRate: 80.9, lastUpdate: Date.now(),
};

export const useAgentStore = create<AgentState>((set, get) => ({
  demoMode: false,
  prices: {},
  trades: [],
  agentStatus: defaultAgentStatus,
  riskAlerts: [],
  strategySignals: [],
  llmMessages: [],
  strategyChats: [],
  llmLoading: false,
  wsSendFn: null,

  setDemoMode: (v) =>
    set({
      demoMode: v,
      prices: v ? mockPrices : {},
      trades: v ? mockTrades : [],
      agentStatus: v ? mockAgentStatus : defaultAgentStatus,
      riskAlerts: v ? mockAlerts : [],
      strategySignals: v ? mockSignals : [],
      llmMessages: v ? mockLlmMessages : [],
      strategyChats: [],
    }),

  updatePrices: (newPrices) =>
    set((state) => ({ prices: { ...state.prices, ...newPrices } })),

  addTrade: (trade) =>
    set((state) => ({
      trades: [trade, ...state.trades].slice(0, 100),
      agentStatus: {
        ...state.agentStatus,
        totalTrades: state.agentStatus.totalTrades + 1,
        successfulTrades: trade.status === "confirmed" ? state.agentStatus.successfulTrades + 1 : state.agentStatus.successfulTrades,
        totalPnl: state.agentStatus.totalPnl + trade.pnl,
      },
    })),

  updateAgentStatus: (status) =>
    set((state) => ({
      agentStatus: { ...state.agentStatus, ...status, lastUpdate: Date.now() },
    })),

  addRiskAlert: (alert) =>
    set((state) => ({ riskAlerts: [alert, ...state.riskAlerts].slice(0, 20) })),

  removeRiskAlert: (id) =>
    set((state) => ({ riskAlerts: state.riskAlerts.filter((a) => a.id !== id) })),

  updateStrategySignal: (signal) =>
    set((state) => {
      const exists = state.strategySignals.find((s) => s.id === signal.id);
      if (exists) {
        return { strategySignals: state.strategySignals.map((s) => s.id === signal.id ? signal : s) };
      }
      return { strategySignals: [...state.strategySignals, signal] };
    }),

  setWsSend: (fn) => set({ wsSendFn: fn }),

  addLlmResponse: (data) => {
    set((state) => ({
      llmMessages: [
        ...state.llmMessages,
        { role: data.role as "user" | "ai", content: data.content, timestamp: Date.now() },
      ],
      llmLoading: false,
    }));
  },

  sendLlmMessage: (message) => {
    const state = get();
    set({
      llmMessages: [
        ...state.llmMessages,
        { role: "user", content: message, timestamp: Date.now() },
      ],
      llmLoading: true,
    });

    const wsFn = state.wsSendFn;

    if (wsFn) {
      // Send via WebSocket to backend LLM
      wsFn({
        type: "llm_chat",
        message,
        context: {
          prices: state.prices,
          signals: state.strategySignals.map((s) => ({
            strategy: s.strategy,
            signal: s.signal,
            confidence: s.confidence,
          })),
        },
        lang: "zh",
      });
    } else {
      // Fallback: mock response when WebSocket not connected
      setTimeout(() => {
        const responses: Record<string, string> = {
          default: "I've analyzed the current market conditions. The MNT/USDT pair shows strong momentum with increasing volume. Would you like me to adjust any strategy parameters?",
          risk: "Current risk exposure is within acceptable limits. Portfolio drawdown at 3.4%, well below the 5% threshold. I recommend maintaining current positions.",
          strategy: "Based on market analysis, I suggest increasing position size on the Momentum strategy by 10%. MACD signals are strong and RSI is in favorable territory.",
          stop: "I've paused the Momentum strategy as requested. All existing positions will be maintained. Would you like me to set a trailing stop-loss?",
        };

        const lowerMsg = message.toLowerCase();
        let response = responses.default;
        if (lowerMsg.includes("risk")) response = responses.risk;
        else if (lowerMsg.includes("strategy") || lowerMsg.includes("策略")) response = responses.strategy;
        else if (lowerMsg.includes("stop") || lowerMsg.includes("pause") || lowerMsg.includes("暂停")) response = responses.stop;

        set((state) => ({
          llmMessages: [
            ...state.llmMessages,
            { role: "ai", content: response, timestamp: Date.now() },
          ],
          llmLoading: false,
        }));
      }, 1500);
    }
  },

  sendStrategyChatMessage: (strategyId, message) => {
    set((state) => {
      const existing = state.strategyChats.find((c) => c.strategyId === strategyId);
      const newMessage: ChatMessage = { role: "user", content: message, timestamp: Date.now() };

      if (existing) {
        return {
          strategyChats: state.strategyChats.map((c) =>
            c.strategyId === strategyId
              ? { ...c, messages: [...c.messages, newMessage] }
              : c
          ),
          llmLoading: true,
        };
      }
      return {
        strategyChats: [...state.strategyChats, { strategyId, messages: [newMessage] }],
        llmLoading: true,
      };
    });

    setTimeout(() => {
      set((state) => ({
        strategyChats: state.strategyChats.map((c) =>
          c.strategyId === strategyId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    role: "ai",
                    content: "I've noted your input. Based on the current market data and risk parameters, I'll adjust the strategy accordingly. \n\n📊 Key factors considered:\n• Current volatility: 8.2%\n• Portfolio allocation: 34% MNT, 28% WETH\n• Risk budget remaining: $2,450\n\nWould you like me to proceed with these changes?",
                    timestamp: Date.now(),
                  },
                ],
              }
            : c
        ),
        llmLoading: false,
      }));
    }, 1500);
  },

  setLlmLoading: (v) => set({ llmLoading: v }),

  fetchDashboardData: async () => {
    const state = get();
    if (state.demoMode) return;
    const BASE = 'http://localhost:8000';
    try {
      const [statusRes, tradesRes, pricesRes] = await Promise.all([
        fetch(BASE + '/api/status').then(r => r.json()).catch(() => null),
        fetch(BASE + '/api/trades?limit=50').then(r => r.json()).catch(() => null),
        fetch(BASE + '/api/prices').then(r => r.json()).catch(() => null),
      ]);
      if (statusRes) {
        set((s) => ({
          agentStatus: {
            ...s.agentStatus,
            running: statusRes.is_running || false,
            totalTrades: statusRes.total_trades || 0,
            totalPnl: statusRes.daily_pnl || 0,
            lastUpdate: Date.now(),
          },
        }));
      }
      if (tradesRes?.trades) {
        set({
          trades: tradesRes.trades.map((t: any) => ({
            id: t.tx_hash?.slice(0, 12) || String(Date.now()),
            timestamp: new Date(t.created_at).getTime(),
            strategy: t.strategy || 'Unknown',
            pair: t.token_in?.slice(0, 8) + '/' + t.token_out?.slice(0, 8),
            signal: t.status === 'confirmed' ? 'BUY' : 'HOLD',
            amount: 0,
            price: 0,
            pnl: t.pnl || 0,
            pnlPercent: 0,
            txHash: t.tx_hash || '',
            status: t.status || 'pending',
            tokenA: t.token_in || '',
            tokenB: t.token_out || '',
          })),
        });
      }
      if (pricesRes?.prices) {
        const mapped: Record<string, any> = {};
        for (const [k, v] of Object.entries(pricesRes.prices)) {
          mapped[k] = { price: Number(v), change24h: 0, timestamp: Date.now(), history: [] };
        }
        set({ prices: mapped });
      }
    } catch {
      // API unavailable — keep existing data
    }
  },
}));
