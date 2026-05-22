import { create } from "zustand";
import { useTradeStore } from "./tradeStore";
import { usePriceStore } from "./priceStore";
import { useAgentStore } from "./agentStore";

type DataSource = "mock" | "live";

interface DemoState {
  demoMode: boolean;
  dataSource: DataSource;

  setDemoMode: (v: boolean) => void;
  setDataSource: (s: DataSource) => void;
}

export const useDemoStore = create<DemoState>((set) => ({
  demoMode: false,
  dataSource: "live",

  setDemoMode: (v) => {
    if (v) {
      // Fill all stores with mock data
      useTradeStore.getState().loadMockTrades();
      usePriceStore.getState().loadMockPrices();
      useAgentStore.getState().loadMockData();
    } else {
      // Clear all stores
      useTradeStore.getState().resetTrades();
      usePriceStore.getState().resetPrices();
      useAgentStore.getState().resetAll();
    }
    set({ demoMode: v, dataSource: v ? "mock" : "live" });
  },

  setDataSource: (s) => set({ dataSource: s }),
}));
