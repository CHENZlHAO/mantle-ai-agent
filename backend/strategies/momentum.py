"""Momentum / Breakout strategy using Bollinger Bands.

Detects price breakouts above the upper Bollinger Band (BUY) or
breakdowns below the lower band (SELL).  Volume amplification is used
to boost confidence when the breakout is confirmed by a volume surge.
"""
from __future__ import annotations

import math
from collections import deque
from typing import Deque, Dict, List, Tuple

import structlog

from backend.config import settings
from backend.strategies.base import BaseStrategy, Signal, StrategyResult

logger = structlog.get_logger(__name__)


class MomentumStrategy(BaseStrategy):
    """Bollinger-Bands breakout with volume confirmation.

    Parameters:
    - ``bb_period``: Look-back window for the moving average (default 20).
    - ``bb_std_dev``: Number of standard deviations for the bands (default 2).
    - ``volume_surge_ratio``: Minimum ratio of current volume to average
      volume to confirm a breakout (default 1.5×).
    - ``max_trade_amount_wei``: Hard cap per trade (in wei).
    """

    def __init__(
        self,
        bb_period: int = 20,
        bb_std_dev: float = 2.0,
        volume_surge_ratio: float = 1.5,
        max_trade_amount_wei: int = 0,
    ) -> None:
        self._bb_period = bb_period
        self._bb_std_dev = bb_std_dev
        self._volume_surge_ratio = volume_surge_ratio

        if max_trade_amount_wei:
            self._max_trade_amount_wei = max_trade_amount_wei
        else:
            self._max_trade_amount_wei = int(0.05 * 10**18)

        # Rolling price & volume history keyed by pair.
        self._price_history: Dict[str, Deque[float]] = {}
        self._volume_history: Dict[str, Deque[float]] = {}

    # ------------------------------------------------------------------
    # BaseStrategy interface
    # ------------------------------------------------------------------

    @property
    def name(self) -> str:  # type: ignore[override]
        return "momentum"

    async def analyze(
        self,
        prices: dict,
        pool_data: dict,
        portfolio: dict,
    ) -> StrategyResult:
        """Evaluate every tracked pair and return the strongest signal."""
        log = logger.bind(strategy=self.name, pairs=list(prices.keys()))
        log.debug("analysis_start")

        best: StrategyResult | None = None

        for pair, price in prices.items():
            if not isinstance(price, (int, float)) or price <= 0:
                continue

            # --- update price history ---
            history = self._price_history.setdefault(
                pair, deque(maxlen=self._bb_period)
            )
            history.append(float(price))

            if len(history) < self._bb_period:
                log.debug(
                    "insufficient_history",
                    pair=pair,
                    have=len(history),
                    need=self._bb_period,
                )
                continue

            # --- update volume history from pool_data ---
            volume = self._extract_volume(pool_data, pair)
            vol_hist = self._volume_history.setdefault(
                pair, deque(maxlen=self._bb_period)
            )
            if volume > 0:
                vol_hist.append(volume)

            # --- compute Bollinger Bands ---
            sma, upper, lower, band_width = self._bollinger_bands(list(history))
            volume_ratio = self._volume_ratio(list(vol_hist))

            log.debug(
                "bb_check",
                pair=pair,
                price=price,
                sma=round(sma, 6),
                upper=round(upper, 6),
                lower=round(lower, 6),
                band_width_pct=round(band_width * 100, 3),
                volume_ratio=round(volume_ratio, 2),
            )

            token_in, token_out = pair.split("/")

            # --- breakout detection ---
            if price > upper and volume_ratio >= self._volume_surge_ratio:
                # Upper band breakout with volume surge → BUY (ride momentum up)
                confidence = self._calc_confidence(band_width, volume_ratio)
                amount_in = self._trade_amount(confidence, portfolio, token_in)
                result = StrategyResult(
                    signal=Signal.BUY,
                    confidence=confidence,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=amount_in,
                    dex="merchant_moe",
                    reason=(
                        f"Upper BB breakout: price {price:.4f} > upper {upper:.4f} "
                        f"with volume surge {volume_ratio:.2f}× (band width "
                        f"{band_width*100:.2f}%)"
                    ),
                )
                log.info(
                    "signal",
                    pair=pair,
                    signal="BUY",
                    confidence=round(confidence, 3),
                )

            elif price < lower:
                # Lower band breakdown → SELL (momentum is downward)
                confidence = self._calc_confidence(band_width, volume_ratio)
                amount_in = self._trade_amount(confidence, portfolio, token_in)
                result = StrategyResult(
                    signal=Signal.SELL,
                    confidence=confidence,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=amount_in,
                    dex="merchant_moe",
                    reason=(
                        f"Lower BB breakdown: price {price:.4f} < lower {lower:.4f} "
                        f"(band width {band_width*100:.2f}%)"
                    ),
                )
                log.info(
                    "signal",
                    pair=pair,
                    signal="SELL",
                    confidence=round(confidence, 3),
                )
            else:
                result = StrategyResult(
                    signal=Signal.HOLD,
                    confidence=0.0,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=0,
                    dex="merchant_moe",
                    reason=(
                        f"Price {price:.4f} within Bollinger Bands "
                        f"[{lower:.4f}, {upper:.4f}]; no breakout"
                    ),
                )

            if best is None or result.confidence > best.confidence:
                best = result

        if best is not None:
            return best

        return StrategyResult(
            signal=Signal.HOLD,
            confidence=0.0,
            token_in="",
            token_out="",
            amount_in=0,
            dex="merchant_moe",
            reason="No pair had sufficient data for momentum analysis",
        )

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _bollinger_bands(
        values: List[float],
        num_std: float = 2.0,
    ) -> Tuple[float, float, float, float]:
        """Return (sma, upper_band, lower_band, bandwidth_fraction).

        *bandwidth_fraction* is ``(upper - lower) / sma`` so it is a
        dimensionless measure of volatility.
        """
        n = len(values)
        sma = sum(values) / n
        variance = sum((v - sma) ** 2 for v in values) / n
        std = math.sqrt(variance)
        upper = sma + num_std * std
        lower = sma - num_std * std
        bandwidth = (upper - lower) / sma if sma else 0.0
        return sma, upper, lower, bandwidth

    @staticmethod
    def _volume_ratio(volumes: List[float]) -> float:
        """Current volume ÷ average volume (1.0 if insufficient data)."""
        if len(volumes) < 2:
            return 1.0
        avg = sum(volumes[:-1]) / len(volumes[:-1])
        if avg <= 0:
            return 1.0
        return volumes[-1] / avg

    @staticmethod
    def _extract_volume(pool_data: dict, pair: str) -> float:
        """Pull the latest volume figure for *pair* from pool_data.

        Supports several common layouts:
        - ``{"WETH/USDC": {"volume_24h": 12345}}``
        - ``{"volumes": {"WETH/USDC": 12345}}``
        - ``{"volume_24h": 12345}`` (single-pair shorthand)
        """
        if pair in pool_data:
            entry = pool_data[pair]
            if isinstance(entry, dict):
                return float(entry.get("volume_24h", entry.get("volume", 0)))
            return float(entry)

        volumes = pool_data.get("volumes", {})
        if pair in volumes:
            return float(volumes[pair])

        return float(pool_data.get("volume_24h", 0))

    def _calc_confidence(self, band_width: float, volume_ratio: float) -> float:
        """Confidence from band width and volume amplification.

        A wider band means stronger breakout; higher volume ratio means
        more conviction.  The two factors are combined multiplicatively
        and clamped to [0, 1].
        """
        # Band-width factor: normalise to a 0-1 range assuming 10% is
        # "very wide".
        bw_factor = min(1.0, band_width / 0.10)
        # Volume factor: normalise so that 3× average volume → 1.0.
        vol_factor = min(1.0, (volume_ratio - 1.0) / 2.0) if volume_ratio > 1.0 else 0.0
        raw = 0.5 * bw_factor + 0.5 * vol_factor
        return max(0.1, min(1.0, raw))

    def _trade_amount(
        self,
        confidence: float,
        portfolio: dict,
        token_in: str,
    ) -> int:
        """Scale trade size with confidence, capped at available balance."""
        raw = int(self._max_trade_amount_wei * confidence)
        balance = self._token_balance(portfolio, token_in)
        if balance > 0:
            return min(raw, balance)
        return raw

    @staticmethod
    def _token_balance(portfolio: dict, token: str) -> int:
        balances = portfolio.get("balances", portfolio)
        value = balances.get(token, 0)
        return int(value) if value else 0
