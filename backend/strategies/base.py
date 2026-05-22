"""Abstract base class for all trading strategies."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum


class Signal(Enum):
    """Trading signal direction."""

    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"


@dataclass
class StrategyResult:
    """Result returned by a strategy after analysis."""

    signal: Signal
    confidence: float  # 0.0 to 1.0
    token_in: str
    token_out: str
    amount_in: int  # wei
    dex: str  # "merchant_moe" or "agni_finance"
    reason: str

    def __post_init__(self) -> None:
        if not 0.0 <= self.confidence <= 1.0:
            raise ValueError(
                f"confidence must be between 0.0 and 1.0, got {self.confidence}"
            )


class BaseStrategy(ABC):
    """Abstract base that every strategy must implement."""

    @abstractmethod
    async def analyze(
        self,
        prices: dict,
        pool_data: dict,
        portfolio: dict,
    ) -> StrategyResult:
        """Run strategy analysis and return a trading signal.

        Parameters
        ----------
        prices:
            Current price data keyed by token pair, e.g.
            ``{"WETH/USDC": 1850.25, ...}``.
        pool_data:
            DEX pool information (liquidity, volume, reserves, etc.).
        portfolio:
            Current wallet holdings and balances.
        """
        ...

    @abstractmethod
    def name(self) -> str:
        """Human-readable strategy name."""
        ...
