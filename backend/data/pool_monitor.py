"""Pool liquidity monitoring for configured trading pairs on Mantle."""
from __future__ import annotations

import asyncio
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any

import structlog

from backend.config import settings
from backend.data.codex_client import CodexClient, MANTLE_NETWORK_ID

log = structlog.get_logger()

# Default pairs to monitor: WETH/WMNT, WUSDT/WMNT, WUSDC/WMNT
# These will be resolved to actual pair addresses via the Codex API.
DEFAULT_PAIR_CONFIGS: list[dict[str, str]] = [
    {"token_a": settings.weth_address, "token_b": settings.wmnt_address},
    {"token_a": settings.wusdt_address, "token_b": settings.wmnt_address},
    {"token_a": settings.wusdc_address, "token_b": settings.wmnt_address},
]

POOL_CACHE_TTL = 60  # seconds
VOLUME_HISTORY_MAX = 100
VOLUME_SPIKE_THRESHOLD = 2.5  # 2.5x average = spike


@dataclass
class PoolData:
    """Snapshot of pool metrics."""

    pair_address: str
    network_id: int
    token0: dict[str, Any]
    token1: dict[str, Any]
    liquidity: float
    volume24: float
    price: float
    price_change_24: float
    timestamp: float = field(default_factory=time.time)


@dataclass
class VolumeSnapshot:
    """A single volume observation for spike detection."""

    volume: float
    timestamp: float


class PoolMonitor:
    """Monitors TVL, volume, and fees for configured trading pairs."""

    def __init__(self, client: CodexClient | None = None) -> None:
        self._client = client or CodexClient()
        # pair_address -> PoolData
        self._pool_cache: dict[str, PoolData] = {}
        # pair_address -> deque of VolumeSnapshot
        self._volume_history: dict[str, deque[VolumeSnapshot]] = {}
        self._cache_ts: float = 0.0
        self._lock = asyncio.Lock()
        # Resolved pair addresses (populated on first refresh)
        self._resolved_pairs: list[dict[str, str]] = []

    # -- public API ----------------------------------------------------------

    async def get_pool_data(
        self, token_a: str, token_b: str
    ) -> PoolData | None:
        """Get pool data for a token pair.
        
        Searches for pairs containing both tokens among monitored pools.
        """
        pools = await self.get_all_monitored_pools()
        token_a_lower = token_a.lower()
        token_b_lower = token_b.lower()

        for pool in pools:
            t0 = (pool.token0.get("address") or "").lower()
            t1 = (pool.token1.get("address") or "").lower()
            if (t0 == token_a_lower and t1 == token_b_lower) or (
                t0 == token_b_lower and t1 == token_a_lower
            ):
                return pool

        # Not in cache — try to discover the pair directly
        return await self._fetch_pair_for_tokens(token_a, token_b)

    async def get_all_monitored_pools(self) -> list[PoolData]:
        """Return cached data for all monitored pools, refreshing if stale."""
        async with self._lock:
            now = time.time()
            if now - self._cache_ts < POOL_CACHE_TTL and self._pool_cache:
                return list(self._pool_cache.values())
            await self._refresh_all_pools()
            return list(self._pool_cache.values())

    async def detect_volume_spike(
        self, pair_address: str, threshold: float = VOLUME_SPIKE_THRESHOLD
    ) -> dict[str, Any] | None:
        """Detect if the latest volume is *threshold*× the rolling average.
        
        Returns spike info dict or ``None`` if no spike detected.
        """
        history = self._volume_history.get(pair_address)
        if not history or len(history) < 5:
            return None

        volumes = [s.volume for s in history]
        avg_volume = sum(volumes[:-1]) / len(volumes[:-1])
        latest = volumes[-1]

        if avg_volume <= 0:
            return None

        ratio = latest / avg_volume
        if ratio >= threshold:
            return {
                "pair_address": pair_address,
                "latest_volume": latest,
                "average_volume": avg_volume,
                "ratio": ratio,
                "threshold": threshold,
                "timestamp": history[-1].timestamp,
            }
        return None

    # -- internals -----------------------------------------------------------

    async def _refresh_all_pools(self) -> None:
        """Refresh metadata for all configured/resolved pairs."""
        # Resolve pair addresses if not done yet
        if not self._resolved_pairs:
            await self._resolve_pairs()

        for pair_cfg in self._resolved_pairs:
            try:
                metadata = await self._client.get_pair_metadata(
                    pair_cfg["pair_address"], MANTLE_NETWORK_ID
                )
                if metadata:
                    pool = self._metadata_to_pool(metadata)
                    self._pool_cache[pool.pair_address] = pool
                    # Track volume for spike detection
                    if pool.pair_address not in self._volume_history:
                        self._volume_history[pool.pair_address] = deque(
                            maxlen=VOLUME_HISTORY_MAX
                        )
                    self._volume_history[pool.pair_address].append(
                        VolumeSnapshot(volume=pool.volume24, timestamp=pool.timestamp)
                    )
            except Exception:
                log.exception(
                    "pool_refresh_failed", pair=pair_cfg.get("pair_address")
                )

        self._cache_ts = time.time()
        log.info("pools_refreshed", count=len(self._pool_cache))

    async def _resolve_pairs(self) -> None:
        """Resolve token pair configs to actual pair addresses via listPairs."""
        for cfg in DEFAULT_PAIR_CONFIGS:
            try:
                pairs = await self._client.list_pairs_for_token(
                    cfg["token_a"], MANTLE_NETWORK_ID
                )
                # Find a pair that also contains token_b
                for pair_result in pairs:
                    pair = pair_result.get("pair", {})
                    t0 = (pair.get("token0") or "").lower()
                    t1 = (pair.get("token1") or "").lower()
                    tb = cfg["token_b"].lower()
                    if tb in (t0, t1):
                        self._resolved_pairs.append(
                            {
                                "pair_address": pair["address"],
                                "token_a": cfg["token_a"],
                                "token_b": cfg["token_b"],
                            }
                        )
                        break
            except Exception:
                log.exception("pair_resolve_failed", config=cfg)

    async def _fetch_pair_for_tokens(
        self, token_a: str, token_b: str
    ) -> PoolData | None:
        """Discover and fetch a single pair for two tokens."""
        try:
            pairs = await self._client.list_pairs_for_token(
                token_a, MANTLE_NETWORK_ID
            )
            for pair_result in pairs:
                pair = pair_result.get("pair", {})
                t0 = (pair.get("token0") or "").lower()
                t1 = (pair.get("token1") or "").lower()
                if token_b.lower() in (t0, t1):
                    metadata = await self._client.get_pair_metadata(
                        pair["address"], MANTLE_NETWORK_ID
                    )
                    if metadata:
                        return self._metadata_to_pool(metadata)
        except Exception:
            log.exception("pair_fetch_failed", token_a=token_a, token_b=token_b)
        return None

    @staticmethod
    def _metadata_to_pool(metadata: dict[str, Any]) -> PoolData:
        """Convert Codex pairMetadata response to a PoolData."""
        return PoolData(
            pair_address=metadata.get("pairAddress", ""),
            network_id=metadata.get("networkId", MANTLE_NETWORK_ID),
            token0=metadata.get("token0", {}),
            token1=metadata.get("token1", {}),
            liquidity=float(metadata.get("liquidity", 0) or 0),
            volume24=float(metadata.get("volume24", 0) or 0),
            price=float(metadata.get("price", 0) or 0),
            price_change_24=float(metadata.get("priceChange24", 0) or 0),
        )
