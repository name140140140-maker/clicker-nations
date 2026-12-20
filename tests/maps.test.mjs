import test from "node:test";
import assert from "node:assert/strict";
import { MAPS, SHORT_MAP_IDS, WORLD_MAP_ID } from "../shared/maps/index.js";
import { getMap } from "../shared/terrain.js";

test("усі карти розкодовуються, мають країни й міста", () => {
  for (const id of Object.keys(MAPS)) {
    const m = getMap(id);
    assert.equal(m.N, MAPS[id].w * MAPS[id].h);
    assert.ok(m.landCount > 1000, id);
    assert.ok(m.cityCells.length >= 7, id);
    assert.ok(m.playable.length >= 4, id);
    const ids = new Set(m.countries.map((c) => c.id));
    assert.equal(ids.size, m.countries.length, "унікальні id країн у " + id);
  }
});

test("уся суша кожної карти зв'язна (острови з'єднані переправами)", () => {
  for (const id of Object.keys(MAPS)) {
    const m = getMap(id);
    const seen = new Uint8Array(m.N);
    const q = [m.cells[0]];
    seen[m.cells[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      for (let k = m.nbOff[i]; k < m.nbOff[i + 1]; k++) { const j = m.nbIdx[k]; if (!seen[j]) { seen[j] = 1; q.push(j); } }
    }
    assert.equal(q.length, m.landCount, `карта ${id}: недосяжних клітинок ${m.landCount - q.length}`);
  }
});

test("мала й велика карти: короткі карти не містять world", () => {
  assert.ok(!SHORT_MAP_IDS.includes(WORLD_MAP_ID));
  assert.equal(getMap(WORLD_MAP_ID).W, 240);
});

/* Крим — Україна (міжнародно визнані кордони) */
const CRIMEA_POINTS = [["Сімферополь", 34.1, 44.95], ["Севастополь", 33.55, 44.6]];
test("Крим на картах належить Україні", () => {
  for (const id of ["eu", "asia", "world"]) {
    const m = getMap(id), d = MAPS[id], b = d.bounds;
    const ukraine = m.countries.findIndex((c) => c.id === "ukraine") + 1;
    for (const [name, lon, lat] of CRIMEA_POINTS) {
      const x = Math.floor(((lon - b.l) / (b.r - b.l)) * d.w), y = Math.floor(((b.t - lat) / (b.t - b.b)) * d.h);
      assert.equal(m.ctry[y * d.w + x], ukraine, `${id}: ${name}`);
    }
    /* жодної відірваної клітинки Росії на півострові */
    const russia = m.countries.findIndex((c) => c.id === "russia") + 1;
    for (let i = 0; i < m.N; i++) {
      if (m.ctry[i] !== russia) continue;
      const lon = b.l + (((i % d.w) + 0.5) / d.w) * (b.r - b.l), lat = b.t - ((((i / d.w) | 0) + 0.5) / d.h) * (b.t - b.b);
      const inBox = lon > 32.2 && lon < 36.2 && lat > 44.4 && lat < 45.9;
      if (!inBox) continue;
      let ruNeighbours = 0;
      for (const j of [i - 1, i + 1, i - d.w, i + d.w]) if (m.ctry[j] === russia) ruNeighbours++;
      assert.ok(ruNeighbours > 0, `${id}: ізольована клітинка Росії біля Криму (${lon.toFixed(1)}, ${lat.toFixed(1)})`);
    }
  }
});
