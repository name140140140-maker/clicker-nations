import { gate } from "./_hub.js";
// Озвучка реплік: POST /api/tts { initData, text } -> audio/mpeg
import { verifyTelegramInitData } from "./_telegramAuth.js";
import { rateLimit, fail } from "./_security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "Тільки POST");
  const { initData, text } = req.body || {};
  const user = verifyTelegramInitData(initData, process.env.BOT_TOKEN);
  if (!user) return fail(res, 401, "Відкрий гру через Telegram");
  const denied = await gate(user);
  if (denied) return res.status(403).json({ error: denied });
  const t = String(text || "").trim().slice(0, 200);
  if (!t) return fail(res, 400, "Порожній текст");
  if (!rateLimit(`tts:${user.id}`, 60, 60_000)) return fail(res, 429, "Забагато запитів");
  try {
    const r = await fetch(
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=uk&q=${encodeURIComponent(t)}`,
      { signal: AbortSignal.timeout(7000) },
    );
    if (!r.ok) {
      console.error(`tts status=${r.status}`);
      return fail(res, 502, "Озвучка недоступна");
    }
    res.setHeader("Content-Type", "audio/mpeg");
    return res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(`tts status=${e.name}`);
    return fail(res, 502, "Озвучка недоступна");
  }
}
