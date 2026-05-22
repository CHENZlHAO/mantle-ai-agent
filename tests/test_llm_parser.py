"""Tests for LLM response parsing."""
from backend.agent.nodes.strategist import _parse_llm_response


def test_parse_valid_json():
    result = _parse_llm_response(
        '{"signal": "BUY", "token_in": "0xabc", "token_out": "0xdef", "amount_in": 5000, "dex": "merchant_moe", "reason": "Momentum breakout"}'
    )
    assert result["signal"] == "BUY"
    assert result["token_in"] == "0xabc"
    assert result["reason"] == "Momentum breakout"


def test_parse_markdown_block():
    result = _parse_llm_response(
        '```json\n{"signal": "SELL", "token_in": "", "token_out": "", "amount_in": 0, "dex": "", "reason": "No opportunity"}\n```'
    )
    assert result["signal"] == "SELL"
    assert result["reason"] == "No opportunity"


def test_parse_invalid_json():
    result = _parse_llm_response("This is not JSON at all")
    assert result["signal"] == "HOLD"
    assert "Parse error" in result.get("reason", "")


def test_parse_extracts_signal():
    result = _parse_llm_response(
        'Some text before {"signal": "HOLD", "reason": "Mixed signals"} and after'
    )
    assert result["signal"] == "HOLD"
