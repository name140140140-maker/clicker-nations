import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { getMap, CITY, MOUNTAIN } from "../shared/terrain.js";
import { priceOf } from "../shared/rules.js";
import { createMemDb } from "../api/_game/memdb.js";
import { makeWorldHandler } from "../api/_game/world.js";
import { call, makeUser, putOwners, readOwners, neighboursOf, seeded, sleep, TOKEN } from "./helpers.mjs";

const map = getMap(CFG.world.mapId, CFG.world.cities);
const ukraine = map.countries.findIndex((c) => c.id === "ukraine");

function setup() {
  const db = createMemDb();
  const clock = { t: 5_000_000 };
  const handler = makeWorldHandler({ db, botToken: () => TOKEN, now: () => clock.t, rnd: seeded(11) });
  return { db, clock, handler, world: (user, body, opts) => call(handler, user, body, opts) };
}

/* Вільні сусідні клітинки територією гравця */
function frontier(owners, pid, want = 5) {
  const out = [];
  for (const i of map.cells) {
    if (owners[i] !== pid) continue;
    for (const j of neighboursOf(map, i)) if (!owners[j] && !out.includes(j)) out.push(j);
    if (out.length >= want) break;
  }
  return out;
}

test("без підписаного initData — 401; підроблений підпис і чужий токен — 401", async () => {
  const { world } = setup();
  assert.equal((await world(null, { op: "state" })).status, 401);
  assert.equal((await world(makeUser(1), { op: "state" }, { token: "999:OTHER" })).status, 401);
  const r = await call(makeWorldHandler({ db: createMemDb(), botToken: () => TOKEN }), makeUser(1), { op: "state", initData: "user=%7B%22id%22%3A1%7D&hash=abc" });
  assert.equal(r.status, 401);
});

test("join: 12 стартових клітинок у вибраній країні, повторний join нічого не міняє", async () => {
  const { world, db } = setup();
  const u = makeUser(101);
  const r = await world(u, { op: "join", country: "ukraine" });
  assert.equal(r.status, 200);
  assert.equal(r.body.cells.length, CFG.world.startCells);
  assert.equal(r.body.me.joined, true);
  assert.equal(r.body.me.power, CFG.world.startPower);
  assert.equal(map.countries[map.ctry[r.body.cells[0]] - 1].id, "ukraine");
  const owners = readOwners(db, map);
  assert.ok(r.body.cells.every((i) => owners[i] === r.body.me.pid && map.land[i]));
  const again = await world(u, { op: "join", country: "brazil" });
  assert.equal(again.body.already, true);
  assert.equal(readOwners(db, map).filter((x) => x === r.body.me.pid).length, CFG.world.startCells);
});

test("capture: сусідня вільна клітинка коштує за правилами, Power списує сервер", async () => {
  const { world, db } = setup();
  const u = makeUser(102);
  const j = await world(u, { op: "join", country: "ukraine" });
  const pid = j.body.me.pid;
  const owners = readOwners(db, map);
  const [cell] = frontier(owners, pid, 1);
  const price = priceOf(map, owners, cell);
  const r = await world(u, { op: "capture", cells: [cell] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.taken, [cell]);
  assert.equal(r.body.spent, price);
  assert.equal(r.body.me.power, CFG.world.startPower - price);
  assert.equal(readOwners(db, map)[cell], pid);
});

test("capture: несусідня клітинка й вода відхиляються, Power не списується", async () => {
  const { world } = setup();
  const u = makeUser(103);
  await world(u, { op: "join", country: "ukraine" });
  const brazil = map.centres[map.countries.findIndex((c) => c.id === "brazil")];
  const water = map.cells.length ? [...Array(map.N).keys()].find((i) => !map.land[i]) : 0;
  const r = await world(u, { op: "capture", cells: [brazil, water] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.taken, []);
  assert.equal(r.body.rejected.length, 2);
  assert.equal(r.body.me.power, CFG.world.startPower);
});

test("capture: не вистачає Power — відмова й підказка скільки треба", async () => {
  const { world, db } = setup();
  const u = makeUser(104);
  const j = await world(u, { op: "join", country: "ukraine" });
  const owners = readOwners(db, map);
  const [cell] = frontier(owners, j.body.me.pid, 1);
  const p = await db.getPlayerByTg(104);
  await db.updatePlayer(104, { power: 3 }, p.version);
  const r = await world(u, { op: "capture", cells: [cell] });
  assert.deepEqual(r.body.taken, []);
  assert.ok(r.body.need >= CFG.price.free);
  assert.equal(r.body.me.power, 3);
});

test("ворожа клітинка коштує 20, місто 100, гора 15", async () => {
  const { world, db } = setup();
  const a = makeUser(105), b = makeUser(106);
  const ja = await world(a, { op: "join", country: "ukraine" });
  const jb = await world(b, { op: "join", country: "brazil" });
  const pidA = ja.body.me.pid, pidB = jb.body.me.pid;
  let owners = readOwners(db, map);
  const [e1, e2, e3] = frontier(owners, pidA, 3);
  /* підсаджуємо суперника, місто й гору поруч із територією гравця A */
  map.land[e2] = CITY; map.land[e3] = MOUNTAIN;
  try {
    putOwners(db, map, [[e1, pidB]]);
    const pa = await db.getPlayerByTg(105);
    await db.updatePlayer(105, { power: 1000 }, pa.version);
    const r = await world(a, { op: "capture", cells: [e1, e2, e3] });
    assert.deepEqual(r.body.taken, [e1, e2, e3]);
    assert.equal(r.body.spent, CFG.price.enemy + CFG.price.city + CFG.price.mountain);
    owners = readOwners(db, map);
    assert.ok([e1, e2, e3].every((i) => owners[i] === pidA), "ворожа клітинка перейшла до нападника");
  } finally { map.land[e2] = 1; map.land[e3] = 1; }
});

test("вигадані клієнтом поля (power, pid, owner) ігноруються; некоректні клітинки — 400", async () => {
  const { world, db } = setup();
  const u = makeUser(107);
  const j = await world(u, { op: "join", country: "ukraine" });
  const owners = readOwners(db, map);
  const [cell] = frontier(owners, j.body.me.pid, 1);
  const p = await db.getPlayerByTg(107);
  await db.updatePlayer(107, { power: 1 }, p.version);
  const forged = await world(u, { op: "capture", cells: [cell], power: 99999, pid: 7, owner: 7, cost: 0 });
  assert.deepEqual(forged.body.taken, []);
  for (const cells of ["x", [], [-1], [1.5], [map.N], [1, "2"], Array.from({ length: CFG.world.maxCellsPerCommand + 1 }, (_, i) => i)]) {
    assert.equal((await world(makeUser(108), { op: "capture", cells })).status, 400, JSON.stringify(cells).slice(0, 40));
  }
});

test("до join клікер і захоплення недоступні (403)", async () => {
  const { world } = setup();
  assert.equal((await world(makeUser(109), { op: "click", n: 5 })).status, 403);
  assert.equal((await world(makeUser(109), { op: "capture", cells: [map.cells[0]] })).status, 403);
});

test("click: Power і енергію рахує сервер, швидкість обмежена", async () => {
  const { world, clock } = setup();
  const u = makeUser(110);
  await world(u, { op: "join", country: "ukraine" });
  const r = await world(u, { op: "click", n: 500 });
  assert.equal(r.status, 200);
  assert.ok(r.body.credited > 0 && r.body.credited <= CFG.world.clicker.maxPerSync);
  assert.equal(r.body.me.power, CFG.world.startPower + r.body.credited * r.body.me.tap);
  assert.ok(r.body.me.energy < r.body.me.emax);
  const fast = await world(u, { op: "click", n: 1 });
  assert.equal(fast.status, 429, "другий запит одразу — забагато");
  await sleep(750);
  clock.t += 1000;
  const r2 = await world(u, { op: "click", n: 500 });
  assert.equal(r2.status, 200);
  const lv = CFG.world.clicker.levels[0];
  const left = lv.emax - r.body.credited + lv.regen * 1;                 // залишок енергії + відновлення за 1 с
  assert.equal(r2.body.credited, Math.min(CFG.world.clicker.maxPerSync, Math.floor(left) + CFG.world.clicker.tolerance), "рахуємо лише те, що дозволяє енергія");
});

test("два паралельні запити не можуть витратити той самий Power двічі", async () => {
  const { world, db } = setup();
  const u = makeUser(111);
  const j = await world(u, { op: "join", country: "ukraine" });
  const owners = readOwners(db, map);
  const free = frontier(owners, j.body.me.pid, 4).filter((c) => map.land[c] === 1);
  assert.ok(free.length >= 4);
  const p = await db.getPlayerByTg(111);
  await db.updatePlayer(111, { power: 10 }, p.version);   // рівно на дві вільні клітинки
  const [r1, r2] = await Promise.all([
    world(u, { op: "capture", cells: [free[0], free[1]] }),
    world(u, { op: "capture", cells: [free[2], free[3]] }),
  ]);
  const taken = r1.body.taken.length + r2.body.taken.length;
  assert.equal(taken, 2, "захоплено рівно стільки, скільки дозволяє Power");
  assert.equal((await db.getPlayerByTg(111)).power, 0);
});

test("state: повний знімок на старті, далі дельти, застаріла історія → повторна синхронізація", async () => {
  const { world, db, handler } = setup();
  const a = makeUser(112), b = makeUser(113);
  const ja = await world(a, { op: "join", country: "ukraine" });
  const first = await world(b, { op: "state" });
  assert.equal(first.body.resync, true);
  assert.equal(first.body.full.chunks.length, 18);
  assert.equal(first.body.names[ja.body.me.pid], "User112");
  assert.equal(first.body.me.joined, false);
  const seq0 = first.body.seq;
  await sleep(950);
  const idle = await world(b, { op: "state", since: seq0 });
  assert.equal(idle.body.resync, false);
  assert.deepEqual(idle.body.events, []);

  const owners = readOwners(db, map);
  const [cell] = frontier(owners, ja.body.me.pid, 1);
  await world(a, { op: "capture", cells: [cell] });
  await sleep(950);
  const delta = await world(b, { op: "state", since: seq0 });
  assert.equal(delta.body.events.length, 1);
  assert.deepEqual(delta.body.events[0].c, [cell]);
  assert.equal(delta.body.events[0].p, ja.body.me.pid);
  assert.equal(delta.body.events[0].n, "User112");

  db._worlds.get(CFG.world.worldId).log = [];            // історію прибрали (минуло 15 хв)
  await sleep(950);
  const stale = await world(b, { op: "state", since: seq0 });
  assert.equal(stale.body.resync, true);
  await sleep(950);
  const future = await world(b, { op: "state", since: 9999 });
  assert.equal(future.body.resync, true);
});

test("обмеження швидкості захоплень: >8 запитів за секунду → 429", async () => {
  const { world } = setup();
  const u = makeUser(114);
  await world(u, { op: "join", country: "ukraine" });
  const far = map.centres[map.countries.findIndex((c) => c.id === "brazil")];
  const codes = [];
  for (let k = 0; k < 11; k++) codes.push((await world(u, { op: "capture", cells: [far] })).status);
  assert.ok(codes.includes(429));
  assert.equal(codes.filter((c) => c === 200).length, CFG.world.rate.capture[0]);
});

test("заблокований гравець не грає; невідома дія — 400; метод не POST — 405", async () => {
  const { world, db, handler } = setup();
  const u = makeUser(115);
  await world(u, { op: "join", country: "ukraine" });
  const p = await db.getPlayerByTg(115);
  await db.updatePlayer(115, { blocked: true }, p.version);
  assert.equal((await world(u, { op: "click", n: 3 })).status, 403);
  assert.equal((await world(makeUser(116), { op: "nope" })).status, 400);
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
});

test("у повному світі join повертає 409, а не псує карту", async () => {
  const { world, db } = setup();
  await world(makeUser(117), { op: "join", country: "ukraine" });   // створює світ
  putOwners(db, map, Array.from(map.cells, (i) => [i, 60000]));
  const r = await world(makeUser(118), { op: "join" });
  assert.equal(r.status, 409);
});
