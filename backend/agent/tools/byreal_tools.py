"""Byreal Skills (OpenClaw SDK) integration layer.

Uses the OpenClaw Python SDK (v2026.3.20) to provide 6 Byreal Skills
as LangChain tools. Connects via OpenClaw.local() for local dev,
or OpenClaw.remote() when CMDOP_API_KEY is set.

Skills:
- Token Discovery (price feed)
- Pool Analysis (TVL/APR/volatility)
- Swap Execution
- Copy Farming (LP strategy replication)
- Position Management (CLMM)
- Wallet Management
"""
from __future__ import annotations

from typing import Any

import structlog
from langchain_core.tools import tool

from backend.config import settings

log = structlog.get_logger()

# ── OpenClaw SDK client (lazy init) ───────────────────────────────────
_client: Any = None


def _get_client() -> Any:
    """Lazy-init the OpenClaw client.

    Priority:
    1. OpenClaw.remote()  if CMDOP_API_KEY is set
    2. OpenClaw.local()   for local development (needs cmdop agent)
    3. FallbackTransport  wraps OpenClaw SDK around built-in tools
    4. None               if nothing works → fall back to built-in tools
    """
    global _client
    if _client is not None:
        return _client

    try:
        from openclaw import OpenClaw  # noqa: PLC0415

        api_key = getattr(settings, "cmdop_api_key", "")
        if api_key and api_key != "":
            _client = OpenClaw.remote(api_key=api_key)
            log.info("byreal.openclaw_connected", mode="remote", version="2026.3.20")
            return _client
    except Exception as exc:
        log.info("byreal.openclaw_remote_failed", error=str(exc))

    try:
        from openclaw import OpenClaw  # noqa: PLC0415
        _client = OpenClaw.local()
        log.info("byreal.openclaw_connected", mode="local", version="2026.3.20")
        return _client
    except Exception as exc:
        log.info("byreal.openclaw_local_failed", error=str(exc))

    try:
        from backend.agent.tools._openclaw_transport import create_fallback_client  # noqa: PLC0415
        _client = create_fallback_client()
        log.info("byreal.openclaw_connected", mode="fallback_transport", version="2026.3.20")
        return _client
    except Exception as exc:
        log.warning("byreal.openclaw_fallback_failed", error=str(exc))

    _client = False
    return None


def _is_available() -> bool:
    return _get_client() is not None


# ── Token Discovery ────────────────────────────────────────────────────

@tool
def byreal_token_discovery() -> dict:
    """Discover tokens and prices via Byreal Token Discovery Skill.

    Uses OpenClaw SDK when available; falls back to Codex Supergraph.
    """
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run("discover tokens on mantle network")
            log.info("byreal.token_discovery", via="openclaw")
            return {"status": "ok", "source": "openclaw", "data": result}
        except Exception as exc:
            log.warning("byreal.token_discovery_failed", error=str(exc))

    from backend.agent.tools.price_tools import get_current_token_prices  # noqa: PLC0415
    log.info("byreal.token_discovery_fallback")
    return get_current_token_prices.invoke({})


# ── Pool Analysis ──────────────────────────────────────────────────────

@tool
def byreal_pool_analysis(token_a: str, token_b: str) -> dict:
    """Analyze a liquidity pool via Byreal Pool Analysis Skill."""
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run(
                f"analyze pool {token_a[:10]}/{token_b[:10]} on mantle"
            )
            log.info("byreal.pool_analysis", via="openclaw")
            return {"status": "ok", "source": "openclaw", "data": result}
        except Exception as exc:
            log.warning("byreal.pool_analysis_failed", error=str(exc))

    from backend.agent.tools.price_tools import get_pool_info  # noqa: PLC0415
    log.info("byreal.pool_analysis_fallback")
    return get_pool_info.invoke({"token_a": token_a, "token_b": token_b})


# ── Swap Execution ─────────────────────────────────────────────────────

@tool
def byreal_swap_execute(
    token_in: str, token_out: str, amount_in: int, dex: str = "merchant_moe",
) -> dict:
    """Execute a token swap via Byreal Swap Execution Skill."""
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run(
                f"swap {amount_in} wei of {token_in[:10]} for {token_out[:10]} on {dex}"
            )
            log.info("byreal.swap_execute", via="openclaw")
            return {"status": "ok", "source": "openclaw", "data": result}
        except Exception as exc:
            log.warning("byreal.swap_failed", error=str(exc))

    from backend.agent.tools.dex_tools import execute_swap  # noqa: PLC0415
    log.info("byreal.swap_fallback")
    return execute_swap.invoke({
        "token_in": token_in, "token_out": token_out,
        "amount_in": amount_in, "amount_out_min": 1, "dex": dex,
    })


# ── Copy Farming ───────────────────────────────────────────────────────

@tool
def byreal_copy_farming(top_n: int = 3) -> dict:
    """Copy top LP strategies on Mantle via Byreal Copy Farming Skill."""
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run(
                f"find top {top_n} LP positions on mantle and copy their strategies"
            )
            log.info("byreal.copy_farming", via="openclaw")
            return {"status": "ok", "source": "openclaw", "positions": result}
        except Exception as exc:
            log.warning("byreal.copy_farming_failed", error=str(exc))

    return {"status": "unavailable", "reason": "OpenClaw not connected", "positions": []}


# ── Position Management ────────────────────────────────────────────────

@tool
def byreal_position_manage(
    action: str = "status", position_id: str = "", pool: str = "",
    lower_tick: int = 0, upper_tick: int = 0, amount: int = 0,
) -> dict:
    """Manage CLMM positions via Byreal Position Management Skill."""
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run(
                f"{action} CLMM position {position_id} on {pool} "
                f"ticks [{lower_tick},{upper_tick}] amount {amount}"
            )
            log.info("byreal.position_manage", via="openclaw", action=action)
            return {"status": "ok", "source": "openclaw", "data": result}
        except Exception as exc:
            log.warning("byreal.position_manage_failed", error=str(exc))

    return {"status": "unavailable", "reason": "OpenClaw not connected", "action": action}


# ── Wallet Management ──────────────────────────────────────────────────

@tool
def byreal_wallet_balance(token_address: str = "native") -> dict:
    """Query wallet balance via Byreal Wallet Management Skill."""
    client = _get_client()
    if client is not None:
        try:
            result = client.agent.run(
                f"check wallet balance for {token_address} on mantle"
            )
            log.info("byreal.wallet_balance", via="openclaw")
            return {"status": "ok", "source": "openclaw", "data": result}
        except Exception as exc:
            log.warning("byreal.wallet_balance_failed", error=str(exc))

    from backend.agent.tools.chain_tools import get_wallet_balance  # noqa: PLC0415
    log.info("byreal.wallet_fallback")
    return get_wallet_balance.invoke({"token_address": token_address})


__all__ = [
    "byreal_token_discovery",
    "byreal_pool_analysis",
    "byreal_swap_execute",
    "byreal_copy_farming",
    "byreal_position_manage",
    "byreal_wallet_balance",
]
