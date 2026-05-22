#!/usr/bin/env python3
"""Deploy AgentPayment.sol to Mantle Sepolia testnet."""
import json, sys
from pathlib import Path
from web3 import Web3

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.config import settings

def main():
    if not settings.wallet_private_key or len(settings.wallet_private_key) < 64:
        print("ERROR: WALLET_PRIVATE_KEY not configured"); sys.exit(1)
    w3 = Web3(Web3.HTTPProvider(settings.mantle_rpc_url))
    if not w3.is_connected():
        print(f"ERROR: Cannot connect to {settings.mantle_rpc_url}"); sys.exit(1)
    account = w3.eth.account.from_key(settings.wallet_private_key)
    balance = w3.eth.get_balance(account.address)
    print(f"Wallet: {account.address}")
    print(f"Balance: {w3.from_wei(balance, 'ether')} MNT  Chain: {w3.eth.chain_id}")
    if balance < w3.to_wei(0.005, "ether"):
        print("ERROR: Balance too low (>0.005 MNT needed)"); sys.exit(1)
    bin_file = Path(__file__).resolve().parents[1] / "contracts" / "out" / "contracts_PaymentContract_sol_AgentPayment.bin"
    with open(bin_file) as f:
        bytecode = f.read().strip()
    if not bytecode.startswith("0x"):
        bytecode = "0x" + bytecode
    print(f"Deploying (bytecode: {len(bytecode)//2} bytes)...")
    tx = {"from": account.address, "data": bytecode, "chainId": w3.eth.chain_id,
          "nonce": w3.eth.get_transaction_count(account.address), "gas": 1_500_000}
    try:
        latest = w3.eth.get_block("latest")
        tx["maxFeePerGas"] = latest["baseFeePerGas"] * 2
        tx["maxPriorityFeePerGas"] = w3.to_wei(1, "gwei")
    except: tx["gasPrice"] = w3.eth.gas_price
    signed = w3.eth.account.sign_transaction(tx, account.key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    print(f"Tx: {tx_hash.hex()}")
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=180)
    if receipt.status == 1:
        print(f"\nDEPLOYED!")
        print(f"Address: {receipt.contractAddress}")
        print(f"Gas: {receipt.gasUsed}")
        print(f"Explorer: https://sepolia.mantlescan.xyz/address/{receipt.contractAddress}")
        print(f"\nAdd to .env:\nPAYMENT_CONTRACT_ADDRESS={receipt.contractAddress}")
    else:
        print(f"FAILED status={receipt.status}")

if __name__ == "__main__":
    main()
