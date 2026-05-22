"""Mean Reversion strategy.

Signals trades when the current price deviates significantly from its
moving average, expecting the price to revert back to the mean.
"""
from __future__ import annotations

import math
from collections import deque
from typing import Deque, Dict, List

import structlog

from backend.config import settings
from backend.strategies.base import BaseStrategy, Signal, StrategyResult

logger = structlog.get_logger(__name__)


class MeanReversionStrategy(BaseStrategy):
    """Mean Reversion using SMA and EMA.

    Parameters (read from ``settings`` or constructor kwargs):
    - ``sma_period``: Number of periods for the Simple Moving Average.
    - ``deviation_threshold``: Fraction (e.g. 0.02 = 2 %) the price must
      deviate from the SMA before a signal is generated.
    - ``min_confidence``: Floor for confidence so signals are never trivially
      low.
    - ``max_trade_amount_wei``: Maximum amount per trade (in wei).
    """

    def __init__(
        self,
        sma_period: int = 20,
        deviation_threshold: float = 0.02,
        min_confidence: float = 0.3,
        max_trade_amount_wei: int = 0,
    ) -> None:
        self._sma_period = sma_period
        self._deviation_threshold = deviation_threshold
        self._min_confidence = min_confidence

        # Default max trade: 5 % of a "standard" 1 MNT balance expressed in
        # wei (18 decimals).  This is a heuristic; the risk manager will cap
        # further based on actual portfolio.
        if max_trade_amount_wei:
            self._max_trade_amount_wei = max_trade_amount_wei
        else:
            self._max_trade_amount_wei = int(
                0.05 * 10**18  # 0.05 MNT in wei
            )

        # Rolling price history keyed by pair, e.g. "WETH/USDC".
        self._price_history: Dict[str, Deque[float]] = {}

    # ------------------------------------------------------------------
    # BaseStrategy interface
    # ------------------------------------------------------------------

    @property
    def name(self) -> str:  # type: ignore[override]
        return "mean_reversion"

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

            history = self._price_history.setdefault(pair, deque(maxlen=self._sma_period))
            history.append(float(price))

            if len(history) < self._sma_period:
                log.debug("insufficient_history", pair=pair, have=len(history), need=self._sma_period)
                continue

            sma = self._sma(list(history))
            ema = self._ema(list(history))

            # Blend SMA and EMA (60/40) for a smoother mean estimate.
            blended_mean = 0.6 * sma + 0.4 * ema
            deviation = (price - blended_mean) / blended_mean

            log.debug(
                "deviation_check",
                pair=pair,
                price=price,
                sma=round(sma, 6),
                ema=round(ema, 6),
                deviation_pct=round(deviation * 100, 3),
            )

            token_in, token_out = pair.split("/")

            if deviation < -self._deviation_threshold:
                # Price is *below* the mean → BUY, expecting reversion up.
                confidence = self._calc_confidence(deviation)
                amount_in = self._trade_amount(confidence, portfolio, token_in)
                result = StrategyResult(
                    signal=Signal.BUY,
                    confidence=confidence,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=amount_in,
                    dex="merchant_moe",
                    reason=(
                        f"Price {price:.4f} is {abs(deviation)*100:.2f}% below "
                        f"SMA {sma:.4f} (EMA {ema:.4f}); expecting mean reversion UP"
                    ),
                )
                log.info("signal", pair=pair, signal="BUY", confidence=round(confidence, 3))
            elif deviation > self._deviation_threshold:
                # Price is *above* the mean → SELL, expecting reversion down.
                confidence = self._calc_confidence(deviation)
                amount_in = self._trade_amount(confidence, portfolio, token_in)
                result = StrategyResult(
                    signal=Signal.SELL,
                    confidence=confidence,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=amount_in,
                    dex="merchant_moe",
                    reason=(
                        f"Price {price:.4f} is {deviation*100:.2f}% above "
                        f"SMA {sma:.4f} (EMA {ema:.4f}); expecting mean reversion DOWN"
                    ),
                )
                log.info("signal", pair=pair, signal="SELL", confidence=round(confidence, 3))
            else:
                result = StrategyResult(
                    signal=Signal.HOLD,
                    confidence=0.0,
                    token_in=token_in,
                    token_out=token_out,
                    amount_in=0,
                    dex="merchant_moe",
                    reason=(
                        f"Price {price:.4f} within ±{self._deviation_threshold*100:.1f}% "
                        f"of mean {blended_mean:.4f}; no reversion signal"
                    ),
                )

            if best is None or result.confidence > best.confidence:
                best = result

        if best is not None:
            return best

        # Fallback: no pair had enough history.
        return StrategyResult(
            signal=Signal.HOLD,
            confidence=0.0,
            token_in="",
            token_out="",
            amount_in=0,
            dex="merchant_moe",
            reason="No pair had sufficient price history for mean reversion analysis",
        )

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _sma(values: List[float]) -> float:
        """Simple Moving Average."""
        return sum(values) / len(values)

    @staticmethod
    def _ema(values: List[float], smoothing: float = 2.0) -> float:
        """Exponential Moving Average (full-period EMA seed = SMA)."""
        period = len(values)
        multiplier = smoothing / (period + 1)
        ema = sum(values[:period]) / period  # seed with SMA
        for price in values[period:]:
            ema = (price - ema) * multiplier + ema
        # Run EMA over the whole series starting from the seed.
        ema = sum(values) / period
        for price in values:
            ema = (price - ema) * multiplier + ema
        return ema

    def _calc_confidence(self, deviation: float) -> float:
        """Map deviation magnitude to a 0–1 confidence score.

        Uses a sigmoid-like curve so that:
        - At exactly the threshold confidence ≈ 0.5
        - At 2× threshold confidence ≈ 0.88
        - Asymptotically approaches 1.0
        """
        abs_dev = abs(deviation)
        # Scale so that threshold → ~0.5
        x = abs_dev / self._deviation_threshold
        raw = 1.0 / (1.0 + math.exp(-1.5 * (x - 1.0)))
        return max(self._min_confidence, min(1.0, raw))

    def _trade_amount(
        self,
        confidence: float,
        portfolio: dict,
        token_in: str,
    ) -> int:
        """Determine trade size in wei.

        Scales linearly with confidence up to ``_max_trade_amount_wei``, but
        never exceeds the available balance for the input token.
        """
        raw_amount = int(self._max_trade_amount_wei * confidence)

        # Try to cap at actual balance.
        balance = self._token_balance(portfolio, token_in)
        if balance > 0:
            return min(raw_amount, balance)
        return raw_amount

    @staticmethod
    def _token_balance(portfolio: dict, token: str) -> int:
        """Extract the wei balance for *token* from the portfolio dict.

        Supports nested ``{"balances": {"WETH": 1234, ...}}`` or flat
        ``{"WETH": 1234}`` layouts.
        """
        balances = portfolio.get("balances", portfolio)
        value = balances.get(token, 0)
        return int(value) if value else 0
