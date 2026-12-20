// Інтеграційний тест: справжній клієнтський WorldSession розмовляє зі справжнім серверним обробником
// (fetch підмінено викликом обробника в пам'яті). Перевіряє прогноз, підтвердження й відкат захоплень.
import test from "node:test";
import assert from "node:assert/strict";

/* Імітація Telegram WebApp ДО імпорту клієнтських модулів */
globalThis.window = { Telegram: { WebApp: { initData: "", initDataUnsafe: {} } } };

const { CFG } = await import("../shared/config.js");
const { getMap } = await import("../shared/terrain.js");
const { createMemDb } = await import("../api/_game/memdb.js");
const { makeWorldHandler } = await import("../api/_game/world.js");
const { WorldSession } = await import("../src/game/WorldSession.js");
const { signInitData, mockRes, makeUser, TOKEN, seeded, sleep, neighboursOf } = await import("./helpers.mjs");

const map = getMap(CFG.world.mapId, CFG.world.cities);
const db = createMemDb();
const handler = makeWorldHandler({ db, botToken: () => TOKEN, rnd: seeded(21) });

let ip = 0;
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  const res = mockRes();
  await handler({ method: "POST", headers: { "x-forwarded-for": `10.0.0.${ip}` }, url, body }, res);
  return { ok: res.statusCode < 400, status: res.statusCode, statusText: "", json: async () => res.body };
};

/* Підпис initData для вибраного користувача (клієнт бере його з window.Telegram.WebApp) */
const as = (user) => { globalThis.window.Telegram.WebApp.initData = signInitData(user); ip = user.id % 200; };
const A = makeUser(9001), B = makeUser(9002);

async function connect(user, country) {
  as(user);
  const s = new WorldSession();
  await s.poll(true);
  assert.equal(s.status, "needJoin");
  await s.join(country);
  assert.equal(s.status, "ready");
  return s;
}

/* Нова сесія вже приєднаного гравця (невелика пауза, щоб не впертися в ліміт state на сервері) */
async function fresh(user) {
  await sleep(1100);
  as(user);
  const s = new WorldSession();
  await s.poll(true);
  return s;
}

const freeNeighbours = (s, n) => {
  const out = [];
  for (const i of map.cells) {
    if (s.owners[i] !== s.myId) continue;
    for (const j of neighboursOf(map, i)) if (!s.owners[j] && !out.includes(j)) out.push(j);
    if (out.length >= n) break;
  }
  return out.slice(0, n);
};

test("join: клієнт отримує знімок карти, свій id і стартовий Power", async () => {
  const s = await connect(A, "ukraine");
  assert.equal(s.myCells, CFG.world.startCells);
  assert.equal(s.power, CFG.world.startPower);
  assert.ok(s.myId > 0);
  s.stop();
});

test("тапи: клієнт додає Power одразу, сервер підтверджує після flush", async () => {
  const s = await fresh(A);
  for (let i = 0; i < 10; i++) assert.ok(s.tap());
  assert.equal(s.power, CFG.world.startPower + 10, "прогноз Power до відповіді сервера");
  s.lastClick = -1e9;
  await s.sendClicks(performance.now());
  assert.equal(s.pendingTaps, 0);
  assert.equal(s.me.power, CFG.world.startPower + 10, "серверне значення збігається з прогнозом");
  s.stop();
});

test("прогноз захоплення: клітинки змінюються одразу, після відповіді підтверджуються сервером", async () => {
  const s = await fresh(A);
  const cells = freeNeighbours(s, 3);
  const before = s.power;
  const r = s.dispatch({ type: "capture", cells });
  assert.equal(r.taken.length, 3);
  assert.ok(cells.every((c) => s.owners[c] === s.myId), "вигляд оновився миттєво");
  assert.ok(cells.every((c) => s.auth[c] === 0), "підтвердженого стану ще немає");
  assert.equal(s.power, before - r.spent);
  await sleep(1050);                             // ліміт state/capture на сервері
  await s.sendCaptures(performance.now());
  assert.equal(s.predicted.size, 0);
  assert.ok(cells.every((c) => s.auth[c] === s.myId), "сервер підтвердив");
  assert.equal(s.me.power, before - r.spent);
  s.stop();
});

test("клієнт не може захопити несусідню клітинку навіть локально (ті самі правила, що й на сервері)", async () => {
  const s = await fresh(A);
  const far = map.centres[map.countries.findIndex((c) => c.id === "brazil")];
  const r = s.dispatch({ type: "capture", cells: [far] });
  assert.deepEqual(r.taken, []);
  assert.equal(s.outbox.length, 0, "на сервер нічого не йде");
  s.stop();
});

test("відкат: якщо сервер відмовив (суперник встиг першим), клітинка повертається до серверного стану", async () => {
  await sleep(1050);
  const a = await connect(makeUser(9010), "france");
  await sleep(300);
  const b = await connect(makeUser(9011), "brazil");
  /* A передбачає дві вільні клітинки, маючи Power лише на них */
  as(makeUser(9010));
  await sleep(1000);
  await a.poll();
  const [x, y] = freeNeighbours(a, 2);
  const p = await db.getPlayerByTg(9010);
  await db.updatePlayer(9010, { power: 10 }, p.version);
  a.me = { ...a.me, power: 10 };
  const r = a.dispatch({ type: "capture", cells: [x, y] });
  assert.equal(r.taken.length, 2);
  /* суперник «захоплює» x на сервері до відправлення (імітуємо запис у базу) */
  const { putOwners } = await import("./helpers.mjs");
  putOwners(db, map, [[x, b.myId]]);
  await sleep(1050);
  await a.sendCaptures(performance.now());       // x тепер ворожа (20) — Power 10 не вистачає
  assert.equal(a.predicted.size, 0);
  assert.equal(a.auth[y], a.myId, "y підтверджено");
  assert.notEqual(a.owners[x], a.myId, "x відкотилась");
  a.stop(); b.stop();
});

test("якщо тап без енергії — клієнт не накручує Power", async () => {
  as(makeUser(9020));
  const s = new WorldSession();
  await s.poll(true);
  await s.join("japan");
  s.me = { ...s.me, energy: 0 };
  s.meAt = performance.now();
  assert.equal(s.tap(), null);
  assert.equal(s.pendingTaps, 0);
  s.stop();
});
