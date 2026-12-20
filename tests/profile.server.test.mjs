import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { createMemDb } from "../api/_game/memdb.js";
import { makeProfileHandler } from "../api/_game/profile.js";
import { sanitizeNick } from "../api/_game/players.js";
import { call, makeUser, TOKEN } from "./helpers.mjs";

function setup() {
  const db = createMemDb();
  const clock = { t: 10_000_000 };
  const handler = makeProfileHandler({ db, botToken: () => TOKEN, now: () => clock.t });
  return { db, clock, handler, api: (user, body) => call(handler, user, body, { ip: "9.9.9." + (user?.id % 200) }) };
}

test("login створює профіль із ім'ям та мовою з Telegram", async () => {
  const { api } = setup();
  const r = await api(makeUser(1, { first_name: "Оля", language_code: "ru" }), { op: "login" });
  assert.equal(r.status, 200);
  assert.equal(r.body.profile.nick, "Оля");
  assert.equal(r.body.profile.lang, "ru");
  assert.equal(r.body.profile.onboarded, false);
  assert.equal((await api(makeUser(2, { language_code: "de" }), { op: "login" })).body.profile.lang, "en", "невідома мова → англійська");
});

test("запити без підпису відхиляються", async () => {
  const { api } = setup();
  assert.equal((await api(null, { op: "login" })).status, 401);
});

test("set: нік очищається, обрізається до ліміту, порожній нік → ім'я з Telegram; мова лише з дозволених", async () => {
  const { api } = setup();
  const u = makeUser(3, { first_name: "Marta" });
  let r = await api(u, { op: "set", nick: "  <b>Super   Duper</b> Player  ", lang: "uk", onboarded: true });
  assert.equal(r.body.profile.nick, "bSuper Duper/b P".slice(0, CFG.nickMax).trim());
  assert.ok(Array.from(r.body.profile.nick).length <= CFG.nickMax);
  assert.ok(!/[<>]/.test(r.body.profile.nick));
  assert.equal(r.body.profile.lang, "uk");
  assert.equal(r.body.profile.onboarded, true);
  r = await api(u, { op: "set", nick: "   " });
  assert.equal(r.body.profile.nick, "Marta");
  r = await api(u, { op: "set", lang: "xx" });
  assert.equal(r.body.profile.lang, "uk", "некоректна мова ігнорується");
  assert.equal(sanitizeNick("\u0000\u200bA\nB"), "A B");
  assert.equal(sanitizeNick("", ""), "Player");
});

test("результат короткої гри зараховується лише з квитком і правдоподібним часом", async () => {
  const { api, clock } = setup();
  const u = makeUser(4);
  let r = await api(u, { op: "game-end", map: "eu", won: true });
  assert.equal(r.body.counted, false, "без квитка");
  await api(u, { op: "game-start", map: "eu" });
  clock.t += 5_000;
  r = await api(u, { op: "game-end", map: "eu", won: true });
  assert.equal(r.body.counted, false, "надто швидко");
  assert.equal(r.body.profile.wins, 0);
  await new Promise((x) => setTimeout(x, 4100));        // обмеження частоти game-start
  await api(u, { op: "game-start", map: "eu" });
  clock.t += 60_000;
  r = await api(u, { op: "game-end", map: "asia", won: true });
  assert.equal(r.body.counted, false, "інша карта, ніж у квитку");
  await new Promise((x) => setTimeout(x, 4100));
  await api(u, { op: "game-start", map: "eu" });
  clock.t += 60_000;
  r = await api(u, { op: "game-end", map: "eu", won: true });
  assert.deepEqual([r.body.counted, r.body.profile.wins, r.body.profile.games], [true, 1, 1]);
  r = await api(u, { op: "game-end", map: "eu", won: true });
  assert.equal(r.body.counted, false, "квиток одноразовий");
  assert.equal(r.body.profile.wins, 1);
});

test("поразка збільшує лише кількість партій", async () => {
  const { api, clock } = setup();
  const u = makeUser(5);
  await api(u, { op: "game-start", map: "na" });
  clock.t += 90_000;
  const r = await api(u, { op: "game-end", map: "na", won: false });
  assert.deepEqual([r.body.counted, r.body.profile.wins, r.body.profile.games], [true, 0, 1]);
});

test("лідерборд: за перемогами, при рівності — менше партій; видно своє місце", async () => {
  const { db, api } = setup();
  const mk = async (id, nick, wins, games) => {
    const p = await db.insertPlayer({ tg_id: id, nick, lang: "uk" });
    await db.updatePlayer(id, { wins, games }, p.version);
  };
  await mk(11, "A", 5, 10); await mk(12, "B", 5, 7); await mk(13, "C", 9, 30); await mk(14, "D", 0, 4); await mk(15, "E", 1, 1);
  const r = await api(makeUser(14), { op: "board", limit: 3 });
  assert.deepEqual(r.body.top.map((x) => x.nick), ["C", "B", "A"]);
  assert.deepEqual(r.body.top.map((x) => x.rank), [1, 2, 3]);
  assert.deepEqual([r.body.me.nick, r.body.me.rank], ["D", 5]);
  const all = await api(makeUser(14), { op: "board", limit: 99 });
  assert.equal(all.body.top.length, 4, "гравці без перемог у топ не потрапляють");
});

test("невідома дія → 400, не POST → 405", async () => {
  const { api, handler } = setup();
  assert.equal((await api(makeUser(6), { op: "hack" })).status, 400);
  const res = { status(c) { this.code = c; return this; }, json() { return this; } };
  await handler({ method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
});
