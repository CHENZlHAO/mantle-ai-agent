export interface TradeRecord {
  id: string;
  timestamp: number;
  strategy: string;
  pair: string;
  signal: "BUY" | "SELL" | "HOLD";
  amount: number;
  price: number;
  pnl: number;
  pnlPercent: number;
  txHash: string;
  status: "pending" | "confirmed" | "failed";
  tokenA: string;
  tokenB: string;
}

export interface AgentStatus {
  running: boolean;
  currentNode:
    | "data_collector"
    | "risk_manager"
    | "strategist"
    | "executor"
    | "recorder"
    | "idle";
  uptime: number;
  totalTrades: number;
  successfulTrades: number;
  totalPnl: number;
  winRate: number;
  lastUpdate: number;
}

export interface RiskAlert {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  message: string;
  timestamp: number;
  metric?: string;
  value?: number;
  threshold?: number;
}

export interface StrategySignal {
  id: string;
  strategy: "Mean Reversion" | "Momentum" | "Arbitrage";
  confidence: number;
  signal: "BUY" | "SELL" | "HOLD";
  reasoning: string;
  timestamp: number;
  aiDecision?: string;
}

export interface PriceData {
  price: number;
  change24h: number;
  timestamp: number;
  history?: number[];
}

export interface TokenHolding {
  symbol: string;
  name: string;
  balance: number;
  valueUSD: number;
  change24h: number;
  icon: string;
}

export interface OnChainEntry {
  id: string;
  timestamp: number;
  txHash: string;
  pair: string;
  roi: number;
  type: "trade" | "rebalance" | "deposit" | "withdraw";
}

export type TabId = "dashboard" | "console";

export interface WalletConfig {
  privateKey: string;
  rpcUrl: string;
  chainId: number;
  walletId: string;
}
