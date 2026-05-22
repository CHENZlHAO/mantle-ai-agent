# Mantle AI Trading Agent 🧠

**Autonomous Agent Economic System on Mantle L2**

AI agents with on-chain identity (ERC-8004), autonomous trading, and agent-to-agent
payments — the first complete Agent Economy prototype on Mantle.

---

## 🎬 Feature Demos

### 🔌 Wallet Connection
Multi-wallet support with dedicated per-wallet connection forms — MetaMask, WalletConnect, Coinbase, Trust Wallet, OKX, Rainbow, Phantom, Argent, imToken, TokenPocket across 9 chains.

![Wallet Connection](assets/hero-connect.gif)

### 🧪 One-Click Demo Mode
Instant sandbox with mock trading data. Explore all features risk-free before connecting a wallet.

![Demo Mode](assets/demo-activate.gif)

### 🧠 Transparent AI Strategy Engine
Every trade decision is fully explained. Expand any strategy to see the AI reasoning process, technical indicators, market conditions, and confidence scoring — then chat directly with the AI to adjust.

![Strategy AI](assets/strategy-ai.gif)

### 📈 Interactive Portfolio Chart
Real-time P&L tracking with switchable time ranges (1H / 24H / 7D / 30D). Animated area chart with gradient fills.

![Portfolio Chart](assets/portfolio-chart.gif)

### 📋 Trade History with AI Reasoning
Complete trade audit trail. Expand any trade row to view the full AI decision log, on-chain tx link, and inline chat for follow-up questions.

![Trade History](assets/trade-expand.gif)

### 🎓 Interactive Beginner Tutorial
Step-by-step guided walkthrough highlighting each dashboard section, with keyboard navigation and seamless interrupt/resume.

![Beginner Tutorial](assets/beginner-tutorial.gif)

### 🏠 Full Dashboard
Scrollable dashboard grid: Portfolio · Strategy Engine · Holdings · Price Monitor · Trade History · Risk Alerts — all on one page.

![Full Dashboard](assets/dashboard-scroll.gif)

---

## ✨ Features

- **AI-Transparent Trading** — every trade shows full reasoning and supports inline AI chat
- **LangGraph Pipeline** — data collection → risk management → LLM strategy → execution → on-chain recording
- **6 Byreal Skills** — Token Discovery, Pool Analysis, Swap Execution, Copy Farming, Position & Wallet Management
- **4 DEX Support** — Merchant Moe, Agni Finance, iZUMi Finance, Fluxion
- **DeepSeek LLM** — multi-strategy consensus (Momentum, Mean Reversion, Arbitrage)
- **ERC-8004 Identity** — on-chain agent reputation with full audit trail
- **10+ Wallets · 9 Chains** — Mantle, Ethereum, Polygon, Arbitrum, Optimism, Base, BNB Chain, Avalanche
- **Dual-zone UI** — Hero welcome screen + full dashboard grid, zh/en i18n
- **Real-time Risk Alerts** — volatility spikes, drawdown warnings with auto-dismiss
- **LLM Parameter Chat** — adjust stop-loss, position size, gas limits via conversation

## Quick Start

```bash
cp .env.example .env
# Edit .env with DEEPSEEK_API_KEY and WALLET_PRIVATE_KEY

# Backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && python -m backend.main

# Frontend
cd frontend && npm install && npm run dev
```

Open http://localhost:3000

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full LangGraph pipeline diagram.

## Tech Stack

- **Backend**: FastAPI + LangGraph + DeepSeek + Web3.py
- **Frontend**: React 18 + TypeScript + Zustand + Framer Motion + Tailwind CSS
- **Blockchain**: Mantle L2 (Sepolia testnet) + ERC-8004
