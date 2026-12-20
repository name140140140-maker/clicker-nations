/* Побудова карти з вшитих даних: суша/вода, гори, міста, сусідство клітинок і морські переправи.
   Один і той самий код працює в браузері й на сервері, тому правила збігаються. */

import { CFG } from './config.js';
import { MAPS } from './maps/index.js';
import { decodeRle } from './rle.js';

export const WATER = 0, LAND = 1, MOUNTAIN = 2, CITY = 3;

/* Гірські хребти: [довгота, широта, піввісь по довготі, піввісь по широті] */
const MOUNT = [[85, 31, 13, 4], [-70, -20, 3, 22], [-113, 45, 6, 14], [10, 46.5, 6, 1.5], [59, 60, 1.5, 9], [44, 42.5, 4, 1.5], [24, 47.5, 3, 1.5], [0, 42.7, 3, 0.8], [14, 65, 3, 6]];

export const cellDist = (W, a, b) => Math.hypot((a % W) - (b % W), ((a / W) | 0) - ((b / W) | 0));

const cache = new Map();

/* Повертає незмінну структуру карти. cities — скільки найбільших країн отримують місто. */
export function getMap(id, cities = CFG.short.cities) {
  const key = id + ':' + cities;
  if (!cache.has(key)) cache.set(key, buildMap(MAPS[id], cities));
  return cache.get(key);
}

export function buildMap(def, cities = CFG.short.cities) {
  if (!def) throw new Error('Невідома карта');
  const { w: W, h: H } = def;
  const N = W * H;
  const ctry = decodeRle(def.rle, N);
  const countries = def.countries.map(([id, x, y, pop]) => ({ id, x, y, pop }));

  const cells = [];
  const members = countries.map(() => []);
  for (let i = 0; i < N; i++) if (ctry[i]) { cells.push(i); members[ctry[i] - 1].push(i); }

  /* Суміжність: 4 сусіди на суші + морські переправи (в обидва боки) */
  const links = [];
  for (let k = 0; k + 1 < def.links.length; k += 2) links.push([def.links[k], def.links[k + 1]]);
  const extra = new Map();
  for (const [a, b] of links) {
    (extra.get(a) || extra.set(a, []).get(a)).push(b);
    (extra.get(b) || extra.set(b, []).get(b)).push(a);
  }
  const nbOff = new Int32Array(N + 1);
  const tmp = [];
  for (let i = 0; i < N; i++) {
    nbOff[i] = tmp.length;
    if (!ctry[i]) continue;
    const x = i % W;
    if (x > 0 && ctry[i - 1]) tmp.push(i - 1);
    if (x < W - 1 && ctry[i + 1]) tmp.push(i + 1);
    if (i >= W && ctry[i - W]) tmp.push(i - W);
    if (i < N - W && ctry[i + W]) tmp.push(i + W);
    const e = extra.get(i);
    if (e) for (const j of e) tmp.push(j);
  }
  nbOff[N] = tmp.length;
  const nbIdx = Int32Array.from(tmp);

  /* Рельєф */
  const land = new Uint8Array(N);
  const b = def.bounds;
  for (const i of cells) {
    const lo = b.l + (((i % W) + 0.5) / W) * (b.r - b.l);
    const la = b.t - ((((i / W) | 0) + 0.5) / H) * (b.t - b.b);
    land[i] = MOUNT.some(([x, y, a, c]) => ((lo - x) / a) ** 2 + ((la - y) / c) ** 2 < 1) ? MOUNTAIN : LAND;
  }
  const centre = (k) => {
    const c = countries[k], t = c.y * W + c.x;
    let best = members[k][0], bd = cellDist(W, best, t);
    for (const i of members[k]) { const d = cellDist(W, i, t); if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const centres = countries.map((_, k) => (members[k].length ? centre(k) : -1));
  countries
    .map((_, k) => k)
    .filter((k) => members[k].length)
    .sort((a, c) => countries[c].pop - countries[a].pop)
    .slice(0, cities)
    .forEach((k) => { land[centres[k]] = CITY; });

  /* Країни, де є з чого починати (≥6 клітинок; якщо таких менше 4 — усі непорожні) */
  const playable = (() => {
    const f = (n) => countries.map((_, k) => k).filter((k) => members[k].length >= n);
    const a = f(6);
    return a.length < 4 ? f(1) : a;
  })();

  return Object.freeze({
    id: def.id, W, H, N, snow: !!def.snow, def, ctry, land, countries, members, cells: Int32Array.from(cells),
    nbOff, nbIdx, links, centres, playable,
    cityCells: cells.filter((i) => land[i] === CITY),
    landCount: cells.length,
  });
}

/* Поле відстаней (у кроках) від клітинки t по суші та переправах: армія бота йде за ним */
export function distanceField(map, t) {
  const { N, nbOff, nbIdx } = map;
  const d = new Int32Array(N).fill(1e6);
  const q = new Int32Array(N);
  let head = 0, tail = 0;
  d[t] = 0; q[tail++] = t;
  while (head < tail) {
    const i = q[head++];
    for (let k = nbOff[i]; k < nbOff[i + 1]; k++) {
      const j = nbIdx[k];
      if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q[tail++] = j; }
    }
  }
  return d;
}
