import { create } from "zustand";
import type { TradeRecord } from "../types";
import { mockTrades } from "./mockData";

interface TradeState {
  trades: TradeRecord[];
  addTrade: (trade: TradeRecord) => void;
  resetTrades: () => void;
  loadMockTrades: () => void;
}

export const useTradeStore = create<TradeState>((set) => ({
  trades: [],
  addTrade: (trade) =>
    set((s) => ({
      trades: [trade, ...s.trades].slice(0, 200),
    })),
  resetTrades: () => set({ trades: [] }),
  loadMockTrades: () => set({ trades: [...mockTrades] }),
}));
