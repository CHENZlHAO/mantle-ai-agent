"""Configuration management via pydantic-settings."""
from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # DeepSeek LLM
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com/v1"
    deepseek_model: str = "deepseek-chat"

    # Blockchain
    # SECURITY NOTE: wallet_private_key should ONLY be set via environment
    # variable on the server. NEVER hardcode or include in .env committed to git.
    wallet_private_key: str = ""
    wallet_address: str = ""
    mantle_rpc_url: str = "https://rpc.mantle.xyz"
    mantle_rpc_backup: str = "https://rpc.ankr.com/mantle"
    mantle_chain_id: int = 5000

    # CMDOP / OpenClaw
    cmdop_api_key: str = ""

    # Codex Supergraph
    codex_api_key: str = ""

    # DEX Routers (Mantle Mainnet)
    merchant_moe_router: str = "0x726153B847D1C5e37F0b9849536aD1782fa738D0"
    agni_finance_router: str = "0xca880b2Be4a25F0e86d4F80B5Aa783288EF7eD98"
    izumi_router: str = "0x8b0Faf4C3455FD64d2ab9A4Ef2521Cf93666BCa2"
    fluxion_router: str = "0x0DCd1Bf9A1b36cE34237eEaFefE441a56D3B6F90"

    # ERC-8004
    erc8004_contract_address: str = "0x0000000000000000000000000000000000000000"
    agent_id: str = "0x0000000000000000000000000000000000000000000000000000000000000000"

    # A2A Payment Contract
    payment_contract_address: str = "0x0000000000000000000000000000000000000000"

    # Risk Management
    max_single_trade_pct: float = 5.0
    max_daily_loss_pct: float = 10.0
    min_trade_interval_sec: int = 60
    max_gas_gwei: int = 500
    min_balance_mnt: float = 0.1
    slippage_tolerance_pct: float = 1.0

    # API Server
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    database_path: str = "data/trades.db"
    log_level: str = "INFO"

    # Known Token Addresses on Mantle
    weth_address: str = "0xdEAddEaDdeadDEadDEADDEadDEADDEadDEAD1111"
    wusdt_address: str = "0x201EBa5CC46D216Ce6DC03F6a759e8E766e956aE"
    wusdc_address: str = "0x09Bc4E0D864854c6aFB6eB9A9cDF58ac190D0dF9"
    wmnt_address: str = "0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8"

    # Heartbeat interval (seconds)
    heartbeat_interval: int = 300

    # Demo mode: inject mock data for demonstration
    demo_mode: bool = False


settings = Settings()
