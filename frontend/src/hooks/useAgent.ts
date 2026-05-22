/**
 * Unified access point for all stores.
 * Components can continue using useAgentStore while we migrate to split stores.
 */
import { create } from "zustand";
import type { TradeRecord, AgentStatus, RiskAlert, StrategySignal, PriceData } from "../types";
import { useDemoStore } from "../stores/demoStore";
import { useAgentStore as agentStore } from "../stores/agentStore";
import { usePriceStore as priceStore } from "../stores/priceStore";
import { useTradeStore as tradeStore } from "../stores/tradeStore";

export type { ChatMessage } from "../stores/agentStore";

// Bridge: creates a unified facade store for backward compatibility
interface UnifiedState {
  demoMode: boolean;
  prices: Record<string, PriceData>;
  trades: TradeRecord[];
  agentStatus: AgentStatus;
  riskAlerts: RiskAlert[];
  strategySignals: StrategySignal[];
  llmMessages: { role: "user" | "ai"; content: string; timestamp: number }[];
  strategyChats: { strategyId: string; messages: { role: "user" | "ai"; content: string; timestamp: number }[] }[];
  llmLoading: boolean;

  setDemoMode: (v: boolean) => void;
  updatePrices: (p: Record<string, PriceData>) => void;
  addTrade: (t: TradeRecord) => void;
  updateAgentStatus: (s: Partial<AgentStatus>) => void;
  addRiskAlert: (a: RiskAlert) => void;
  removeRiskAlert: (id: string) => void;
  updateStrategySignal: (s: StrategySignal) => void;
  sendLlmMessage: (m: string) => void;
  sendStrategyChatMessage: (sid: string, m: string) => void;
  setLlmLoading: (v: boolean) => void;
  addLlmResponse: (data: any) => void;
}

export const useAgentStore = create<UnifiedState>(() => ({
  demoMode: false,
  prices: {},
  trades: [],
  agentStatus: { running: false, currentNode: "idle", uptime: 0, totalTrades: 0, successfulTrades: 0, totalPnl: 0, winRate: 0, lastUpdate: Date.now() },
  riskAlerts: [],
  strategySignals: [],
  llmMessages: [],
  strategyChats: [],
  llmLoading: false,

  setDemoMode: (v) => { useDemoStore.getState().setDemoMode(v); },
  updatePrices: (p) => { priceStore.getState().updatePrices(p); },
  addTrade: (t) => { tradeStore.getState().addTrade(t); },
  updateAgentStatus: (s) => { agentStore.getState().setAgentStatus(s); },
  addRiskAlert: (a) => { agentStore.getState().addRiskAlert(a); },
  removeRiskAlert: (id) => { agentStore.getState().removeRiskAlert(id); },
  updateStrategySignal: (s) => { agentStore.getState().updateStrategySignal(s); },
  sendLlmMessage: (m) => { agentStore.getState().sendLlmMessage(m); },
  sendStrategyChatMessage: (sid, m) => { agentStore.getState().sendStrategyChatMessage(sid, m); },
  setLlmLoading: (v) => { agentStore.getState().setLlmLoading(v); },
  addLlmResponse: (data) => {
    agentStore.getState().sendLlmMessage(data?.content || "");
  },
}));

// Subscribe to all sub-stores and push to unified facade
useDemoStore.subscribe((s) => useAgentStore.setState({ demoMode: s.demoMode }));
priceStore.subscribe((s) => useAgentStore.setState({ prices: s.prices }));
tradeStore.subscribe((s) => useAgentStore.setState({ trades: s.trades }));
agentStore.subscribe((s) => useAgentStore.setState({
  agentStatus: s.agentStatus,
  riskAlerts: s.riskAlerts,
  strategySignals: s.strategySignals,
  llmMessages: s.llmMessages,
  strategyChats: s.strategyChats,
  llmLoading: s.llmLoading,
}));

export { useTradeStore } from "../stores/tradeStore";
export { usePriceStore } from "../stores/priceStore";
export { useDemoStore } from "../stores/demoStore";
