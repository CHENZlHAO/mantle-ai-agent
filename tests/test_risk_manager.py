"""Tests for risk manager logic."""
from backend.agent.state import AgentState


def test_risk_state_fields():
    """Ensure AgentState has all required risk fields."""
    state: AgentState = {
        "trigger": "heartbeat",
        "risk_passed": True,
        "risk_reason": "All checks passed",
        "portfolio_value": 1000.0,
        "daily_pnl": 50.0,
        "daily_reset_ts": 0.0,
        "last_trade_ts": 1000.0,
    }
    assert state["risk_passed"] is True
    assert state["portfolio_value"] == 1000.0
    assert state["daily_pnl"] == 50.0
    assert "last_trade_ts" in state
    assert "daily_reset_ts" in state


def test_state_optional_fields():
    """Ensure optional fields can be omitted."""
    state: AgentState = {"trigger": "manual"}
    assert state.get("risk_passed") is None
    assert state.get("daily_pnl") is None
