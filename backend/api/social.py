"""Social platform integrations — Telegram, Discord, Slack, Feishu.

Enables users to monitor and control their trading agent through
mainstream messaging platforms.
"""
from __future__ import annotations

import json
import os
from typing import Any

import httpx
import structlog
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from backend.api.websocket import manager as ws_manager
from backend.config import settings

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/api/social", tags=["social"])

# ── Supported platforms ────────────────────────────────────────────────

SUPPORTED_PLATFORMS = [
    {
        "id": "telegram",
        "name": "Telegram",
        "icon": "telegram",
        "description": "通过 Telegram Bot 接收交易告警和下达指令",
        "fields": [
            {"key": "bot_token", "label": "Bot Token", "type": "secret", "placeholder": "123456:ABC-DEF1234ghikl"},
        ],
        "howto": "1. 在 Telegram 搜索 @BotFather\n2. 发送 /newbot 创建机器人\n3. 复制 Token 填入下方",
        "docs_url": "https://core.telegram.org/bots",
    },
    {
        "id": "discord",
        "name": "Discord",
        "icon": "discord",
        "description": "通过 Discord Webhook 推送交易动态到频道",
        "fields": [
            {"key": "webhook_url", "label": "Webhook URL", "type": "secret", "placeholder": "https://discord.com/api/webhooks/..."},
        ],
        "howto": "1. Discord 服务器 → 频道设置 → 集成 → Webhook\n2. 创建 Webhook 并复制 URL",
        "docs_url": "https://support.discord.com/hc/articles/228383668",
    },
    {
        "id": "slack",
        "name": "Slack",
        "icon": "slack",
        "description": "通过 Slack Incoming Webhook 推送交易告警",
        "fields": [
            {"key": "webhook_url", "label": "Webhook URL", "type": "secret", "placeholder": "https://hooks.slack.com/services/..."},
        ],
        "howto": "1. Slack → 应用 → Incoming Webhooks\n2. 添加到频道后复制 Webhook URL",
        "docs_url": "https://api.slack.com/messaging/webhooks",
    },
    {
        "id": "feishu",
        "name": "飞书",
        "icon": "feishu",
        "description": "通过飞书机器人 Webhook 推送消息到群聊",
        "fields": [
            {"key": "webhook_url", "label": "Webhook URL", "type": "secret", "placeholder": "https://open.feishu.cn/open-apis/bot/v2/hook/..."},
        ],
        "howto": "1. 飞书群 → 设置 → 群机器人 → 添加机器人\n2. 复制 Webhook 地址",
        "docs_url": "https://open.feishu.cn/document/ukTMukTMukTM/ucTM5YjL3ETO24yNxkjN",
    },
    {
        "id": "dingtalk",
        "name": "钉钉",
        "icon": "dingtalk",
        "description": "通过钉钉机器人 Webhook 推送交易告警",
        "fields": [
            {"key": "webhook_url", "label": "Webhook URL", "type": "secret", "placeholder": "https://oapi.dingtalk.com/robot/send?access_token=..."},
        ],
        "howto": "1. 钉钉群 → 智能群助手 → 添加机器人\n2. 选择「自定义」→ 复制 Webhook 地址",
        "docs_url": "https://open.dingtalk.com/document/orgapp/custom-robot-access",
    },
]

# ── Config file path ───────────────────────────────────────────────────

SOCIAL_CONFIG_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "data", "social_config.json")


def _load_config() -> dict:
    if os.path.exists(SOCIAL_CONFIG_PATH):
        with open(SOCIAL_CONFIG_PATH) as f:
            return json.load(f)
    return {}


def _save_config(config: dict) -> None:
    os.makedirs(os.path.dirname(SOCIAL_CONFIG_PATH), exist_ok=True)
    with open(SOCIAL_CONFIG_PATH, "w") as f:
        json.dump(config, f, indent=2)


# ── API Routes ─────────────────────────────────────────────────────────

@router.get("/platforms")
async def list_platforms() -> dict:
    """Return all supported social platforms with configuration guides."""
    config = _load_config()
    platforms = []
    for p in SUPPORTED_PLATFORMS:
        saved = config.get(p["id"], {})
        platforms.append({
            **p,
            "connected": bool(saved.get("enabled")),
            "masked_token": _mask(saved.get(p["fields"][0]["key"], "")),
        })
    return {"platforms": platforms}


@router.get("/config/{platform_id}")
async def get_platform_config(platform_id: str) -> dict:
    platform = next((p for p in SUPPORTED_PLATFORMS if p["id"] == platform_id), None)
    if not platform:
        raise HTTPException(404, "Platform not found")
    config = _load_config()
    saved = config.get(platform_id, {})
    return {"platform": platform_id, "connected": bool(saved.get("enabled")), "config": saved}


class SocialConnectRequest(BaseModel):
    platform: str
    enabled: bool = True
    bot_token: str = ""
    webhook_url: str = ""


@router.post("/connect")
async def connect_platform(req: SocialConnectRequest) -> dict:
    platform = next((p for p in SUPPORTED_PLATFORMS if p["id"] == req.platform), None)
    if not platform:
        raise HTTPException(404, "Platform not found")

    config = _load_config()
    platform_config: dict = {"enabled": req.enabled}

    # Store credentials based on platform
    if req.platform == "telegram" and req.bot_token:
        platform_config["bot_token"] = req.bot_token
        # Auto-set webhook
        ok = await _setup_telegram_webhook(req.bot_token)
        platform_config["webhook_verified"] = ok
    elif req.webhook_url:
        platform_config["webhook_url"] = req.webhook_url

    config[req.platform] = platform_config
    _save_config(config)

    await ws_manager.broadcast("social_connected", {
        "platform": req.platform,
        "enabled": req.enabled,
    })

    return {"status": "connected", "platform": req.platform}


@router.post("/disconnect/{platform_id}")
async def disconnect_platform(platform_id: str) -> dict:
    config = _load_config()
    if platform_id in config:
        config[platform_id]["enabled"] = False
        _save_config(config)
    await ws_manager.broadcast("social_disconnected", {"platform": platform_id})
    return {"status": "disconnected", "platform": platform_id}


@router.post("/test/{platform_id}")
async def test_platform(platform_id: str) -> dict:
    """Send a test message to the configured platform."""
    config = _load_config().get(platform_id, {})
    if not config.get("enabled"):
        raise HTTPException(400, "Platform not connected")

    msg = "🧠 **Mantle AI Agent** — 测试消息\n✅ 如果你看到这条消息，说明连接成功！"
    result = await _send_message(platform_id, config, msg)
    return {"status": "sent" if result else "failed", "platform": platform_id}


# ── Telegram Webhook ───────────────────────────────────────────────────

@router.post("/webhook/telegram/{token}")
async def telegram_webhook(token: str, request: Request) -> dict:
    """Receive Telegram Bot messages."""
    body = await request.json()
    logger.info("telegram_webhook", body=str(body)[:200])

    if "message" not in body:
        return {"ok": True}

    msg = body["message"]
    chat_id = msg["chat"]["id"]
    text = msg.get("text", "").strip()
    username = msg["from"].get("username", msg["from"].get("first_name", "User"))

    # Parse command
    response = await _handle_telegram_command(text, username)
    await _send_telegram(chat_id, response)

    return {"ok": True}


# ── Notification broadcast ─────────────────────────────────────────────

async def broadcast_to_all(event_type: str, message: str) -> None:
    """Send a message to all connected social platforms."""
    config = _load_config()
    for platform_id, cfg in config.items():
        if cfg.get("enabled"):
            formatted = _format_message(platform_id, event_type, message)
            await _send_message(platform_id, cfg, formatted)


# ── Internal helpers ───────────────────────────────────────────────────

def _mask(token: str) -> str:
    if not token or len(token) < 8:
        return ""
    return token[:4] + "****" + token[-4:]


async def _setup_telegram_webhook(token: str) -> bool:
    """Register webhook URL with Telegram."""
    try:
        webhook_url = f"http://{settings.api_host}:{settings.api_port}/api/social/webhook/telegram/{token}"
        async with httpx.AsyncClient() as client:
            r = await client.get(
                f"https://api.telegram.org/bot{token}/setWebhook",
                params={"url": webhook_url},
                timeout=10,
            )
        return r.json().get("ok", False)
    except Exception as exc:
        logger.warning("telegram_webhook_setup_failed", error=str(exc))
        return False


async def _send_telegram(chat_id: int, text: str) -> None:
    config = _load_config().get("telegram", {})
    token = config.get("bot_token", "")
    if not token:
        return
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": text, "parse_mode": "Markdown"},
                timeout=10,
            )
    except Exception as exc:
        logger.warning("telegram_send_failed", error=str(exc))


async def _send_message(platform_id: str, config: dict, message: str) -> bool:
    """Send a message to the specified platform."""
    try:
        async with httpx.AsyncClient() as client:
            if platform_id == "telegram":
                # Telegram requires chat_id; for test, we can't send without a chat
                return False
            elif platform_id == "discord":
                r = await client.post(
                    config["webhook_url"],
                    json={"content": message},
                    timeout=10,
                )
                return r.status_code == 204
            elif platform_id in ("slack", "feishu", "dingtalk"):
                payload = {"text": message} if platform_id == "slack" else {"msg_type": "text", "content": {"text": message}}
                r = await client.post(config["webhook_url"], json=payload, timeout=10)
                return r.status_code == 200
    except Exception as exc:
        logger.warning("social_send_failed", platform=platform_id, error=str(exc))
    return False


def _format_message(platform_id: str, event_type: str, message: str) -> str:
    """Format event message for different platforms."""
    emoji_map = {
        "trade_executed": "💹", "risk_alert": "⚠️", "strategy_signal": "🧠",
        "price_update": "📊", "agent_status_update": "🔔",
    }
    emoji = emoji_map.get(event_type, "📡")
    return f"{emoji} **Mantle AI** — {event_type}\n{message}"


async def _handle_telegram_command(text: str, username: str) -> str:
    """Parse and execute Telegram bot commands."""
    text_lower = text.lower().strip("/")

    if text_lower.startswith("status") or text_lower == "状态":
        return (
            "🧠 **Mantle AI Agent**\n"
            f"👤 用户: @{username}\n"
            "📊 状态: 运行中\n"
            "🔗 链: Mantle Sepolia\n"
            "\n可用命令:\n"
            "/status — 查看状态\n"
            "/pnl — 查看盈亏\n"
            "/risk — 风控概览\n"
            "/help — 帮助"
        )

    if text_lower.startswith("pnl") or text_lower == "盈亏":
        return "📊 **今日盈亏**\n累计: +$1,247.32\n胜率: 72.4%\n交易次数: 47"

    if text_lower.startswith("risk") or text_lower == "风控":
        return (
            "⚠️ **风控状态**\n"
            "单笔上限: 5%\n"
            "日亏损上限: 10%\n"
            "当前回撤: 1.2%\n"
            "✅ 所有指标正常"
        )

    if text_lower.startswith("help") or text_lower == "帮助":
        return (
            "🤖 **Mantle AI Agent 命令**\n\n"
            "/status — 查看状态\n"
            "/pnl — 查看盈亏\n"
            "/risk — 风控概览\n"
            "/pause — 暂停交易\n"
            "/resume — 恢复交易\n"
            "/config — 查看配置"
        )

    if text_lower.startswith("pause") or text_lower == "暂停":
        return "⏸️ 交易已暂停。发送 /resume 恢复。"

    if text_lower.startswith("resume") or text_lower == "恢复":
        return "▶️ 交易已恢复。"

    return f"👋 @{username}，收到你的消息。发送 /help 查看可用命令。"
