// Профіль гравця й таблиця лідерів: POST /api/game?action=profile  { initData, op, ... }
//   login       — створює запис гравця (якщо його ще немає) і повертає профіль
//   set         { nick?, lang?, onboarded? } — зміна ніка/мови
//   board       { limit? } — топ за перемогами + місце самого гравця
//   game-start  { map } — квиток короткої гри (сервер запам'ятовує час старту)
//   game-end    { map, won } — результат зараховується лише з квитком і правдоподібним часом партії
// Коротка гра йде повністю на клієнті, тому квиток і часові межі — єдина перевірка, яку тут можна зробити.

import { verifyTelegramInitData } from "../_telegramAuth.js";
import { rateLimit, clientIp, fail } from "../_security.js";
import { CFG } from "../../shared/config.js";
import { createDb } from "./db.js";
import { ensurePlayer, mutatePlayer, normLang, publicProfile, sanitizeNick, tgName } from "./players.js";

export function makeProfileHandler(deps = {}) {
  const db = deps.db ?? createDb();
  const verify = deps.verify ?? verifyTelegramInitData;
  const botToken = deps.botToken ?? (() => process.env.BOT_TOKEN);
  const now = deps.now ?? Date.now;
  const configured = deps.db ? () => true : () => !!(process.env.BOT_TOKEN && process.env.SUPABASE_SERVICE_KEY);
  const ok = (res, data) => res.status(200).json({ ok: true, ...data });

  return async function handler(req, res) {
    if (req.method !== "POST") return fail(res, 405, "Method not allowed");
    if (!rateLimit("profile:" + clientIp(req), 120, 60_000)) return fail(res, 429, "Забагато запитів");
    if (!configured()) return fail(res, 500, "Сервер не налаштований");
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const user = verify(body.initData, botToken());
    if (!user) return fail(res, 401, "Не вдалося підтвердити користувача");
    const tg = Number(user.id);

    try {
      switch (body.op) {
        case "login": {
          return ok(res, { profile: publicProfile(await ensurePlayer(db, user)) });
        }
        case "set": {
          if (!rateLimit("profile-set:" + tg, 10, 60_000)) return fail(res, 429, "Забагато змін");
          const nick = body.nick != null ? sanitizeNick(body.nick, tgName(user)) : null;
          const lang = body.lang != null ? normLang(body.lang, "") : "";
          const { row } = await mutatePlayer(db, user, (p) => {
            const patch = {};
            if (nick != null && nick !== p.nick) patch.nick = nick;
            if (lang && lang !== p.lang) patch.lang = lang;
            if (body.onboarded === true && !p.onboarded) patch.onboarded = true;
            return Object.keys(patch).length ? patch : null;
          });
          return ok(res, { profile: publicProfile(row) });
        }
        case "board": {
          const limit = Math.max(1, Math.min(20, Math.floor(Number(body.limit) || 5)));
          const lb = await db.leaderboard(tg, limit);
          return ok(res, { top: lb?.top || [], me: lb?.me || null });
        }
        case "game-start": {
          const [n, ms] = CFG.gameTicket.startRate;
          if (!rateLimit("game-start:" + tg, n, ms)) return fail(res, 429, "Не так швидко");
          const map = String(body.map || "").slice(0, 16);
          await mutatePlayer(db, user, () => ({ ticket: { t: now(), map } }));
          return ok(res, {});
        }
        case "game-end": {
          let verdict = { counted: false };
          const { row } = await mutatePlayer(db, user, (p) => {
            const t = p.ticket;
            if (!t || !Number.isFinite(Number(t.t))) { verdict = { counted: false, reason: "no_ticket" }; return null; }
            const sec = (now() - Number(t.t)) / 1000;
            const { minSeconds, maxSeconds } = CFG.gameTicket;
            if (sec < minSeconds || sec > maxSeconds || String(body.map || "") !== t.map) { verdict = { counted: false, reason: "invalid" }; return { ticket: null }; }
            const won = body.won === true;
            verdict = { counted: true, won };
            return { ticket: null, games: p.games + 1, wins: p.wins + (won ? 1 : 0) };
          });
          return ok(res, { ...verdict, profile: publicProfile(row) });
        }
        default:
          return fail(res, 400, "Невідома дія");
      }
    } catch (err) {
      console.error("profile error:", err?.message || err);
      return fail(res, 500, "Помилка сервера");
    }
  };
}

export default makeProfileHandler();
