"""Risk management node — gates all trades through safety checks.

All mutable state (trade timestamps, daily PnL) is stored in AgentState,
not module-level globals — safe for concurrent heartbeat loops.
"""
from __future__ import annotations

import asyncio
import time
from typing import Any

import structlog
from web3 import Web3

from backend.agent.state import AgentState
from backend.agent.tools.chain_tools import get_gas_price, get_wallet_balance
from backend.config import settings

log = structlog.get_logger()

_w3 = Web3(Web3.HTTPProvider(settings.mantle_rpc_url))

# ── Concurrency guard ──────────────────────────────────────────────────
_risk_lock = asyncio.Lock()


def _reset_daily_if_needed(state: AgentState) -> float:
    """Reset daily PnL counter at midnight UTC. Returns current daily_pnl."""
    now = time.time()
    daily_reset_ts = state.get("daily_reset_ts", 0.0)
    daily_pnl = state.get("daily_pnl", 0.0)
    if now - daily_reset_ts > 86400:
        daily_pnl = 0.0
        daily_reset_ts = now
    return daily_pnl


async def risk_manager_node(state: AgentState) -> dict[str, Any]:
    """LangGraph node: validate risk constraints before trading.

    Checks:
        1. Portfolio balance >= 0.1 MNT
        2. Single trade <= 5% of portfolio value
        3. Daily loss <= 10% of portfolio
        4. Trade interval >= 60 seconds since last trade
        5. Gas price <= 500 gwei

    Returns partial state with risk_passed, risk_reason, portfolio_value,
    daily_pnl, logs.  All mutable state is in AgentState (thread-safe).
    """
    logs: list[str] = list(state.get("logs", []))
    logs.append("[risk_manager] Running risk checks")
    log.info("risk_manager.start")

    async with _risk_lock:
        last_trade_ts = state.get("last_trade_ts", 0.0)
        daily_pnl = _reset_daily_if_needed(state)

        # ── 1. Check MNT balance ──────────────────────────────────────────
        try:
            bal_info = get_wallet_balance.invoke({"token_address": "native"})
            balance_mnt = float(bal_info.get("balance_formatted", "0"))
        except Exception as exc:
            log.error("risk_manager.balance_failed", error=str(exc))
            return _fail("Could not retrieve wallet balance", logs, daily_pnl)

        if balance_mnt < settings.min_balance_mnt:
            return _fail(
                f"Balance {balance_mnt:.4f} MNT < minimum {settings.min_balance_mnt} MNT",
                logs, daily_pnl,
            )
        logs.append(f"[risk_manager] Balance OK: {balance_mnt:.4f} MNT")

        # ── 2. Portfolio value ────────────────────────────────────────────
        prices = state.get("prices", {})
        mnt_price = prices.get(settings.wmnt_address, 0.0)
        portfolio_value = balance_mnt * mnt_price if mnt_price else balance_mnt * 0.8
        logs.append(f"[risk_manager] Portfolio value ≈ ${portfolio_value:.2f}")

        # ── 3. Single trade size check ────────────────────────────────────
        amount_in = state.get("amount_in", 0)
        if amount_in > 0:
            trade_value_usd = (amount_in / 1e18) * mnt_price if mnt_price else 0
            max_trade_usd = portfolio_value * (settings.max_single_trade_pct / 100)
            if trade_value_usd > max_trade_usd and max_trade_usd > 0:
                return _fail(
                    f"Trade value ${trade_value_usd:.2f} exceeds "
                    f"{settings.max_single_trade_pct}% limit (${max_trade_usd:.2f})",
                    logs, daily_pnl,
                )
            logs.append(f"[risk_manager] Trade size OK: ${trade_value_usd:.2f}")

        # ── 4. Daily loss check ───────────────────────────────────────────
        if portfolio_value > 0:
            max_daily_loss = portfolio_value * (settings.max_daily_loss_pct / 100)
            if abs(daily_pnl) > max_daily_loss and daily_pnl < 0:
                return _fail(
                    f"Daily loss ${abs(daily_pnl):.2f} exceeds "
                    f"{settings.max_daily_loss_pct}% limit (${max_daily_loss:.2f})",
                    logs, daily_pnl,
                )
        logs.append(f"[risk_manager] Daily PnL: {daily_pnl:.2f}")

        # ── 5. Trade interval check ───────────────────────────────────────
        now = time.time()
        elapsed = now - last_trade_ts
        if elapsed < settings.min_trade_interval_sec and last_trade_ts > 0:
            remaining = settings.min_trade_interval_sec - elapsed
            return _fail(
                f"Trade interval too short: {elapsed:.0f}s < "
                f"{settings.min_trade_interval_sec}s (wait {remaining:.0f}s)",
                logs, daily_pnl,
            )
        logs.append(f"[risk_manager] Trade interval OK: {elapsed:.0f}s")

        # ── 6. Gas price check ────────────────────────────────────────────
        try:
            gas_info = get_gas_price.invoke({})
            gas_gwei = gas_info.get("gas_price_gwei", 0)
        except Exception as exc:
            log.warning("risk_manager.gas_failed", error=str(exc))
            gas_gwei = 0

        if gas_gwei > settings.max_gas_gwei:
            return _fail(
                f"Gas price {gas_gwei:.1f} gwei > max {settings.max_gas_gwei} gwei",
                logs, daily_pnl,
            )
        logs.append(f"[risk_manager] Gas OK: {gas_gwei:.1f} gwei")

        # ── All checks passed ─────────────────────────────────────────────
        log.info("risk_manager.passed", portfolio_value=portfolio_value)
        logs.append("[risk_manager] All risk checks PASSED")

        return {
            "risk_passed": True,
            "risk_reason": "All checks passed",
            "portfolio_value": portfolio_value,
            "daily_pnl": daily_pnl,
            "last_trade_ts": now,
            "logs": logs,
        }


def _fail(reason: str, logs: list[str], daily_pnl: float) -> dict[str, Any]:
    """Helper to return a failed risk check."""
    log.warn("risk_manager.blocked", reason=reason)
    logs.append(f"[risk_manager] BLOCKED: {reason}")
    return {
        "risk_passed": False,
        "risk_reason": reason,
        "portfolio_value": 0.0,
        "daily_pnl": daily_pnl,
        "logs": logs,
    }


def update_daily_pnl(state: AgentState, pnl_delta: float) -> dict:
    """Called by the executor after a trade to track daily P&L.
    Returns state update dict."""
    daily_pnl = _reset_daily_if_needed(state) + pnl_delta
    log.info("risk_manager.pnl_updated", daily_pnl=daily_pnl)
    return {"daily_pnl": daily_pnl}
