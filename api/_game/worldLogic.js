// Чиста логіка «Світу» без мережі й бази: пошук стартової території. Тестується окремо.

import { CFG } from "../../shared/config.js";
import { cellDist } from "../../shared/terrain.js";

/* Клітинка вільна й немає сусідів-чужинців (стартова територія не стартує впритул до ворога) */
const isFreeSpot = (map, owners, i) => {
  if (!map.land[i] || owners[i]) return false;
  for (let k = map.nbOff[i]; k < map.nbOff[i + 1]; k++) if (owners[map.nbIdx[k]]) return false;
  return true;
};

function grow(map, owners, start, want) {
  const out = [], seen = new Set([start]), q = [start];
  for (let n = 0; n < q.length && out.length < want; n++) {
    const i = q[n];
    if (!isFreeSpot(map, owners, i)) continue;
    out.push(i);
    for (let k = map.nbOff[i]; k < map.nbOff[i + 1]; k++) {
      const j = map.nbIdx[k];
      if (!seen.has(j)) { seen.add(j); q.push(j); }
    }
  }
  return out;
}

/* Знаходить стартову територію: спочатку у вибраній країні (від її центру), далі — в інших у випадковому порядку.
   Повертає масив клітинок або null, якщо вільного місця немає. */
export function findSpawn(map, owners, countryIdx, rnd = Math.random, want = CFG.world.startCells, min = CFG.world.minStartCells) {
  const order = [];
  if (Number.isInteger(countryIdx) && map.members[countryIdx]?.length) order.push(countryIdx);
  const others = map.countries.map((_, k) => k).filter((k) => k !== countryIdx && map.members[k].length >= min);
  others.map((k) => [rnd(), k]).sort((a, b) => a[0] - b[0]).forEach(([, k]) => order.push(k));
  for (const k of order) {
    const c = map.centres[k];
    const cand = map.members[k].slice().sort((a, b) => cellDist(map.W, a, c) - cellDist(map.W, b, c)).slice(0, 60);
    for (const s of cand) {
      if (!isFreeSpot(map, owners, s)) continue;
      const cells = grow(map, owners, s, want);
      if (cells.length >= min) return cells;
    }
  }
  return null;
}
