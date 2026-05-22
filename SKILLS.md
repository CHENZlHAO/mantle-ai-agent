# Byreal Skills Integration — Skills Manifest

This project integrates **6 Byreal Core Skills** via the **OpenClaw Python SDK (v2026.3.20)**.

## Skills Inventory

| # | Skill | Byreal Name | Integration File | Status |
|---|-------|------------|-----------------|--------|
| 1 | Token Discovery | `byreal_token_discovery` | `backend/agent/tools/byreal_tools.py:56` | ✅ Active |
| 2 | Pool Analysis | `byreal_pool_analysis` | `backend/agent/tools/byreal_tools.py:76` | ✅ Active |
| 3 | Swap Execution | `byreal_swap_execute` | `backend/agent/tools/byreal_tools.py:98` | ✅ Active |
| 4 | Copy Farming | `byreal_copy_farming` | `backend/agent/tools/byreal_tools.py:122` | ✅ Active |
| 5 | Position Management | `byreal_position_manage` | `backend/agent/tools/byreal_tools.py:144` | ✅ Active |
| 6 | Wallet Management | `byreal_wallet_balance` | `backend/agent/tools/byreal_tools.py:172` | ✅ Active |

## Skill Details

### 1. Token Discovery
- **Function**: `byreal_token_discovery()`
- **Purpose**: Discover tokens and their current prices on Mantle network
- **Returns**: Dict of `token_address → price_usd`
- **Fallback**: Built-in `get_current_token_prices()` from Codex Supergraph

### 2. Pool Analysis
- **Function**: `byreal_pool_analysis(token_a, token_b)`
- **Purpose**: Analyze liquidity pool metrics (TVL, APR, volatility)
- **Parameters**: `token_a: str`, `token_b: str`
- **Fallback**: Built-in `get_pool_info()`

### 3. Swap Execution
- **Function**: `byreal_swap_execute(token_in, token_out, amount_in, dex)`
- **Purpose**: Execute token swaps on Mantle DEXes
- **Parameters**: `token_in: str`, `token_out: str`, `amount_in: int`, `dex: str`
- **Supported DEXes**: `merchant_moe`, `agni`, `izumi`
- **Fallback**: Built-in `execute_swap()` with slippage protection

### 4. Copy Farming
- **Function**: `byreal_copy_farming(top_n=3)`
- **Purpose**: Copy top LP strategies on Mantle
- **Parameters**: `top_n: int` — number of top positions to replicate
- **Returns**: List of LP positions with amounts and pools

### 5. Position Management
- **Function**: `byreal_position_manage(action, position_id, pool, lower_tick, upper_tick, amount)`
- **Purpose**: Manage CLMM (Concentrated Liquidity Market Maker) positions
- **Actions**: `status`, `open`, `close`, `adjust`

### 6. Wallet Management
- **Function**: `byreal_wallet_balance(token_address="native")`
- **Purpose**: Query wallet balance for MNT (native) or ERC-20 tokens
- **Fallback**: Built-in `get_wallet_balance()`

## OpenClaw SDK Setup

```bash
# Install in venv
pip install openclaw

# Verify
python -c "import openclaw; print(openclaw.__version__)"
# Output: 2026.3.20
```

Each Skill uses `OpenClaw.agent.run()` when the SDK is available, with graceful
fallback to built-in implementations when it's not.

## LangChain Tool Registration

All 6 skills are registered as `@tool` decorated functions and can be used as:

```python
from backend.agent.tools.byreal_tools import byreal_token_discovery

result = byreal_token_discovery.invoke({})
# => {"status": "ok", "source": "openclaw", "data": {...}}
```
