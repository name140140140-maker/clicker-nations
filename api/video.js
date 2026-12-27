import { gate } from "./_hub.js";
// Відео сцени: POST /api/video { initData, action: "upload" | "download", ext }
// Файл іде напряму в Supabase Storage (ліміт тіла Vercel 4.5 МБ); один файл на гравця.
import { verifyTelegramInitData } from "./_telegramAuth.js";
import { rateLimit, fail, SUPABASE_URL, serviceHeaders } from "./_security.js";

const BUCKET = "scene-videos";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "Тільки POST");
  const { initData, action, ext } = req.body || {};
  const user = verifyTelegramInitData(initData, process.env.BOT_TOKEN);
  if (!user) return fail(res, 401, "Відкрий гру через Telegram");
  const denied = await gate(user, "video");
  if (denied) return res.status(403).json({ error: denied });
  if (!rateLimit(`video:${user.id}`, 10, 60_000)) return fail(res, 429, "Зачекай хвилину");
  if (!process.env.SUPABASE_SERVICE_KEY) return fail(res, 503, "Сховище не налаштоване");

  const type = ext === "mp4" ? "mp4" : "webm";
  const path = `${BUCKET}/${Number(user.id)}.${type}`;
  const post = (url, body, extra) => fetch(`${SUPABASE_URL}/storage/v1/${url}`, {
    method: "POST",
    headers: serviceHeaders({ "Content-Type": "application/json", ...extra }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  try {
    if (action === "upload") {
      // приватний бакет; якщо вже існує, помилку ігноруємо
      await post("bucket", { id: BUCKET, name: BUCKET, public: false });
      const r = await post(`object/upload/sign/${path}`, {}, { "x-upsert": "true" });
      if (!r.ok) throw new Error(`sign-upload ${r.status}`);
      return res.status(200).json({ url: `${SUPABASE_URL}/storage/v1${(await r.json()).url}` });
    }
    const r = await post(`object/sign/${path}`, { expiresIn: 3600 });
    if (!r.ok) throw new Error(`sign-download ${r.status}`);
    return res.status(200).json({ url: `${SUPABASE_URL}/storage/v1${(await r.json()).signedURL}&download=scene.${type}` });
  } catch (e) {
    console.error(`video ${e.message}`);
    return fail(res, 502, "Не вдалося зберегти відео, спробуй ще раз");
  }
}
