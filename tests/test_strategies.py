"""Tests for trading strategies."""
import pytest
from backend.strategies.base import Signal, StrategyResult
from backend.strategies.momentum import MomentumStrategy


def test_signal_enum():
    assert Signal.BUY.value == "BUY"
    assert Signal.SELL.value == "SELL"
    assert Signal.HOLD.value == "HOLD"


def test_strategy_result_validation():
    result = StrategyResult(
        signal=Signal.BUY,
        confidence=0.8,
        token_in="MNT",
        token_out="USDT",
        amount_in=1000,
        dex="merchant_moe",
        reason="Test",
    )
    assert result.confidence == 0.8
    assert result.signal == Signal.BUY


def test_strategy_result_confidence_bounds():
    with pytest.raises(ValueError):
        StrategyResult(
            signal=Signal.BUY,
            confidence=1.5,
            token_in="", token_out="", amount_in=0, dex="", reason="",
        )
    with pytest.raises(ValueError):
        StrategyResult(
            signal=Signal.BUY,
            confidence=-0.1,
            token_in="", token_out="", amount_in=0, dex="", reason="",
        )


def test_momentum_bollinger_bands():
    strategy = MomentumStrategy()
    values = [1.0, 1.1, 1.2, 1.15, 1.25, 1.3, 1.28, 1.35, 1.4, 1.38,
              1.42, 1.45, 1.48, 1.5, 1.47, 1.52, 1.55, 1.53, 1.58, 1.6]
    sma, upper, lower, bandwidth = strategy._bollinger_bands(values)
    assert lower < sma < upper
    assert bandwidth > 0
    assert upper - lower > 0


def test_momentum_confidence_calc():
    strategy = MomentumStrategy()
    conf = strategy._calc_confidence(band_width=0.08, volume_ratio=2.0)
    assert 0.0 <= conf <= 1.0
    # Higher band width + higher volume = higher confidence
    conf2 = strategy._calc_confidence(band_width=0.02, volume_ratio=1.1)
    assert conf > conf2


def test_volume_ratio():
    from backend.strategies.momentum import MomentumStrategy
    strategy = MomentumStrategy()
    # Typical volume surge
    vol = strategy._volume_ratio([100, 110, 105, 120, 150, 200])
    assert vol > 1.0
    # Equal volumes
    vol2 = strategy._volume_ratio([100, 100, 100])
    assert vol2 == 1.0
