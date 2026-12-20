// Пам'ять замість Supabase з тими самими методами й тією ж семантикою версій, що й SQL-функції в
// supabase/migrations. Використовують тести та локальний запуск; у продакшені не імпортується.

import { CFG } from "../../shared/config.js";
import { chunkLayout, emptyChunk } from "../../shared/chunks.js";

export function createMemDb({ now = Date.now } = {}) {
  const players = new Map();
  const worlds = new Map();
  let nextPid = 1, created = 0;
  const copy = (x) => (x == null ? x : structuredClone(x));

  const defaults = (row) => ({
    pid: 0, nick: "", lang: "en", wins: 0, games: 0, power: 0, energy: 0, energy_ts: 0, taps: 0,
    joined: false, country: null, ticket: null, blocked: false, onboarded: false, version: 0, ...row,
  });

  return {
    _players: players, _worlds: worlds,
    async getPlayerByTg(tg) { return copy(players.get(Number(tg)) || null); },
    async insertPlayer(row) {
      const tg = Number(row.tg_id);
      if (!players.has(tg)) {
        if (nextPid > 65535) throw new Error("pid range");
        players.set(tg, defaults({ ...row, tg_id: tg, pid: nextPid++, created: created++ }));
      }
      return copy(players.get(tg));
    },
    async updatePlayer(tg, patch, expectVer) {
      const p = players.get(Number(tg));
      if (!p || p.version !== Number(expectVer)) return null;
      Object.assign(p, patch, { version: p.version + 1 });
      return copy(p);
    },
    async getMeta(worldId) { return copy(worlds.get(worldId)?.meta || null); },
    async ensureWorld(worldId, spec) {
      if (worlds.has(worldId)) return;
      const L = chunkLayout(spec.w, spec.h, spec.cw, spec.ch);
      const chunks = new Map();
      for (let id = 0; id < L.count; id++) chunks.set(id, { owners: emptyChunk(L), version: 0 });
      worlds.set(worldId, { meta: { world_id: worldId, map_id: spec.mapId, w: spec.w, h: spec.h, chunk_w: spec.cw, chunk_h: spec.ch, seq: 0, season: 0, status: "open", ends_at: null }, chunks, log: [] });
    },
    async getChunks(worldId, ids) {
      const w = worlds.get(worldId);
      return ids.filter((id) => w.chunks.has(id)).map((id) => ({ chunk_id: id, owners: w.chunks.get(id).owners, version: w.chunks.get(id).version }));
    },
    async getLog(worldId, since, limit) {
      return copy(worlds.get(worldId).log.filter((e) => e.seq > since).slice(0, limit));
    },
    async namesByPid(pids) {
      const out = {};
      for (const p of players.values()) if (pids.includes(p.pid)) out[p.pid] = p.nick;
      return out;
    },
    async commit({ worldId, tg, expectVer, player, chunks, event }) {
      const p = players.get(Number(tg));
      if (!p) return { ok: false, error: "no_player" };
      if (p.version !== Number(expectVer)) return { ok: false, conflict: "player" };
      const w = worlds.get(worldId);
      for (const c of chunks || []) {
        const cur = w.chunks.get(c.id);
        if (!cur || cur.version !== c.version) return { ok: false, conflict: "chunk" };
      }
      for (const c of chunks || []) { const cur = w.chunks.get(c.id); cur.owners = c.owners; cur.version++; }
      for (const k of ["power", "energy", "energy_ts", "taps", "joined", "country"]) if (player && player[k] != null) p[k] = player[k];
      p.version++;
      if (event) {
        w.meta.seq++;
        w.log.push({ seq: w.meta.seq, pid: event.pid, nick: event.nick || "", cells: [...event.cells], ts: now() });
        const cutoff = now() - CFG.world.logKeepMs;
        w.log = w.log.filter((e) => e.ts >= cutoff);
      }
      return { ok: true, seq: w.meta.seq, ver: p.version };
    },
    async leaderboard(tg, limit) {
      const all = [...players.values()].filter((p) => !p.blocked);
      const cmp = (a, b) => b.wins - a.wins || a.games - b.games || a.created - b.created;
      const top = all.filter((p) => p.wins > 0).sort(cmp).slice(0, Math.min(Math.max(limit, 1), 50)).map((p, i) => ({ nick: p.nick, wins: p.wins, games: p.games, rank: i + 1 }));
      const me = players.get(Number(tg));
      return { top, me: me ? { nick: me.nick, wins: me.wins, games: me.games, rank: all.filter((q) => q.wins > me.wins || (q.wins === me.wins && q.games < me.games)).length + 1 } : null };
    },
  };
}
