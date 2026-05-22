# Changelog

All notable changes to the Mantle AI Trading Agent project.

---

## [v0.2.0] — 2026-05-22

### 🔒 Security
- **Client-side encryption** (`cryptoUtils.ts`): AES-256-GCM encryption for private keys, stored only in `sessionStorage` (cleared on tab close). Keys derived via PBKDF2 from user PIN.
- **Remove localStorage plaintext**: Private keys no longer persisted across sessions in plaintext.
- **Remove .env writing**: `POST /api/wallet/config` replaced with ephemeral session tokens (`POST /api/wallet/session`). Backend never receives private keys.
- **API authentication**: `backend/api/auth.py` — Bearer token middleware. `verify_api_key` protects sensitive endpoints.
- **CORS restriction**: `allow_origins` narrowed from `*` to `localhost:3000`.
- **/.env write endpoint protected**: `POST /api/config` now requires `verify_api_key` dependency.

### 🏗️ Architecture
- **Zustand store split**: Single mega-store decomposed into 5 domain stores:
  - `stores/tradeStore.ts` — trade records
  - `stores/priceStore.ts` — price data
  - `stores/agentStore.ts` — agent status, risk alerts, strategy signals, LLM chat
  - `stores/demoStore.ts` — demo mode management
  - `stores/mockData.ts` — standalone mock data generator
- **Backward-compatible facade**: `hooks/useAgent.ts` re-exports as a unified bridge. All 14 existing components continue to work without changes.
- **Wagmi v3 integration**: `config/web3.ts` + `WagmiProvider` in `main.tsx`. Supports Mantle Sepolia testnet with MetaMask injection.

### 📡 Real-time Communication
- **WebSocket sequence numbers**: Every message carries a monotonic `seq` number. Duplicate/outdated messages are dropped.
- **Reconnection sync**: On reconnect, client sends `sync_request` with `last_seq`. Backend replays missed messages.
- **HTTP fallback polling**: When WebSocket disconnects, automatically polls `GET /api/status` every 5 seconds.

### 🧠 LLM Transparency
- **Backend broadcast generation**: `strategist.py` now calls DeepSeek LLM a second time to generate human-readable Chinese broadcast messages (e.g., "因MACD金叉+成交量放大，Momentum策略进行了MNT/USDT买入").
- **Frontend LlmTicker**: Consumes `broadcast_cn` / `broadcast_en` from strategy signals. Falls back to signal.reasoning if LLM output unavailable.

### 🛠️ Developer Tooling
- **ESLint** (`.eslintrc.cjs`): TypeScript-aware with `@typescript-eslint` plugin.
- **Prettier** (`.prettierrc`): Consistent formatting across the codebase.
- **@tanstack/react-query**: Added for WagmiProvider integration.

### 📁 New Files (11)
| File | Purpose |
|------|---------|
| `frontend/src/utils/cryptoUtils.ts` | AES-256-GCM client encryption |
| `frontend/src/stores/tradeStore.ts` | Trade records store |
| `frontend/src/stores/priceStore.ts` | Price data store |
| `frontend/src/stores/agentStore.ts` | Agent status + signals + LLM chat |
| `frontend/src/stores/demoStore.ts` | Demo mode manager |
| `frontend/src/stores/mockData.ts` | Mock data generator |
| `frontend/src/config/env.ts` | Frontend environment config |
| `frontend/src/config/web3.ts` | Wagmi web3 configuration |
| `backend/api/auth.py` | API key authentication |
| `frontend/.eslintrc.cjs` | ESLint configuration |
| `frontend/.prettierrc` | Prettier configuration |

### 🔄 Changed Files (10)
| File | Change |
|------|--------|
| `frontend/src/App.tsx` | Remove localStorage plaintext; use session API |
| `frontend/src/hooks/useAgent.ts` | Store bridge with subscriptions to sub-stores |
| `frontend/src/hooks/useWebSocket.ts` | Seq numbers + sync + HTTP fallback |
| `frontend/src/main.tsx` | Wrap with WagmiProvider + QueryClientProvider |
| `frontend/src/components/LLMChat/LlmTicker.tsx` | Consume LLM broadcast, not hardcoded text |
| `backend/api/routes.py` | Ephemeral sessions replace .env write; auth on /api/config |
| `backend/agent/nodes/strategist.py` | LLM broadcast generation |
| `backend/config.py` | API keys config; security note |
| `backend/main.py` | CORS restriction |
| `frontend/package.json` | +react-query, +eslint, +prettier |

---

## [v0.1.0] — 2026-05-21

### Initial Release
- 🧠 LangGraph pipeline: Data Collector → Risk Manager → Strategist → Executor → Recorder
- 🤖 DeepSeek LLM multi-strategy (Momentum, Mean Reversion, Arbitrage)
- 📊 Dual-zone React UI: Hero section + scroll-down dashboard
- 🌐 zh/en i18n with 80+ translation keys
- 🔌 10+ wallet providers, 9 blockchain networks
- 🎓 Interactive beginner tutorial (6-step guided tour)
- 🧪 Demo mode with realistic mock trading data
- 💬 AI chat floating panel + strategy-level inline chat
- ⚙️ Parameter configuration panel (8 adjustable parameters)
- 📻 Live strategy signal broadcast ticker
- 🏷️ ERC-8004 on-chain identity support
- 📈 Real-time PnL charts (Recharts), holdings, price monitor
- 🛡️ Risk alerts with auto-dismiss and severity coloring
- 📜 Trade history with pagination, expandable AI reasoning
- 🚀 Mantle Sepolia testnet configured
