// Власник, блокування, техперерва, вимкнені функції, логи
import { SUPABASE_URL, serviceHeaders } from "./_security.js";

export const OWNER = Number(process.env.OWNER_ID || 6667421162);
export const FEATURES = ["pixel", "ether", "scene", "video"];

export async function db(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: serviceHeaders({ "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) }),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`db ${method} ${path.split("?")[0]} ${r.status}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

let cache = { at: 0, data: {} };
export async function getConfig(fresh) {
  if (fresh || Date.now() - cache.at > 5000) {
    const rows = await db("app_config?id=eq.1&select=data");
    cache = { at: Date.now(), data: rows?.[0]?.data || {} };
  }
  return cache.data;
}
export async function setConfig(data) {
  await db("app_config?id=eq.1", { method: "PATCH", body: { data } });
  cache = { at: Date.now(), data };
}

export const log = (tg, type, detail = "") =>
  db("app_logs", { method: "POST", body: { tg_id: tg, type, detail: String(detail).slice(0, 200) } }).catch((e) => console.error(e.message));

/* Чиста перевірка: null = можна, інакше текст відмови */
export function verdict(id, cfg, banned, feature) {
  if (id === OWNER) return null;
  if (banned) return "Тебе заблоковано";
  if (cfg.maintenance && !(cfg.exceptions || []).includes(id)) return "Технічна перерва. Зайди пізніше";
  if (feature && (cfg.disabled || []).includes(feature)) return "Ця функція зараз вимкнена";
  return null;
}

const bans = new Map();
export async function gate(user, feature) {
  const id = Number(user.id);
  if (id === OWNER) return null;
  try {
    let b = bans.get(id);
    if (!b || Date.now() - b.at > 10_000) {
      const rows = await db(`app_users?tg_id=eq.${id}&select=banned`);
      b = { at: Date.now(), v: !!rows?.[0]?.banned };
      bans.set(id, b);
    }
    return verdict(id, await getConfig(), b.v, feature);
  } catch (e) {
    console.error("gate", e.message);
    return null; // збій бази не повинен зупиняти всю гру
  }
}
