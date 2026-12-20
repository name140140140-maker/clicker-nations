/* Інтеграція з Telegram Mini App: тема (themeParams), безпечні зони, BackButton, HapticFeedback, expand().
   Поза Telegram (звичайний браузер) усе працює з безпечними значеннями за замовчуванням. */

const tg = typeof window !== "undefined" ? window.Telegram?.WebApp || null : null;

export const inTelegram = !!(tg && tg.initData);
export const initData = () => (tg ? tg.initData || "" : "");
export const telegramUser = () => tg?.initDataUnsafe?.user || null;
export const telegramLang = () => telegramUser()?.language_code || (typeof navigator !== "undefined" ? navigator.language : "") || "";
export const telegramName = () => {
  const u = telegramUser();
  return (u?.first_name || u?.username || "").trim();
};

const safe = (fn) => { try { return fn(); } catch { return undefined; } };
const atLeast = (v) => (tg && safe(() => tg.isVersionAtLeast(v))) || false;

const root = () => document.documentElement;

/* themeParams → CSS-змінні --tgp-* (поверхні й текст беруть кольори Telegram), data-theme → світла/темна */
export function applyTheme() {
  const dark = tg ? tg.colorScheme === "dark" : window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  root().dataset.theme = dark ? "dark" : "light";
  const p = (tg && tg.themeParams) || {};
  for (const [k, v] of Object.entries(p)) if (typeof v === "string") root().style.setProperty(`--tgp-${k}`, v);
  const head = dark ? "#1a1442" : "#7fd0ff";
  safe(() => tg.setHeaderColor(head));
  safe(() => tg.setBackgroundColor(head));
  if (atLeast("7.10")) safe(() => tg.setBottomBarColor(head));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", head);
}

function applySafeArea() {
  if (!tg) return;
  const s = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {};
  for (const side of ["top", "bottom", "left", "right"]) root().style.setProperty(`--tg-sa-${side}`, `${(s[side] || 0) + (c[side] || 0)}px`);
}

export function initTelegram() {
  if (!tg) { applyTheme(); return; }
  safe(() => tg.ready());
  safe(() => tg.expand());
  if (atLeast("7.7")) safe(() => tg.disableVerticalSwipes());   // щоб малювання пальцем не закривало вікно
  applyTheme();
  applySafeArea();
  safe(() => tg.onEvent("themeChanged", applyTheme));
  for (const ev of ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged"]) safe(() => tg.onEvent(ev, applySafeArea));
  safe(() => tg.BackButton.onClick(() => backHandler && backHandler()));
}

/* Нативна кнопка «Назад»: fn — обробник, null — сховати */
let backHandler = null;
export function setBack(fn) {
  backHandler = fn || null;
  if (!tg?.BackButton) return;
  safe(() => (fn ? tg.BackButton.show() : tg.BackButton.hide()));
}

export function confirmClosing(on) {
  safe(() => (on ? tg.enableClosingConfirmation() : tg.disableClosingConfirmation()));
}

/* Вібрація: у Telegram — HapticFeedback, інакше navigator.vibrate */
let hapticOn = true;
export const setHapticsEnabled = (v) => { hapticOn = !!v; };
let lastBuzz = 0;
export const haptic = {
  impact(style = "light") {
    if (!hapticOn) return;
    const now = performance.now();
    if (now - lastBuzz < 70) return;
    lastBuzz = now;
    if (tg?.HapticFeedback) safe(() => tg.HapticFeedback.impactOccurred(style));
    else safe(() => navigator.vibrate?.(8));
  },
  notify(type = "success") {
    if (!hapticOn) return;
    if (tg?.HapticFeedback) safe(() => tg.HapticFeedback.notificationOccurred(type));
    else safe(() => navigator.vibrate?.(type === "error" ? [30, 40, 30] : 40));
  },
  select() {
    if (!hapticOn) return;
    if (tg?.HapticFeedback) safe(() => tg.HapticFeedback.selectionChanged());
  },
};

export function shareText(text) {
  const url = `https://t.me/share/url?url=${encodeURIComponent("https://t.me")}&text=${encodeURIComponent(text)}`;
  if (tg?.openTelegramLink) { safe(() => tg.openTelegramLink(url)); return "telegram"; }
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return "native"; }
  safe(() => navigator.clipboard.writeText(text));
  return "copied";
}

/* Відкриває посилання: t.me — всередині Telegram, решта — у новій вкладці */
export function openLink(url) {
  if (tg?.openTelegramLink && /^https:\/\/t\.me\//.test(url)) { safe(() => tg.openTelegramLink(url)); return; }
  safe(() => window.open(url, "_blank", "noopener"));
}
