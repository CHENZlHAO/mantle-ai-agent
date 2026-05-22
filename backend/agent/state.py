"""LangGraph state definition for the Mantle AI Trading Agent."""
from __future__ import annotations

from datetime import datetime
from typing import TypedDict


class AgentState(TypedDict, total=False):
    """Shared state passed through every node in the agent graph.

    All fields are optional so each node only writes the keys it owns.
    """

    # ── Input ────────────────────────────────────────────────────────────
    trigger: str  # "heartbeat" | "manual"
    timestamp: datetime

    # ── Data collection results ──────────────────────────────────────────
    prices: dict[str, float]  # token_address -> USD price
    pool_data: dict  # TVL, volume, fees
    market_signals: list[str]

    # ── Risk management (thread-safe: stored in state, not globals) ──────
    risk_passed: bool
    risk_reason: str
    portfolio_value: float
    daily_pnl: float
    daily_reset_ts: float  # timestamp of last daily reset
    last_trade_ts: float  # timestamp of last trade

    # ── Strategy decision ────────────────────────────────────────────────
    strategy_name: str
    signal: str  # "BUY" | "SELL" | "HOLD"
    token_in: str
    token_out: str
    amount_in: int
    amount_out_min: int
    dex: str

    # ── Execution results ────────────────────────────────────────────────
    tx_hash: str
    tx_status: str  # "success" | "failed"
    gas_used: int
    actual_roi: float

    # ── Recording ────────────────────────────────────────────────────────
    recorded: bool
    record_tx_hash: str

    # ── Multi-turn LLM context ───────────────────────────────────────────
    recent_trades: list[dict]  # last 3 trades for LLM context

    # ── Error tracking ───────────────────────────────────────────────────
    error: str
    logs: list[str]
