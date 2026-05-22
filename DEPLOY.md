# Mantle AI Trading Agent — Deployment Guide

## Prerequisites

- Python 3.11+
- Node.js 18+
- A wallet with MNT on Mantle Sepolia Testnet
- DeepSeek API key

## Quick Start

```bash
# 1. Clone and enter the project
cd mantle-ai-agent

# 2. Set up environment
cp .env.example .env
# Edit .env with your private key, RPC URL, and API keys

# 3. Install backend dependencies
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 4. Install OpenClaw (Byreal Skills CLI)
pip install openclaw

# 5. Start backend
python -m backend.main
# => Running on http://localhost:8000

# 6. Start frontend (in another terminal)
cd frontend
npm install
npm run dev
# => Running on http://localhost:3000
```

## Docker Deployment

```bash
# One-command startup
docker-compose up --build

# Services:
# - backend: http://localhost:8000
# - frontend: http://localhost:3000
# - SQLite: persisted in ./data/
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DEEPSEEK_API_KEY` | DeepSeek API key | (required) |
| `WALLET_PRIVATE_KEY` | Agent wallet private key | (required) |
| `WALLET_ADDRESS` | Agent wallet address | (required) |
| `MANTLE_RPC_URL` | Mantle RPC endpoint | `https://rpc.sepolia.mantle.xyz` |
| `MANTLE_CHAIN_ID` | Chain ID (5003=Sepolia, 5000=Mainnet) | `5003` |
| `CODEX_API_KEY` | Codex Supergraph API key | (optional) |
| `ERC8004_CONTRACT_ADDRESS` | ERC-8004 identity contract | (required) |
| `AGENT_ID` | Unique agent ID (bytes32 hex) | (required) |
| `DEMO_MODE` | Enable demo mode | `false` |

## Mantle Sepolia Testnet

1. Get testnet MNT from faucet: https://faucet.sepolia.mantle.xyz
2. Configure `.env`:
   ```
   MANTLE_RPC_URL=https://rpc.sepolia.mantle.xyz
   MANTLE_CHAIN_ID=5003
   ```
3. Verify wallet balance: https://sepolia.mantlescan.xyz

## Contract Addresses (Mantle Sepolia)

| Contract | Address |
|----------|---------|
| ERC-8004 | `0x8004A3718bD35CF767BC0E718bf21Ec4073502f0` |

## Verification

```bash
# Backend health check
curl http://localhost:8000/health
# => {"status": "ok"}

# Agent status
curl http://localhost:8000/api/status
# => {"is_running": true, ...}

# Run tests
.venv/bin/python -m pytest tests/ -v
# => 12 passed

# Frontend type check
cd frontend && npx tsc --noEmit
# => 0 errors
```

## Production Considerations

- Use Mantle Mainnet (chain_id=5000) with real MNT
- Set `DEMO_MODE=false`
- Tighten CORS origins in `backend/main.py`
- Use a dedicated wallet with limited funds
- Monitor via WebSocket: `ws://localhost:8000/ws/agent`
