"""Strategy + LLM decision node (async-safe).

Runs all registered strategies in parallel via asyncio.gather,
then feeds their signals to the DeepSeek LLM for a final decision.
"""
from __future__ import annotations

import asyncio
import importlib
import inspect
import json
import pkgutil
from datetime import datetime, timezone
from typing import Any, Protocol

import structlog
from langchain_openai import ChatOpenAI

from backend.agent.state import AgentState
from backend.config import settings

log = structlog.get_logger()


# ── Strategy protocol ──────────────────────────────────────────────────
class Strategy(Protocol):
    """Interface that every strategy in backend.strategies must satisfy."""

    name: str

    async def analyze(
        self,
        prices: dict[str, float],
        pool_data: dict,
        portfolio: dict,
    ) -> dict:
        """Return {"signal": "BUY"|"SELL"|"HOLD", "confidence": 0.0-1.0, "reason": str}."""


# ── Auto-discover strategies ───────────────────────────────────────────
_strategies: list[Strategy] = []


def _load_strategies() -> list[Strategy]:
    global _strategies
    if _strategies:
        return _strategies

    try:
        import backend.strategies as strat_pkg

        for _importer, mod_name, _ispkg in pkgutil.iter_modules(strat_pkg.__path__):
            full_name = f"backend.strategies.{mod_name}"
            try:
                mod = importlib.import_module(full_name)
            except Exception as exc:
                log.warning("strategist.import_failed", module=full_name, error=str(exc))
                continue

            for attr_name in dir(mod):
                attr = getattr(mod, attr_name)
                if (
                    inspect.isclass(attr)
                    and hasattr(attr, "analyze")
                    and hasattr(attr, "name")
                    and not attr_name.startswith("_")
                ):
                    try:
                        _strategies.append(attr())
                        log.info("strategist.strategy_loaded", name=getattr(attr, "name", attr_name))
                    except Exception as exc:
                        log.warning("strategist.instantiate_failed", name=attr_name, error=str(exc))
    except ImportError:
        log.warning("strategist.no_strategies_package")

    log.info("strategist.loaded_count", count=len(_strategies))
    return _strategies


# ── LLM client ─────────────────────────────────────────────────────────
_llm: ChatOpenAI | None = None


def _get_llm() -> ChatOpenAI:
    global _llm
    if _llm is None:
        _llm = ChatOpenAI(
            model=settings.deepseek_model,
            api_key=settings.deepseek_api_key,
            base_url=settings.deepseek_base_url,
            temperature=0.1,
            max_tokens=512,
        )
    return _llm


# ── Prompt ──────────────────────────────────────────────────────────────
_SYSTEM_PROMPT = """You are an expert DeFi trading agent on the Mantle blockchain.
You will receive:
1. Current market data (prices, pool info, signals)
2. Strategy signals with confidence scores
3. Risk management status
4. Recent trade history summary

Based on ALL the information, decide: BUY, SELL, or HOLD.

Rules:
- Only BUY if multiple strategies agree AND confidence is high (>0.6).
- SELL to take profit or cut losses when signals are bearish.
- HOLD if signals are mixed, confidence is low, or risk is borderline.
- Never trade against the risk manager's recommendation.
- Prefer stable yields over risky speculation.

Respond ONLY with valid JSON:
{
  "signal": "BUY" | "SELL" | "HOLD",
  "token_in": "<address or empty>",
  "token_out": "<address or empty>",
  "amount_in": <int wei or 0>,
  "dex": "merchant_moe" | "agni" | "",
  "reason": "<one sentence>"
}"""


def _build_user_message(state: AgentState, strategy_results: list[dict]) -> str:
    """Assemble the user message for the LLM from current state."""
    parts: list[str] = []

    parts.append("=== MARKET DATA ===")
    prices = state.get("prices", {})
    for addr, price in prices.items():
        parts.append(f"  {addr[:14]}…: ${price:.6f}")

    pool_data = state.get("pool_data", {})
    if pool_data:
        parts.append("\n=== POOL DATA ===")
        for pair, info in pool_data.items():
            tvl = info.get("tvl_usd", 0) if isinstance(info, dict) else 0
            vol = info.get("volume_24h_usd", 0) if isinstance(info, dict) else 0
            parts.append(f"  {pair}: TVL=${tvl:,.0f} Vol24h=${vol:,.0f}")

    market_signals = state.get("market_signals", [])
    if market_signals:
        parts.append("\n=== MARKET SIGNALS ===")
        for s in market_signals:
            parts.append(f"  {s}")

    parts.append("\n=== STRATEGY SIGNALS ===")
    for sr in strategy_results:
        parts.append(
            f"  [{sr.get('name')}] {sr.get('signal')} "
            f"conf={sr.get('confidence', 0):.2f} — {sr.get('reason', '')}"
        )

    parts.append(f"\n=== RISK STATUS ===")
    parts.append(f"  risk_passed: {state.get('risk_passed', False)}")
    parts.append(f"  portfolio_value: ${state.get('portfolio_value', 0):,.2f}")
    parts.append(f"  daily_pnl: ${state.get('daily_pnl', 0):,.2f}")

    # Recent trades context
    recent = state.get("recent_trades", [])
    if recent:
        parts.append(f"\n=== RECENT TRADES (last {len(recent)}) ===")
        for t in recent[-3:]:
            parts.append(
                f"  {t.get('pair','')} {t.get('signal','')} "
                f"roi={t.get('roi',0):.3f}"
            )

    return "\n".join(parts)


def _parse_llm_response(raw: str) -> dict:
    """Parse LLM JSON response, handling markdown code blocks."""
    raw = raw.strip()
    if raw.startswith("```"):
        lines = raw.split("\n")
        lines = [l for l in lines if not l.startswith("```")]
        raw = "\n".join(lines)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        import re
        match = re.search(r'\{[^{}]*"signal"[^{}]*\}', raw, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        return {"signal": "HOLD", "reason": f"Parse error: {raw[:80]}"}


# ── Main node ──────────────────────────────────────────────────────────
async def strategist_node(state: AgentState) -> dict[str, Any]:
    """LangGraph node: run strategies + LLM for final trade decision.

    Uses asyncio.gather for parallel strategy execution (no ThreadPoolExecutor).
    """
    logs: list[str] = list(state.get("logs", []))
    logs.append(f"[strategist] Starting analysis at {datetime.now(timezone.utc).isoformat()}")
    log.info("strategist.start")

    strategies = _load_strategies()
    prices = state.get("prices", {})
    pool_data = state.get("pool_data", {})
    portfolio = {
        "balances": {},
        "value_usd": state.get("portfolio_value", 0),
    }

    # ── 1. Run all strategies in parallel via asyncio.gather ─────────
    strategy_results: list[dict] = []

    async def _run_strategy(strat) -> dict:
        try:
            result = await strat.analyze(prices, pool_data, portfolio)
            signal = result.signal.value if hasattr(result.signal, "value") else str(result.signal)
            return {
                "name": getattr(strat, "name", strat.__class__.__name__),
                "signal": signal,
                "confidence": result.confidence,
                "token_in": result.token_in,
                "token_out": result.token_out,
                "amount_in": result.amount_in,
                "dex": result.dex,
                "reason": result.reason,
            }
        except Exception as exc:
            log.error("strategist.strategy_failed", name=getattr(strat, "name", "?"), error=str(exc))
            return {
                "name": getattr(strat, "name", strat.__class__.__name__),
                "signal": "HOLD",
                "confidence": 0.0,
                "token_in": "",
                "token_out": "",
                "amount_in": 0,
                "dex": "",
                "reason": f"Error: {exc}",
            }

    if strategies:
        strategy_results = await asyncio.gather(
            *[_run_strategy(s) for s in strategies]
        )
        strategy_results = list(strategy_results)

    logs.append(f"[strategist] Collected {len(strategy_results)} strategy signals")
    for sr in strategy_results:
        logs.append(
            f"  [{sr.get('name')}] signal={sr.get('signal')} "
            f"conf={sr.get('confidence', 0):.2f}"
        )

    # ── 2. If no strategies, default to HOLD ────────────────────────
    if not strategy_results:
        log.info("strategist.no_strategies", action="defaulting_to_hold")
        logs.append("[strategist] No strategies loaded — defaulting to HOLD")
        return {
            "strategy_name": "none",
            "signal": "HOLD",
            "token_in": "",
            "token_out": "",
            "amount_in": 0,
            "dex": "",
            "logs": logs,
        }

    # ── 3. Quick consensus check — skip LLM if all HOLD ─═══════════
    non_hold = [s for s in strategy_results if s.get("signal") != "HOLD"]
    if not non_hold:
        log.info("strategist.all_hold")
        logs.append("[strategist] All strategies HOLD — skipping LLM")
        return {
            "strategy_name": "consensus",
            "signal": "HOLD",
            "token_in": "",
            "token_out": "",
            "amount_in": 0,
            "dex": "",
            "logs": logs,
        }

    # ── 4. Feed to DeepSeek LLM ────────────────────────────────────
    user_msg = _build_user_message(state, strategy_results)
    logs.append("[strategist] Calling DeepSeek LLM for final decision")

    try:
        llm = _get_llm()
        response = await llm.ainvoke(
            [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_msg},
            ]
        )
        raw_content = response.content if isinstance(response.content, str) else str(response.content)
        decision = _parse_llm_response(raw_content)
        log.info("strategist.llm_decision", signal=decision.get("signal"), reason=decision.get("reason", ""))
    except Exception as exc:
        log.error("strategist.llm_failed", error=str(exc))
        logs.append(f"[strategist] LLM call failed: {exc}")
        best = max(strategy_results, key=lambda s: s.get("confidence", 0))
        decision = {
            "signal": best.get("signal", "HOLD"),
            "token_in": "",
            "token_out": "",
            "amount_in": 0,
            "dex": "merchant_moe",
            "reason": f"Fallback to {best.get('name')}: {best.get('reason', '')}",
        }

    signal = decision.get("signal", "HOLD").upper()
    if signal not in ("BUY", "SELL", "HOLD"):
        signal = "HOLD"

    result = {
        "strategy_name": decision.get("reason", "llm")[:50],
        "signal": signal,
        "token_in": decision.get("token_in", ""),
        "token_out": decision.get("token_out", ""),
        "amount_in": int(decision.get("amount_in", 0)),
        "dex": decision.get("dex", "merchant_moe"),
        "logs": logs,
        "broadcast_cn": broadcast_cn,
        "broadcast_en": broadcast_en,
    }
    logs.append(f"[strategist] Decision: {signal} — {decision.get('reason', '')}")
    # ── 5. Generate human-readable broadcast ───────────────────────
    broadcast_cn = ""
    broadcast_en = ""
    try:
        broadcast_prompt = f"""Generate a SHORT broadcast message (max 30 Chinese characters) for a crypto trading signal:
Strategy: {signal}
Reason: {decision.get("reason", "market analysis")}
Format: 因[原因]，进行了[交易对][买入/卖出]
Example: 因MACD金叉+成交量放大，Momentum策略进行了MNT/USDT买入"""

        broadcast_resp = await llm.ainvoke([
            {"role": "system", "content": "You are a trading broadcast writer. Output ONLY the broadcast text, no explanation."},
            {"role": "user", "content": broadcast_prompt},
        ])
        broadcast_cn = broadcast_resp.content if isinstance(broadcast_resp.content, str) else str(broadcast_resp.content)
        broadcast_cn = broadcast_cn.strip().strip('"').strip("'")
        broadcast_en = f"{signal} signal: {decision.get('reason', 'market analysis')[:80]}"
    except Exception:
        broadcast_cn = f"AI策略信号: {signal}"
        broadcast_en = f"AI signal: {signal}"
    
    log.info("strategist.done", **{k: v for k, v in result.items() if k != "logs"})
    return result
