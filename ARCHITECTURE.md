# Mantle AI Trading Agent — Architecture

## Overview

A multi-agent economic system on Mantle L2 where AI agents trade autonomously,
pay each other for services, and record all decisions on-chain via ERC-8004.

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│                     Frontend (React + TS)                        │
│  Hero Section │ Smart Grid │ LLM Chat │ Wallet Selector         │
│  Zustand Store │ i18n (zh/en) │ WebSocket Client                │
└───────────────────────────┬──────────────────────────────────────┘
                            │ WebSocket + REST
┌───────────────────────────▼──────────────────────────────────────┐
│                   Backend (FastAPI + Python)                     │
│  /api/* REST Routes │ /ws/agent WebSocket │ CORS Middleware      │
└───────────────────────────┬──────────────────────────────────────┘
                            │
┌───────────────────────────▼──────────────────────────────────────┐
│                 LangGraph Agent Pipeline                         │
│                                                                  │
│  START → data_collector → risk_manager → strategist              │
│              │                   │            │                  │
│              │          ┌────────┘            │                  │
│              ▼          ▼ risk_passed?        ▼                  │
│         [price feed]  [6 risk checks]   [DeepSeek LLM]          │
│         [pool data]   [balance/gas/     [strategy signals]      │
│         [portfolio]   [interval/loss]   [final decision]        │
│                                     │                           │
│                          ┌──────────┴──────────┐                │
│                          ▼                      ▼                │
│                      executor               END (HOLD)           │
│                          │                                      │
│                          ▼                                      │
│                      recorder                                   │
│                   (ERC-8004 on-chain)                            │
└───────────────────────────┬──────────────────────────────────────┘
                            │
┌───────────────────────────▼──────────────────────────────────────┐
│                    Mantle Blockchain                             │
│  ERC-8004 Identity │ DEX Routers │ Payment Contract              │
│  Merchant Moe │ Agni Finance │ iZUMi Finance                     │
└──────────────────────────────────────────────────────────────────┘
```

## Agent-to-Agent Economy

```
┌──────────────────┐         MNT Payment         ┌──────────────────┐
│  TradingAgent    │ ──────────────────────────► │ DataProviderAgent │
│  (主交易智能体)   │ ◄──── market data ──────── │  (数据服务智能体)  │
│                  │                             │                  │
│  - Momentum      │                             │  - Sentiment     │
│  - MeanRev       │                             │  - Whale Track   │
│  - Arbitrage     │                             │  - Cross-chain   │
└──────┬───────────┘                             └──────────────────┘
       │
       │ Pays for services
       ▼
┌──────────────────┐         MNT Payment         ┌──────────────────┐
│  RiskAnalyst     │ ◄────────────────────────── │  SignalAggreg.   │
│  (风控智能体)     │                             │  (信号聚合智能体)  │
└──────────────────┘                             └──────────────────┘
```

## Key Components

| Component | Path | Description |
|-----------|------|-------------|
| Agent Graph | `backend/agent/graph.py` | LangGraph state machine |
| Data Collector | `backend/agent/nodes/data_collector.py` | Fetches prices, pools, portfolio |
| Risk Manager | `backend/agent/nodes/risk_manager.py` | 6 safety checks before trading |
| Strategist | `backend/agent/nodes/strategist.py` | Runs 3 strategies + LLM decision |
| Executor | `backend/agent/nodes/executor.py` | Executes swaps on DEX |
| Recorder | `backend/agent/nodes/recorder.py` | ERC-8004 on-chain recording |
| Byreal Tools | `backend/agent/tools/byreal_tools.py` | 6 OpenClaw Skill integrations |
| DEX Tools | `backend/agent/tools/dex_tools.py` | Merchant Moe, Agni, iZUMi |
| A2A Module | `backend/agent/a2a/` | Agent-to-Agent payments |
| Blockchain | `backend/blockchain/` | Web3 client, ERC-8004, contracts |
| Frontend | `frontend/src/` | React + TypeScript + Framer Motion |

## Data Flow

1. **Heartbeat triggers** agent pipeline every 5 minutes (configurable)
2. **Data Collector** fetches prices from Codex Supergraph + on-chain
3. **Risk Manager** validates 6 constraints: balance, trade size, daily loss, interval, gas, slippage
4. **Strategist** runs Momentum, Mean Reversion, Arbitrage strategies in parallel
5. **DeepSeek LLM** receives all signals + market data → decides BUY/SELL/HOLD
6. **Executor** gets swap quote, checks allowance, executes via DEX router
7. **Recorder** writes trade outcome to ERC-8004 contract on-chain
8. **A2A Payments** allow agents to pay each other for data services
