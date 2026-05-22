"""Contract ABI loading and instantiation.

Loads ABI JSON files from the project-level ``contracts/`` directory and
provides helpers to create contract objects for any Web3 instance.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger(__name__)

# Resolve the contracts directory relative to the project root.
# __file__  -> .../backend/blockchain/contracts.py
# parents[2] -> project root (mantle-ai-agent/)
_CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"

# ABI cache keyed by the filename so repeated calls are free.
_abi_cache: dict[str, list[dict[str, Any]]] = {}


def load_abi(filename: str) -> list[dict[str, Any]]:
    """Load an ABI JSON file from the contracts/ directory.

    Parameters
    ----------
    filename:
        Path relative to contracts/, e.g. ``"erc20_abi.json"`` or
        ``"dex_abi/merchant_moe_router.json"``.

    Returns
    -------
    list[dict]
        Parsed ABI entries.
    """
    if filename in _abi_cache:
        return _abi_cache[filename]

    abi_path = _CONTRACTS_DIR / filename
    if not abi_path.exists():
        raise FileNotFoundError(f"ABI file not found: {abi_path}")

    with open(abi_path, "r", encoding="utf-8") as fh:
        abi: list[dict[str, Any]] = json.load(fh)

    _abi_cache[filename] = abi
    logger.debug("abi_loaded", file=filename, entries=len(abi))
    return abi


# Friendly aliases so callers can say abi_name="erc20" etc.
_ABI_ALIASES: dict[str, str] = {
    "erc20": "erc20_abi.json",
    "erc8004": "erc8004_abi.json",
    "merchant_moe": "dex_abi/merchant_moe_router.json",
    "agni_finance": "dex_abi/agni_finance_router.json",
}


def _resolve_abi(abi_name: str) -> list[dict[str, Any]]:
    """Resolve an alias or raw filename to a loaded ABI list."""
    filename = _ABI_ALIASES.get(abi_name, abi_name)
    return load_abi(filename)


def get_contract(w3: Any, address: str, abi_name: str) -> Any:
    """Return a Web3 Contract instance.

    Parameters
    ----------
    w3:
        A ``Web3`` or ``AsyncWeb3`` instance.
    address:
        On-chain contract address (will be checksum-normalised).
    abi_name:
        Alias (``erc20``, ``erc8004``, ``merchant_moe``, ``agni_finance``)
        or a raw filename passed straight to :func:`load_abi`.

    Returns
    -------
    web3.contract.Contract
    """
    abi = _resolve_abi(abi_name)
    checksum = w3.to_checksum_address(address)
    return w3.eth.contract(address=checksum, abi=abi)
