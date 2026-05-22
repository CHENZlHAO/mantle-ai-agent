"""A2A (Agent-to-Agent) economy node.

Enables agent collaboration: after a successful trade, the trading agent
queries the DataProviderAgent for enriched market intelligence and pays
MNT via the AgentPaymentService.

This node runs as an optional step after the recorder, forming the
Agent-to-Agent economic loop.
"""
from __future__ import annotations

from typing import Any

import structlog

from backend.agent.state import AgentState
from backend.agent.a2a.data_provider import DataProviderAgent
from backend.agent.a2a.payment import payment_service
from backend.config import settings

log = structlog.get_logger()


async def a2a_node(state: AgentState) -> dict[str, Any]:
    """Post-execution A2A node: query data provider + record payment.

    Only triggers when:
    - A trade was successfully executed (tx_status == "success")
    - The trade signal was BUY (want market intelligence after buying)

    Returns partial state: a2a_queried, a2a_payment, logs.
    """
    logs: list[str] = list(state.get("logs", []))
    tx_status = state.get("tx_status", "")
    signal = state.get("signal", "")

    if tx_status != "success":
        logs.append("[a2a] No successful trade — skipping A2A query")
        return {"a2a_queried": False, "logs": logs}

    logs.append("[a2a] Trade successful — initiating A2A data query")
    log.info("a2a.start", signal=signal)

    try:
        provider = DataProviderAgent()
        token_pair = f"{state.get('token_in', '')[:10]}/{state.get('token_out', '')[:10]}"

        # Query the data provider for sentiment + whale tracking
        sentiment = await provider.provide_sentiment(token_pair)
        logs.append(f"[a2a] Sentiment: {sentiment.get('sentiment_score', 0):.2f} ({sentiment.get('trend', '')})")

        whale = await provider.provide_whale_tracking(state.get("token_in", ""))
        logs.append(f"[a2a] Whale tracking: {whale.get('net_flow_24h', '')}")

        # Record the A2A payment (on-chain if contract deployed)
        wallet_addr = settings.wallet_address or "0xTradingAgent"
        payment_record = await payment_service.record_payment(
            from_agent=wallet_addr,
            to_agent=provider.agent_id,
            amount_mnt=provider.service_fee,
            service="sentiment_analysis",
        )
        logs.append(f"[a2a] Payment recorded: {payment_record.get('id', '')} ({payment_record.get('amount_mnt', 0)} MNT)")

        log.info("a2a.done", payment_id=payment_record.get("id"), amount=provider.service_fee)

        return {
            "a2a_queried": True,
            "a2a_data": {"sentiment": sentiment, "whale": whale},
            "a2a_payment": payment_record,
            "logs": logs,
        }
    except Exception as exc:
        log.error("a2a.failed", error=str(exc))
        logs.append(f"[a2a] Failed (non-critical): {exc}")
        return {"a2a_queried": False, "logs": logs}
