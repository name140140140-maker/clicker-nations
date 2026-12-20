import uk from "./uk.js";
import ru from "./ru.js";
import en from "./en.js";

export const DICTS = { uk, ru, en };
export const LANGS = ["uk", "ru", "en"];

const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);

/* Переклад за ключем виду "menu.quick"; {name} підставляється з params. Немає ключа в мові — беремо англійську */
export function translate(lang, key, params) {
  const v = get(DICTS[lang] || DICTS.en, key) ?? get(DICTS.en, key);
  if (typeof v !== "string") return key;
  return params ? v.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? "")) : v;
}

export const makeT = (lang) => (key, params) => translate(lang, key, params);
export const countryName = (lang, id) => (DICTS[lang] || DICTS.en).countries[id] || id;

/* Порядок кнопок мови: мова Telegram першою, решта нижче; невідома мова — англійська першою */
export function orderedLanguages(telegramLang) {
  const code = String(telegramLang || "").slice(0, 2).toLowerCase();
  const first = LANGS.includes(code) ? code : "en";
  return [first, ...LANGS.filter((l) => l !== first)];
}

export const normalizeLang = (l) => (LANGS.includes(String(l || "").slice(0, 2).toLowerCase()) ? String(l).slice(0, 2).toLowerCase() : null);
