import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { clickerStats, energyAt, applyClick, publicMe } from "../api/_game/power.js";

const L = CFG.world.clicker.levels;
const base = (extra = {}) => ({ pid: 1, nick: "n", power: 0, taps: 0, energy: 100, energy_ts: 1000, joined: true, ...extra });

test("рівні клікера залежать від кількості тапів", () => {
  assert.equal(clickerStats(0).level, 1);
  assert.equal(clickerStats(L[1].at - 1).level, 1);
  assert.equal(clickerStats(L[1].at).level, 2);
  assert.equal(clickerStats(L[1].at).tap, L[1].tap);
  assert.equal(clickerStats(10 ** 9).level, L.length);
  assert.equal(clickerStats(10 ** 9).next, null);
});

test("енергія відновлюється, але не вище максимуму", () => {
  const p = base({ energy: 0 });
  assert.equal(energyAt(p, 1000), 0);
  assert.equal(energyAt(p, 11_000), 10 * L[0].regen);
  assert.equal(energyAt(p, 1000 + 1e9), L[0].emax);
});

test("тапи зараховуються лише в межах енергії (+ запас на розбіжність годинників)", () => {
  const tol = CFG.world.clicker.tolerance;
  const r = applyClick(base({ energy: 10 }), 50, 1000);
  assert.equal(r.credited, 10 + tol);
  assert.equal(r.patch.power, (10 + tol) * L[0].tap);
  assert.equal(r.patch.energy, 0);
  assert.equal(r.patch.taps, 10 + tol);
});

test("нуль тапів нічого не змінює, а недійсні значення вважаються нулем", () => {
  for (const n of [0, -5, NaN, "abc", null, undefined]) assert.equal(applyClick(base(), n, 1000).credited, 0);
});

test("за один запит не більше maxPerSync, Power рахується за рівнем", () => {
  const p = base({ energy: 200, taps: L[3].at });
  const r = applyClick(p, 500, 1000);
  assert.equal(r.credited, CFG.world.clicker.maxPerSync);
  assert.equal(r.patch.power, r.credited * L[3].tap);
});

test("publicMe не віддає службових полів", () => {
  const me = publicMe({ ...base(), tg_id: 5, ticket: { t: 1 }, version: 3 }, 1000);
  assert.ok(!("tg_id" in me) && !("ticket" in me) && !("version" in me));
  assert.equal(me.level, 1);
});
