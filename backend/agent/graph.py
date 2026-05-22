"""LangGraph state-graph for the Mantle AI Trading Agent.

Graph flow:
    START → data_collector → risk_manager → strategist
        → (if BUY/SELL) → executor → recorder → a2a → END
        → (if HOLD) → END

Byreal Skills (OpenClaw) are called inside data_collector & executor nodes.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import structlog
from langgraph.graph import END, StateGraph

from backend.agent.nodes.data_collector import data_collector_node
from backend.agent.nodes.executor import executor_node
from backend.agent.nodes.recorder import recorder_node
from backend.agent.nodes.risk_manager import risk_manager_node
from backend.agent.nodes.strategist import strategist_node
from backend.agent.nodes.a2a_node import a2a_node
from backend.agent.state import AgentState

log = structlog.get_logger()


def _should_execute(state: AgentState) -> str:
    risk_passed = state.get("risk_passed", False)
    signal = state.get("signal", "HOLD")
    if not risk_passed:
        log.info("graph.route.skip", reason="risk_failed")
        return "__end__"
    if signal == "HOLD":
        log.info("graph.route.skip", reason="signal_hold")
        return "__end__"
    log.info("graph.route.execute", signal=signal)
    return "executor"


def build_graph() -> StateGraph:
    graph = StateGraph(AgentState)

    graph.add_node("data_collector", data_collector_node)
    graph.add_node("risk_manager", risk_manager_node)
    graph.add_node("strategist", strategist_node)
    graph.add_node("executor", executor_node)
    graph.add_node("recorder", recorder_node)
    graph.add_node("a2a", a2a_node)

    graph.set_entry_point("data_collector")
    graph.add_edge("data_collector", "risk_manager")
    graph.add_edge("risk_manager", "strategist")

    graph.add_conditional_edges(
        "strategist",
        _should_execute,
        {"executor": "executor", "__end__": END},
    )

    graph.add_edge("executor", "recorder")
    graph.add_edge("recorder", "a2a")
    graph.add_edge("a2a", END)

    return graph.compile()


_compiled_graph = None


def _get_graph():
    global _compiled_graph
    if _compiled_graph is None:
        _compiled_graph = build_graph()
        log.info("graph.compiled")
    return _compiled_graph


async def run_agent(trigger: str = "heartbeat") -> dict[str, Any]:
    graph = _get_graph()
    initial_state: AgentState = {
        "trigger": trigger,
        "timestamp": datetime.now(timezone.utc),
        "logs": [f"[graph] Agent run triggered: {trigger}"],
    }
    log.info("graph.run_agent.start", trigger=trigger)
    try:
        result = await graph.ainvoke(initial_state)
        log.info(
            "graph.run_agent.done",
            signal=result.get("signal"),
            tx_status=result.get("tx_status"),
            risk_passed=result.get("risk_passed"),
            a2a_queried=result.get("a2a_queried"),
        )
        return result
    except Exception as exc:
        log.error("graph.run_agent.failed", error=str(exc))
        initial_state["error"] = str(exc)
        initial_state["logs"].append(f"[graph] FATAL: {exc}")
        return initial_state
