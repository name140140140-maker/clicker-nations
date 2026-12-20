/* Виклики сервера: POST /api/game?action=<profile|world> з підписаними даними Telegram (initData) */
import { initData } from "../tg/telegram.js";

export class ApiError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.status = status;
  }
}

export async function api(action, body = {}, { timeout = 8000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`/api/game?action=${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: initData(), ...body }),
      signal: ctrl.signal,
    });
    let data = null;
    try { data = await res.json(); } catch { /* не JSON */ }
    if (!res.ok || !data || data.ok === false) throw new ApiError(res.status, data?.error || res.statusText);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, e?.name === "AbortError" ? "timeout" : "network");
  } finally {
    clearTimeout(timer);
  }
}
