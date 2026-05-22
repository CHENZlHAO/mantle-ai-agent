"""LangChain tools for DEX swap operations on Mantle.

Supports: Merchant Moe, Agni Finance, iZUMi Finance.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import structlog
from langchain_core.tools import tool
from web3 import Web3

from backend.config import settings
from backend.agent.tools._wallet import get_web3, get_wallet_address

log = structlog.get_logger()

_w3 = get_web3()

# ── Load ABIs ──────────────────────────────────────────────────────────
_CONTRACTS_DIR = Path(__file__).resolve().parents[3] / "contracts"

with open(_CONTRACTS_DIR / "erc20_abi.json") as f:
    _ERC20_ABI = json.load(f)

with open(_CONTRACTS_DIR / "dex_abi" / "merchant_moe_router.json") as f:
    _MERCHANT_MOE_ABI = json.load(f)

with open(_CONTRACTS_DIR / "dex_abi" / "agni_finance_router.json") as f:
    _AGNI_ABI = json.load(f)

# iZUMi Finance uses the standard UniswapV2-compatible router ABI
# Fluxion uses the same UniswapV2-compatible ABI
# (same interface as Merchant Moe on Mantle)
_IZUMI_ABI = _MERCHANT_MOE_ABI
_FLUXION_ABI = _MERCHANT_MOE_ABI

# ── Router addresses on Mantle ─────────────────────────────────────────
_ROUTERS: dict[str, tuple[str, list]] = {
    "merchant_moe": (settings.merchant_moe_router, _MERCHANT_MOE_ABI),
    "agni": (settings.agni_finance_router, _AGNI_ABI),
    "izumi": (
        "0x8b0Faf4C3455FD64d2ab9A4Ef2521Cf93666BCa2",  # iZUMi Router on Mantle
        _IZUMI_ABI,
    ),
    "fluxion": (
        "0x0DCd1Bf9A1b36cE34237eEaFefE441a56D3B6F90",  # Fluxion Router on Mantle
        _FLUXION_ABI,
    ),
}


def _get_router(dex: str):
    entry = _ROUTERS.get(dex.lower().replace(" ", "_"))
    if entry is None:
        raise ValueError(f"Unknown DEX: {dex}. Choose from {list(_ROUTERS.keys())}")
    address, abi = entry
    return _w3.eth.contract(address=Web3.to_checksum_address(address), abi=abi)


def _build_and_send_tx(tx: dict) -> dict:
    signed = _w3.eth.account.sign_transaction(tx, private_key=settings.wallet_private_key)
    tx_hash = _w3.eth.send_raw_transaction(signed.raw_transaction)
    log.info("dex_tools.tx_sent", tx_hash=tx_hash.hex())
    receipt = _w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    return {
        "tx_hash": receipt.transactionHash.hex(),
        "status": "success" if receipt.status == 1 else "failed",
        "gas_used": receipt.gasUsed,
        "block_number": receipt.blockNumber,
    }


@tool
def get_swap_quote(
    token_in: str, token_out: str, amount_in: int, dex: str = "merchant_moe"
) -> dict:
    """Get a swap quote from a Mantle DEX without executing."""
    try:
        router = _get_router(dex)
        path = [Web3.to_checksum_address(token_in), Web3.to_checksum_address(token_out)]
        amounts_out = router.functions.getAmountsOut(amount_in, path).call()
        return {"amount_out": amounts_out[-1], "path": [a.lower() for a in path], "dex": dex}
    except Exception as exc:
        log.error("dex_tools.quote_failed", dex=dex, error=str(exc))
        return {"error": str(exc), "amount_out": 0, "dex": dex}


@tool
def execute_swap(
    token_in: str, token_out: str, amount_in: int, amount_out_min: int, dex: str = "merchant_moe",
) -> dict:
    """Execute a token swap on a Mantle DEX. amount_out_min must never be 0."""
    try:
        if amount_out_min <= 0:
            return {"error": "amount_out_min must be > 0 (slippage protection)", "status": "rejected"}
        router = _get_router(dex)
        wallet = get_wallet_address()
        path = [Web3.to_checksum_address(token_in), Web3.to_checksum_address(token_out)]
        deadline = int(time.time()) + 300
        func = router.functions.swapExactTokensForTokens(
            amount_in, amount_out_min, path, wallet, deadline
        )
        tx = func.build_transaction({
            "from": wallet,
            "nonce": _w3.eth.get_transaction_count(wallet),
            "gas": 300_000,
            "gasPrice": _w3.eth.gas_price,
        })
        try:
            tx["gas"] = int(_w3.eth.estimate_gas(tx) * 1.2)
        except Exception:
            pass
        result = _build_and_send_tx(tx)
        log.info("dex_tools.swap_executed", **result)
        return result
    except Exception as exc:
        log.error("dex_tools.swap_failed", error=str(exc))
        return {"tx_hash": "", "status": "failed", "gas_used": 0, "error": str(exc)}


@tool
def check_allowance(token: str, spender: str) -> int:
    """Check the current ERC-20 allowance."""
    try:
        contract = _w3.eth.contract(address=Web3.to_checksum_address(token), abi=_ERC20_ABI)
        return contract.functions.allowance(get_wallet_address(), Web3.to_checksum_address(spender)).call()
    except Exception as exc:
        log.error("dex_tools.allowance_failed", error=str(exc))
        return 0


@tool
def approve_token(token: str, spender: str, amount: int) -> dict:
    """Approve a spender to spend an ERC-20 token."""
    try:
        wallet = get_wallet_address()
        contract = _w3.eth.contract(address=Web3.to_checksum_address(token), abi=_ERC20_ABI)
        func = contract.functions.approve(Web3.to_checksum_address(spender), amount)
        tx = func.build_transaction({
            "from": wallet, "nonce": _w3.eth.get_transaction_count(wallet),
            "gas": 100_000, "gasPrice": _w3.eth.gas_price,
        })
        return _build_and_send_tx(tx)
    except Exception as exc:
        log.error("dex_tools.approve_failed", error=str(exc))
        return {"tx_hash": "", "status": "failed", "gas_used": 0, "error": str(exc)}
