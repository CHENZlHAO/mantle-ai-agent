import { create } from "zustand";
import type { AgentStatus, RiskAlert, StrategySignal } from "../types";
import { mockAgentStatus, mockAlerts, mockSignals } from "./mockData";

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
  agentStatus: AgentStatus;
  riskAlerts: RiskAlert[];
  strategySignals: StrategySignal[];
  llmMessages: ChatMessage[];
  strategyChats: StrategyChat[];
  llmLoading: boolean;

  setAgentStatus: (status: Partial<AgentStatus>) => void;
  addRiskAlert: (alert: RiskAlert) => void;
  removeRiskAlert: (id: string) => void;
  updateStrategySignal: (signal: StrategySignal) => void;
  sendLlmMessage: (message: string) => void;
  sendStrategyChatMessage: (strategyId: string, message: string) => void;
  setLlmLoading: (v: boolean) => void;

  loadMockData: () => void;
  resetAll: () => void;
}

const defaultAgentStatus: AgentStatus = {
  running: false, currentNode: "idle", uptime: 0,
  totalTrades: 0, successfulTrades: 0, totalPnl: 0, winRate: 0, lastUpdate: Date.now(),
};

export const useAgentStore = create<AgentState>((set, get) => ({
  agentStatus: defaultAgentStatus,
  riskAlerts: [],
  strategySignals: [],
  llmMessages: [],
  strategyChats: [],
  llmLoading: false,

  setAgentStatus: (status) =>
    set((s) => ({
      agentStatus: { ...s.agentStatus, ...status, lastUpdate: Date.now() },
    })),

  addRiskAlert: (alert) =>
    set((s) => ({ riskAlerts: [alert, ...s.riskAlerts].slice(0, 20) })),

  removeRiskAlert: (id) =>
    set((s) => ({ riskAlerts: s.riskAlerts.filter((a) => a.id !== id) })),

  updateStrategySignal: (signal) =>
    set((s) => {
      const idx = s.strategySignals.findIndex((x) => x.id === signal.id);
      if (idx >= 0) {
        const updated = [...s.strategySignals];
        updated[idx] = signal;
        return { strategySignals: updated };
      }
      return { strategySignals: [...s.strategySignals, signal] };
    }),

  sendLlmMessage: (message) => {
    set((s) => ({
      llmMessages: [...s.llmMessages, { role: "user", content: message, timestamp: Date.now() }],
      llmLoading: true,
    }));
    const responses: Record<string, string> = {
      default: "I've analyzed the current market conditions. The MNT/USDT pair shows strong momentum. Would you like me to adjust any strategy parameters?",
      risk: "Current risk exposure is within acceptable limits. Portfolio drawdown at 3.4%.",
      strategy: "Based on market analysis, I suggest increasing position size on the Momentum strategy by 10%.",
      stop: "I've paused the Momentum strategy as requested. All existing positions will be maintained.",
    };
    setTimeout(() => {
      const lower = message.toLowerCase();
      let resp = responses.default;
      if (lower.includes("risk")) resp = responses.risk;
      else if (lower.includes("strategy") || lower.includes("策略")) resp = responses.strategy;
      else if (lower.includes("stop") || lower.includes("pause")) resp = responses.stop;
      set((s) => ({
        llmMessages: [...s.llmMessages, { role: "ai", content: resp, timestamp: Date.now() }],
        llmLoading: false,
      }));
    }, 1500);
  },

  sendStrategyChatMessage: (strategyId, message) => {
    set((s) => {
      const chats = [...s.strategyChats];
      const idx = chats.findIndex((c) => c.strategyId === strategyId);
      const userMsg: ChatMessage = { role: "user", content: message, timestamp: Date.now() };
      if (idx >= 0) {
        chats[idx] = { ...chats[idx], messages: [...chats[idx].messages, userMsg] };
      } else {
        chats.push({ strategyId, messages: [userMsg] });
      }
      return { strategyChats: chats, llmLoading: true };
    });
    setTimeout(() => {
      set((s) => ({
        strategyChats: s.strategyChats.map((c) =>
          c.strategyId === strategyId
            ? { ...c, messages: [...c.messages, { role: "ai", content: "I've noted your input. Based on current market data and risk parameters, I'll adjust the strategy accordingly.", timestamp: Date.now() }] }
            : c
        ),
        llmLoading: false,
      }));
    }, 1500);
  },

  setLlmLoading: (v) => set({ llmLoading: v }),

  loadMockData: () =>
    set({
      agentStatus: { ...mockAgentStatus },
      riskAlerts: [...mockAlerts],
      strategySignals: [...mockSignals],
      llmMessages: [{ role: "ai", content: "👋 Hi! I'm your AI trading assistant.", timestamp: Date.now() }],
      strategyChats: [],
    }),

  resetAll: () =>
    set({
      agentStatus: defaultAgentStatus,
      riskAlerts: [],
      strategySignals: [],
      llmMessages: [],
      strategyChats: [],
      llmLoading: false,
    }),
}));
