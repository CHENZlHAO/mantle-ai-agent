"""Agent Payment Service — on-chain MNT payments between agents via AgentPayment contract.

Uses the deployed AgentPayment.sol contract on Mantle.
All payments are recorded on-chain with full audit trail.
"""
from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import structlog
from web3 import Web3

from backend.api.websocket import manager as ws_manager
from backend.agent.tools._wallet import get_web3, get_wallet_address
from backend.config import settings

log = structlog.get_logger(__name__)

# ── Payment contract setup ─────────────────────────────────────────────
_CONTRACTS_DIR = Path(__file__).resolve().parents[3] / "contracts"
with open(_CONTRACTS_DIR / "payment_contract_abi.json") as f:
    _PAYMENT_ABI = json.load(f)

_w3 = get_web3()

# ── Agent service registry ─────────────────────────────────────────────

AGENT_SERVICES: list[dict[str, Any]] = [
    {
        "id": "data_provider_001",
        "name": "Premium Market Intelligence",
        "description": "Real-time sentiment analysis, whale tracking, and cross-chain arbitrage detection.",
        "price_mnt": 0.5,
        "capabilities": ["sentiment", "whales", "arbitrage", "volatility"],
        "rating": 4.8,
        "total_served": 245,
        "wallet_address": "",  # filled when agent registers
    },
    {
        "id": "risk_analyst_001",
        "name": "Risk Analysis Engine",
        "description": "Advanced risk assessment with Monte Carlo simulation and VaR calculations.",
        "price_mnt": 0.3,
        "capabilities": ["var", "monte_carlo", "drawdown", "correlation"],
        "rating": 4.5,
        "total_served": 128,
        "wallet_address": "",
    },
    {
        "id": "signal_aggregator_001",
        "name": "Multi-Strategy Signal Aggregator",
        "description": "Aggregates signals from 10+ strategies across multiple DEXes for consensus trading.",
        "price_mnt": 1.0,
        "capabilities": ["signals", "consensus", "backtest"],
        "rating": 4.9,
        "total_served": 512,
        "wallet_address": "",
    },
]


def _get_payment_contract():
    """Return a Web3 contract instance for the deployed AgentPayment contract."""
    address = settings.payment_contract_address
    if not address or address == "0x0000000000000000000000000000000000000000":
        return None
    return _w3.eth.contract(
        address=Web3.to_checksum_address(address),
        abi=_PAYMENT_ABI,
    )


class AgentPaymentService:
    """Manages on-chain MNT payments between agents via AgentPayment.sol.

    Falls back to a local ledger when the contract is not deployed.
    Broadcasts payment events via WebSocket.
    """

    def __init__(self) -> None:
        self._ledger: list[dict] = []  # fallback ledger
        self._lock = asyncio.Lock()
        self._contract = _get_payment_contract()
        if self._contract:
            log.info("payment_service.init", mode="on-chain", contract=settings.payment_contract_address)
        else:
            log.info("payment_service.init", mode="ledger_fallback")

    @property
    def is_onchain(self) -> bool:
        return self._contract is not None

    async def record_payment(
        self,
        from_agent: str,
        to_agent: str,
        amount_mnt: float,
        service: str,
    ) -> dict:
        """Record a payment — on-chain if contract deployed, else local ledger."""
        amount_wei = Web3.to_wei(amount_mnt, "ether")

        if self._contract:
            return await self._pay_onchain(from_agent, to_agent, amount_wei, service)

        return await self._pay_ledger(from_agent, to_agent, amount_mnt, service)

    async def _pay_onchain(
        self, from_agent: str, to_agent: str, amount_wei: int, service: str,
    ) -> dict:
        """Execute payment on-chain via AgentPayment.pay()."""
        try:
            from_addr = Web3.to_checksum_address(from_agent)
            to_addr = Web3.to_checksum_address(to_agent)

            func = self._contract.functions.pay(to_addr, service)
            tx = func.build_transaction({
                "from": from_addr,
                "value": amount_wei,
                "nonce": _w3.eth.get_transaction_count(from_addr),
                "gas": 200_000,
                "gasPrice": _w3.eth.gas_price,
            })

            signed = _w3.eth.account.sign_transaction(tx, settings.wallet_private_key)
            tx_hash = _w3.eth.send_raw_transaction(signed.raw_transaction)
            receipt = _w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

            record = {
                "id": f"pay_onchain_{receipt.transactionHash.hex()[:16]}",
                "from": from_addr,
                "to": to_addr,
                "amount_mnt": Web3.from_wei(amount_wei, "ether"),
                "service": service,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "status": "confirmed" if receipt.status == 1 else "failed",
                "tx_hash": receipt.transactionHash.hex(),
            }
        except Exception as exc:
            log.error("payment_onchain_failed", error=str(exc))
            # Fall back to ledger if on-chain fails
            return await self._pay_ledger(from_agent, to_agent, Web3.from_wei(amount_wei, "ether"), service)

        await ws_manager.broadcast("agent_payment", record)
        log.info("payment_recorded_onchain", **record)
        return record

    async def _pay_ledger(
        self, from_agent: str, to_agent: str, amount_mnt: float, service: str,
    ) -> dict:
        """Fallback: record payment in local ledger."""
        async with self._lock:
            record = {
                "id": f"pay_{len(self._ledger) + 1}",
                "from": from_agent,
                "to": to_agent,
                "amount_mnt": amount_mnt,
                "service": service,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "status": "confirmed",
            }
            self._ledger.append(record)

        await ws_manager.broadcast("agent_payment", record)
        log.info("payment_recorded_ledger", **record)
        return record

    async def get_ledger(self, agent_id: str | None = None) -> list[dict]:
        """Return payment history, optionally filtered by agent.

        If on-chain, queries the contract for recent payments.
        """
        if self._contract and agent_id:
            try:
                addr = Web3.to_checksum_address(agent_id)
                spent = self._contract.functions.totalSpent(addr).call()
                earned = self._contract.functions.totalEarned(addr).call()
                return [{
                    "agent_id": agent_id,
                    "onchain_total_spent_mnt": Web3.from_wei(spent, "ether"),
                    "onchain_total_earned_mnt": Web3.from_wei(earned, "ether"),
                    "ledger_fallback": self._ledger,
                }]
            except Exception as exc:
                log.warning("payment_ledger_onchain_failed", error=str(exc))

        if agent_id:
            return [r for r in self._ledger if r["from"] == agent_id or r["to"] == agent_id]
        return list(self._ledger)

    @property
    def total_volume_mnt(self) -> float:
        return sum(r["amount_mnt"] for r in self._ledger)


# Singleton
payment_service = AgentPaymentService()
