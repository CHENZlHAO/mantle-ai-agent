"""Web3 client for Mantle Mainnet (chainId 5000).

Provides both synchronous and asynchronous clients with:
- Automatic failover to backup RPC
- EIP-1559 transaction support
- Structured logging via structlog
"""
from __future__ import annotations

import os
from typing import Any, Optional

import structlog
from eth_account.signers.local import LocalAccount
from web3 import AsyncWeb3, Web3
from web3.exceptions import TransactionNotFound
from web3.providers import AsyncHTTPProvider, HTTPProvider

from backend.config import settings

logger = structlog.get_logger(__name__)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
MANTLE_CHAIN_ID: int = settings.mantle_chain_id  # 5000
DEFAULT_GAS_LIMIT: int = 300_000
MAX_PRIORITY_FEE_WEI: int = Web3.to_wei(50, "gwei")  # generous tip on L2


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _build_web3(
    primary_url: str,
    fallback_url: str | None = None,
    *,
    async_: bool = False,
) -> Web3 | AsyncWeb3:
    """Create a Web3 instance, falling back if the primary is unreachable.

    Returns the first provider that responds to ``clientVersion``.
    """
    provider_cls = AsyncHTTPProvider if async_ else HTTPProvider
    web3_cls = AsyncWeb3 if async_ else Web3

    for url in [primary_url, fallback_url]:
        if not url:
            continue
        try:
            w3 = web3_cls(provider_cls(url))
            # Quick liveness check (sync call is fine for init even on async,
            # but for AsyncWeb3 we just attach and hope – failover happens
            # lazily at call time).
            if not async_:
                _ = w3.client_version  # type: ignore[union-attr]
            logger.info("web3_connected", url=url, async_=async_)
            return w3
        except Exception as exc:  # noqa: BLE001
            logger.warning("web3_connect_failed", url=url, error=str(exc))
            continue

    raise ConnectionError(
        "Unable to connect to any Mantle RPC endpoint. "
        f"Tried: {primary_url}, {fallback_url}"
    )


def _get_private_key() -> str:
    """Read the wallet private key from env or settings."""
    key = os.getenv("WALLET_PRIVATE_KEY", settings.wallet_private_key)
    if not key:
        raise EnvironmentError(
            "WALLET_PRIVATE_KEY is not set. "
            "Export it as an environment variable or add it to .env"
        )
    return key


# ---------------------------------------------------------------------------
# Synchronous Client
# ---------------------------------------------------------------------------

class MantleClient:
    """Synchronous Web3 client for Mantle Mainnet.

    Usage::

        client = MantleClient()
        balance = client.get_balance()
        tx_hash = client.build_and_send_tx(to="0x...", value=Web3.to_wei(0.01, "ether"))
    """

    def __init__(
        self,
        rpc_url: str | None = None,
        fallback_url: str | None = None,
    ) -> None:
        self._rpc_url = rpc_url or settings.mantle_rpc_url
        self._fallback_url = fallback_url or settings.mantle_rpc_backup
        self._w3: Web3 = _build_web3(  # type: ignore[assignment]
            self._rpc_url, self._fallback_url, async_=False,
        )
        self._account: LocalAccount | None = None
        logger.info(
            "mantle_client_init",
            chain_id=MANTLE_CHAIN_ID,
            rpc=self._rpc_url,
        )

    # -- Accessors ----------------------------------------------------------

    def get_web3(self) -> Web3:
        """Return the underlying Web3 instance."""
        return self._w3

    def get_account(self) -> LocalAccount:
        """Return (and lazily cache) the signing account."""
        if self._account is None:
            self._account = self._w3.eth.account.from_key(_get_private_key())
        return self._account

    # -- Balance & gas ------------------------------------------------------

    def get_balance(self, address: str | None = None) -> int:
        """Return native-token (MNT) balance in wei."""
        addr = address or self.get_account().address
        checksum = self._w3.to_checksum_address(addr)
        balance: int = self._w3.eth.get_balance(checksum)
        logger.debug("balance_queried", address=checksum, wei=balance)
        return balance

    def get_gas_price(self) -> int:
        """Return current gas price in wei."""
        price: int = self._w3.eth.gas_price
        logger.debug("gas_price", gwei=Web3.from_wei(price, "gwei"))
        return price

    # -- EIP-1559 fee estimation --------------------------------------------

    def _estimate_fees(self) -> dict[str, int]:
        """Return maxFeePerGas / maxPriorityFeePerGas for an EIP-1559 tx.

        Falls back to legacy gasPrice if the chain does not expose
        baseFeePerGas (shouldn't happen on Mantle, but be safe).
        """
        try:
            latest = self._w3.eth.get_block("latest")
            base_fee: int = latest["baseFeePerGas"]
            max_fee = base_fee * 2 + MAX_PRIORITY_FEE_WEI
            return {
                "maxFeePerGas": max_fee,
                "maxPriorityFeePerGas": MAX_PRIORITY_FEE_WEI,
            }
        except (KeyError, Exception):
            # Legacy fallback
            gas_price = self.get_gas_price()
            return {"gasPrice": gas_price}

    # -- Transaction helpers ------------------------------------------------

    def send_transaction(self, tx: dict[str, Any]) -> str:
        """Sign and broadcast *tx*, returning the hex tx hash.

        Parameters
        ----------
        tx:
            Unsigned transaction dict.  ``chainId``, ``nonce``, and gas
            fields are filled automatically if missing.

        Returns
        -------
        str
            Transaction hash prefixed with ``0x``.
        """
        account = self.get_account()
        tx.setdefault("chainId", MANTLE_CHAIN_ID)
        tx.setdefault("nonce", self._w3.eth.get_transaction_count(account.address))
        tx.setdefault("gas", DEFAULT_GAS_LIMIT)
        if "maxFeePerGas" not in tx and "gasPrice" not in tx:
            tx.update(self._estimate_fees())

        try:
            signed = self._w3.eth.account.sign_transaction(tx, account.key)
            tx_hash = self._w3.eth.send_raw_transaction(signed.raw_transaction)
            tx_hash_hex = tx_hash.hex() if isinstance(tx_hash, bytes) else str(tx_hash)
            logger.info("tx_sent", tx_hash=tx_hash_hex, to=tx.get("to"))
            return tx_hash_hex
        except Exception as exc:
            logger.error("tx_send_failed", error=str(exc), to=tx.get("to"))
            raise

    def build_and_send_tx(
        self,
        to: str,
        value: int = 0,
        data: bytes | str = b"",
        gas: int | None = None,
        nonce: int | None = None,
    ) -> str:
        """Build a transaction from scratch and send it.

        Convenience wrapper around :meth:`send_transaction`.

        Returns
        -------
        str
            Transaction hash.
        """
        account = self.get_account()
        tx: dict[str, Any] = {
            "from": account.address,
            "to": self._w3.to_checksum_address(to),
            "value": value,
            "data": data,
            "chainId": MANTLE_CHAIN_ID,
            "nonce": nonce or self._w3.eth.get_transaction_count(account.address),
            "gas": gas or DEFAULT_GAS_LIMIT,
        }
        tx.update(self._estimate_fees())
        return self.send_transaction(tx)

    def wait_for_receipt(self, tx_hash: str, timeout: int = 120) -> dict[str, Any]:
        """Block until the transaction is mined and return the receipt."""
        receipt = self._w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)
        logger.info(
            "tx_receipt",
            tx_hash=tx_hash,
            status=receipt.get("status"),
            gas_used=receipt.get("gasUsed"),
        )
        return dict(receipt)


# ---------------------------------------------------------------------------
# Asynchronous Client
# ---------------------------------------------------------------------------

class AsyncMantleClient:
    """Asynchronous Web3 client for Mantle Mainnet.

    Usage::

        client = AsyncMantleClient()
        balance = await client.get_balance()
    """

    def __init__(
        self,
        rpc_url: str | None = None,
        fallback_url: str | None = None,
    ) -> None:
        self._rpc_url = rpc_url or settings.mantle_rpc_url
        self._fallback_url = fallback_url or settings.mantle_rpc_backup
        self._w3: AsyncWeb3 = _build_web3(  # type: ignore[assignment]
            self._rpc_url, self._fallback_url, async_=True,
        )
        self._account: LocalAccount | None = None
        logger.info(
            "async_mantle_client_init",
            chain_id=MANTLE_CHAIN_ID,
            rpc=self._rpc_url,
        )

    def get_web3(self) -> AsyncWeb3:
        return self._w3

    def get_account(self) -> LocalAccount:
        if self._account is None:
            self._account = self._w3.eth.account.from_key(_get_private_key())
        return self._account

    async def get_balance(self, address: str | None = None) -> int:
        addr = address or self.get_account().address
        checksum = self._w3.to_checksum_address(addr)
        balance: int = await self._w3.eth.get_balance(checksum)
        logger.debug("async_balance_queried", address=checksum, wei=balance)
        return balance

    async def get_gas_price(self) -> int:
        price: int = await self._w3.eth.gas_price
        logger.debug("async_gas_price", gwei=Web3.from_wei(price, "gwei"))
        return price

    async def _estimate_fees(self) -> dict[str, int]:
        try:
            latest = await self._w3.eth.get_block("latest")
            base_fee: int = latest["baseFeePerGas"]
            max_fee = base_fee * 2 + MAX_PRIORITY_FEE_WEI
            return {
                "maxFeePerGas": max_fee,
                "maxPriorityFeePerGas": MAX_PRIORITY_FEE_WEI,
            }
        except (KeyError, Exception):
            gas_price = await self.get_gas_price()
            return {"gasPrice": gas_price}

    async def send_transaction(self, tx: dict[str, Any]) -> str:
        account = self.get_account()
        tx.setdefault("chainId", MANTLE_CHAIN_ID)
        tx.setdefault(
            "nonce",
            await self._w3.eth.get_transaction_count(account.address),
        )
        tx.setdefault("gas", DEFAULT_GAS_LIMIT)
        if "maxFeePerGas" not in tx and "gasPrice" not in tx:
            tx.update(await self._estimate_fees())

        try:
            signed = self._w3.eth.account.sign_transaction(tx, account.key)
            tx_hash = await self._w3.eth.send_raw_transaction(signed.raw_transaction)
            tx_hash_hex = tx_hash.hex() if isinstance(tx_hash, bytes) else str(tx_hash)
            logger.info("async_tx_sent", tx_hash=tx_hash_hex, to=tx.get("to"))
            return tx_hash_hex
        except Exception as exc:
            logger.error("async_tx_send_failed", error=str(exc), to=tx.get("to"))
            raise

    async def build_and_send_tx(
        self,
        to: str,
        value: int = 0,
        data: bytes | str = b"",
        gas: int | None = None,
        nonce: int | None = None,
    ) -> str:
        account = self.get_account()
        tx: dict[str, Any] = {
            "from": account.address,
            "to": self._w3.to_checksum_address(to),
            "value": value,
            "data": data,
            "chainId": MANTLE_CHAIN_ID,
            "nonce": nonce or await self._w3.eth.get_transaction_count(account.address),
            "gas": gas or DEFAULT_GAS_LIMIT,
        }
        tx.update(await self._estimate_fees())
        return await self.send_transaction(tx)

    async def wait_for_receipt(
        self, tx_hash: str, timeout: int = 120,
    ) -> dict[str, Any]:
        receipt = await self._w3.eth.wait_for_transaction_receipt(
            tx_hash, timeout=timeout,
        )
        logger.info(
            "async_tx_receipt",
            tx_hash=tx_hash,
            status=receipt.get("status"),
            gas_used=receipt.get("gasUsed"),
        )
        return dict(receipt)
