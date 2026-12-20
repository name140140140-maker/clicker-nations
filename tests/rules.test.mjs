import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { getMap, buildMap, CITY, MOUNTAIN, LAND } from "../shared/terrain.js";
import { priceOf, canTake, planCapture, undoCapture } from "../shared/rules.js";
import { decodeRle, encodeRle } from "../shared/rle.js";

/* Невелика карта вручну: два острови, з'єднані переправою, і вода між ними.
   1 2 3 . 4 5      країна 1: клітинки 0-2 (3 — вода), країна 2: 4-5 */
const tiny = buildMap({ id: "t", w: 6, h: 2, snow: false, bounds: { l: 0, r: 6, t: 2, b: 0 }, countries: [["a", 0, 0, 10], ["b", 4, 0, 5]], links: [2, 4], rle: "3.1 1.0 2.2 3.1 1.0 2.2" }, 0);

test("ціни: вільна 5, гора 15, ворожа 20, місто 100", () => {
  assert.deepEqual({ ...CFG.price }, { free: 5, mountain: 15, enemy: 20, city: 100 });
  const owners = new Uint16Array(tiny.N);
  const land = tiny.land;
  land[1] = MOUNTAIN;
  land[2] = CITY;
  assert.equal(priceOf(tiny, owners, 0), 5);
  assert.equal(priceOf(tiny, owners, 1), 15);
  assert.equal(priceOf(tiny, owners, 2), 100);
  owners[0] = 2; owners[1] = 2;
  assert.equal(priceOf(tiny, owners, 0), 20, "ворожа клітинка");
  assert.equal(priceOf(tiny, owners, 1), 20, "ворожа гора коштує як ворожа");
  land[1] = LAND; land[2] = LAND;
});

test("захопити можна лише сусідню клітинку; вода й чужі острови без переправи недосяжні", () => {
  const owners = new Uint16Array(tiny.N);
  owners[0] = 1;
  assert.equal(canTake(tiny, owners, 1, 1), true, "сусід по горизонталі");
  assert.equal(canTake(tiny, owners, 2, 1), false, "через клітинку — ні");
  assert.equal(canTake(tiny, owners, 3, 1), false, "вода непрохідна");
  assert.equal(canTake(tiny, owners, 0, 1), false, "свою клітинку не захоплюють");
  assert.equal(canTake(tiny, owners, 6, 1), true, "сусід по вертикалі");
});

test("морська переправа з'єднує острови в обидва боки", () => {
  const owners = new Uint16Array(tiny.N);
  owners[2] = 1;
  assert.equal(canTake(tiny, owners, 4, 1), true);
  const o2 = new Uint16Array(tiny.N);
  o2[4] = 1;
  assert.equal(canTake(tiny, o2, 2, 1), true);
});

test("послідовне захоплення: наступна клітинка може стати сусідньою до щойно взятої", () => {
  const owners = new Uint16Array(tiny.N);
  owners[0] = 1;
  const r = planCapture(tiny, owners, 1, [2, 1], 100);   // 2 ще не сусідня, а 1 — так
  assert.deepEqual(r.taken, [1]);
  assert.deepEqual(r.rejected, [2]);
  const r2 = planCapture(tiny, owners, 1, [2], 100);     // тепер 2 стала сусідньою
  assert.deepEqual(r2.taken, [2]);
});

test("не вистачає Power: клітинки відхиляються, повертається мінімальна потреба", () => {
  const owners = new Uint16Array(tiny.N);
  owners[0] = 1;
  tiny.land[1] = MOUNTAIN;
  const r = planCapture(tiny, owners, 1, [1, 6], 7);      // гора 15 не по кишені, вільна 5 — так
  assert.deepEqual(r.taken, [6]);
  assert.equal(r.spent, 5);
  assert.equal(r.need, 15);
  tiny.land[1] = LAND;
});

test("дублікати й ліміт кількості клітинок", () => {
  const owners = new Uint16Array(tiny.N);
  owners[0] = 1;
  const r = planCapture(tiny, owners, 1, [1, 1, 1], 100);
  assert.deepEqual(r.taken, [1]);
  const r2 = planCapture(tiny, owners, 1, [6, 7, 8, 9], 1000, 1);
  assert.equal(r2.taken.length, 1);
});

test("undoCapture повертає попередніх власників", () => {
  const owners = new Uint16Array(tiny.N);
  owners[0] = 1; owners[1] = 2;
  const r = planCapture(tiny, owners, 1, [1], 100);
  assert.equal(owners[1], 1);
  undoCapture(owners, r.taken, r.prev);
  assert.equal(owners[1], 2);
});

test("RLE: кодування й розкодування збігаються", () => {
  const a = Uint8Array.from([0, 0, 0, 3, 3, 1, 1, 1, 1, 0]);
  assert.deepEqual(decodeRle(encodeRle(a), a.length), a);
  assert.throws(() => decodeRle("3.1 2.0", 6));
});

test("карта world: місто дає ціну 100 лише на клітинках міст", () => {
  const w = getMap("world");
  const owners = new Uint16Array(w.N);
  let cities = 0;
  for (const i of w.cells) if (priceOf(w, owners, i) === CFG.price.city) cities++;
  assert.equal(cities, 30);
});
