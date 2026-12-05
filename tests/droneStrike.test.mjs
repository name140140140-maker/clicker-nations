import test from "node:test";
import assert from "node:assert/strict";
import { DRONE_KINDS, DRONE_KIND_IDS, DRONE_HITS, rollStrike, strikeReport, hitText } from "../src/droneStrike.js";

/* детермінований «генератор»: віддає значення по колу */
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

test("ліміти загиблих збігаються із завданням: місто 20, енергетика 5, цивільна 10, урядові 10", () => {
  assert.deepEqual(DRONE_KIND_IDS, ["city", "energy", "gov", "civil"]);
  assert.equal(DRONE_KINDS.city.maxDead, 20);
  assert.equal(DRONE_KINDS.energy.maxDead, 5);
  assert.equal(DRONE_KINDS.civil.maxDead, 10);
  assert.equal(DRONE_KINDS.gov.maxDead, 10);
});

test("дерево, дорога, земля, промах і невідомі удари: завжди без жертв", () => {
  for (const hit of ["tree", "road", "ground", "none", "unknown"]) {
    for (const kind of DRONE_KIND_IDS) {
      for (let s = 1; s < 40; s++) assert.deepEqual(rollStrike(kind, hit, rng(s)), { outcome: "none", dead: 0, injured: 0 });
    }
  }
  assert.deepEqual(rollStrike("nope", "target", () => 0.99), { outcome: "none", dead: 0, injured: 0 });
});

test("влучання в ціль: три наслідки (без жертв / лише поранені / загиблі)", () => {
  assert.equal(rollStrike("city", "target", seq([0.1])).outcome, "none");
  assert.equal(rollStrike("city", "target", seq([0.4, 0.5, 0.5])).outcome, "injured");
  const dead = rollStrike("city", "target", seq([0.9, 0.99, 0.5]));
  assert.equal(dead.outcome, "dead");
  assert.ok(dead.dead >= 1 && dead.dead <= 20);
});

test("кількість жертв завжди в межах категорії (багато випадкових кидків)", () => {
  const seen = { none: 0, injured: 0, dead: 0 };
  for (const kind of DRONE_KIND_IDS) {
    const max = DRONE_KINDS[kind].maxDead;
    for (const hit of ["target", "building"]) {
      for (let s = 1; s <= 3000; s++) {
        const r = rollStrike(kind, hit, rng(s * 7919 + 13));
        seen[r.outcome]++;
        assert.ok(r.dead >= 0 && r.dead <= max, `${kind}/${hit}: загиблих ${r.dead} > ${max}`);
        if (r.outcome === "none") assert.ok(r.dead === 0 && r.injured === 0);
        if (r.outcome === "injured") { assert.equal(r.dead, 0); assert.ok(r.injured > max, "«багато поранених» має бути більше за ліміт загиблих"); }
        if (r.outcome === "dead") { assert.ok(r.dead >= 1); assert.ok(r.injured <= r.dead * 3 + 2); }
      }
    }
  }
  assert.ok(seen.none > 0 && seen.injured > 0 && seen.dead > 0, "усі три наслідки трапляються");
});

test("інша будівля менш смертельна, ніж ціль", () => {
  const avgDead = (hit) => { let s = 0; for (let i = 1; i <= 4000; i++) s += rollStrike("city", hit, rng(i * 31 + 7)).dead; return s / 4000; };
  assert.ok(avgDead("building") < avgDead("target"));
});

test("тексти звіту й влучання", () => {
  assert.equal(strikeReport({ outcome: "none", dead: 0, injured: 0 }), "Без жертв");
  assert.equal(strikeReport({ outcome: "injured", dead: 0, injured: 14 }), "Загиблих немає, поранених: 14");
  assert.equal(strikeReport({ outcome: "dead", dead: 3, injured: 7 }), "Загинуло: 3 · поранених: 7");
  for (const h of DRONE_HITS) assert.ok(hitText(h).length > 3);
});

import { addStrikeToTotals, DRONE_DAILY_DEAD_CAP } from "../src/droneStrike.js";
test("добовий ліміт загиблих на країну: зайве не зараховується, нова доба обнуляє лічильник", () => {
  const t0 = Date.UTC(2026, 11, 4, 12);
  let cur = null, applied;
  ({ next: cur, applied } = addStrikeToTotals(cur, t0, { dead: 20, injured: 30 }));
  assert.equal(applied, 20); assert.deepEqual([cur.d, cur.i, cur.n, cur.dd], [20, 30, 1, 20]);
  for (let i = 0; i < 9; i++) ({ next: cur, applied } = addStrikeToTotals(cur, t0, { dead: 20, injured: 0 }));
  assert.equal(cur.d, DRONE_DAILY_DEAD_CAP);
  ({ next: cur, applied } = addStrikeToTotals(cur, t0 + 1000, { dead: 7, injured: 4 }));
  assert.equal(applied, 0); assert.equal(cur.d, DRONE_DAILY_DEAD_CAP); assert.equal(cur.n, 11);
  ({ next: cur, applied } = addStrikeToTotals(cur, t0 + 86400000, { dead: 7, injured: 4 }));
  assert.equal(applied, 7); assert.equal(cur.d, DRONE_DAILY_DEAD_CAP + 7); assert.equal(cur.dd, 7);
});
