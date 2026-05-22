"""Data collection node — gathers prices, pool data, and market signals.

Uses Byreal Skills (Token Discovery + Pool Analysis) via OpenClaw SDK.
Falls back to Codex Supergraph / on-chain queries when OpenClaw unavailable.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import structlog

from backend.agent.state import AgentState
from backend.agent.tools.byreal_tools import (
    byreal_token_discovery,
    byreal_pool_analysis,
)
from backend.agent.tools.price_tools import get_price_history
from backend.config import settings

log = structlog.get_logger()

# ── Monitored tokens ───────────────────────────────────────────────────
MONITORED_TOKENS: list[str] = [
    settings.wmnt_address,
    settings.weth_address,
    settings.wusdt_address,
    settings.wusdc_address,
]

MONITORED_POOLS: list[tuple[str, str]] = [
    (settings.wmnt_address, settings.wusdc_address),
    (settings.wmnt_address, settings.weth_address),
    (settings.weth_address, settings.wusdc_address),
]


def _calculate_trend(prices_history: list[dict]) -> str:
    if len(prices_history) < 2:
        return "NEUTRAL"
    first = prices_history[0]["price_usd"]
    last = prices_history[-1]["price_usd"]
    if first == 0:
        return "NEUTRAL"
    pct_change = (last - first) / first
    if pct_change > 0.02:
        return "BULLISH"
    if pct_change < -0.02:
        return "BEARISH"
    return "NEUTRAL"


def _calculate_volatility(prices_history: list[dict]) -> float:
    if len(prices_history) < 2:
        return 0.0
    vals = [p["price_usd"] for p in prices_history]
    mean = sum(vals) / len(vals)
    if mean == 0:
        return 0.0
    variance = sum((v - mean) ** 2 for v in vals) / len(vals)
    std = variance**0.5
    return min(std / mean, 1.0)


def data_collector_node(state: AgentState) -> dict[str, Any]:
    """LangGraph node: collect market data via Byreal Skills.

    Returns: prices, pool_data, market_signals, recent_trades, timestamp, logs.
    """
    logs: list[str] = list(state.get("logs", []))
    logs.append(f"[data_collector] Starting at {datetime.now(timezone.utc).isoformat()}")
    log.info("data_collector.start")

    # ── 1. Token Discovery via Byreal Skill ─────────────────────────
    try:
        byreal_prices = byreal_token_discovery.invoke({})
        if byreal_prices.get("source") == "openclaw":
            logs.append("[data_collector] Prices via Byreal Token Discovery ✓")
        else:
            logs.append("[data_collector] Prices via fallback price feed")
        prices = byreal_prices if isinstance(byreal_prices, dict) else {}
    except Exception as exc:
        log.error("data_collector.prices_failed", error=str(exc))
        prices = {}
        logs.append(f"[data_collector] Price fetch failed: {exc}")

    # ── 2. Pool Analysis via Byreal Skill ───────────────────────────
    pool_data: dict[str, dict] = {}
    for token_a, token_b in MONITORED_POOLS:
        pair_key = f"{token_a[:10]}_{token_b[:10]}"
        try:
            info = byreal_pool_analysis.invoke({"token_a": token_a, "token_b": token_b})
            pool_data[pair_key] = info
            source = info.get("source", "fallback")
            tvl = info.get("tvl_usd", 0) if isinstance(info, dict) else 0
            logs.append(f"[data_collector] Pool {pair_key} ({source}): TVL={tvl:.0f}")
        except Exception as exc:
            log.warning("data_collector.pool_failed", pair=pair_key, error=str(exc))
            pool_data[pair_key] = {"error": str(exc)}

    # ── 3. Market signals ───────────────────────────────────────────
    market_signals: list[str] = []
    try:
        wmnt_history = get_price_history.invoke(
            {"token_address": settings.wmnt_address, "periods": 24}
        )
        trend = _calculate_trend(wmnt_history)
        volatility = _calculate_volatility(wmnt_history)
        market_signals.append(f"trend:{trend}")
        market_signals.append(f"volatility:{volatility:.4f}")
        logs.append(f"[data_collector] Trend={trend}, Volatility={volatility:.4f}")
    except Exception as exc:
        log.warning("data_collector.history_failed", error=str(exc))
        market_signals.append("trend:UNKNOWN")

    for pair_key, info in pool_data.items():
        if isinstance(info, dict):
            vol = info.get("volume_24h_usd", 0)
            tvl_ = info.get("tvl_usd", 0)
            if tvl_ > 0 and vol / tvl_ > 2.0:
                market_signals.append(f"high_volume:{pair_key}")
                logs.append(f"[data_collector] High volume on {pair_key}")

    # ── 4. Recent trades for LLM context ────────────────────────────
    recent_trades: list[dict] = []
    try:
        import aiosqlite  # noqa: PLC0415
        import asyncio  # noqa: PLC0415

        async def _fetch():
            db = await aiosqlite.connect(settings.database_path)
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT token_in, token_out, strategy, signal, pnl, created_at FROM trades ORDER BY created_at DESC LIMIT 3"
            )
            rows = await cursor.fetchall()
            await db.close()
            return rows

        rows = asyncio.run(_fetch())
        for r in rows:
            recent_trades.append({
                "pair": f"{r['token_in'][:8]}…/{r['token_out'][:8]}…",
                "signal": r["signal"],
                "strategy": r["strategy"],
                "roi": r["pnl"],
                "ts": r["created_at"],
            })
        if recent_trades:
            logs.append(f"[data_collector] Loaded {len(recent_trades)} recent trades for LLM context")
    except Exception as exc:
        log.warning("data_collector.recent_trades_failed", error=str(exc))

    log.info("data_collector.done", prices=len(prices), pools=len(pool_data), signals=len(market_signals), recent=len(recent_trades))

    return {
        "prices": prices,
        "pool_data": pool_data,
        "market_signals": market_signals,
        "recent_trades": recent_trades,
        "timestamp": datetime.now(timezone.utc),
        "logs": logs,
    }
