"""ERC-8004 recording node — persists successful trades on-chain + SQLite."""
from __future__ import annotations

import asyncio
import json
from typing import Any

import aiosqlite
import structlog

from backend.agent.state import AgentState
from backend.agent.tools.erc8004_tools import record_trade_onchain
from backend.config import settings

log = structlog.get_logger()


def recorder_node(state: AgentState) -> dict[str, Any]:
    """LangGraph node: record successful trades on-chain via ERC-8004
    AND persist to the SQLite onchain_records table for API queries.

    Recording failures are non-critical — they do not fail the agent run.

    Returns: recorded, record_tx_hash, logs.
    """
    logs: list[str] = list(state.get("logs", []))
    tx_status = state.get("tx_status", "")
    tx_hash = state.get("tx_hash", "")

    if tx_status != "success" or not tx_hash:
        logs.append("[recorder] No successful trade — skipping")
        return {"recorded": False, "record_tx_hash": "", "logs": logs}

    token_in = state.get("token_in", "")
    token_out = state.get("token_out", "")
    token_pair = f"{token_in[:10]}…/{token_out[:10]}…"
    actual_roi = state.get("actual_roi", 0.0)
    agent_id = settings.agent_id

    logs.append(f"[recorder] Recording trade {tx_hash[:16]}… pair={token_pair} roi={actual_roi:.4f}")
    log.info("recorder.start", tx_hash=tx_hash[:16], pair=token_pair, roi=actual_roi)

    # ── 1. Record on-chain via ERC-8004 ─────────────────────────────────
    record_tx = ""
    try:
        result = record_trade_onchain.invoke({
            "tx_hash": tx_hash,
            "token_pair": token_pair,
            "roi": actual_roi,
        })
        if result.get("status") == "success":
            record_tx = result.get("record_tx_hash", result.get("tx_hash", ""))
            logs.append(f"[recorder] On-chain record: {record_tx[:16]}…")
            log.info("recorder.onchain_ok", record_tx=record_tx[:16])
        else:
            err = result.get("error", "Unknown")
            logs.append(f"[recorder] On-chain record failed (non-critical): {err}")
            log.warning("recorder.onchain_failed", error=err)
    except Exception as exc:
        logs.append(f"[recorder] On-chain exception (non-critical): {exc}")
        log.warning("recorder.onchain_exception", error=str(exc))

    # ── 2. Persist to SQLite onchain_records table ─────────────────────
    try:
        async def _insert():
            db = await aiosqlite.connect(settings.database_path)
            await db.execute(
                """INSERT INTO onchain_records (tx_hash, agent_id, record_type, data, block_number, timestamp)
                   VALUES (?, ?, 'trade', ?, 0, datetime('now'))""",
                (
                    tx_hash,
                    agent_id,
                    json.dumps({"token_pair": token_pair, "roi": actual_roi}),
                ),
            )
            await db.commit()
            await db.close()

        asyncio.run(_insert())
        logs.append("[recorder] SQLite onchain_records INSERT ✓")
        log.info("recorder.sqlite_ok", tx_hash=tx_hash[:16])
    except Exception as exc:
        logs.append(f"[recorder] SQLite insert failed (non-critical): {exc}")
        log.warning("recorder.sqlite_failed", error=str(exc))

    logs.append("[recorder] Done")
    return {
        "recorded": True,
        "record_tx_hash": record_tx or tx_hash,
        "logs": logs,
    }
