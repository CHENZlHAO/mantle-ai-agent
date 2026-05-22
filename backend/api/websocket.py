"""WebSocket manager for real-time event streaming + LLM chat."""
from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Any

import structlog
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from langchain_openai import ChatOpenAI

from backend.config import settings

logger = structlog.get_logger(__name__)

router = APIRouter()

# ── LLM client for chat ────────────────────────────────────────────────
_llm = ChatOpenAI(
    model=settings.deepseek_model,
    api_key=settings.deepseek_api_key,
    base_url=settings.deepseek_base_url,
    temperature=0.3,
    max_tokens=1024,
)

_SYSTEM_PROMPT = """You are an AI trading assistant on the Mantle blockchain.
You help users understand and adjust their trading strategies.

Available modifiable parameters:
- stop_loss_pct: Stop loss percentage (default 2.5%)
- position_size: Position size in USD (default 5000)
- momentum_enabled: Momentum strategy on/off
- mean_reversion_enabled: Mean Reversion strategy on/off
- arbitrage_enabled: Arbitrage strategy on/off
- cycle_interval: Trade cycle interval in seconds (default 300)
- gas_limit: Gas limit in Gwei (default 500)
- slippage_pct: Slippage tolerance % (default 1.0)

Current market context will be provided with each message.
Keep responses concise, actionable, and in the user's language."""


class ConnectionManager:
    """Manages active WebSocket connections and broadcasts events."""

    def __init__(self) -> None:
        self._connections: list[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections.append(websocket)
        logger.info("ws_client_connected", total=len(self._connections))

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            if websocket in self._connections:
                self._connections.remove(websocket)
        logger.info("ws_client_disconnected", total=len(self._connections))

    @property
    def active_connections(self) -> int:
        return len(self._connections)

    async def broadcast(self, event_type: str, data: dict[str, Any]) -> None:
        message = json.dumps({
            "type": event_type, "data": data,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })
        async with self._lock:
            stale: list[WebSocket] = []
            for ws in self._connections:
                try:
                    await ws.send_text(message)
                except Exception:
                    stale.append(ws)
            for ws in stale:
                self._connections.remove(ws)

    async def send_personal(
        self, websocket: WebSocket, event_type: str, data: dict[str, Any]
    ) -> None:
        message = json.dumps({
            "type": event_type, "data": data,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })
        await websocket.send_text(message)


manager = ConnectionManager()


async def _handle_llm_chat(
    websocket: WebSocket, msg: dict
) -> None:
    """Handle an incoming LLM chat message from the frontend."""
    user_message = msg.get("message", "")
    market_context = msg.get("context", {})
    lang = msg.get("lang", "en")

    if not user_message.strip():
        await manager.send_personal(websocket, "llm_response", {
            "role": "ai",
            "content": "Please enter a message.",
        })
        return

    # Build context
    context_str = ""
    if market_context:
        prices = market_context.get("prices", {})
        if prices:
            context_str += "=== Current Prices ===\n"
            for addr, price in prices.items():
                context_str += f"  {addr[:14]}…: ${price:.6f}\n"

        signals = market_context.get("signals", [])
        if signals:
            context_str += "\n=== Active Signals ===\n"
            for s in signals:
                if isinstance(s, dict):
                    context_str += f"  {s.get('strategy')}: {s.get('signal')} ({s.get('confidence')}%)\n"

    try:
        response = await _llm.ainvoke([
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": f"Market Context:\n{context_str}\n\nUser: {user_message}\n\nRespond in {'Chinese' if lang == 'zh' else 'English'}."},
        ])
        content = response.content if isinstance(response.content, str) else str(response.content)

        await manager.send_personal(websocket, "llm_response", {
            "role": "ai",
            "content": content,
        })
    except Exception as exc:
        logger.error("llm_chat_failed", error=str(exc))
        await manager.send_personal(websocket, "llm_response", {
            "role": "ai",
            "content": f"Sorry, I encountered an error: {str(exc)[:200]}",
        })


@router.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket) -> None:
    """Stream real-time agent events + handle LLM chat messages.

    Incoming message types:
      - llm_chat: {type: "llm_chat", message: "...", context: {...}, lang: "zh"}
      - command: {type: "command", action: "start"|"stop"|"trigger"}

    Outgoing event types:
      - price_update, trade_executed, strategy_signal, risk_alert,
        agent_status_update, llm_response
    """
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
            except json.JSONDecodeError:
                logger.warning("ws_invalid_json", data=data[:100])
                continue

            msg_type = msg.get("type", "")
            if msg_type == "llm_chat":
                await _handle_llm_chat(websocket, msg)
            elif msg_type == "command":
                logger.info("ws_command", action=msg.get("action"))
            else:
                logger.debug("ws_unknown_type", type=msg_type)

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.error("ws_error", error=str(exc))
    finally:
        await manager.disconnect(websocket)
