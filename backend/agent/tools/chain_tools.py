"""LangChain tools for querying Mantle chain state (balances, gas, etc.)."""
from __future__ import annotations

import json
from pathlib import Path

import structlog
from langchain_core.tools import tool
from web3 import Web3

from backend.config import settings
from backend.agent.tools._wallet import get_web3, get_wallet_address

log = structlog.get_logger()
_w3 = get_web3()

_ERC20_ABI_PATH = Path(__file__).resolve().parents[3] / "contracts" / "erc20_abi.json"
with open(_ERC20_ABI_PATH) as f:
    _ERC20_ABI = json.load(f)


@tool
def get_wallet_balance(token_address: str = "native") -> dict:
    """Get the agent wallet's balance for a token (native MNT or ERC-20)."""
    try:
        wallet = get_wallet_address()
        if token_address == "native" or token_address.lower() == "mnt":
            balance_wei = _w3.eth.get_balance(wallet)
            return {
                "address": wallet, "token": "MNT", "balance_wei": balance_wei,
                "balance_formatted": str(Web3.from_wei(balance_wei, "ether")), "decimals": 18,
            }
        contract = _w3.eth.contract(address=Web3.to_checksum_address(token_address), abi=_ERC20_ABI)
        balance_wei = contract.functions.balanceOf(wallet).call()
        decimals = contract.functions.decimals().call()
        symbol = contract.functions.symbol().call()
        return {
            "address": wallet, "token": symbol, "token_address": token_address,
            "balance_wei": balance_wei, "balance_formatted": str(balance_wei / (10**decimals)), "decimals": decimals,
        }
    except Exception as exc:
        log.error("chain_tools.balance_failed", error=str(exc))
        return {"error": str(exc), "balance_wei": 0}


@tool
def get_gas_price() -> dict:
    """Get the current gas price on Mantle."""
    try:
        gas_price = _w3.eth.gas_price
        gas_gwei = round(float(Web3.from_wei(gas_price, "gwei")), 4)
        return {"gas_price_wei": gas_price, "gas_price_gwei": gas_gwei}
    except Exception as exc:
        log.error("chain_tools.gas_price_failed", error=str(exc))
        return {"error": str(exc), "gas_price_wei": 0, "gas_price_gwei": 0}


@tool
def estimate_gas(tx: dict) -> int:
    """Estimate gas required for a transaction dict."""
    try:
        tx.setdefault("from", get_wallet_address())
        return _w3.eth.estimate_gas(tx)
    except Exception as exc:
        log.error("chain_tools.gas_estimate_failed", error=str(exc))
        return 0
