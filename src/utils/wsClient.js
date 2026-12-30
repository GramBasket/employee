/**
 * Authenticated WebSocket client for `/ws/employee/?token=<jwt>`.
 * Powers real-time notification alerts, Teams presence updates,
 * live chat messages, and WebRTC call signaling with lossless pub/sub listeners.
 */
import { API_BASE } from "./env";

export function buildEmployeeWsUrl(token) {
  if (!token || typeof window === "undefined") return "";
  let baseOrigin = "";
  if (API_BASE.startsWith("http://") || API_BASE.startsWith("https://")) {
    try {
      const u = new URL(API_BASE);
      const wsProto = u.protocol === "https:" ? "wss:" : "ws:";
      baseOrigin = `${wsProto}//${u.host}`;
    } catch {
      baseOrigin = "";
    }
  }
  if (!baseOrigin) {
    const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
    baseOrigin = `${wsProto}//${window.location.host}`;
  }
  return `${baseOrigin}/ws/employee/?token=${encodeURIComponent(token)}`;
}

export function createEmployeeSocket(token, onEvent, onOpenCallback) {
  let ws = null;
  let closedByClient = false;
  let retryTimer = null;
  let pingTimer = null;
  let backoffMs = 1000;
  const listeners = new Set();
  const pendingQueue = [];
  if (typeof onEvent === "function") listeners.add(onEvent);

  const connect = () => {
    if (closedByClient || !token) return;
    const url = buildEmployeeWsUrl(token);
    if (!url) return;
    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      backoffMs = 1000;
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 25000);
      while (pendingQueue.length > 0 && ws && ws.readyState === WebSocket.OPEN) {
        const queued = pendingQueue.shift();
        try {
          ws.send(queued);
        } catch {
          break;
        }
      }
      listeners.forEach((fn) => {
        try {
          fn({ event: "ws.open" });
        } catch {
          // ignore
        }
      });
      try {
        onOpenCallback?.();
      } catch {
        // ignore
      }
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.event && data.event !== "pong") {
          listeners.forEach((fn) => {
            try {
              fn(data);
            } catch {
              // ignore individual listener error
            }
          });
        }
      } catch {
        // ignore invalid frames
      }
    };

    ws.onclose = () => {
      if (pingTimer) clearInterval(pingTimer);
      if (!closedByClient) scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  };

  const scheduleReconnect = () => {
    if (closedByClient || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      backoffMs = Math.min(15000, backoffMs * 1.6);
      connect();
    }, backoffMs);
  };

  connect();

  return {
    send(payload) {
      const encoded = JSON.stringify(payload);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(encoded);
        return true;
      }
      if (!closedByClient && payload?.type !== "ping") {
        pendingQueue.push(encoded);
        if (pendingQueue.length > 60) pendingQueue.shift();
      }
      return false;
    },
    subscribe(fn) {
      if (typeof fn !== "function") return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isOpen() {
      return Boolean(ws && ws.readyState === WebSocket.OPEN);
    },
    close() {
      closedByClient = true;
      listeners.clear();
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      try {
        ws?.close?.();
      } catch {
        // ignore
      }
    },
  };
}
