import { useMemo, useState } from "react";
import { X } from "lucide-react";

/* Особлива картка Антарктиди: замість «країнної» панелі з Power і рейтингом — науково-полярна станція.
   Нейтральна територія (Договір про Антарктику, 1959): живий погодний звіт зі станції «Восток», факти дня
   й колонія пінгвінів. Усе суто декоративне: на геймплей і баланс не впливає. */

const FACTS = [
  "Найнижчу температуру на Землі, −89,2 °C, зафіксували на станції «Восток» 21 липня 1983 року.",
  "В льодах Антарктиди закуто близько 70% усієї прісної води планети.",
  "Льодовий щит місцями сягає завтовшки понад 4 км. Якби він розтанув, океан піднявся б майже на 58 метрів.",
  "Антарктида — найхолодніший, найсухіший і найвітряніший континент Землі.",
  "Постійних мешканців тут немає: узимку на станціях лишається близько 1 100 науковців, улітку — до п'яти тисяч.",
  "Договір про Антарктику 1959 року закріпив континент за миром і наукою: військові бази тут заборонені.",
  "В Антарктиді немає часових поясів: станції живуть за часом країни, яка їх утримує.",
  "Антарктида — єдиний континент, де ніколи не було корінного населення.",
  "Українська станція «Академік Вернадський» працює на острові Галіндез біля Антарктичного півострова.",
  "Гора Еребус — найпівденніший у світі діючий вулкан: на ньому постійно киплить озеро лави.",
  "Самці імператорських пінгвінів до двох місяців виснажливо висиджують яйце на морозі, поки самки полюють у морі.",
];

const FEED_MSG = [
  "Пінгвін задоволено крякнув і перевалився на інший бік.",
  "Він привів друга. Тепер їх двоє.",
  "Невеличка зграя вишикувалась у чергу за рибою.",
  "Колонія розрослась, ти для неї — найкращий друг.",
  "Пінгвіни влаштували пташиний ярмарок навколо тебе.",
  "Усі місцеві пінгвіни тебе знають. Станція готує почесну грамоту.",
];

const hash = (n) => { let h = (n ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* Детермінований «звіт» станції «Восток» на сьогодні: однаковий для всіх гравців */
export function stationReport(now = Date.now()) {
  const day = Math.floor(now / 864e5);
  const d = (day - Math.floor(Date.UTC(new Date(now).getUTCFullYear(), 0, 0) / 864e5) + 365) % 365; // день року
  const base = -49 + 19 * Math.cos((2 * Math.PI * (d - 5)) / 365); // літо (січень) ≈ −30, зима (липень) ≈ −68
  const temp = Math.round(base + (hash(day) - 0.5) * 8);
  const wind = Math.round(2 + hash(day + 7) * 11);
  const decl = -23.44 * Math.cos((2 * Math.PI * (d + 10)) / 365); // схилення Сонця
  const sun = decl <= -12 ? "Полярний день: Сонце не заходить" : decl >= 12 ? "Полярна ніч: Сонце не сходить" : "Сонце сходить і заходить";
  return { temp, wind, sun };
}

export default function AntarcticaCard({ onClose, researchers = 0 }) {
  const rep = useMemo(() => stationReport(), []);
  const [fact, setFact] = useState(() => Math.floor(Date.now() / 864e5) % FACTS.length);
  const [fed, setFed] = useState(0);
  const feed = () => setFed((n) => n + 1);
  const msg = fed ? FEED_MSG[Math.min(FEED_MSG.length - 1, Math.floor((fed - 1) / 3))] : "Торкнись, щоб погодувати пінгвіна рибою.";
  return (
    <div className="cn-map-card cn-map-card--anim cn-aq-card" key="aq">
      <button className="cn-map-card-close" onClick={onClose} type="button" aria-label="Закрити"><X size={14} /></button>
      <div className="cn-aq-head">
        <span className="cn-aq-ico" aria-hidden="true">🧊</span>
        <div>
          <div className="cn-map-card-name">Антарктида</div>
          <div className="cn-map-card-sub" style={{ margin: 0 }}>Нейтральна територія · Договір 1959 року</div>
        </div>
      </div>
      <div className="cn-aq-wx">
        <div className="cn-aq-wx-t">Станція «Восток» зараз</div>
        <div className="cn-aq-wx-row">
          <b>{rep.temp} °C</b>
          <span>вітер {rep.wind} м/с</span>
        </div>
        <div className="cn-aq-wx-sun">{rep.sun}</div>
      </div>
      <div className="cn-aq-fact">
        <div className="cn-aq-fact-t">Чи знаєш ти?</div>
        <div className="cn-aq-fact-x">{FACTS[fact]}</div>
        <button type="button" className="cn-aq-link" onClick={() => setFact((f) => (f + 1) % FACTS.length)}>Ще факт</button>
      </div>
      <button type="button" className="cn-aq-feed" onClick={feed}>
        <span className="cn-aq-feed-ico" aria-hidden="true">🐧</span>
        <span className="cn-aq-feed-txt">{msg}</span>
        <span className="cn-aq-feed-n">🐟 {fed}</span>
      </button>
      <div className="cn-aq-foot">Полярників у грі: <b>{researchers}</b> · без Power, рейтингу й захоплення</div>
    </div>
  );
}
