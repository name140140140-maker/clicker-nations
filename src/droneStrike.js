/* Удар дроном: категорії цілей і правила наслідків. Чистий JS без залежностей: ним користуються
   і клієнт (вибір цілі, тексти), і сервер (api/_game/world.js: кидає кубики), і тести.

   Клієнт лише повідомляє, ЩО саме зачепив дрон (hit); скільки людей постраждало, вирішує сервер.
   Наслідки залежать від того, у що влучив дрон: ціль → найбільший ризик, інша будівля → менший,
   дерево, дорога, земля або промах → без жертв. */

export const DRONE_KINDS = {
  city: { id: "city", name: "Місто", icon: "🏙️", maxDead: 20, desc: "Центр міста: щільна забудова, найбільший ризик для людей", place: "Центр міста" },
  energy: { id: "energy", name: "Енергетика", icon: "⚡", maxDead: 5, desc: "Електростанція й підстанція на околиці міста", place: "ТЕС і підстанція" },
  gov: { id: "gov", name: "Урядові будівлі", icon: "🏛️", maxDead: 10, desc: "Урядовий квартал із площею та прапорами", place: "Урядовий квартал" },
  civil: { id: "civil", name: "Цивільна інфраструктура", icon: "🚉", maxDead: 10, desc: "Вокзал, лікарня й водонапірна вежа", place: "Вокзал і лікарня" },
};
export const DRONE_KIND_IDS = Object.keys(DRONE_KINDS);

/* Що міг зачепити дрон. Лише target і building можуть мати наслідки. */
export const DRONE_HITS = ["target", "building", "tree", "road", "ground", "none"];

/* Ціна, пауза між ударами (на гравця-лідера) і добовий ліміт загиблих на країну: захист від накрутки */
export const DRONE_COST = 2000;
export const DRONE_COOLDOWN_MS = 30 * 60 * 1000;
export const DRONE_DAILY_DEAD_CAP = 200;
export const DRONE_TICKET_MIN_MS = 6 * 1000; // швидше за це політ завершитись не міг
export const DRONE_TICKET_MAX_MS = 20 * 60 * 1000; // квиток дійсний лише так довго

/* Ваги наслідків [без жертв, лише поранені, є загиблі] у відсотках */
const WEIGHTS = { target: [25, 30, 45], building: [40, 30, 30] };

const pickInt = (lo, hi, rand) => lo + Math.floor(rand() * (hi - lo + 1));

/* rand() → [0, 1). Повертає { outcome: "none" | "injured" | "dead", dead, injured } */
export function rollStrike(kind, hit, rand = Math.random) {
  const cfg = DRONE_KINDS[kind];
  const w = WEIGHTS[hit];
  if (!cfg || !w) return { outcome: "none", dead: 0, injured: 0 };
  const r = rand() * 100;
  if (r < w[0]) return { outcome: "none", dead: 0, injured: 0 };
  if (r < w[0] + w[1]) {
    // багато поранених, але без загиблих
    return { outcome: "injured", dead: 0, injured: pickInt(cfg.maxDead + 3, cfg.maxDead * 3 + 4, rand) };
  }
  const maxDead = hit === "target" ? cfg.maxDead : Math.max(1, Math.round(cfg.maxDead * 0.6));
  const dead = pickInt(1, maxDead, rand);
  return { outcome: "dead", dead, injured: pickInt(0, dead * 3 + 2, rand) };
}

/* Текстовий звіт для гравця */
export function strikeReport(res) {
  if (!res) return "";
  if (res.outcome === "dead") return `Загинуло: ${res.dead} · поранених: ${res.injured}`;
  if (res.outcome === "injured") return `Загиблих немає, поранених: ${res.injured}`;
  return "Без жертв";
}

/* Опис того, куди влучив дрон, для екрана результату */
export function hitText(hit) {
  switch (hit) {
    case "target": return "Влучив у ціль";
    case "building": return "Влучив у будівлю, але не в ціль";
    case "tree": return "Врізався в дерево";
    case "road": return "Впав на дорогу";
    case "ground": return "Впав на землю";
    default: return "Зв'язок із дроном втрачено";
  }
}

/* Підсумок жертв країни за сезон (лежить на сервері): { d: загиблих, i: поранених, n: ударів, day: доба, dd: загиблих за добу }.
   Добовий ліміт не дає накрутити населення одній країні: зайве просто не зараховується. */
export function addStrikeToTotals(cur, now, res, cap = DRONE_DAILY_DEAD_CAP) {
  const day = Math.floor(now / 864e5);
  const base = cur && typeof cur === "object" ? cur : {};
  const sameDay = base.day === day;
  const dd = sameDay ? Math.max(0, Number(base.dd) || 0) : 0;
  const applied = Math.max(0, Math.min(Math.floor(res.dead) || 0, cap - dd));
  return {
    applied,
    next: {
      d: Math.max(0, Number(base.d) || 0) + applied,
      i: Math.max(0, Number(base.i) || 0) + Math.max(0, Math.floor(res.injured) || 0),
      n: Math.max(0, Number(base.n) || 0) + 1,
      day,
      dd: dd + applied,
    },
  };
}
