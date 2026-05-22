"""Cross-DEX arbitrage strategy.

Compares the same trading pair across Merchant Moe and Agni Finance.
When the price difference exceeds estimated gas cost + slippage, the
strategy signals a buy on the cheaper DEX and a simultaneous sell on
the more expensive one.
"""
from __future__ import annotations

from typing import Dict, Tuple

import structlog

from backend.config import settings
from backend.strategies.base import BaseStrategy, Signal, StrategyResult

logger = structlog.get_logger(__name__)

# Approximate gas cost for a Mantle swap (in wei).  Mantle gas is very
# cheap; we default to 200k gas × 50 gwei.
_DEFAULT_GAS_COST_WEI = 200_000 * 50 * 10**9  # ≈ 0.01 MNT


class ArbitrageStrategy(BaseStrategy):
    """Detect price discrepancies between Merchant Moe and Agni Finance.

    Parameters:
    - ``min_profit_margin``: Minimum profit (as a fraction) after
      subtracting gas and slippage for a signal to fire (default 0.005 = 0.5 %).
    - ``slippage_pct``: Expected slippage per swap (default from settings).
    - ``gas_cost_wei``: Estimated gas cost per swap leg in wei.
    - ``max_trade_amount_wei``: Maximum trade size in wei.
    """

    def __init__(
        self,
        min_profit_margin: float = 0.005,
        slippage_pct: float | None = None,
        gas_cost_wei: int = _DEFAULT_GAS_COST_WEI,
        max_trade_amount_wei: int = 0,
    ) -> None:
        self._min_profit_margin = min_profit_margin
        self._slippage_pct = (
            slippage_pct if slippage_pct is not None else settings.slippage_tolerance_pct / 100.0
        )
        self._gas_cost_wei = gas_cost_wei
        self._max_trade_amount_wei = (
            max_trade_amount_wei if max_trade_amount_wei else int(0.05 * 10**18)
        )

    # ------------------------------------------------------------------
    # BaseStrategy interface
    # ------------------------------------------------------------------

    @property
    def name(self) -> str:  # type: ignore[override]
        return "arbitrage"

    async def analyze(
        self,
        prices: dict,
        pool_data: dict,
        portfolio: dict,
    ) -> StrategyResult:
        """Scan all pairs for cross-DEX arbitrage opportunities.

        Expected ``prices`` layout for cross-DEX comparison::

            {
                "merchant_moe": {"WETH/USDC": 1850.25, "WMNT/USDC": 1.10},
                "agni_finance": {"WETH/USDC": 1855.80, "WMNT/USDC": 1.12},
            }

        Falls back to a flat layout (``{"WETH/USDC": 1850.25}``) in which
        case the strategy can only compare against ``pool_data`` prices.
        """
        log = logger.bind(strategy=self.name)
        log.debug("analysis_start")

        dex_a = "merchant_moe"
        dex_b = "agni_finance"

        # --- normalise price layout ---
        prices_a, prices_b = self._normalise_prices(prices, dex_a, dex_b)

        if not prices_a or not prices_b:
            log.debug("no_cross_dex_prices")
            return self._hold("No cross-DEX price data available for arbitrage")

        best: StrategyResult | None = None

        # Find pairs present on both DEXes.
        common_pairs = set(prices_a.keys()) & set(prices_b.keys())
        log.debug("common_pairs", pairs=list(common_pairs))

        for pair in common_pairs:
            price_a = float(prices_a[pair])
            price_b = float(prices_b[pair])

            if price_a <= 0 or price_b <= 0:
                continue

            token_in, token_out = pair.split("/")

            result = self._evaluate_pair(
                pair=pair,
                price_a=price_a,
                price_b=price_b,
                dex_a=dex_a,
                dex_b=dex_b,
                portfolio=portfolio,
            )

            if result.signal != Signal.HOLD:
                log.info(
                    "arb_found",
                    pair=pair,
                    signal=result.signal.value,
                    confidence=round(result.confidence, 4),
                    reason=result.reason,
                )

            if best is None or result.confidence > best.confidence:
                best = result

        return best if best is not None else self._hold("No arbitrage opportunity found")

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _evaluate_pair(
        self,
        pair: str,
        price_a: float,
        price_b: float,
        dex_a: str,
        dex_b: str,
        portfolio: dict,
    ) -> StrategyResult:
        """Evaluate a single pair across two DEXes."""
        token_in, token_out = pair.split("/")

        # Determine direction: buy on the cheaper DEX, sell on the pricier one.
        if price_a < price_b:
            buy_dex, buy_price = dex_a, price_a
            sell_dex, sell_price = dex_b, price_b
        elif price_b < price_a:
            buy_dex, buy_price = dex_b, price_b
            sell_dex, sell_price = dex_a, price_a
        else:
            return self._hold(f"Prices equal on both DEXes for {pair}")

        # Raw spread as a fraction.
        spread = (sell_price - buy_price) / buy_price

        # Deduct slippage on both legs and gas cost (normalised to the
        # trade notional).
        total_slippage = 2 * self._slippage_pct  # one per swap leg
        gas_fraction = self._gas_fraction(buy_price, token_in)
        net_margin = spread - total_slippage - gas_fraction

        if net_margin < self._min_profit_margin:
            return self._hold(
                f"Spread {spread*100:.3f}% for {pair} insufficient after "
                f"slippage ({total_slippage*100:.3f}%) and gas "
                f"({gas_fraction*100:.4f}%); net {net_margin*100:.4f}%"
            )

        # Confidence: scale net margin into [0, 1].  A 5 % net margin is
        # considered "very high confidence".
        confidence = min(1.0, net_margin / 0.05)

        amount_in = self._trade_amount(confidence, portfolio, token_in)

        return StrategyResult(
            signal=Signal.BUY,
            confidence=confidence,
            token_in=token_in,
            token_out=token_out,
            amount_in=amount_in,
            dex=buy_dex,
            reason=(
                f"Arbitrage: buy {pair} on {buy_dex} at {buy_price:.6f}, "
                f"sell on {sell_dex} at {sell_price:.6f}. "
                f"Spread {spread*100:.3f}%, net margin {net_margin*100:.3f}% "
                f"after slippage & gas"
            ),
        )

    def _gas_fraction(self, price: float, token_in: str) -> str | float:
        """Express gas cost as a fraction of the trade notional.

        For simplicity we assume the gas token is MNT and that 1 MNT ≈
        ``price`` when the input token is the quote currency.  For
        non-MNT tokens we assume a flat cost in wei and convert via the
        price.
        """
        # Two swap legs of gas cost.
        total_gas = 2 * self._gas_cost_wei
        # Convert to "token units" assuming 18 decimals.
        gas_in_token = total_gas / 10**18
        # Approximate notional for max trade size.
        notional = self._max_trade_amount_wei / 10**18
        if notional <= 0:
            return 0.0
        return gas_in_token / (notional * price) if price > 0 else 0.0

    def _trade_amount(
        self,
        confidence: float,
        portfolio: dict,
        token_in: str,
    ) -> int:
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

    @staticmethod
    def _hold(reason: str) -> StrategyResult:
        return StrategyResult(
            signal=Signal.HOLD,
            confidence=0.0,
            token_in="",
            token_out="",
            amount_in=0,
            dex="merchant_moe",
            reason=reason,
        )

    @staticmethod
    def _normalise_prices(
        prices: dict,
        dex_a: str,
        dex_b: str,
    ) -> Tuple[dict, dict]:
        """Extract per-DEX price dicts from *prices*.

        If *prices* is already nested by DEX name, return the two sub-dicts.
        If it's a flat pair→price dict, check *pool_data* layout instead
        and return empty dicts when cross-DEX data is unavailable.
        """
        if dex_a in prices and dex_b in prices:
            return prices[dex_a], prices[dex_b]

        # Maybe the user passed {"merchant_moe": {...}, "agni_finance": {...}}
        # with slightly different key casing – try lower-case.
        lower = {k.lower(): v for k, v in prices.items()}
        if dex_a in lower and dex_b in lower:
            return lower[dex_a], lower[dex_b]

        # Flat layout — no cross-DEX comparison possible from prices alone.
        return {}, {}
