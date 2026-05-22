"""SQLite persistence layer using aiosqlite."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import aiosqlite
import structlog

from backend.config import settings
from backend.models.trade import (
    AgentStatus,
    AlertLevel,
    RiskAlert,
    Signal,
    TradeRecord,
    TxStatus,
)

log = structlog.get_logger()

# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS trades (
    id              TEXT PRIMARY KEY,
    timestamp       TEXT NOT NULL,
    strategy_name   TEXT NOT NULL DEFAULT '',
    signal          TEXT NOT NULL DEFAULT 'HOLD',
    token_in        TEXT NOT NULL DEFAULT '',
    token_out       TEXT NOT NULL DEFAULT '',
    amount_in       REAL NOT NULL DEFAULT 0,
    amount_out      REAL NOT NULL DEFAULT 0,
    dex             TEXT NOT NULL DEFAULT '',
    tx_hash         TEXT NOT NULL DEFAULT '',
    tx_status       TEXT NOT NULL DEFAULT 'PENDING',
    gas_used        INTEGER NOT NULL DEFAULT 0,
    roi             REAL NOT NULL DEFAULT 0,
    recorded_on_chain INTEGER NOT NULL DEFAULT 0,
    record_tx_hash  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS agent_status (
    id              INTEGER PRIMARY KEY CHECK (id = 1),
    is_running      INTEGER NOT NULL DEFAULT 0,
    current_node    TEXT NOT NULL DEFAULT '',
    last_heartbeat  TEXT NOT NULL,
    total_trades    INTEGER NOT NULL DEFAULT 0,
    daily_pnl       REAL NOT NULL DEFAULT 0,
    portfolio_value REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS risk_alerts (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    level           TEXT NOT NULL DEFAULT 'INFO',
    message         TEXT NOT NULL DEFAULT '',
    timestamp       TEXT NOT NULL,
    metric          TEXT NOT NULL DEFAULT '',
    value           REAL NOT NULL DEFAULT 0,
    threshold       REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS price_history (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    token           TEXT NOT NULL,
    price           REAL NOT NULL,
    timestamp       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trades_timestamp ON trades (timestamp);
CREATE INDEX IF NOT EXISTS idx_trades_tx_hash ON trades (tx_hash);
CREATE INDEX IF NOT EXISTS idx_risk_alerts_timestamp ON risk_alerts (timestamp);
CREATE INDEX IF NOT EXISTS idx_price_history_token ON price_history (token, timestamp);
"""


class Database:
    """Async SQLite database for trade records, agent status, and alerts."""

    def __init__(self, db_path: str | None = None) -> None:
        self._db_path = db_path or settings.database_path
        self._db: aiosqlite.Connection | None = None

    # -- lifecycle -----------------------------------------------------------

    async def connect(self) -> None:
        """Open the database and create tables if they don't exist."""
        Path(self._db_path).parent.mkdir(parents=True, exist_ok=True)
        self._db = await aiosqlite.connect(self._db_path)
        self._db.row_factory = aiosqlite.Row
        await self._db.executescript(_SCHEMA_SQL)
        await self._db.commit()
        log.info("db_connected", path=self._db_path)

    async def close(self) -> None:
        """Close the database connection."""
        if self._db:
            await self._db.close()
            self._db = None

    async def __aenter__(self) -> "Database":
        await self.connect()
        return self

    async def __aexit__(self, *exc: Any) -> None:
        await self.close()

    @property
    def db(self) -> aiosqlite.Connection:
        if self._db is None:
            raise RuntimeError("Database not connected. Call connect() first.")
        return self._db

    # -- trades CRUD ---------------------------------------------------------

    async def insert_trade(self, trade: TradeRecord) -> None:
        """Insert a new trade record."""
        await self.db.execute(
            """
            INSERT INTO trades (
                id, timestamp, strategy_name, signal, token_in, token_out,
                amount_in, amount_out, dex, tx_hash, tx_status, gas_used,
                roi, recorded_on_chain, record_tx_hash
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                trade.id,
                trade.timestamp.isoformat(),
                trade.strategy_name,
                trade.signal.value,
                trade.token_in,
                trade.token_out,
                trade.amount_in,
                trade.amount_out,
                trade.dex,
                trade.tx_hash,
                trade.tx_status.value,
                trade.gas_used,
                trade.roi,
                int(trade.recorded_on_chain),
                trade.record_tx_hash,
            ),
        )
        await self.db.commit()
        log.info("trade_inserted", trade_id=trade.id, signal=trade.signal.value)

    async def get_trades(
        self, limit: int = 50, offset: int = 0
    ) -> list[TradeRecord]:
        """Return trades ordered by timestamp descending."""
        cursor = await self.db.execute(
            """
            SELECT * FROM trades
            ORDER BY timestamp DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        )
        rows = await cursor.fetchall()
        return [self._row_to_trade(r) for r in rows]

    async def get_trade_by_hash(self, tx_hash: str) -> TradeRecord | None:
        """Look up a trade by its on-chain transaction hash."""
        cursor = await self.db.execute(
            "SELECT * FROM trades WHERE tx_hash = ?", (tx_hash,)
        )
        row = await cursor.fetchone()
        return self._row_to_trade(row) if row else None

    # -- agent status --------------------------------------------------------

    async def update_status(self, status: AgentStatus) -> None:
        """Upsert the singleton agent status row."""
        await self.db.execute(
            """
            INSERT INTO agent_status (
                id, is_running, current_node, last_heartbeat,
                total_trades, daily_pnl, portfolio_value
            ) VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                is_running     = excluded.is_running,
                current_node   = excluded.current_node,
                last_heartbeat = excluded.last_heartbeat,
                total_trades   = excluded.total_trades,
                daily_pnl      = excluded.daily_pnl,
                portfolio_value = excluded.portfolio_value
            """,
            (
                int(status.is_running),
                status.current_node,
                status.last_heartbeat.isoformat(),
                status.total_trades,
                status.daily_pnl,
                status.portfolio_value,
            ),
        )
        await self.db.commit()
        log.info("status_updated", is_running=status.is_running)

    async def get_status(self) -> AgentStatus | None:
        """Return the current agent status or ``None`` if never written."""
        cursor = await self.db.execute(
            "SELECT * FROM agent_status WHERE id = 1"
        )
        row = await cursor.fetchone()
        if not row:
            return None
        return AgentStatus(
            is_running=bool(row["is_running"]),
            current_node=row["current_node"],
            last_heartbeat=datetime.fromisoformat(row["last_heartbeat"]),
            total_trades=row["total_trades"],
            daily_pnl=row["daily_pnl"],
            portfolio_value=row["portfolio_value"],
        )

    # -- risk alerts ---------------------------------------------------------

    async def insert_alert(self, alert: RiskAlert) -> None:
        """Insert a risk alert."""
        await self.db.execute(
            """
            INSERT INTO risk_alerts (level, message, timestamp, metric, value, threshold)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                alert.level.value,
                alert.message,
                alert.timestamp.isoformat(),
                alert.metric,
                alert.value,
                alert.threshold,
            ),
        )
        await self.db.commit()
        log.info("alert_inserted", level=alert.level.value, metric=alert.metric)

    async def get_alerts(self, limit: int = 50) -> list[RiskAlert]:
        """Return recent alerts ordered by timestamp descending."""
        cursor = await self.db.execute(
            "SELECT * FROM risk_alerts ORDER BY timestamp DESC LIMIT ?",
            (limit,),
        )
        rows = await cursor.fetchall()
        return [
            RiskAlert(
                level=AlertLevel(r["level"]),
                message=r["message"],
                timestamp=datetime.fromisoformat(r["timestamp"]),
                metric=r["metric"],
                value=r["value"],
                threshold=r["threshold"],
            )
            for r in rows
        ]

    # -- daily PnL -----------------------------------------------------------

    async def get_daily_pnl(self, days: int = 7) -> list[dict[str, Any]]:
        """Return aggregated daily PnL for the last *days* days."""
        cursor = await self.db.execute(
            """
            SELECT DATE(timestamp) AS day,
                   SUM(roi) AS total_roi,
                   COUNT(*) AS trade_count
            FROM trades
            WHERE timestamp >= DATE('now', ?)
            GROUP BY DATE(timestamp)
            ORDER BY day DESC
            """,
            (f"-{days} days",),
        )
        rows = await cursor.fetchall()
        return [
            {"day": r["day"], "total_roi": r["total_roi"], "trade_count": r["trade_count"]}
            for r in rows
        ]

    async def get_total_pnl(self) -> float:
        """Return the cumulative PnL across all trades."""
        cursor = await self.db.execute("SELECT COALESCE(SUM(roi), 0) AS total FROM trades")
        row = await cursor.fetchone()
        return float(row["total"]) if row else 0.0

    # -- helpers -------------------------------------------------------------

    @staticmethod
    def _row_to_trade(row: aiosqlite.Row) -> TradeRecord:
        """Convert a database row to a TradeRecord."""
        return TradeRecord(
            id=row["id"],
            timestamp=datetime.fromisoformat(row["timestamp"]),
            strategy_name=row["strategy_name"],
            signal=Signal(row["signal"]),
            token_in=row["token_in"],
            token_out=row["token_out"],
            amount_in=row["amount_in"],
            amount_out=row["amount_out"],
            dex=row["dex"],
            tx_hash=row["tx_hash"],
            tx_status=TxStatus(row["tx_status"]),
            gas_used=row["gas_used"],
            roi=row["roi"],
            recorded_on_chain=bool(row["recorded_on_chain"]),
            record_tx_hash=row["record_tx_hash"],
        )
