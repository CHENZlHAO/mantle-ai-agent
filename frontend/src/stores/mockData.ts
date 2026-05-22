import type { TradeRecord, AgentStatus, RiskAlert, StrategySignal, PriceData } from "../types";
import type { ChatMessage } from "./agentStore";

export const mockPrices: Record<string, PriceData> = {
  MNT: { price: 1.24, change24h: 3.45, timestamp: Date.now(), history: [1.18,1.2,1.19,1.22,1.21,1.23,1.24,1.22,1.25,1.24] },
  WETH: { price: 3842.5, change24h: -1.23, timestamp: Date.now(), history: [3900,3880,3860,3870,3850,3840,3855,3830,3845,3842] },
  USDT: { price: 1.0, change24h: 0.01, timestamp: Date.now(), history: [1,1,1,1,1,1,1,1,1,1] },
  USDC: { price: 1.0, change24h: -0.02, timestamp: Date.now(), history: [1,1,1,1,1,1,1,1,1,1] },
};

export const mockTrades: TradeRecord[] = [
  { id:"1",timestamp:Date.now()-120000,strategy:"Momentum",pair:"MNT/USDT",signal:"BUY",amount:5000,price:1.22,pnl:124.5,pnlPercent:2.04,txHash:"0xabcd1234567890abcdef1234567890abcdef1234",status:"confirmed",tokenA:"USDT",tokenB:"MNT" },
  { id:"2",timestamp:Date.now()-300000,strategy:"Mean Reversion",pair:"WETH/USDC",signal:"SELL",amount:0.5,price:3860,pnl:-45.2,pnlPercent:-2.34,txHash:"0xefgh5678901234567890abcdef567890abcdef5678",status:"confirmed",tokenA:"WETH",tokenB:"USDC" },
  { id:"3",timestamp:Date.now()-600000,strategy:"Arbitrage",pair:"MNT/WETH",signal:"BUY",amount:10000,price:0.000322,pnl:89.3,pnlPercent:4.12,txHash:"0xijkl901234567890abcdef901234567890abcdef90",status:"confirmed",tokenA:"WETH",tokenB:"MNT" },
  { id:"4",timestamp:Date.now()-900000,strategy:"Momentum",pair:"MNT/USDT",signal:"BUY",amount:3000,price:1.19,pnl:165.0,pnlPercent:4.6,txHash:"0xmnop34567890abcdef34567890abcdef34567890ab",status:"confirmed",tokenA:"USDT",tokenB:"MNT" },
  { id:"5",timestamp:Date.now()-1500000,strategy:"Mean Reversion",pair:"WETH/USDT",signal:"SELL",amount:0.3,price:3890,pnl:-22.8,pnlPercent:-1.96,txHash:"0xqrst7890abcdef7890abcdef7890abcdef7890abcd",status:"failed",tokenA:"WETH",tokenB:"USDT" },
];

export const mockAlerts: RiskAlert[] = [
  { id:"a1",severity:"high",title:"High Volatility Detected",message:"MNT/USDT pair showing 8.2% volatility in last 15 minutes.",timestamp:Date.now()-60000,metric:"volatility",value:8.2,threshold:5 },
  { id:"a2",severity:"medium",title:"Drawdown Warning",message:"Portfolio drawdown at 3.4%, approaching 5% limit.",timestamp:Date.now()-180000,metric:"drawdown",value:3.4,threshold:5 },
];

export const mockSignals: StrategySignal[] = [
  { id:"s1",strategy:"Momentum",confidence:87,signal:"BUY",reasoning:"Strong upward momentum on MNT with RSI at 42, MACD crossover confirmed. Volume increasing 2.3x average.",timestamp:Date.now()-30000,aiDecision:"Executing buy order: 5000 MNT at market price." },
  { id:"s2",strategy:"Mean Reversion",confidence:72,signal:"HOLD",reasoning:"WETH/USDC pair trading within 1 std dev of 20-period mean. No clear entry signal.",timestamp:Date.now()-45000 },
  { id:"s3",strategy:"Arbitrage",confidence:94,signal:"BUY",reasoning:"0.8% price discrepancy detected between MNT/USDT on Merchant Moe and Izumi Finance.",timestamp:Date.now()-15000,aiDecision:"Executing cross-DEX arbitrage: Buy on Merchant Moe, sell on Izumi. Expected profit: 0.5% after fees." },
];

export const mockLlmMessages: ChatMessage[] = [
  { role:"ai",content:"👋 Hi! I'm your AI trading assistant. I monitor MNT, WETH, and USDT pairs in real time. Ask me anything about strategies, risk, or market conditions.",timestamp:Date.now()-60000 },
];

export const mockAgentStatus: AgentStatus = {
  running: true, currentNode:"strategist", uptime: 7200000,
  totalTrades: 47, successfulTrades: 38, totalPnl: 2847.32, winRate: 80.9, lastUpdate: Date.now(),
};
