import { useEffect, useRef, useState, useCallback } from "react";
import { useAgentStore } from "./useAgent";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/agent";
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const RECONNECT_BASE_DELAY = 3000;
const MAX_RECONNECT_DELAY = 30000;
const HTTP_POLL_INTERVAL = 5000;

interface WsMessage {
  type: string;
  seq: number;
  payload?: unknown;
  data?: unknown;
  timestamp?: number;
}

export function useWebSocket() {
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WsMessage | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectDelayRef = useRef(RECONNECT_BASE_DELAY);
  const lastSeqRef = useRef(0);
  const store = useAgentStore();

  // HTTP fallback polling
  const startHttpPolling = useCallback(() => {
    if (pollTimerRef.current) return;
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/status`);
        if (res.ok) {
          const data = await res.json();
          store.updateAgentStatus(data);
        }
      } catch {}
    }, HTTP_POLL_INTERVAL);
  }, [store]);

  const stopHttpPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        reconnectDelayRef.current = RECONNECT_BASE_DELAY;
        stopHttpPolling();

        // Request sync for missed messages
        if (lastSeqRef.current > 0) {
          ws.send(JSON.stringify({
            type: "sync_request",
            last_seq: lastSeqRef.current,
          }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg: WsMessage = JSON.parse(event.data);

          // Ignore older messages (seq-based dedup)
          if (msg.seq && msg.seq <= lastSeqRef.current) return;
          if (msg.seq) lastSeqRef.current = msg.seq;

          setLastMessage(msg);
          const payload = msg.payload ?? msg.data;

          switch (msg.type) {
            case "price_update":
              store.updatePrices(payload as any);
              break;
            case "trade":
            case "trade_executed":
              store.addTrade(payload as any);
              break;
            case "agent_status":
            case "agent_status_update":
              store.updateAgentStatus(payload as any);
              break;
            case "risk_alert":
              store.addRiskAlert(payload as any);
              break;
            case "strategy_signal":
              store.updateStrategySignal(payload as any);
              break;
            case "llm_response":
              store.addLlmResponse(payload);
              break;
          }
        } catch {}
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        startHttpPolling();
        scheduleReconnect();
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      startHttpPolling();
      scheduleReconnect();
    }
  }, [store, startHttpPolling, stopHttpPolling]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = setTimeout(() => {
      reconnectDelayRef.current = Math.min(
        reconnectDelayRef.current * 2, MAX_RECONNECT_DELAY
      );
      connect();
    }, reconnectDelayRef.current);
  }, [connect]);

  const sendMessage = useCallback((data: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      stopHttpPolling();
      if (wsRef.current) wsRef.current.close();
    };
  }, [connect, stopHttpPolling]);

  return { connected, lastMessage, sendMessage };
}
