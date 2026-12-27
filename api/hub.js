// Головне меню та адмін-панель: POST /api/hub { initData, op, ... }
import { verifyTelegramInitData } from "./_telegramAuth.js";
import { rateLimit, fail } from "./_security.js";
import { OWNER, FEATURES, db, getConfig, setConfig, log, verdict } from "./_hub.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "Тільки POST");
  const body = req.body || {};
  const user = verifyTelegramInitData(body.initData, process.env.BOT_TOKEN);
  if (!user) return fail(res, 401, "Відкрий гру через Telegram");
  const id = Number(user.id), owner = id === OWNER;
  if (!rateLimit(`hub:${id}`, 60, 60_000)) return fail(res, 429, "Зачекай хвилину");
  try {
    if (body.op === "open") {
      const found = (await db(`app_users?tg_id=eq.${id}&select=banned`))?.[0];
      await db("app_users?on_conflict=tg_id", { method: "POST", prefer: "resolution=merge-duplicates", body: { tg_id: id, name: String(user.first_name || "").slice(0, 60), username: user.username || null, last_seen: new Date().toISOString() } });
      if (!found) await log(id, "register", user.username || user.first_name);
      const cfg = await getConfig(true);
      return res.status(200).json({ owner, blocked: verdict(id, cfg, found?.banned), disabled: owner ? [] : cfg.disabled || [], notice: cfg.notice || "" });
    }
    if (!owner) return fail(res, 403, "Немає доступу");
    const target = Number(body.id);
    if (body.op === "ban" && Number.isSafeInteger(target) && target !== OWNER) {
      await db(`app_users?tg_id=eq.${target}`, { method: "PATCH", body: { banned: body.value === true } });
      await log(target, body.value ? "ban" : "unban");
    } else if (body.op === "config") {
      const c = body.config || {};
      await setConfig({
        maintenance: c.maintenance === true,
        exceptions: (c.exceptions || []).map(Number).filter(Number.isSafeInteger).slice(0, 200),
        disabled: (c.disabled || []).filter((f) => FEATURES.includes(f)),
        notice: String(c.notice || "").slice(0, 200),
      });
      await log(id, "config", JSON.stringify(c));
    } else if (body.op === "remove" && Number.isSafeInteger(target)) {
      await db(`scene_queue?id=eq.${target}`, { method: "PATCH", body: { status: "done", ends_at: new Date().toISOString() } });
      await log(id, "remove_scene", target);
    }
    const [config, users, logs, queue] = await Promise.all([
      getConfig(true),
      db("app_users?select=tg_id,name,username,banned,last_seen&order=last_seen.desc&limit=500"),
      db("app_logs?select=at,tg_id,type,detail&order=id.desc&limit=100"),
      db("scene_queue?status=in.(playing,ready,generating)&select=id,name,topic,status&order=id.asc"),
    ]);
    return res.status(200).json({ config, users, logs, queue });
  } catch (e) {
    console.error("hub", e.message);
    return fail(res, 500, "Помилка бази даних");
  }
}
