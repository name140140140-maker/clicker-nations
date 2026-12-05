import React, { useMemo } from "react";
import { stationReport } from "./screens/AntarcticaCard.jsx";
import { hashStr } from "./fakeNews.js";

/* «Газета»: перша шпальта щоденного випуску. Береться з реальних подій гри (разом з оголошеннями адміністрації);
   якщо їх мало, добирається з вигаданих історій редакції (з позначкою «вигадка»). Усе рахується на клієнті
   й однакове для всіх гравців у межах доби. */

const RUBRIC = { war: "Війна", conquest: "Кордони", unrest: "Неспокій", diplomacy: "Дипломатія", world: "Світ", season: "Сезон", staff: "Оголошення", event: "Подія" };
const QUOTES = [
  "Кожен клік — маленький крок до великого Power.",
  "Енергія любить тих, хто вміє зробити паузу.",
  "Найкращий союз — той, що переживе перший понеділок.",
  "Карта велика, але перший клік завжди найважливіший.",
  "Хто рано встає, тому планета крутиться швидше.",
  "Дипломатія — це вміння вчасно сказати «давай ще раз».",
  "Мудрий лідер перевіряє енергію перед боєм.",
  "Навіть пінгвіни починали з одного кроку по льоду.",
];

const CSS = `
.np { margin-top: 8px; padding: 12px 12px 10px; border-radius: 6px; background: #f3ead2; color: #1d1a14; font-family: Georgia, "Times New Roman", serif; box-shadow: 0 6px 22px rgba(0,0,0,0.35); border: 1px solid #cdbf98; }
.np-mast { text-align: center; padding-bottom: 7px; border-bottom: 3px double #1d1a14; }
.np-name { font-size: 21px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase; line-height: 1.05; }
.np-line { margin-top: 4px; font-size: 10.5px; letter-spacing: 0.06em; text-transform: uppercase; color: #5b5240; }
.np-kicker { font-family: system-ui, -apple-system, sans-serif; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #9a2b1d; }
.np-fake { font-family: system-ui, -apple-system, sans-serif; margin-left: 6px; padding: 1px 5px; border-radius: 3px; font-size: 9px; font-weight: 700; letter-spacing: 0.06em; text-transform: lowercase; color: #5b5240; border: 1px solid #b6a97f; vertical-align: 1px; }
.np-lead { padding: 10px 0 10px; border-bottom: 1px solid #1d1a14; }
.np-lead h2 { margin: 4px 0 6px; font-size: 22px; line-height: 1.12; font-weight: 900; }
.np-lead p { margin: 0; font-size: 13px; line-height: 1.45; color: #2b2619; }
.np-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
.np-card { padding: 9px 9px 9px 0; border-bottom: 1px solid #b6a97f; }
.np-card:nth-child(even) { padding: 9px 0 9px 9px; border-left: 1px solid #b6a97f; }
.np-card h3 { margin: 3px 0 4px; font-size: 14px; line-height: 1.18; font-weight: 800; }
.np-card p { margin: 0; font-size: 11.5px; line-height: 1.4; color: #3a3426; }
.np-brief { padding: 9px 0 4px; }
.np-brief-t { font-family: system-ui, -apple-system, sans-serif; font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: #1d1a14; border-bottom: 1px solid #1d1a14; padding-bottom: 3px; margin-bottom: 4px; }
.np-brief ul { margin: 0; padding-left: 15px; font-size: 12px; line-height: 1.45; }
.np-brief li { margin: 2px 0; }
.np-boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.np-box { padding: 7px 8px; border: 1px solid #1d1a14; font-size: 11.5px; line-height: 1.4; }
.np-box b { display: block; font-family: system-ui, -apple-system, sans-serif; font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 2px; }
.np-foot { margin-top: 8px; padding-top: 6px; border-top: 3px double #1d1a14; font-size: 10px; line-height: 1.4; color: #5b5240; text-align: center; }
`;

const Tag = ({ x }) => (
  <>
    <span className="np-kicker">{RUBRIC[x.cat] || "Світ"}</span>
    {x.fake && <span className="np-fake">вигадка</span>}
  </>
);

export default function NewsPaper({ stories, now }) {
  const issue = Math.max(1, Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / 864e5) + 1);
  const dateStr = now.toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const day = Math.floor(now.getTime() / 864e5);
  const quote = QUOTES[hashStr("q" + day) % QUOTES.length];
  const rep = useMemo(() => stationReport(now.getTime()), [day]); // eslint-disable-line react-hooks/exhaustive-deps
  const [lead, ...rest] = stories;
  const cards = rest.slice(0, 4);
  const brief = rest.slice(4, 8);
  return (
    <div className="np">
      <style>{CSS}</style>
      <div className="np-mast">
        <div className="np-name">Вісник World Clicker</div>
        <div className="np-line">№ {issue} · {dateStr}</div>
      </div>
      {lead && (
        <article className="np-lead">
          <Tag x={lead} />
          <h2>{lead.head}</h2>
          {lead.rest && <p>{lead.rest}</p>}
        </article>
      )}
      {cards.length > 0 && (
        <div className="np-cols">
          {cards.map((x) => (
            <article key={x.id} className="np-card">
              <Tag x={x} />
              <h3>{x.head}</h3>
              {x.rest && <p>{x.rest}</p>}
            </article>
          ))}
        </div>
      )}
      {brief.length > 0 && (
        <div className="np-brief">
          <div className="np-brief-t">КОРОТКО</div>
          <ul>{brief.map((x) => <li key={x.id}>{x.head}{x.fake ? " (вигадка)" : ""}</li>)}</ul>
        </div>
      )}
      <div className="np-boxes">
        <div className="np-box"><b>Погода</b>Станція «Восток»: {rep.temp} °C, вітер {rep.wind} м/с. {rep.sun}.</div>
        <div className="np-box"><b>Цитата дня</b>{quote}</div>
      </div>
      <div className="np-foot">Випуск складено з подій гри. Матеріали з позначкою «вигадка» — жарти редакції, на гру вони не впливають.</div>
    </div>
  );
}
