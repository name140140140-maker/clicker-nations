// Доступ сервера до Supabase (PostgREST + RPC) через service_role. Анонімний ключ тут не використовується,
// а всі таблиці pl_* закриті для anon/authenticated (див. supabase/migrations).
// Інтерфейс однаковий із api/_game/memdb.js, тож логіку можна тестувати без бази.

import { SUPABASE_URL, serviceHeaders } from "../_security.js";
import { chunkLayout, emptyChunk } from "../../shared/chunks.js";

const rest = (p) => `${SUPABASE_URL}/rest/v1/${p}`;

async function call(path, { method = "GET", body, prefer } = {}) {
  const res = await fetch(rest(path), {
    method,
    headers: serviceHeaders({ "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) }),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`db ${method} ${path.split("?")[0]} → ${res.status} ${text.slice(0, 200)}`);
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}

const first = (rows) => (Array.isArray(rows) && rows[0] ? rows[0] : null);

export function createDb() {
  return {
    async getPlayerByTg(tg) {
      return first(await call(`pl_players?tg_id=eq.${Number(tg)}&select=*&limit=1`));
    },
    async insertPlayer(row) {
      const rows = await call("pl_players?on_conflict=tg_id", { method: "POST", body: row, prefer: "resolution=ignore-duplicates,return=representation" });
      return first(rows) || (await this.getPlayerByTg(row.tg_id));
    },
    /* Оновлення лише якщо version збігається (оптимістична перевірка). Повертає новий рядок або null при конфлікті */
    async updatePlayer(tg, patch, expectVer) {
      const rows = await call(`pl_players?tg_id=eq.${Number(tg)}&version=eq.${Number(expectVer)}`, {
        method: "PATCH",
        body: { ...patch, version: Number(expectVer) + 1, updated_at: new Date().toISOString() },
        prefer: "return=representation",
      });
      return first(rows);
    },
    async getMeta(worldId) {
      return first(await call(`pl_world_meta?world_id=eq.${encodeURIComponent(worldId)}&select=*&limit=1`));
    },
    async ensureWorld(worldId, spec) {
      await call("pl_world_meta?on_conflict=world_id", {
        method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
        body: { world_id: worldId, map_id: spec.mapId, w: spec.w, h: spec.h, chunk_w: spec.cw, chunk_h: spec.ch },
      });
      const L = chunkLayout(spec.w, spec.h, spec.cw, spec.ch);
      const empty = emptyChunk(L);
      const rows = Array.from({ length: L.count }, (_, id) => ({ world_id: worldId, chunk_id: id, owners: empty }));
      await call("pl_world_chunks?on_conflict=world_id,chunk_id", { method: "POST", body: rows, prefer: "resolution=ignore-duplicates,return=minimal" });
    },
    async getChunks(worldId, ids) {
      if (!ids.length) return [];
      return (await call(`pl_world_chunks?world_id=eq.${encodeURIComponent(worldId)}&chunk_id=in.(${ids.join(",")})&select=chunk_id,owners,version`)) || [];
    },
    async getLog(worldId, since, limit) {
      return (await call(`pl_world_log?world_id=eq.${encodeURIComponent(worldId)}&seq=gt.${Number(since)}&order=seq.asc&limit=${Number(limit)}&select=seq,pid,nick,cells`)) || [];
    },
    async namesByPid(pids) {
      const ids = [...new Set(pids)].filter((x) => Number.isInteger(x) && x > 0).slice(0, 500);
      if (!ids.length) return {};
      const rows = (await call(`pl_players?pid=in.(${ids.join(",")})&select=pid,nick`)) || [];
      return Object.fromEntries(rows.map((r) => [r.pid, r.nick]));
    },
    /* Атомарно: гравець + чанки + подія для дельт (одна SQL-транзакція). Повертає { ok, seq, ver } або { ok:false, conflict } */
    async commit({ worldId, tg, expectVer, player, chunks, event }) {
      return call("rpc/pl_world_commit", {
        method: "POST",
        body: { p_world: worldId, p_tg: Number(tg), p_expect_ver: Number(expectVer), p_player: player || {}, p_chunks: chunks || [], p_event: event || null },
      });
    },
    async leaderboard(tg, limit) {
      return call("rpc/pl_leaderboard", { method: "POST", body: { p_tg: Number(tg), p_limit: Number(limit) } });
    },
  };
}
