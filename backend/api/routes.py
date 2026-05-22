"""REST API routes for the Mantle AI Trading Agent."""
from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import aiosqlite
import structlog
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from backend.config import settings
from backend.api.auth import verify_api_key

logger = structlog.get_logger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Dependency helpers
# ---------------------------------------------------------------------------

def _get_db(request: Request) -> aiosqlite.Connection:
    """Retrieve the shared aiosqlite connection from app.state."""
    db: aiosqlite.Connection | None = getattr(request.app.state, "db", None)
    if db is None:
        raise HTTPException(status_code=503, detail="Database not initialised")
    return db


def _get_agent_state(request: Request) -> dict[str, Any]:
    """Retrieve the shared agent state dict from app.state."""
    state: dict[str, Any] | None = getattr(request.app.state, "agent_state", None)
    if state is None:
        raise HTTPException(status_code=503, detail="Agent state not initialised")
    return state


def _get_ws_manager(request: Request):  # type: ignore[no-untyped-def]
    """Retrieve the WebSocket ConnectionManager singleton."""
    mgr = getattr(request.app.state, "ws_manager", None)
    if mgr is None:
        raise HTTPException(status_code=503, detail="WebSocket manager not available")
    return mgr


# ---------------------------------------------------------------------------
# Health / Status
# ---------------------------------------------------------------------------

@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@router.get("/api/status")
async def agent_status(
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, Any]:
    return {
        "is_running": agent_state.get("is_running", False),
        "current_node": agent_state.get("current_node"),
        "last_heartbeat": agent_state.get("last_heartbeat"),
        "total_trades": agent_state.get("total_trades", 0),
        "daily_pnl": agent_state.get("daily_pnl", 0.0),
        "portfolio_value": agent_state.get("portfolio_value", 0.0),
    }


# ---------------------------------------------------------------------------
# Trades
# ---------------------------------------------------------------------------

@router.get("/api/trades")
async def list_trades(
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM trades ORDER BY created_at DESC LIMIT ? OFFSET ?",
            (limit, offset),
        )
        rows = await cursor.fetchall()
        count_cursor = await db.execute("SELECT COUNT(*) FROM trades")
        total = (await count_cursor.fetchone())[0]
        return {
            "trades": [dict(r) for r in rows],
            "total": total,
            "limit": limit,
            "offset": offset,
        }
    except Exception as exc:
        logger.error("list_trades_failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Failed to fetch trades")


@router.get("/api/trades/{tx_hash}")
async def get_trade(
    tx_hash: str,
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM trades WHERE tx_hash = ?", (tx_hash,)
        )
        row = await cursor.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Trade not found")
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("get_trade_failed", tx_hash=tx_hash, error=str(exc))
        raise HTTPException(status_code=500, detail="Failed to fetch trade")


# ---------------------------------------------------------------------------
# Prices
# ---------------------------------------------------------------------------

@router.get("/api/prices")
async def current_prices(
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, Any]:
    return {"prices": agent_state.get("prices", {})}


@router.get("/api/prices/history/{token_address}")
async def price_history(
    token_address: str,
    limit: int = Query(100, ge=1, le=1000),
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """
            SELECT token_address, price_usd, timestamp
            FROM price_history
            WHERE token_address = ?
            ORDER BY timestamp DESC
            LIMIT ?
            """,
            (token_address, limit),
        )
        rows = await cursor.fetchall()
        return {"token_address": token_address, "history": [dict(r) for r in rows]}
    except Exception as exc:
        logger.error("price_history_failed", token=token_address, error=str(exc))
        raise HTTPException(status_code=500, detail="Failed to fetch price history")


# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

@router.get("/api/strategies")
async def list_strategies(
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, Any]:
    """Return registered strategies and their enabled/disabled status."""
    strategies: list[dict[str, Any]] = agent_state.get("strategies", [])
    return {"strategies": strategies}


# ---------------------------------------------------------------------------
# Risk
# ---------------------------------------------------------------------------

@router.get("/api/risk")
async def risk_metrics(
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, Any]:
    return {
        "metrics": agent_state.get("risk_metrics", {}),
        "alerts": agent_state.get("risk_alerts", []),
    }


@router.get("/api/alerts")
async def list_alerts(
    limit: int = Query(20, ge=1, le=200),
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM alerts ORDER BY created_at DESC LIMIT ?", (limit,)
        )
        rows = await cursor.fetchall()
        return {"alerts": [dict(r) for r in rows]}
    except Exception as exc:
        logger.error("list_alerts_failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Failed to fetch alerts")


# ---------------------------------------------------------------------------
# Agent control
# ---------------------------------------------------------------------------

@router.post("/api/agent/start")
async def start_agent(
    request: Request,
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, str]:
    if agent_state.get("is_running"):
        return {"status": "already_running"}

    agent_state["is_running"] = True
    agent_state["current_node"] = "starting"

    ws_manager = getattr(request.app.state, "ws_manager", None)
    if ws_manager:
        await ws_manager.broadcast(
            "agent_status_update",
            {"is_running": True, "current_node": "starting"},
        )

    logger.info("agent_started")
    return {"status": "started"}


@router.post("/api/agent/stop")
async def stop_agent(
    request: Request,
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, str]:
    agent_state["is_running"] = False
    agent_state["current_node"] = "stopped"

    ws_manager = getattr(request.app.state, "ws_manager", None)
    if ws_manager:
        await ws_manager.broadcast(
            "agent_status_update",
            {"is_running": False, "current_node": "stopped"},
        )

    logger.info("agent_stopped")
    return {"status": "stopped"}


@router.post("/api/agent/trigger")
async def trigger_cycle(
    request: Request,
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, Any]:
    """Manually trigger a single agent graph execution cycle."""
    graph = getattr(request.app.state, "agent_graph", None)
    if graph is None:
        raise HTTPException(status_code=503, detail="Agent graph not available")

    agent_state["current_node"] = "manual_trigger"
    start = time.monotonic()

    try:
        result = await graph.ainvoke({"trigger": "manual", "state": agent_state})
        elapsed = time.monotonic() - start
        agent_state["last_heartbeat"] = datetime.now(timezone.utc).isoformat()
        agent_state["current_node"] = "idle"

        ws_manager = getattr(request.app.state, "ws_manager", None)
        if ws_manager:
            await ws_manager.broadcast(
                "agent_status_update",
                {"is_running": agent_state.get("is_running"), "current_node": "idle"},
            )

        return {
            "status": "cycle_complete",
            "elapsed_seconds": round(elapsed, 3),
            "result": result,
        }
    except Exception as exc:
        agent_state["current_node"] = "error"
        logger.error("manual_trigger_failed", error=str(exc))
        raise HTTPException(status_code=500, detail=f"Agent cycle failed: {exc}")


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

@router.get("/api/config")
async def get_config() -> dict[str, Any]:
    """Return non-sensitive configuration values."""
    return {
        "mantle_rpc_url": settings.mantle_rpc_url,
        "mantle_chain_id": settings.mantle_chain_id,
        "merchant_moe_router": settings.merchant_moe_router,
        "agni_finance_router": settings.agni_finance_router,
        "izumi_router": settings.izumi_router,
        "erc8004_contract_address": settings.erc8004_contract_address,
        "agent_id": settings.agent_id,
        "payment_contract_address": settings.payment_contract_address,
        "max_single_trade_pct": settings.max_single_trade_pct,
        "max_daily_loss_pct": settings.max_daily_loss_pct,
        "min_trade_interval_sec": settings.min_trade_interval_sec,
        "max_gas_gwei": settings.max_gas_gwei,
        "min_balance_mnt": settings.min_balance_mnt,
        "slippage_tolerance_pct": settings.slippage_tolerance_pct,
        "heartbeat_interval": settings.heartbeat_interval,
        "log_level": settings.log_level,
    }




class ConfigUpdateRequest(BaseModel):
    erc8004_contract_address: str = ""
    agent_id: str = ""
    payment_contract_address: str = ""
    merchant_moe_router: str = ""
    agni_finance_router: str = ""
    izumi_router: str = ""


@router.post("/api/config", dependencies=[Depends(verify_api_key)])
async def update_config(config: ConfigUpdateRequest) -> dict[str, Any]:
    """Update contract addresses and DEX router configs. Saves to .env."""
    import os

    env_path = os.path.join(os.path.dirname(__file__), "..", "..", ".env")

    try:
        existing_lines: dict[str, str] = {}
        if os.path.exists(env_path):
            with open(env_path, "r") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        key, val = line.split("=", 1)
                        existing_lines[key.strip()] = val.strip()

        # Update fields if provided (non-empty)
        field_map = {
            "ERC8004_CONTRACT_ADDRESS": config.erc8004_contract_address,
            "AGENT_ID": config.agent_id,
            "PAYMENT_CONTRACT_ADDRESS": config.payment_contract_address,
            "MERCHANT_MOE_ROUTER": config.merchant_moe_router,
            "AGNI_FINANCE_ROUTER": config.agni_finance_router,
            "IZUMI_ROUTER": config.izumi_router,
        }
        updated = []
        for key, val in field_map.items():
            if val:
                existing_lines[key] = val
                updated.append(key)

        with open(env_path, "w") as f:
            for key, val in existing_lines.items():
                f.write(f"{key}={val}\n")

        logger.info("config_updated", fields=updated)
        return {"status": "saved", "updated": updated}
    except Exception as exc:
        logger.error("config_update_failed", error=str(exc))
        raise HTTPException(status_code=500, detail=f"Failed to save config: {exc}")


# ---------------------------------------------------------------------------
# On-chain resume (ERC-8004)
# ---------------------------------------------------------------------------

@router.get("/api/onchain-resume")
async def onchain_resume(
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    """Return ERC-8004 on-chain records for agent reputation."""
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """
            SELECT tx_hash, agent_id, record_type, data, block_number, timestamp
            FROM onchain_records
            ORDER BY timestamp DESC
            LIMIT 100
            """
        )
        rows = await cursor.fetchall()
        return {"records": [dict(r) for r in rows]}
    except Exception as exc:
        logger.error("onchain_resume_failed", error=str(exc))
        raise HTTPException(
            status_code=500, detail="Failed to fetch on-chain records"
        )


# ---------------------------------------------------------------------------
# Wallet Config
# ---------------------------------------------------------------------------


class WalletConfigRequest(BaseModel):
    private_key: str = ""
    rpc_url: str = ""
    chain_id: int = 5003
    wallet_id: str = "manual"
    address: str = ""

@router.post("/api/wallet/config")
async def save_wallet_config(
    config: WalletConfigRequest,
    agent_state: dict[str, Any] = Depends(_get_agent_state),
) -> dict[str, str]:
    """Save wallet configuration and update .env file."""
    import os

    env_path = os.path.join(os.path.dirname(__file__), "..", "..", ".env")

    try:
        # Read existing .env
        existing_lines: dict[str, str] = {}
        if os.path.exists(env_path):
            with open(env_path, "r") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        key, val = line.split("=", 1)
                        existing_lines[key.strip()] = val.strip()

        # Update wallet config
        if config.address:
            existing_lines["WALLET_ADDRESS"] = config.address
        if config.private_key:
            existing_lines["WALLET_PRIVATE_KEY"] = config.private_key
        existing_lines["MANTLE_CHAIN_ID"] = str(config.chain_id)

        # Write back
        with open(env_path, "w") as f:
            for key, val in existing_lines.items():
                f.write(f"{key}={val}\n")

        logger.info("wallet_config_saved", wallet_id=config.wallet_id, chain_id=config.chain_id)
        return {"status": "saved", "wallet_id": config.wallet_id}
    except Exception as exc:
        logger.error("wallet_config_save_failed", error=str(exc))
        raise HTTPException(status_code=500, detail=f"Failed to save wallet config: {exc}")


# ---------------------------------------------------------------------------
# Agent Reputation (ERC-8004)
# ---------------------------------------------------------------------------

@router.get("/api/agent/reputation/{agent_id}")
async def agent_reputation(
    agent_id: str,
    db: aiosqlite.Connection = Depends(_get_db),
) -> dict[str, Any]:
    """Return on-chain reputation stats from ERC-8004 records."""
    try:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """
            SELECT
                COUNT(*) as trade_count,
                SUM(CASE WHEN CAST(json_extract(data, '$.roi') AS REAL) > 0 THEN 1 ELSE 0 END) as successful_trades,
                ROUND(AVG(CAST(json_extract(data, '$.roi') AS REAL)), 4) as avg_roi,
                MAX(block_number) as last_block
            FROM onchain_records
            WHERE agent_id = ? AND record_type = 'trade'
            """,
            (agent_id,),
        )
        row = await cursor.fetchone()
        if not row or row["trade_count"] == 0:
            return {
                "agent_id": agent_id,
                "trade_count": 0,
                "successful_trades": 0,
                "success_rate": 0.0,
                "avg_roi": 0.0,
                "reputation_score": 0,
            }

        trade_count = row["trade_count"]
        successful = row["successful_trades"] or 0
        avg_roi = row["avg_roi"] or 0.0

        # Simple reputation score: 0-100 based on success rate + trade volume
        success_rate = successful / trade_count if trade_count > 0 else 0
        reputation = int(success_rate * 60 + min(trade_count / 10, 1) * 40)

        return {
            "agent_id": agent_id,
            "trade_count": trade_count,
            "successful_trades": successful,
            "success_rate": round(success_rate, 4),
            "avg_roi": avg_roi,
            "reputation_score": reputation,
            "last_block": row["last_block"],
        }
    except Exception as exc:
        logger.error("agent_reputation_failed", agent_id=agent_id, error=str(exc))
        raise HTTPException(status_code=500, detail="Failed to fetch agent reputation")


# ---------------------------------------------------------------------------
# Agent-to-Agent Economy
# ---------------------------------------------------------------------------

@router.get("/api/a2a/services")
async def list_agent_services() -> dict[str, Any]:
    """Return the registry of available agent services."""
    from backend.agent.a2a.payment import AGENT_SERVICES  # noqa: PLC0415
    return {"services": AGENT_SERVICES, "total": len(AGENT_SERVICES)}


@router.get("/api/a2a/ledger")
async def get_payment_ledger(agent_id: str = "") -> dict[str, Any]:
    """Return A2A payment history, optionally filtered by agent."""
    from backend.agent.a2a.payment import payment_service  # noqa: PLC0415
    records = await payment_service.get_ledger(agent_id if agent_id else None)
    return {
        "payments": records,
        "total_volume_mnt": payment_service.total_volume_mnt,
        "count": len(records),
    }


class PaymentRequest(BaseModel):
    from_agent: str = "trading_agent_001"
    to_agent: str = "data_provider_001"
    amount_mnt: float = 0.5
    service: str = "sentiment"

@router.post("/api/a2a/pay")
async def record_agent_payment(payment: PaymentRequest) -> dict[str, Any]:
    """Record an agent-to-agent payment."""
    from backend.agent.a2a.payment import payment_service  # noqa: PLC0415
    record = await payment_service.record_payment(
        from_agent=payment.from_agent,
        to_agent=payment.to_agent,
        amount_mnt=payment.amount_mnt,
        service=payment.service,
    )
    return {"status": "recorded", "payment": record}
