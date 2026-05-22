"""Shared lazy wallet initialization for all tools."""
from __future__ import annotations

from web3 import Web3
from backend.config import settings

_w3 = Web3(Web3.HTTPProvider(settings.mantle_rpc_url))
_account = None
_wallet_address: str | None = None


def get_web3() -> Web3:
    return _w3


def get_account():
    global _account, _wallet_address
    if _account is None:
        if not settings.wallet_private_key or settings.wallet_private_key.startswith("your-"):
            raise RuntimeError("WALLET_PRIVATE_KEY not configured in .env")
        _account = _w3.eth.account.from_key(settings.wallet_private_key)
        _wallet_address = _account.address
    return _account


def get_wallet_address() -> str:
    get_account()  # ensure initialized
    return _wallet_address  # type: ignore[return-value]
