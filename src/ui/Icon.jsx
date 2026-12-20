import { memo } from "react";
import { ICONS, ICON_COLORS } from "./icons.js";

const FILL = { "#": "currentColor", a: "var(--ic-a, #ffcf33)", b: "var(--ic-b, #ff4d6a)", w: "#fff", g: "#5ccf4e" };

/* Для кожної іконки збираємо по одному <path> на колір (горизонтальні відрізки зливаються в прямокутники) */
const cache = new Map();
function paths(name) {
  if (cache.has(name)) return cache.get(name);
  const rows = ICONS[name];
  const byColor = {};
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      if (ch === ".") { x++; continue; }
      let e = x;
      while (e < row.length && row[e] === ch) e++;
      (byColor[ch] ||= []).push(`M${x} ${y}h${e - x}v1h-${e - x}z`);
      x = e;
    }
  });
  const out = Object.entries(byColor).map(([ch, d]) => ({ ch, d: d.join("") }));
  cache.set(name, out);
  return out;
}

/* size кратний 12 (24, 36, 48…) — тоді піксель іконки лежить на цілих пікселях екрана */
export const Icon = memo(function Icon({ name, size = 24, a, b, className = "", title }) {
  if (!ICONS[name]) return null;
  const d = ICON_COLORS[name] || {};
  const style = { "--ic-a": a || d.a, "--ic-b": b || d.b };
  return (
    <svg className={"icon " + className} width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" style={style} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      {paths(name).map((p) => <path key={p.ch} d={p.d} style={{ fill: FILL[p.ch] }} />)}
    </svg>
  );
});
