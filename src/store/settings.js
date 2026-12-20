/* Налаштування й вибір гравця зберігаються в localStorage (з запасним варіантом у пам'яті, якщо сховище недоступне). */
const KEY = "pixel-lands:v2";
const DEFAULTS = { lang: null, nick: null, sound: true, haptics: true, prices: true, tutorialSeen: false };

let mem = null;

function read() {
  if (mem) return mem;
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    data = {};
  }
  mem = { ...DEFAULTS, ...data };
  return mem;
}

export const getSettings = () => ({ ...read() });

export function saveSettings(patch) {
  mem = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* сховище недоступне — лишаємо в пам'яті */
  }
  return { ...mem };
}
