"""Strategy registry — singleton catalogue of all available strategies.

Usage::

    from backend.strategies.registry import StrategyRegistry

    registry = StrategyRegistry()
    all_strategies = registry.all()
    mr = registry.get("mean_reversion")
"""
from __future__ import annotations

from typing import Dict, List, Optional

import structlog

from backend.strategies.base import BaseStrategy

logger = structlog.get_logger(__name__)


class StrategyRegistry:
    """Singleton registry that holds every registered :class:`BaseStrategy`.

    The first instantiation registers the built-in strategies
    (mean_reversion, momentum, arbitrage).  Subsequent calls to
    ``StrategyRegistry()`` return the same instance.
    """

    _instance: Optional["StrategyRegistry"] = None
    _initialized: bool = False

    def __new__(cls) -> "StrategyRegistry":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self) -> None:
        if StrategyRegistry._initialized:
            return
        StrategyRegistry._initialized = True

        self._strategies: Dict[str, BaseStrategy] = {}
        self._register_builtins()
        logger.info(
            "registry_ready",
            count=len(self._strategies),
            names=list(self._strategies.keys()),
        )

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def register(self, strategy: BaseStrategy) -> None:
        """Add a strategy to the registry.

        Raises :class:`ValueError` if a strategy with the same name is
        already registered.
        """
        name = strategy.name
        if name in self._strategies:
            raise ValueError(
                f"Strategy '{name}' is already registered; "
                f"call unregister('{name}') first to replace it"
            )
        self._strategies[name] = strategy
        logger.debug("strategy_registered", name=name)

    def unregister(self, name: str) -> None:
        """Remove a strategy by name.  Raises :class:`KeyError` if missing."""
        if name not in self._strategies:
            raise KeyError(f"No strategy registered with name '{name}'")
        del self._strategies[name]
        logger.debug("strategy_unregistered", name=name)

    def get(self, name: str) -> BaseStrategy:
        """Return a strategy by name.  Raises :class:`KeyError` if missing."""
        try:
            return self._strategies[name]
        except KeyError:
            available = ", ".join(sorted(self._strategies)) or "(none)"
            raise KeyError(
                f"No strategy '{name}'; available: {available}"
            ) from None

    def all(self) -> List[BaseStrategy]:
        """Return all registered strategies in registration order."""
        return list(self._strategies.values())

    def names(self) -> List[str]:
        """Return the names of all registered strategies."""
        return list(self._strategies.keys())

    def has(self, name: str) -> bool:
        """Check whether a strategy is registered."""
        return name in self._strategies

    def clear(self) -> None:
        """Remove all strategies (useful for testing)."""
        self._strategies.clear()
        logger.debug("registry_cleared")

    # ------------------------------------------------------------------
    # Internals
    # ------------------------------------------------------------------

    def _register_builtins(self) -> None:
        """Lazily import and register the built-in strategies."""
        # Import here to avoid circular imports at module level.
        from backend.strategies.arbitrage import ArbitrageStrategy
        from backend.strategies.mean_reversion import MeanReversionStrategy
        from backend.strategies.momentum import MomentumStrategy

        self.register(MeanReversionStrategy())
        self.register(MomentumStrategy())
        self.register(ArbitrageStrategy())
