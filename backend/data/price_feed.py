"""Price aggregation, caching, and technical indicator calculations."""
from __future__ import annotations

import asyncio
import math
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any

import structlog

from backend.config import settings
from backend.data.codex_client import CodexClient, MANTLE_NETWORK_ID

log = structlog.get_logger()

# Tokens to monitor on Mantle
MONITORED_TOKENS: list[dict[str, Any]] = [
    {"symbol": "WETH", "address": settings.weth_address, "networkId": MANTLE_NETWORK_ID},
    {"symbol": "WUSDT", "address": settings.wusdt_address, "networkId": MANTLE_NETWORK_ID},
    {"symbol": "WUSDC", "address": settings.wusdc_address, "networkId": MANTLE_NETWORK_ID},
    {"symbol": "WMNT", "address": settings.wmnt_address, "networkId": MANTLE_NETWORK_ID},
]

PRICE_CACHE_TTL = 30  # seconds
MAX_HISTORY = 1000


@dataclass
class PriceEntry:
    """A single price observation."""

    token: str
    address: str
    price: float
    timestamp: float
    change_24h: float = 0.0


class PriceFeed:
    """Fetches, caches, and computes indicators over token prices."""

    def __init__(self, client: CodexClient | None = None) -> None:
        self._client = client or CodexClient()
        self._cache: dict[str, PriceEntry] = {}
        self._cache_ts: float = 0.0
        self._history: dict[str, deque[PriceEntry]] = {
            t["symbol"]: deque(maxlen=MAX_HISTORY) for t in MONITORED_TOKENS
        }
        self._lock = asyncio.Lock()

    # -- public API ----------------------------------------------------------

    async def get_current_prices(self) -> dict[str, PriceEntry]:
        """Return cached prices for all monitored tokens, refreshing if stale."""
        async with self._lock:
            now = time.time()
            if now - self._cache_ts < PRICE_CACHE_TTL and self._cache:
                return dict(self._cache)
            await self._refresh_prices()
            return dict(self._cache)

    async def get_price_history(
        self, token: str, periods: int = 100
    ) -> list[PriceEntry]:
        """Return up to *periods* recent price observations for *token*."""
        history = self._history.get(token, deque())
        return list(history)[-periods:]

    async def get_token_price(self, token: str) -> PriceEntry | None:
        """Return latest cached price for a single token symbol."""
        prices = await self.get_current_prices()
        return prices.get(token)

    # -- technical indicators ------------------------------------------------

    @staticmethod
    def calculate_sma(prices: list[float], period: int) -> float | None:
        """Simple Moving Average over *period* values."""
        if len(prices) < period or period <= 0:
            return None
        return sum(prices[-period:]) / period

    @staticmethod
    def calculate_ema(prices: list[float], period: int) -> float | None:
        """Exponential Moving Average over *period* values."""
        if len(prices) < period or period <= 0:
            return None
        multiplier = 2.0 / (period + 1)
        ema = sum(prices[:period]) / period  # seed with SMA
        for price in prices[period:]:
            ema = (price - ema) * multiplier + ema
        return ema

    @staticmethod
    def calculate_rsi(prices: list[float], period: int = 14) -> float | None:
        """Relative Strength Index (Wilder smoothing)."""
        if len(prices) < period + 1 or period <= 0:
            return None

        deltas = [prices[i] - prices[i - 1] for i in range(1, len(prices))]
        gains = [d if d > 0 else 0.0 for d in deltas]
        losses = [-d if d < 0 else 0.0 for d in deltas]

        avg_gain = sum(gains[:period]) / period
        avg_loss = sum(losses[:period]) / period

        for i in range(period, len(gains)):
            avg_gain = (avg_gain * (period - 1) + gains[i]) / period
            avg_loss = (avg_loss * (period - 1) + losses[i]) / period

        if avg_loss == 0:
            return 100.0
        rs = avg_gain / avg_loss
        return 100.0 - (100.0 / (1.0 + rs))

    @staticmethod
    def calculate_volatility(prices: list[float], period: int = 20) -> float | None:
        """Annualized volatility (std-dev of log returns) over *period* prices."""
        if len(prices) < period + 1 or period <= 0:
            return None
        log_returns = [
            math.log(prices[i] / prices[i - 1])
            for i in range(-period, 0)
            if prices[i - 1] > 0
        ]
        if len(log_returns) < 2:
            return None
        mean = sum(log_returns) / len(log_returns)
        variance = sum((r - mean) ** 2 for r in log_returns) / (len(log_returns) - 1)
        return math.sqrt(variance) * math.sqrt(365 * 24)  # annualize hourly data

    async def get_indicators(
        self, token: str, period: int = 14
    ) -> dict[str, float | None]:
        """Convenience: return SMA, EMA, RSI, volatility for *token*."""
        history = await self.get_price_history(token, max(period * 3, 100))
        prices = [e.price for e in history]
        return {
            "sma": self.calculate_sma(prices, period),
            "ema": self.calculate_ema(prices, period),
            "rsi": self.calculate_rsi(prices, period),
            "volatility": self.calculate_volatility(prices, period),
        }

    # -- internals -----------------------------------------------------------

    async def _refresh_prices(self) -> None:
        """Fetch latest prices from Codex and update cache + history."""
        inputs = [
            {"address": t["address"], "networkId": t["networkId"]}
            for t in MONITORED_TOKENS
        ]
        try:
            results = await self._client.get_token_prices(inputs)
        except Exception:
            log.exception("price_fetch_failed")
            return

        now = time.time()
        # Build lookup by lowercase address
        addr_map: dict[str, dict[str, Any]] = {}
        for t in MONITORED_TOKENS:
            addr_map[t["address"].lower()] = t
        for r in results:
            addr = r.get("address", "").lower()
            token_info = addr_map.get(addr)
            if not token_info:
                continue
            symbol = token_info["symbol"]
            price_val = float(r.get("priceUsd", 0))
            entry = PriceEntry(
                token=symbol,
                address=token_info["address"],
                price=price_val,
                timestamp=r.get("timestamp", now),
                change_24h=0.0,  # computed below if previous cache exists
            )
            # Compute 24h change from cached value
            prev = self._cache.get(symbol)
            if prev and prev.price > 0:
                entry.change_24h = ((price_val - prev.price) / prev.price) * 100
            self._cache[symbol] = entry
            self._history[symbol].append(entry)

        self._cache_ts = now
        log.info("prices_refreshed", tokens=list(self._cache.keys()))
