"""ERC-20 token management on Mantle Mainnet.

Queries on-chain decimals (never hardcodes except for well-known overrides),
and provides helpers for balance, allowance, approve, and unit conversion.
"""
from __future__ import annotations

from typing import Any, Optional

import structlog
from web3 import Web3

from backend.blockchain.client import MantleClient
from backend.blockchain.contracts import get_contract, load_abi
from backend.config import settings

logger = structlog.get_logger(__name__)

# ---------------------------------------------------------------------------
# Known decimal overrides (tokens that do NOT return decimals() == 18)
# ---------------------------------------------------------------------------
_KNOWN_DECIMALS: dict[str, int] = {
    # USDT on Mantle
    Web3.to_checksum_address("0x201EBa5CC46D216Ce6DC03F6a759e8E766e956aE"): 6,
    # USDC on Mantle
    Web3.to_checksum_address("0x09Bc4E0D864854c6aFB6eB9A9cDF58ac190D0dF9"): 6,
    # WETH on Mantle
    Web3.to_checksum_address("0xdEAddEaDdeadDEadDEADDEadDEADDEadDEAD1111"): 18,
    # WMT (wrapped MNT)
    Web3.to_checksum_address("0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8"): 18,
}


class TokenManager:
    """High-level ERC-20 helpers bound to a :class:`MantleClient`.

    Example::

        tm = TokenManager(client)
        decimals = tm.get_decimals(settings.wusdt_address)
        bal = tm.get_balance(settings.wusdt_address, client.get_account().address)
    """

    def __init__(self, client: MantleClient) -> None:
        self._client = client
        self._w3 = client.get_web3()
        self._erc20_abi = load_abi("erc20_abi.json")
        # Cache: checksum_address -> decimals
        self._decimals_cache: dict[str, int] = dict(_KNOWN_DECIMALS)

    # -- Decimals -----------------------------------------------------------

    def get_decimals(self, token_address: str) -> int:
        """Return the ERC-20 decimal count for *token_address*.

        Checks the known-override cache first, then queries the contract.
        """
        checksum = self._w3.to_checksum_address(token_address)
        if checksum in self._decimals_cache:
            return self._decimals_cache[checksum]

        contract = self._w3.eth.contract(address=checksum, abi=self._erc20_abi)
        try:
            dec: int = contract.functions.decimals().call()
            self._decimals_cache[checksum] = dec
            logger.debug("decimals_onchain", token=checksum, decimals=dec)
            return dec
        except Exception as exc:
            # If the on-chain call fails and we have no override, raise.
            logger.error("decimals_query_failed", token=checksum, error=str(exc))
            raise

    # -- Balance ------------------------------------------------------------

    def get_balance(self, token_address: str, wallet: str | None = None) -> int:
        """Return raw balance (in smallest unit) of *token_address* for *wallet*."""
        checksum = self._w3.to_checksum_address(token_address)
        wallet = wallet or self._client.get_account().address
        contract = self._w3.eth.contract(address=checksum, abi=self._erc20_abi)
        bal: int = contract.functions.balanceOf(
            self._w3.to_checksum_address(wallet),
        ).call()
        logger.debug(
            "token_balance",
            token=checksum,
            wallet=wallet,
            raw=bal,
            decimals=self.get_decimals(checksum),
        )
        return bal

    # -- Allowance ----------------------------------------------------------

    def get_allowance(
        self, token_address: str, owner: str, spender: str,
    ) -> int:
        """Return the current allowance of *spender* by *owner*."""
        checksum = self._w3.to_checksum_address(token_address)
        contract = self._w3.eth.contract(address=checksum, abi=self._erc20_abi)
        allowance: int = contract.functions.allowance(
            self._w3.to_checksum_address(owner),
            self._w3.to_checksum_address(spender),
        ).call()
        logger.debug(
            "token_allowance",
            token=checksum,
            owner=owner,
            spender=spender,
            raw=allowance,
        )
        return allowance

    # -- Approve ------------------------------------------------------------

    def approve_token(
        self,
        token_address: str,
        spender: str,
        amount: int | None = None,
    ) -> str:
        """Approve *spender* to spend *amount* of *token_address*.

        If *amount* is ``None``, approves the maximum uint256 value.

        Returns
        -------
        str
            Transaction hash.
        """
        checksum = self._w3.to_checksum_address(token_address)
        spender = self._w3.to_checksum_address(spender)
        if amount is None:
            amount = 2**256 - 1  # max approval

        contract = self._w3.eth.contract(address=checksum, abi=self._erc20_abi)
        tx = contract.functions.approve(spender, amount).build_transaction({
            "from": self._client.get_account().address,
            "chainId": self._client.get_web3().eth.chain_id,
            "nonce": self._client.get_web3().eth.get_transaction_count(
                self._client.get_account().address,
            ),
        })

        tx_hash = self._client.send_transaction(tx)
        logger.info(
            "token_approved",
            token=checksum,
            spender=spender,
            amount=amount,
            tx_hash=tx_hash,
        )
        return tx_hash

    # -- Unit conversion helpers --------------------------------------------

    @staticmethod
    def to_wei(amount: float | int, decimals: int) -> int:
        """Convert a human-readable *amount* to its smallest-unit integer."""
        return int(amount * (10 ** decimals))

    @staticmethod
    def from_wei(amount: int, decimals: int) -> float:
        """Convert a smallest-unit *amount* back to a human-readable float."""
        return amount / (10 ** decimals)
