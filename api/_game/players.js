// Спільні речі для профілю гравця: очищення ніка, мова, створення запису за Telegram-користувачем.

import { CFG } from "../../shared/config.js";

const BAD = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g;

const cleanNick = (s) =>
  Array.from(String(s ?? "").replace(/[\t\n\r\f\v]+/g, " ").replace(BAD, "").replace(/\s+/g, " ").trim()).slice(0, CFG.nickMax).join("").trim();

/* Нік: очищений ввід гравця, інакше ім'я з Telegram, інакше «Player» */
export function sanitizeNick(raw, fallback = "") {
  return cleanNick(raw) || cleanNick(fallback) || "Player";
}

export const tgName = (user) => String(user?.first_name || user?.username || "");

export function normLang(l, fallback = "en") {
  const x = String(l || "").slice(0, 2).toLowerCase();
  return CFG.languages.includes(x) ? x : fallback;
}

/* Повертає запис гравця (створює, якщо його ще немає) */
export async function ensurePlayer(db, user) {
  const tg = Number(user.id);
  const existing = await db.getPlayerByTg(tg);
  if (existing) return existing;
  return db.insertPlayer({ tg_id: tg, nick: sanitizeNick("", tgName(user)), lang: normLang(user.language_code) });
}

/* Оптимістичне оновлення запису гравця: fn(row) → patch | null (нічого не міняти) */
export async function mutatePlayer(db, user, fn) {
  for (let i = 0; i < 5; i++) {
    const row = await ensurePlayer(db, user);
    const patch = fn(row);
    if (!patch) return { row, changed: false };
    const next = await db.updatePlayer(Number(user.id), patch, row.version);
    if (next) return { row: next, changed: true };
  }
  throw new Error("player update: забагато конфліктів");
}

export const publicProfile = (p) => ({
  pid: p.pid, nick: p.nick, lang: p.lang, wins: p.wins, games: p.games, joined: !!p.joined, onboarded: !!p.onboarded,
});
