// Режим «Світ»: спільна карта на сервері. POST /api/game?action=world  { initData, op, ... }
//   state    { since? }  — дельти змін від since (або повний знімок, якщо since не задано чи історія застаріла) + стан гравця
//   join     { country? } — стартова територія (один раз)
//   click    { n }       — n тапів клікера: сервер перевіряє енергію й рахує Power
//   capture  { cells }   — НАМІР захопити клітинки: сервер сам перевіряє сусідство, ціну, Power і швидкість
// Клієнтові не довіряємо нічого, окрім намірів. Стан карти лежить у Supabase чанками (pl_world_chunks),
// зміни пишуться однією транзакцією (RPC pl_world_commit): Power + чанки + подія для дельт.

import { verifyTelegramInitData } from "../_telegramAuth.js";
import { rateLimit, clientIp, fail } from "../_security.js";
import { CFG } from "../../shared/config.js";
import { getMap } from "../../shared/terrain.js";
import { chunkLayout, chunkOf, applyChunk, extractChunk } from "../../shared/chunks.js";
import { planCapture } from "../../shared/rules.js";
import { createDb } from "./db.js";
import { ensurePlayer } from "./players.js";
import { applyClick, clickerStats, publicMe } from "./power.js";
import { findSpawn } from "./worldLogic.js";

const W = CFG.world;

export function makeWorldHandler(deps = {}) {
  const db = deps.db ?? createDb();
  const verify = deps.verify ?? verifyTelegramInitData;
  const botToken = deps.botToken ?? (() => process.env.BOT_TOKEN);
  const now = deps.now ?? Date.now;
  const rnd = deps.rnd ?? Math.random;
  const configured = deps.db ? () => true : () => !!(process.env.BOT_TOKEN && process.env.SUPABASE_SERVICE_KEY);

  const map = getMap(W.mapId, W.cities);
  const L = chunkLayout(map.W, map.H, W.chunk.w, W.chunk.h);
  const allIds = Array.from({ length: L.count }, (_, i) => i);
  let ready = false;

  const ok = (res, data) => res.status(200).json({ ok: true, ...data });
  const limited = (kind, tg) => !rateLimit(`w:${kind}:${tg}`, W.rate[kind][0], W.rate[kind][1]);

  async function ensureReady() {
    if (ready) return;
    await db.ensureWorld(W.worldId, { mapId: W.mapId, w: map.W, h: map.H, cw: W.chunk.w, ch: W.chunk.h });
    ready = true;
  }

  /* Знімок усієї карти (для першого входу й повторної синхронізації) */
  async function loadAll() {
    const rows = await db.getChunks(W.worldId, allIds);
    const owners = new Uint16Array(map.N);
    for (const r of rows) applyChunk(L, owners, r.chunk_id, r.owners);
    return { rows, owners };
  }

  /* Чанки, потрібні, щоб оцінити клітинки та їхніх сусідів */
  function neededChunks(cells) {
    const ids = new Set();
    for (const i of cells) {
      ids.add(chunkOf(L, i));
      for (let k = map.nbOff[i]; k < map.nbOff[i + 1]; k++) ids.add(chunkOf(L, map.nbIdx[k]));
    }
    return [...ids].sort((a, b) => a - b);
  }

  const worldInfo = (meta) => ({ id: W.worldId, season: meta.season ?? 0, status: meta.status || "open", endsAt: meta.ends_at || null });

  async function opState(user, body, res) {
    const tg = Number(user.id);
    if (limited("state", tg)) return fail(res, 429, "Не так швидко");
    const [meta, player] = await Promise.all([db.getMeta(W.worldId), ensurePlayer(db, user)]);
    const since = Number.isInteger(body.since) ? body.since : -1;
    let events = [], resync = since < 0 || since > meta.seq;
    if (!resync && since < meta.seq) {
      const rows = await db.getLog(W.worldId, since, W.logLimit);
      if (rows.length === meta.seq - since) events = rows; else resync = true;   // дірка в історії → повний знімок
    }
    let full = null, names = null;
    if (resync) {
      const { rows, owners } = await loadAll();
      full = { chunks: rows.map((r) => ({ id: r.chunk_id, owners: r.owners })) };
      names = await db.namesByPid(Array.from(new Set(owners)).filter(Boolean));
    }
    return ok(res, {
      seq: meta.seq, resync, full, names,
      events: events.map((e) => ({ s: e.seq, p: e.pid, n: e.nick, c: e.cells })),
      me: publicMe(player, now()), world: worldInfo(meta),
    });
  }

  async function opJoin(user, body, res) {
    const tg = Number(user.id);
    if (limited("join", tg)) return fail(res, 429, "Не так швидко");
    const country = typeof body.country === "string" ? map.countries.findIndex((c) => c.id === body.country) : -1;
    for (let attempt = 0; attempt < 5; attempt++) {
      const player = await ensurePlayer(db, user);
      if (player.blocked) return fail(res, 403, "Гравця заблоковано");
      if (player.joined) return ok(res, { already: true, me: publicMe(player, now()) });
      const { rows, owners } = await loadAll();
      const spawn = findSpawn(map, owners, country >= 0 ? country : null, rnd);
      if (!spawn) return fail(res, 409, "Немає вільного місця на карті");
      for (const i of spawn) owners[i] = player.pid;
      const byId = new Map(rows.map((r) => [r.chunk_id, r]));
      const touched = [...new Set(spawn.map((i) => chunkOf(L, i)))].sort((a, b) => a - b);
      const t = now();
      const patch = { power: W.startPower, energy: clickerStats(0).emax, energy_ts: t, joined: true, country: map.countries[map.ctry[spawn[0]] - 1].id };
      const r = await db.commit({
        worldId: W.worldId, tg, expectVer: player.version, player: patch,
        chunks: touched.map((id) => ({ id, version: byId.get(id).version, owners: extractChunk(L, owners, id) })),
        event: { pid: player.pid, nick: player.nick, cells: spawn },
      });
      if (r?.ok) return ok(res, { seq: r.seq, cells: spawn, me: publicMe({ ...player, ...patch }, t) });
      if (!r?.conflict) throw new Error("join commit failed");
    }
    return fail(res, 409, "Сервер зайнятий, спробуй ще раз");
  }

  async function opClick(user, body, res) {
    const tg = Number(user.id);
    if (limited("click", tg)) return fail(res, 429, "Не так швидко");
    for (let attempt = 0; attempt < 5; attempt++) {
      const player = await ensurePlayer(db, user);
      if (!player.joined) return fail(res, 403, "Спершу обери стартову країну");
      if (player.blocked) return fail(res, 403, "Гравця заблоковано");
      const t = now();
      const r = applyClick(player, body.n, t);
      if (r.credited <= 0) return ok(res, { credited: 0, me: publicMe(player, t) });
      const next = await db.updatePlayer(tg, r.patch, player.version);
      if (next) return ok(res, { credited: r.credited, me: publicMe(next, t) });
    }
    return fail(res, 409, "Сервер зайнятий, спробуй ще раз");
  }

  async function opCapture(user, body, res) {
    const tg = Number(user.id);
    const cells = body.cells;
    if (!Array.isArray(cells) || !cells.length || cells.length > W.maxCellsPerCommand || !cells.every((i) => Number.isInteger(i) && i >= 0 && i < map.N)) {
      return fail(res, 400, "Некоректні клітинки");
    }
    if (limited("capture", tg)) return fail(res, 429, "Не так швидко");
    for (let attempt = 0; attempt < 5; attempt++) {
      const player = await ensurePlayer(db, user);
      if (!player.joined) return fail(res, 403, "Спершу обери стартову країну");
      if (player.blocked) return fail(res, 403, "Гравця заблоковано");
      const rows = await db.getChunks(W.worldId, neededChunks(cells));
      const byId = new Map(rows.map((r) => [r.chunk_id, r]));
      const owners = new Uint16Array(map.N);
      for (const r of rows) applyChunk(L, owners, r.chunk_id, r.owners);
      const power = Number(player.power);
      const plan = planCapture(map, owners, player.pid, cells, power, W.maxCellsPerCommand);
      const t = now();
      if (!plan.taken.length) return ok(res, { taken: [], rejected: plan.rejected, need: plan.need, me: publicMe(player, t) });
      const touched = [...new Set(plan.taken.map((i) => chunkOf(L, i)))].sort((a, b) => a - b);
      const r = await db.commit({
        worldId: W.worldId, tg, expectVer: player.version, player: { power: power - plan.spent },
        chunks: touched.map((id) => ({ id, version: byId.get(id).version, owners: extractChunk(L, owners, id) })),
        event: { pid: player.pid, nick: player.nick, cells: plan.taken },
      });
      if (r?.ok) return ok(res, { taken: plan.taken, rejected: plan.rejected, need: plan.need, spent: plan.spent, seq: r.seq, me: publicMe({ ...player, power: power - plan.spent }, t) });
      if (!r?.conflict) throw new Error("capture commit failed");
    }
    return fail(res, 409, "Сервер зайнятий, спробуй ще раз");
  }

  return async function handler(req, res) {
    if (req.method !== "POST") return fail(res, 405, "Method not allowed");
    if (!rateLimit("world:" + clientIp(req), 600, 60_000)) return fail(res, 429, "Забагато запитів");
    if (!configured()) return fail(res, 500, "Сервер не налаштований");
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const user = verify(body.initData, botToken());
    if (!user) return fail(res, 401, "Не вдалося підтвердити користувача");
    try {
      await ensureReady();
      switch (body.op) {
        case "state": return await opState(user, body, res);
        case "join": return await opJoin(user, body, res);
        case "click": return await opClick(user, body, res);
        case "capture": return await opCapture(user, body, res);
        default: return fail(res, 400, "Невідома дія");
      }
    } catch (err) {
      console.error("world error:", err?.message || err);
      return fail(res, 500, "Помилка сервера");
    }
  };
}

export default makeWorldHandler();
