"""FastAPI application entry-point for the Mantle AI Trading Agent."""
from __future__ import annotations

import asyncio
import logging
import sys
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

import aiosqlite
import structlog
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import router as api_router
from backend.api.social import router as social_router
from backend.api.websocket import manager as ws_manager
from backend.api.websocket import router as ws_router
from backend.config import settings


# ---------------------------------------------------------------------------
# Structured logging setup
# ---------------------------------------------------------------------------

def _configure_logging() -> None:
    """Configure structlog + stdlib logging."""
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.StackInfoRenderer(),
            structlog.dev.set_exc_info,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.dev.ConsoleRenderer()
            if sys.stderr.isatty()
            else structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(
            logging.getLevelName(settings.log_level)
        ),
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True,
    )

    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=getattr(logging, settings.log_level, logging.INFO),
    )


_configure_logging()
logger = structlog.get_logger(__name__)


# ---------------------------------------------------------------------------
# Database helpers
# ---------------------------------------------------------------------------

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS trades (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tx_hash     TEXT UNIQUE NOT NULL,
    token_in    TEXT NOT NULL,
    token_out   TEXT NOT NULL,
    amount_in   TEXT NOT NULL,
    amount_out  TEXT NOT NULL,
    dex         TEXT NOT NULL,
    strategy    TEXT,
    status      TEXT DEFAULT 'pending',
    gas_used    TEXT,
    pnl         REAL DEFAULT 0.0,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS price_history (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token_address TEXT NOT NULL,
    price_usd     REAL NOT NULL,
    timestamp     TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alerts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_type  TEXT NOT NULL,
    severity    TEXT NOT NULL,
    message     TEXT NOT NULL,
    metadata    TEXT,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS onchain_records (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tx_hash     TEXT UNIQUE NOT NULL,
    agent_id    TEXT NOT NULL,
    record_type TEXT NOT NULL,
    data        TEXT,
    block_number INTEGER,
    timestamp   TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_trades_created ON trades(created_at);
CREATE INDEX IF NOT EXISTS idx_price_token_ts ON price_history(token_address, timestamp);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at);
"""


async def _init_db() -> aiosqlite.Connection:
    """Open (and create if needed) the SQLite database, apply schema."""
    db = await aiosqlite.connect(settings.database_path)
    await db.executescript(_SCHEMA_SQL)
    await db.commit()
    logger.info("db_initialised", path=settings.database_path)
    return db


# ---------------------------------------------------------------------------
# Agent graph loader
# ---------------------------------------------------------------------------

def _load_agent_graph() -> Any:
    """Attempt to import the LangGraph agent graph.

    Returns the compiled graph object or ``None`` if the module has not been
    implemented yet — the app will still start, just without the ability to
    trigger manual cycles or run the heartbeat loop.
    """
    try:
        from backend.agent.graph import build_graph  # type: ignore[import-untyped]

        graph = build_graph()
        logger.info("agent_graph_loaded")
        return graph
    except (ImportError, AttributeError) as exc:
        logger.warning("agent_graph_not_available", reason=str(exc))
        return None


# ---------------------------------------------------------------------------
# Shared agent state
# ---------------------------------------------------------------------------

def _initial_agent_state() -> dict[str, Any]:
    return {
        "is_running": False,
        "current_node": "idle",
        "last_heartbeat": None,
        "total_trades": 0,
        "daily_pnl": 0.0,
        "portfolio_value": 0.0,
        "prices": {},
        "strategies": [
            {"name": "momentum", "enabled": True, "description": "Trend-following momentum strategy"},
            {"name": "mean_reversion", "enabled": True, "description": "Mean reversion on volatile pairs"},
            {"name": "arbitrage", "enabled": False, "description": "Cross-DEX arbitrage scanner"},
        ],
        "risk_metrics": {
            "max_single_trade_pct": settings.max_single_trade_pct,
            "max_daily_loss_pct": settings.max_daily_loss_pct,
            "current_daily_loss_pct": 0.0,
            "open_positions": 0,
        },
        "risk_alerts": [],
    }


# ---------------------------------------------------------------------------
# Background heartbeat loop
# ---------------------------------------------------------------------------

async def _heartbeat_loop(
    agent_state: dict[str, Any],
    graph: Any,
    db: aiosqlite.Connection,
) -> None:
    """Periodically execute the agent graph and broadcast status."""
    while True:
        await asyncio.sleep(settings.heartbeat_interval)
        if not agent_state.get("is_running"):
            continue

        logger.info("heartbeat_trigger")
        agent_state["current_node"] = "heartbeat"
        start = time.monotonic()

        try:
            if graph is not None:
                await graph.ainvoke({"trigger": "heartbeat", "state": agent_state})
            elapsed = time.monotonic() - start
            agent_state["last_heartbeat"] = datetime.now(timezone.utc).isoformat()
            agent_state["current_node"] = "idle"
            await ws_manager.broadcast(
                "agent_status_update",
                {
                    "is_running": True,
                    "current_node": "idle",
                    "last_heartbeat": agent_state["last_heartbeat"],
                    "elapsed_seconds": round(elapsed, 3),
                },
            )

            # Broadcast A2A payments if any
            from backend.agent.a2a.payment import payment_service  # noqa: PLC0415
            ledger = await payment_service.get_ledger()
            if ledger:
                await ws_manager.broadcast("a2a_payment", {"payments": ledger[-5:]})
        except Exception as exc:
            agent_state["current_node"] = "error"
            logger.error("heartbeat_failed", error=str(exc))
            await ws_manager.broadcast(
                "risk_alert",
                {"alert_type": "heartbeat_error", "message": str(exc)},
            )


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):  # type: ignore[no-untyped-def]
    """Startup / shutdown lifecycle."""
    # ---- Startup ----
    logger.info("app_starting", host=settings.api_host, port=settings.api_port)

    db = await _init_db()
    graph = _load_agent_graph()
    agent_state = _initial_agent_state()

    # Attach singletons to app.state
    app.state.db = db
    app.state.agent_graph = graph
    app.state.agent_state = agent_state
    app.state.ws_manager = ws_manager

    heartbeat_task = asyncio.create_task(
        _heartbeat_loop(agent_state, graph, db)
    )
    logger.info("heartbeat_task_started", interval=settings.heartbeat_interval)

    yield

    # ---- Shutdown ----
    logger.info("app_shutting_down")
    heartbeat_task.cancel()
    try:
        await heartbeat_task
    except asyncio.CancelledError:
        pass

    await db.close()
    logger.info("db_closed")


# ---------------------------------------------------------------------------
# Application factory
# ---------------------------------------------------------------------------

def create_app() -> FastAPI:
    app = FastAPI(
        title="Mantle AI Trading Agent",
        description="Autonomous trading agent on Mantle L2 with LangGraph orchestration",
        version="0.1.0",
        lifespan=lifespan,
    )

    # CORS — wide open for development; tighten in production
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000", "http://localhost:5173"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["*"],
    )

    app.include_router(api_router)
    app.include_router(social_router)
    app.include_router(ws_router)

    return app


app = create_app()


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    uvicorn.run(
        "backend.main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=True,
        log_level=settings.log_level.lower(),
    )
