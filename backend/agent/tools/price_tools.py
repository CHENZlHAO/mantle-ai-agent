"""LangChain tools for querying token prices and pool data on Mantle."""
from __future__ import annotations

import json
from pathlib import Path

import httpx
import structlog
from langchain_core.tools import tool
from web3 import Web3

from backend.config import settings

import random as _random

# ── Demo mode mock prices ─────────────────────────────────────────────
_DEMO_PRICES: dict[str, float] = {}

def _get_demo_prices() -> dict[str, float]:
    """Generate realistic mock token prices for demo mode."""
    global _DEMO_PRICES
    if _DEMO_PRICES:
        # Add random noise to simulate live market
        return {
            addr: price * (1 + _random.uniform(-0.005, 0.005))
            for addr, price in _DEMO_PRICES.items()
        }
    # Initial seed prices
    _DEMO_PRICES = {
        settings.wmnt_address: 0.82,
        settings.weth_address: 3120.0,
        settings.wusdt_address: 1.00,
        settings.wusdc_address: 1.00,
    }
    return dict(_DEMO_PRICES)

log = structlog.get_logger()

# ── Web3 provider ──────────────────────────────────────────────────────
_w3 = Web3(Web3.HTTPProvider(settings.mantle_rpc_url))

# ── Known tokens (address -> symbol, decimals) ────────────────────────
KNOWN_TOKENS: dict[str, tuple[str, int]] = {
    settings.wmnt_address.lower(): ("WMNT", 18),
    settings.weth_address.lower(): ("WETH", 18),
    settings.wusdt_address.lower(): ("USDT", 6),
    settings.wusdc_address.lower(): ("USDC", 6),
}

# ── Load ERC-20 ABI once ──────────────────────────────────────────────
_ERC20_ABI_PATH = Path(__file__).resolve().parents[3] / "contracts" / "erc20_abi.json"
with open(_ERC20_ABI_PATH) as f:
    _ERC20_ABI = json.load(f)


def _get_erc20(address: str):
    return _w3.eth.contract(address=Web3.to_checksum_address(address), abi=_ERC20_ABI)


# ── CoinGecko-compatible price helpers via free API ───────────────────
_PRICE_API = "https://api.coingecko.com/api/v3"
_MANTLE_PLATFORM = "mantle"


async def _fetch_json(url: str, params: dict | None = None) -> dict | list:
    """GET *url* and return parsed JSON, raising on HTTP errors."""
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        return resp.json()


def _token_symbol(address: str) -> str:
    info = KNOWN_TOKENS.get(address.lower())
    return info[0] if info else address[:10]


# ── Tools ──────────────────────────────────────────────────────────────


@tool
def get_current_token_prices() -> dict:
    """Return USD prices for all configured Mantle tokens.

    In demo mode, returns realistic mock prices with random noise.

    Returns a mapping of token_address -> price_usd.
    Uses CoinGecko simple/price endpoint.  Falls back to zero for
    tokens that cannot be resolved.
    """
    if settings.demo_mode:
        return _get_demo_prices()
    import asyncio

    ids_map: dict[str, str] = {
        "mantle": settings.wmnt_address,
        "weth": settings.weth_address,
        "tether": settings.wusdt_address,
        "usd-coin": settings.wusdc_address,
    }

    async def _fetch() -> dict[str, float]:
        try:
            data = await _fetch_json(
                f"{_PRICE_API}/simple/price",
                params={
                    "ids": ",".join(ids_map.keys()),
                    "vs_currencies": "usd",
                },
            )
            result: dict[str, float] = {}
            for cg_id, addr in ids_map.items():
                price = data.get(cg_id, {}).get("usd", 0.0)
                result[addr] = float(price)
            log.info("price_tools.prices_fetched", count=len(result))
            return result
        except Exception as exc:
            log.warning("price_tools.fetch_failed", error=str(exc))
            return {addr: 0.0 for addr in ids_map.values()}

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop and loop.is_running():
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as pool:
            return pool.submit(lambda: asyncio.run(_fetch())).result(timeout=20)
    return asyncio.run(_fetch())


@tool
def get_token_price(token_address: str) -> float:
    """Return the current USD price of a single token by its Mantle address.

    Args:
        token_address: The ERC-20 contract address on Mantle.

    Returns:
        Current price in USD, or 0.0 if not found.
    """
    prices = get_current_token_prices.invoke({})
    return prices.get(Web3.to_checksum_address(token_address), 0.0)


@tool
def get_pool_info(token_a: str, token_b: str) -> dict:
    """Get DEX pool information for a token pair on Mantle.

    Queries MerchantMoe subgraph for TVL, 24h volume, and fees.

    Args:
        token_a: Address of the first token.
        token_b: Address of the second token.

    Returns:
        Dict with keys: pair_address, token_a, token_b, reserve_a,
        reserve_b, tvl_usd, volume_24h_usd, fee_24h_usd.
    """
    import asyncio

    async def _fetch() -> dict:
        # MerchantMoe / DEX Screener public API for pair data
        pair_addr_a = Web3.to_checksum_address(token_a)
        pair_addr_b = Web3.to_checksum_address(token_b)

        try:
            # Use DexScreener API which covers Mantle
            data = await _fetch_json(
                f"https://api.dexscreener.com/latest/dex/tokens/{pair_addr_a}",
            )
            pairs = data.get("pairs", []) or []
            # Filter to pairs that include both tokens
            for pair in pairs:
                base_addr = (pair.get("baseToken", {}).get("address", "")).lower()
                quote_addr = (pair.get("quoteToken", {}).get("address", "")).lower()
                if (
                    pair_addr_a.lower() in (base_addr, quote_addr)
                    and pair_addr_b.lower() in (base_addr, quote_addr)
                ):
                    return {
                        "pair_address": pair.get("pairAddress", ""),
                        "token_a": pair_addr_a,
                        "token_b": pair_addr_b,
                        "reserve_a": float(pair.get("liquidity", {}).get("base", 0)),
                        "reserve_b": float(pair.get("liquidity", {}).get("quote", 0)),
                        "tvl_usd": float(pair.get("liquidity", {}).get("usd", 0)),
                        "volume_24h_usd": float(
                            pair.get("volume", {}).get("h24", 0)
                        ),
                        "fee_24h_usd": float(
                            pair.get("volume", {}).get("h24", 0)
                        )
                        * 0.003,  # 0.3% fee estimate
                    }
            log.warning("price_tools.pool_not_found", token_a=token_a, token_b=token_b)
            return {
                "pair_address": "",
                "token_a": pair_addr_a,
                "token_b": pair_addr_b,
                "reserve_a": 0.0,
                "reserve_b": 0.0,
                "tvl_usd": 0.0,
                "volume_24h_usd": 0.0,
                "fee_24h_usd": 0.0,
            }
        except Exception as exc:
            log.error("price_tools.pool_info_failed", error=str(exc))
            return {"error": str(exc)}

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop and loop.is_running():
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as pool:
            return pool.submit(lambda: asyncio.run(_fetch())).result(timeout=20)
    return asyncio.run(_fetch())


@tool
def get_price_history(token_address: str, periods: int = 24) -> list:
    """Get recent price history for a token on Mantle.

    Args:
        token_address: ERC-20 contract address.
        periods: Number of hourly data points to return (default 24).

    Returns:
        List of dicts with keys: timestamp, price_usd.
    """
    import asyncio

    async def _fetch() -> list:
        try:
            # Map known addresses to CoinGecko IDs
            addr_lower = token_address.lower()
            cg_id = "mantle"  # default
            for name, addr in [
                ("weth", settings.weth_address),
                ("tether", settings.wusdt_address),
                ("usd-coin", settings.wusdc_address),
            ]:
                if addr.lower() == addr_lower:
                    cg_id = name
                    break

            data = await _fetch_json(
                f"{_PRICE_API}/coins/{cg_id}/market_chart",
                params={"vs_currency": "usd", "days": max(1, periods // 24)},
            )
            prices_raw = data.get("prices", [])
            # Take last `periods` entries
            sliced = prices_raw[-periods:] if len(prices_raw) > periods else prices_raw
            result = [
                {
                    "timestamp": int(ts / 1000),  # ms -> s
                    "price_usd": float(price),
                }
                for ts, price in sliced
            ]
            log.info(
                "price_tools.history_fetched",
                token=token_address[:10],
                points=len(result),
            )
            return result
        except Exception as exc:
            log.warning("price_tools.history_failed", error=str(exc))
            return []

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop and loop.is_running():
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as pool:
            return pool.submit(lambda: asyncio.run(_fetch())).result(timeout=20)
    return asyncio.run(_fetch())
