import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { getMap } from "../shared/terrain.js";
import { createShortGame, update, dispatch, claim, income, leader } from "../shared/sim.js";
import { seeded } from "./helpers.mjs";

const eu = getMap("eu");
const ua = eu.countries.findIndex((c) => c.id === "ukraine");
const newGame = (seed = 3, map = eu, country = ua) => createShortGame({ map, myCountry: country, nick: "Я", rnd: seeded(seed) });

test("старт: 4 гравці в різних країнах, по 12 клітинок і 150 Power; боти — 3", () => {
  const g = newGame();
  assert.equal(g.players.length, 4);
  assert.equal(g.players.filter((p) => p.bot).length, CFG.short.bots);
  assert.equal(new Set(g.players.map((p) => p.country)).size, 4);
  for (const p of g.players) { assert.equal(p.cells, CFG.short.startCells); assert.equal(p.power, CFG.short.start); }
  assert.equal(g.players[0].country, ua);
  assert.deepEqual(g.players.slice(1).map((p) => p.kind), ["aggressive", "cautious", "vengeful"]);
});

test("дохід: 8 + 0.06 за клітинку + 3 за місто, Power зростає з часом", () => {
  const g = newGame();
  const me = g.players[0];
  assert.ok(Math.abs(income(g, me) - (8 + me.cells * 0.06 + me.cities * 3)) < 1e-9);
  const before = me.power;
  update(g, 1);
  assert.ok(Math.abs(me.power - before - income(g, me)) < 1e-6);
});

test("команда capture: сусідні клітинки беруться за ціною, чужі відхиляються", () => {
  const g = newGame();
  const me = g.players[0];
  const mine = [...eu.cells].filter((i) => g.owners[i] === 1);
  const free = [];
  for (const i of mine) for (let k = eu.nbOff[i]; k < eu.nbOff[i + 1]; k++) { const j = eu.nbIdx[k]; if (!g.owners[j] && !free.includes(j)) free.push(j); }
  const cell = free.find((j) => eu.land[j] === 1);
  const far = eu.centres[eu.countries.findIndex((c) => c.id === "portugal")];
  const before = me.power;
  const r = dispatch(g, { type: "capture", cells: [far, cell] });
  assert.deepEqual(r.taken, [cell]);
  assert.equal(me.power, before - CFG.price.free);
  assert.equal(me.cells, CFG.short.startCells + 1);
  assert.equal(g.owners[cell], 1);
  assert.ok(g.changes.includes(cell));
});

test("ворожа клітинка: нападник платить 20, жертва втрачає клітинку й запам'ятовує ворога", () => {
  const g = newGame();
  const bot = g.players[1], me = g.players[0];
  /* віддаємо ботові одну клітинку гравця, а тоді відбиваємо її назад */
  const mine = [...eu.cells].filter((i) => g.owners[i] === 1);
  const victim = mine[0];
  claim(g, victim, bot.id);
  assert.equal(me.foe, bot.id, "жертва запам'ятала нападника");
  assert.equal(bot.cells, CFG.short.startCells + 1);
  me.power = 100;
  const nb = [];
  for (let k = eu.nbOff[victim]; k < eu.nbOff[victim + 1]; k++) if (g.owners[eu.nbIdx[k]] === 1) nb.push(eu.nbIdx[k]);
  assert.ok(nb.length, "поруч є клітинка гравця");
  const r = dispatch(g, { type: "capture", cells: [victim] });
  assert.equal(r.spent, eu.land[victim] === 3 ? CFG.price.city : CFG.price.enemy);
  assert.equal(g.owners[victim], 1);
});

test("перемога: ≥35% суші → виграш негайно", () => {
  const g = newGame();
  let n = 0;
  for (const i of eu.cells) { if (n >= eu.landCount * CFG.short.win) break; if (g.owners[i] !== 1) { claim(g, i, 1); } n = g.players[0].cells; }
  update(g, 0.01);
  assert.equal(g.over, true);
  assert.deepEqual([g.result.won, g.result.reason], [true, "win"]);
});

test("час вийшов: перемагає той, у кого найбільше землі; при рівності — гравець", () => {
  const g = newGame();
  g.elapsed = CFG.short.time - 0.001;
  const bot = g.players[2];
  const spare = [...eu.cells].filter((i) => !g.owners[i]).slice(0, 5);
  for (const i of spare) claim(g, i, bot.id);
  update(g, 0.1);
  assert.equal(g.over, true);
  assert.deepEqual([g.result.won, g.result.reason, g.result.leader], [false, "lostTime", bot.id]);

  const g2 = newGame();
  g2.elapsed = CFG.short.time - 0.001;
  update(g2, 0.1);
  assert.equal(leader(g2).id, 1);
  assert.deepEqual([g2.result.won, g2.result.reason], [true, "win"]);
});

test("бот набрав 35% суші раніше за час → поразка з причиною lostShare", () => {
  const g = newGame();
  const bot = g.players[1];
  let n = 0;
  for (const i of eu.cells) { if (bot.cells >= eu.landCount * CFG.short.win) break; if (g.owners[i] !== bot.id && g.owners[i] !== 1) claim(g, i, bot.id); n++; }
  update(g, 0.01);
  assert.deepEqual([g.over, g.result.won, g.result.reason, g.result.leader], [true, false, "lostShare", bot.id]);
  assert.ok(g.result.leaderPct >= 35);
});

test("втрата всіх клітинок = поразка", () => {
  const g = newGame();
  for (const i of [...eu.cells].filter((x) => g.owners[x] === 1)) claim(g, i, 2);
  update(g, 0.05);
  assert.deepEqual([g.over, g.result.won, g.result.reason], [true, false, "lostAll"]);
  assert.deepEqual(dispatch(g, { type: "capture", cells: [0] }).taken, [], "після завершення команди не діють");
});

test("боти розширюються, симуляція детермінована за однакового seed", () => {
  const run = (seed) => { const g = newGame(seed); for (let t = 0; t < 600; t++) update(g, 0.1); return g.players.map((p) => p.cells).join(","); };
  assert.equal(run(9), run(9));
  const g = newGame(9);
  for (let t = 0; t < 300; t++) update(g, 0.1);
  assert.ok(g.players.slice(1).every((p) => p.cells > CFG.short.startCells), "кожен бот виріс");
  assert.ok(g.players.every((p) => p.power >= 0), "Power не йде в мінус");
});

test("кожна мала карта дає повноцінну партію (4 гравці, партія завершується)", () => {
  for (const id of ["eu", "asia", "africa", "oceania", "sa", "na", "ant"]) {
    const m = getMap(id);
    const g = createShortGame({ map: m, myCountry: m.playable[0], rnd: seeded(5) });
    assert.equal(g.players.length, 4, id);
    for (let t = 0; t < 3100 && !g.over; t++) update(g, 0.1);
    assert.ok(g.over, id);
  }
});
