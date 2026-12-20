/* Симуляція короткої гри: ти + 3 боти на малій карті. Без DOM і без таймерів — лише стан і функції,
   тому її легко тестувати, а дії гравця — це команди (dispatch), які можна передати мережею. */

import { CFG } from './config.js';
import { CITY, cellDist, distanceField } from './terrain.js';
import { canTake, priceOf, planCapture } from './rules.js';

export const BOT_KINDS = Object.freeze(['aggressive', 'cautious', 'vengeful']);

/* Власник у масиві owners: id гравця = індекс у players + 1 (0 — нічия) */
export function createShortGame({ map, myCountry, nick = '', rnd = Math.random, cfg = CFG.short }) {
  const owners = new Uint16Array(map.N);
  const picked = [myCountry];
  const pool = map.playable.map((k) => [rnd(), k]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  for (const far of [25, 0]) {
    for (const k of pool) {
      if (picked.length < 1 + cfg.bots && !picked.includes(k) && picked.every((j) => cellDist(map.W, map.centres[j], map.centres[k]) > far)) picked.push(k);
    }
  }
  const players = picked.map((country, idx) => ({
    id: idx + 1, bot: idx > 0, kind: idx > 0 ? BOT_KINDS[(idx - 1) % BOT_KINDS.length] : null,
    country, name: idx > 0 ? '' : nick, power: cfg.start, cells: 0, cities: 0, foe: 1, target: -1, field: null, think: 0,
  }));
  const game = { map, cfg, rnd, owners, players, elapsed: 0, clock: 0, over: false, result: null, changes: [], captures: 0 };
  /* Стартова територія: заливка від центру країни, не більше cfg.startCells клітинок */
  picked.forEach((k, idx) => {
    const p = players[idx];
    const q = [map.centres[k]];
    for (let n = 0; n < q.length && p.cells < cfg.startCells; n++) {
      const i = q[n];
      if (!owners[i]) {
        claim(game, i, p.id);
        for (let e = map.nbOff[i]; e < map.nbOff[i + 1]; e++) q.push(map.nbIdx[e]);
      }
    }
  });
  return game;
}

/* Змінює власника клітинки й веде облік клітинок/міст */
export function claim(game, i, pid) {
  const { owners, players, map } = game;
  const old = owners[i];
  if (old) {
    players[old - 1].cells--;
    if (map.land[i] === CITY) players[old - 1].cities--;
    players[old - 1].foe = pid;
  }
  owners[i] = pid;
  players[pid - 1].cells++;
  if (map.land[i] === CITY) players[pid - 1].cities++;
  game.changes.push(i);
}

export const income = (game, p) => game.cfg.base + p.cells * game.cfg.perCell + p.cities * game.cfg.perCity;
export const sharePct = (game, p) => (p.cells / game.map.landCount) * 100;
export const leader = (game) => game.players.reduce((a, q) => (q.cells > a.cells ? q : a), game.players[0]);

/* Команда гравця. Підтримується { type: 'capture', cells: [...] } — клітинки в порядку малювання.
   Повертає { taken, spent, need }; клітинки, які не можна взяти, просто відхиляються. */
export function dispatch(game, cmd, pid = 1) {
  if (game.over || !cmd || cmd.type !== 'capture' || !Array.isArray(cmd.cells)) return { taken: [], spent: 0, need: 0 };
  const me = game.players[pid - 1];
  /* planCapture мутує owners, тому спершу відкочуємо й застосовуємо через claim — так ведеться облік */
  const r = planCapture(game.map, game.owners, pid, cmd.cells, me.power);
  for (let k = 0; k < r.taken.length; k++) game.owners[r.taken[k]] = r.prev[k];
  for (const i of r.taken) claim(game, i, pid);
  me.power -= r.spent;
  game.captures += r.taken.length;
  return { taken: r.taken, spent: r.spent, need: r.need };
}

function setTarget(game, p, t) {
  p.target = t;
  p.field = distanceField(game.map, t);
}

function advance(game, p) {
  if (!p.field) return;
  const { map, owners, rnd } = game;
  const list = [];
  for (const i of map.cells) if (canTake(map, owners, i, p.id)) list.push([p.field[i] + rnd() * 4, i]);
  list.sort((a, b) => a[0] - b[0]);
  let n = 2;
  for (const [, i] of list) {
    const c = priceOf(map, owners, i);
    if (p.power < c) break;
    p.power -= c;
    claim(game, i, p.id);
    if (!--n) break;
  }
}

/* aggressive — частіше б'є сусідів, cautious — бере лише вільні землі, vengeful — мститься тому, хто забрав його землі */
function think(game, p) {
  const { map, owners, rnd, players } = game;
  const mine = [];
  for (const i of map.cells) if (owners[i] === p.id) mine.push(i);
  if (!mine.length) return;
  const from = mine[(rnd() * mine.length) | 0];
  let want = (i) => owners[i] !== p.id;
  if (p.kind === 'aggressive' && rnd() < 0.4) want = (i) => owners[i] > 0 && owners[i] !== p.id;
  if (p.kind === 'cautious') want = (i) => owners[i] === 0;
  if (p.kind === 'vengeful' && rnd() < 0.6 && p.foe !== p.id && players[p.foe - 1].cells) want = (i) => owners[i] === p.foe;
  let t = -1, bd = 1e9;
  for (const i of map.cells) {
    if (!want(i)) continue;
    const d = cellDist(map.W, i, from) - (map.land[i] === CITY ? 8 : 0) + rnd() * 10;
    if (d < bd) { bd = d; t = i; }
  }
  if (t >= 0) setTarget(game, p, t);
}

/* Крок симуляції на dt секунд */
export function update(game, dt) {
  if (game.over) return;
  const { players, cfg, rnd } = game;
  game.elapsed += dt;
  game.clock += dt;
  for (const q of players) {
    if (!q.cells) continue;
    q.power += income(game, q) * dt;
    if (q.bot && (q.think -= dt) <= 0) {
      q.think = cfg.botThink[0] + rnd() * (cfg.botThink[1] - cfg.botThink[0]);
      think(game, q);
    }
  }
  if (game.clock > cfg.botStep) {
    game.clock = 0;
    for (const q of players) if (q.bot && q.cells) advance(game, q);
  }
  const lead = leader(game);
  if (!players[0].cells) finish(game, false, 'lostAll', lead);
  else if (lead.cells >= game.map.landCount * cfg.win || game.elapsed >= cfg.time) {
    const reachedShare = lead.cells >= game.map.landCount * cfg.win;
    finish(game, lead.id === 1, lead.id === 1 ? "win" : reachedShare ? "lostShare" : "lostTime", lead);
  }
}

function finish(game, won, reason, lead) {
  game.over = true;
  game.result = { won, reason, leader: lead.id, leaderPct: sharePct(game, lead), pct: sharePct(game, game.players[0]), elapsed: game.elapsed };
}
