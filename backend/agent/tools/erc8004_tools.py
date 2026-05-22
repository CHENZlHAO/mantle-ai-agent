"""LangChain tools for ERC-8004 on-chain trade recording."""
from __future__ import annotations

import json
from pathlib import Path

import structlog
from eth_abi import encode, decode
from langchain_core.tools import tool
from web3 import Web3

from backend.config import settings
from backend.agent.tools._wallet import get_web3, get_wallet_address

log = structlog.get_logger()
_w3 = get_web3()

_CONTRACTS_DIR = Path(__file__).resolve().parents[3] / "contracts"
with open(_CONTRACTS_DIR / "erc8004_abi.json") as f:
    _ERC8004_ABI = json.load(f)


def _get_contract():
    return _w3.eth.contract(
        address=Web3.to_checksum_address(settings.erc8004_contract_address),
        abi=_ERC8004_ABI,
    )


def _build_and_send_tx(tx: dict) -> dict:
    signed = _w3.eth.account.sign_transaction(tx, private_key=settings.wallet_private_key)
    tx_hash = _w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = _w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    return {
        "tx_hash": receipt.transactionHash.hex(),
        "status": "success" if receipt.status == 1 else "failed",
        "gas_used": receipt.gasUsed,
    }


@tool
def record_trade_onchain(tx_hash: str, token_pair: str, roi: float) -> dict:
    """Record a trade on the ERC-8004 on-chain resume contract."""
    try:
        contract = _get_contract()
        agent_id = bytes.fromhex(settings.agent_id[2:] if settings.agent_id.startswith("0x") else settings.agent_id)
        key = f"trade_{tx_hash}"
        value = encode(["string", "uint256", "uint256"], [token_pair, int(roi * 1e6), int(__import__('time').time())])
        func = contract.functions.setMetadata(agent_id, key, value)
        wallet = get_wallet_address()
        tx = func.build_transaction({
            "from": wallet, "nonce": _w3.eth.get_transaction_count(wallet),
            "gas": 200_000, "gasPrice": _w3.eth.gas_price,
        })
        result = _build_and_send_tx(tx)
        log.info("erc8004.recorded", **result)
        return result
    except Exception as exc:
        log.error("erc8004.record_failed", error=str(exc))
        return {"tx_hash": "", "status": "failed", "error": str(exc)}


@tool
def get_onchain_record(tx_hash: str) -> dict:
    """Read a trade record from the ERC-8004 contract."""
    try:
        contract = _get_contract()
        agent_id = bytes.fromhex(settings.agent_id[2:] if settings.agent_id.startswith("0x") else settings.agent_id)
        key = f"trade_{tx_hash}"
        value = contract.functions.getMetadata(agent_id, key).call()
        decoded = decode(["string", "uint256", "uint256"], value) if value else None
        return {"found": bool(value), "key": key, "decoded": decoded}
    except Exception as exc:
        log.error("erc8004.read_failed", error=str(exc))
        return {"found": False, "error": str(exc)}
