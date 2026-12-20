// Спільні допоміжні функції тестів: підпис Telegram initData, імітація req/res, прості стани карти.
import crypto from "node:crypto";

export const TOKEN = "123456:TEST-TOKEN";

/* Підписує initData тим самим алгоритмом, що й Telegram (HMAC-SHA256 від "WebAppData") */
export function signInitData(user, { token = TOKEN, authDate = Math.floor(Date.now() / 1000) } = {}) {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: "AAA", user: JSON.stringify(user) });
  const pairs = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  params.set("hash", crypto.createHmac("sha256", secret).update(pairs).digest("hex"));
  return params.toString();
}

export const makeUser = (id, extra = {}) => ({ id, first_name: "User" + id, language_code: "uk", ...extra });

export function mockRes() {
  const res = { statusCode: 200, body: null, headers: {} };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.send = (b) => { res.body = b; return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  return res;
}

export async function call(handler, user, body, { token = TOKEN, ip = "1.2.3.4" } = {}) {
  const req = { method: "POST", headers: { "x-forwarded-for": ip }, url: "/api/game", body: { initData: user ? signInitData(user, { token }) : "", ...body } };
  const res = mockRes();
  await handler(req, res);
  return { status: res.statusCode, body: res.body };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Детермінований генератор випадкових чисел */
export function seeded(seed = 1) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

import { chunkLayout, chunkOf, applyChunk, extractChunk } from "../shared/chunks.js";
import { CFG } from "../shared/config.js";

/* Записує власників клітинок прямо в чанки пам'яті-бази: entries = [[клітинка, pid], ...] */
export function putOwners(db, map, entries, worldId = CFG.world.worldId) {
  const L = chunkLayout(map.W, map.H, CFG.world.chunk.w, CFG.world.chunk.h);
  const w = db._worlds.get(worldId);
  const touched = new Map();
  for (const [cell, pid] of entries) {
    const id = chunkOf(L, cell);
    if (!touched.has(id)) { const a = new Uint16Array(map.N); applyChunk(L, a, id, w.chunks.get(id).owners); touched.set(id, a); }
    touched.get(id)[cell] = pid;
  }
  for (const [id, a] of touched) { const c = w.chunks.get(id); c.owners = extractChunk(L, a, id); c.version++; }
}

export function readOwners(db, map, worldId = CFG.world.worldId) {
  const L = chunkLayout(map.W, map.H, CFG.world.chunk.w, CFG.world.chunk.h);
  const w = db._worlds.get(worldId);
  const a = new Uint16Array(map.N);
  for (const [id, c] of w.chunks) applyChunk(L, a, id, c.owners);
  return a;
}

export const neighboursOf = (map, i) => Array.from(map.nbIdx.subarray(map.nbOff[i], map.nbOff[i + 1]));
