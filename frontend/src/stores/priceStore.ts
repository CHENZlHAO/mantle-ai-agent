import { create } from "zustand";
import type { PriceData } from "../types";
import { mockPrices } from "./mockData";

interface PriceState {
  prices: Record<string, PriceData>;
  updatePrices: (prices: Record<string, PriceData>) => void;
  resetPrices: () => void;
  loadMockPrices: () => void;
}

export const usePriceStore = create<PriceState>((set, get) => ({
  prices: {},
  updatePrices: (newPrices) =>
    set((s) => ({ prices: { ...s.prices, ...newPrices } })),
  resetPrices: () => set({ prices: {} }),
  loadMockPrices: () => set({ prices: { ...mockPrices } }),
}));
