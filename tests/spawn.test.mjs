import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../shared/config.js";
import { getMap } from "../shared/terrain.js";
import { findSpawn } from "../api/_game/worldLogic.js";
import { seeded, neighboursOf } from "./helpers.mjs";

const map = getMap("world", CFG.world.cities);
const idx = (id) => map.countries.findIndex((c) => c.id === id);

test("порожній світ: 12 вільних клітинок суші у вибраній країні", () => {
  const owners = new Uint16Array(map.N);
  const cells = findSpawn(map, owners, idx("ukraine"), seeded(1));
  assert.equal(cells.length, CFG.world.startCells);
  assert.ok(cells.every((i) => map.land[i] && !owners[i]));
  assert.equal(map.countries[map.ctry[cells[0]] - 1].id, "ukraine");
  assert.equal(new Set(cells).size, cells.length);
});

test("територія вже зайнята: старт в іншому місці, не впритул до чужих", () => {
  const owners = new Uint16Array(map.N);
  for (const i of map.members[idx("ukraine")]) owners[i] = 5;
  const cells = findSpawn(map, owners, idx("ukraine"), seeded(2));
  assert.ok(cells && cells.length >= CFG.world.minStartCells);
  for (const i of cells) for (const j of neighboursOf(map, i)) assert.ok(owners[j] === 0, "поруч немає чужої клітинки");
});

test("світ повністю зайнятий → null", () => {
  const owners = new Uint16Array(map.N).fill(7);
  assert.equal(findSpawn(map, owners, idx("brazil"), seeded(3)), null);
});
