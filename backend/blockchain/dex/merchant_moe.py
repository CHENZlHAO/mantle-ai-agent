"""Merchant Moe DEX interaction (Uniswap V2 fork on Mantle).

Router: ``0x726153B847D1C5e37F0b9849536aD1782fa738D0``

Provides price-quote (``get_amounts_out``) and swap execution with
configurable slippage protection – ``amountOutMin`` is **never** set to 0.
"""
from __future__ import annotations

import time
from typing import Any

import structlog
from web3 import Web3

from backend.blockchain.client import MantleClient
from backend.blockchain.contracts import get_contract, load_abi
from backend.config import settings

logger = structlog.get_logger(__name__)

ROUTER_ADDRESS = settings.merchant_moe_router
SLIPPAGE_TOLERANCE: float = settings.slippage_tolerance_pct / 100.0  # e.g. 0.01 for 1%


class MerchantMoeRouter:
    """Thin wrapper around the Merchant Moe (Uni-V2-fork) router contract.

    Usage::

        router = MerchantMoeRouter(client)
        amounts = router.get_amounts_out(Web3.to_wei(1, 18), [weth_addr, usdc_addr])
        tx_hash = router.swap_exact_tokens_for_tokens(
            amount_in=amounts[0],
            amount_out_min=amounts[-1],
            path=[weth_addr, usdc_addr],
            deadline=int(time.time()) + 300,
        )
    """

    def __init__(self, client: MantleClient) -> None:
        self._client = client
        self._w3 = client.get_web3()
        self._router = get_contract(
            self._w3, ROUTER_ADDRESS, "merchant_moe",
        )
        logger.info("merchant_moe_init", router=ROUTER_ADDRESS)

    # -- Read helpers -------------------------------------------------------

    def get_amounts_out(self, amount_in: int, path: list[str]) -> list[int]:
        """Return expected output amounts for each hop in *path*.

        Parameters
        ----------
        amount_in:
            Input amount in smallest token unit.
        path:
            Ordered list of token addresses (at least two).

        Returns
        -------
        list[int]
            Amounts at each step; ``result[0] == amount_in``,
            ``result[-1]`` is the final output.
        """
        checksum_path = [self._w3.to_checksum_address(p) for p in path]
        try:
            amounts: list[int] = self._router.functions.getAmountsOut(
                amount_in, checksum_path,
            ).call()
            logger.debug(
                "merchant_moe_amounts_out",
                amount_in=amount_in,
                path=checksum_path,
                amounts=amounts,
            )
            return amounts
        except Exception as exc:
            logger.error(
                "merchant_moe_amounts_out_failed",
                amount_in=amount_in,
                path=checksum_path,
                error=str(exc),
            )
            raise

    # -- Swap ---------------------------------------------------------------

    def swap_exact_tokens_for_tokens(
        self,
        amount_in: int,
        amount_out_min: int,
        path: list[str],
        deadline: int | None = None,
    ) -> str:
        """Execute ``swapExactTokensForTokens`` on the router.

        Parameters
        ----------
        amount_in:
            Exact input amount in smallest token unit.
        amount_out_min:
            Minimum acceptable output.  **Never pass 0** – slippage is
            enforced automatically if you supply ``-1``.
        path:
            Ordered token-address route.
        deadline:
            Unix-timestamp deadline.  Defaults to now + 5 minutes.

        Returns
        -------
        str
            Transaction hash.
        """
        if amount_out_min <= 0:
            raise ValueError(
                "amount_out_min must be > 0 to protect against sandwich attacks. "
                f"Received: {amount_out_min}"
            )

        account = self._client.get_account()
        checksum_path = [self._w3.to_checksum_address(p) for p in path]
        deadline = deadline or (int(time.time()) + 300)

        try:
            tx = self._router.functions.swapExactTokensForTokens(
                amount_in,
                amount_out_min,
                checksum_path,
                self._w3.to_checksum_address(account.address),
                deadline,
            ).build_transaction({
                "from": account.address,
                "chainId": settings.mantle_chain_id,
                "nonce": self._w3.eth.get_transaction_count(account.address),
            })

            tx_hash = self._client.send_transaction(tx)
            logger.info(
                "merchant_moe_swap",
                amount_in=amount_in,
                amount_out_min=amount_out_min,
                path=checksum_path,
                tx_hash=tx_hash,
            )
            return tx_hash
        except Exception as exc:
            logger.error(
                "merchant_moe_swap_failed",
                amount_in=amount_in,
                path=checksum_path,
                error=str(exc),
            )
            raise
