// Клікер «Світу» живе лише на сервері (за зразком старого power.js): клієнт надсилає кількість тапів,
// сервер перевіряє енергію, рахує рівень і Power. Енергія й рівень не дають накрутити Power швидше, ніж дозволяє гра.
// Усі числа — у shared/config.js (CFG.world.clicker).

import { CFG } from "../../shared/config.js";

const LEVELS = CFG.world.clicker.levels;

export function levelIndex(taps) {
  let lv = 0;
  for (let i = 0; i < LEVELS.length; i++) if (taps >= LEVELS[i].at) lv = i;
  return lv;
}

/* Характеристики клікера для загальної кількості тапів */
export function clickerStats(taps) {
  const lv = levelIndex(Math.max(0, Number(taps) || 0));
  const cur = LEVELS[lv], next = LEVELS[lv + 1] || null;
  return { level: lv + 1, tap: cur.tap, emax: cur.emax, regen: cur.regen, from: cur.at, next: next ? next.at : null };
}

/* Енергія гравця на момент now (мс): збережене значення + відновлення, але не більше максимуму */
export function energyAt(p, now) {
  const s = clickerStats(p.taps);
  const stored = Number.isFinite(Number(p.energy)) ? Number(p.energy) : s.emax;
  const dt = Math.max(0, now - (Number(p.energy_ts) || now)) / 1000;
  return Math.min(s.emax, stored + dt * s.regen);
}

/* Зараховує n тапів: не більше, ніж дозволяє енергія (+ невеликий запас на розбіжність годинників) */
export function applyClick(p, n, now) {
  const { tolerance, maxPerSync } = CFG.world.clicker;
  const s = clickerStats(p.taps);
  const cur = energyAt(p, now);
  const want = Math.max(0, Math.min(maxPerSync, Math.floor(Number(n) || 0)));
  const credited = Math.min(want, Math.floor(cur) + (want > 0 ? tolerance : 0));
  return {
    credited,
    patch: {
      power: Number(p.power) + credited * s.tap,
      energy: Math.max(0, cur - credited),
      energy_ts: now,
      taps: Number(p.taps) + credited,
    },
  };
}

/* Те, що віддаємо клієнту про гравця */
export function publicMe(p, now) {
  const s = clickerStats(p.taps);
  return {
    pid: p.pid, nick: p.nick, joined: !!p.joined, country: p.country || null,
    power: Number(p.power), taps: Number(p.taps),
    energy: Math.round(energyAt(p, now) * 100) / 100,
    level: s.level, tap: s.tap, emax: s.emax, regen: s.regen, levelFrom: s.from, levelNext: s.next,
  };
}
