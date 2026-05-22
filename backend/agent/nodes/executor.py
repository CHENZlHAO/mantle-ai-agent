"""Trade execution node — executes swaps on Mantle DEXes via Byreal Swap Skill."""
from __future__ import annotations

from typing import Any

import structlog
from web3 import Web3

from backend.agent.state import AgentState
from backend.agent.tools.byreal_tools import byreal_swap_execute
from backend.agent.tools.dex_tools import approve_token, check_allowance
from backend.agent.nodes.risk_manager import update_daily_pnl
from backend.config import settings

log = structlog.get_logger()

_w3 = Web3(Web3.HTTPProvider(settings.mantle_rpc_url))

# Router addresses
_ROUTER_MAP = {
    "merchant_moe": settings.merchant_moe_router,
    "agni": settings.agni_finance_router,
    "izumi": settings.izumi_router if hasattr(settings, "izumi_router") else "0x8b0Faf4C3455FD64d2ab9A4Ef2521Cf93666BCa2",
    "fluxion": settings.fluxion_router if hasattr(settings, "fluxion_router") else "0x0DCd1Bf9A1b36cE34237eEaFefE441a56D3B6F90",
}


def executor_node(state: AgentState) -> dict[str, Any]:
    """LangGraph node: execute the trade decided by the strategist.

    Uses Byreal Swap Execution Skill when OpenClaw is available;
    falls back to direct DEX contract calls.

    Returns: tx_hash, tx_status, gas_used, amount_out_min, logs.
    """
    logs: list[str] = list(state.get("logs", []))
    signal = state.get("signal", "HOLD")

    if signal == "HOLD":
        logs.append("[executor] Signal is HOLD — skipping")
        return {"tx_hash": "", "tx_status": "skipped", "gas_used": 0, "logs": logs}

    token_in = state.get("token_in", "")
    token_out = state.get("token_out", "")
    amount_in = state.get("amount_in", 0)
    dex = state.get("dex", "merchant_moe")

    if not token_in or not token_out or amount_in <= 0:
        logs.append("[executor] Invalid trade parameters — skipping")
        return {"tx_hash": "", "tx_status": "skipped", "gas_used": 0, "logs": logs}

    logs.append(f"[executor] Executing {signal}: {token_in[:10]}… → {token_out[:10]}… ({amount_in} wei) on {dex}")
    log.info("executor.start", signal=signal, dex=dex, amount_in=amount_in)

    # ── Check / set allowance ─────────────────────────────────────────
    try:
        router_address = _ROUTER_MAP.get(dex, settings.merchant_moe_router)
        current_allowance = check_allowance.invoke({
            "token": token_in, "spender": router_address,
        })
        if current_allowance < amount_in:
            logs.append("[executor] Insufficient allowance — approving max")
            approve_result = approve_token.invoke({
                "token": token_in, "spender": router_address, "amount": 2**256 - 1,
            })
            if approve_result.get("status") != "success":
                logs.append(f"[executor] Approval failed: {approve_result}")
                return {
                    "tx_hash": "", "tx_status": "failed", "gas_used": 0,
                    "error": "Token approval failed", "logs": logs,
                }
            logs.append("[executor] Token approved")
    except Exception as exc:
        log.warning("executor.allowance_check_failed", error=str(exc))
        logs.append(f"[executor] Allowance check (continuing): {exc}")

    # ── Execute swap via Byreal Skill ──────────────────────────────────
    try:
        result = byreal_swap_execute.invoke({
            "token_in": token_in,
            "token_out": token_out,
            "amount_in": amount_in,
            "dex": dex,
        })
        if result.get("source") == "openclaw":
            logs.append("[executor] Swap via Byreal Swap Execution ✓")
        else:
            logs.append("[executor] Swap via fallback DEX router")
    except Exception as exc:
        log.error("executor.swap_exception", error=str(exc))
        return {
            "tx_hash": "", "tx_status": "failed", "gas_used": 0,
            "error": str(exc), "logs": logs,
        }

    tx_hash = result.get("tx_hash", "")
    tx_status = result.get("status", "failed")
    gas_used = result.get("gas_used", 0)
    amount_out_min = result.get("amount_out_min", 0)

    pnl_update = {}
    if tx_status == "success":
        logs.append(f"[executor] Swap SUCCESS: {tx_hash}")
        if signal == "SELL":
            pnl_update = update_daily_pnl(state, 0)
        log.info("executor.success", tx_hash=tx_hash, gas_used=gas_used)
    else:
        error = result.get("error", "Transaction reverted")
        logs.append(f"[executor] Swap FAILED: {error}")
        log.error("executor.failed", tx_hash=tx_hash, error=error)

    return {
        "tx_hash": tx_hash,
        "tx_status": tx_status,
        "gas_used": gas_used,
        "amount_out_min": amount_out_min,
        "logs": logs,
        **pnl_update,
    }
