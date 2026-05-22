"""ERC-8004 on-chain resume recorder.

Records trade outcomes on-chain via ``setMetadata`` so the agent's
track-record is publicly verifiable.

Key format: ``trade_{tx_hash}``
Value:       ABI-encoded ``(tokenPair, roi, timestamp)``
"""
from __future__ import annotations

import time
from typing import Any, Optional

import structlog
from eth_abi import decode, encode
from web3 import Web3

from backend.blockchain.client import MantleClient
from backend.blockchain.contracts import get_contract, load_abi
from backend.config import settings

logger = structlog.get_logger(__name__)


class ERC8004Recorder:
    """Write and read trade records on an ERC-8004 contract.

    Usage::

        recorder = ERC8004Recorder(client)
        tx_hash = recorder.record_trade("0xabc...", "WETH/USDC", 0.035)
        record  = recorder.get_trade_record("0xabc...")
    """

    def __init__(self, client: MantleClient) -> None:
        self._client = client
        self._w3 = client.get_web3()
        self._contract = get_contract(
            self._w3,
            settings.erc8004_contract_address,
            "erc8004",
        )
        self._agent_id: bytes = bytes.fromhex(
            settings.agent_id.replace("0x", ""),
        )
        logger.info(
            "erc8004_init",
            contract=settings.erc8004_contract_address,
            agent_id=settings.agent_id,
        )

    # -- Encode / decode helpers --------------------------------------------

    @staticmethod
    def _encode_value(token_pair: str, roi: float, timestamp: int) -> bytes:
        """ABI-encode ``(tokenPair, roi, timestamp)`` into bytes.

        roi is stored as a signed int256 scaled by 1e4 (basis-point precision).
        """
        roi_bps = int(roi * 10_000)
        return encode(
            ["string", "int256", "uint256"],
            [token_pair, roi_bps, timestamp],
        )

    @staticmethod
    def _decode_value(data: bytes) -> dict[str, Any]:
        """Decode the ABI-encoded trade record."""
        token_pair, roi_bps, timestamp = decode(
            ["string", "int256", "uint256"],
            data,
        )
        return {
            "token_pair": token_pair,
            "roi": roi_bps / 10_000.0,
            "timestamp": timestamp,
        }

    # -- Public API ---------------------------------------------------------

    def record_trade(
        self,
        tx_hash: str,
        token_pair: str,
        roi: float,
    ) -> str:
        """Record a completed trade on-chain.

        Parameters
        ----------
        tx_hash:
            Hash of the swap transaction being recorded.
        token_pair:
            Human-readable pair, e.g. ``"WETH/USDC"``.
        roi:
            Return on investment as a decimal, e.g. ``0.035`` for 3.5 %.

        Returns
        -------
        str
            Hash of the ERC-8004 ``setMetadata`` transaction.
        """
        key = f"trade_{tx_hash}"
        timestamp = int(time.time())
        value = self._encode_value(token_pair, roi, timestamp)

        account = self._client.get_account()
        try:
            tx = self._contract.functions.setMetadata(
                self._agent_id,
                key,
                value,
            ).build_transaction({
                "from": account.address,
                "chainId": settings.mantle_chain_id,
                "nonce": self._w3.eth.get_transaction_count(account.address),
            })

            record_tx_hash = self._client.send_transaction(tx)
            logger.info(
                "erc8004_trade_recorded",
                trade_tx=tx_hash,
                record_tx=record_tx_hash,
                token_pair=token_pair,
                roi=roi,
            )
            return record_tx_hash
        except Exception as exc:
            logger.error(
                "erc8004_record_failed",
                trade_tx=tx_hash,
                error=str(exc),
            )
            raise

    def get_trade_record(self, tx_hash: str) -> dict[str, Any] | None:
        """Fetch a previously-recorded trade from the chain.

        Parameters
        ----------
        tx_hash:
            The swap tx hash used as the attribute key.

        Returns
        -------
        dict or None
            ``{"token_pair": str, "roi": float, "timestamp": int}``
            or ``None`` if no record exists.
        """
        key = f"trade_{tx_hash}"
        try:
            raw: bytes = self._contract.functions.getMetadata(
                self._agent_id,
                key,
            ).call()

            if not raw or len(raw) == 0:
                logger.debug("erc8004_no_record", trade_tx=tx_hash)
                return None

            record = self._decode_value(raw)
            logger.debug("erc8004_record_fetched", trade_tx=tx_hash, **record)
            return record
        except Exception as exc:
            logger.error(
                "erc8004_fetch_failed",
                trade_tx=tx_hash,
                error=str(exc),
            )
            return None
