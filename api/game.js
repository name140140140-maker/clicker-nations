// Єдина серверна функція для ігрових дій (на тарифі Hobby ліміт — 12 функцій на деплой).
// Виклик: POST /api/game?action=<назва>. Самі обробники лежать у api/_game/ (файли й папки з "_" не стають окремими функціями).
import profile from "./_game/profile.js";
import world from "./_game/world.js";

import { verifyTelegramInitData } from "./_telegramAuth.js";
import { gate } from "./_hub.js";

const ACTIONS = { profile, world };

export default async function handler(req, res) {
  let action = "";
  try {
    action = String(new URL(req.url, "http://x").searchParams.get("action") || "");
  } catch {
    /* ignore */
  }
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, action) ? ACTIONS[action] : null;
  if (!fn) {
    res.status(404).json({ ok: false, error: "unknown action" });
    return;
  }
  const user = verifyTelegramInitData(req.body?.initData, process.env.BOT_TOKEN);
  const denied = user && (await gate(user, "pixel"));
  if (denied) return res.status(403).json({ ok: false, error: denied });
  return fn(req, res);
}
