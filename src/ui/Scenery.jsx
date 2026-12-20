import { memo } from "react";

/* Піксельна сцена внизу меню: пагорби, дерева, замок. Малюється кодом (SVG-прямокутники), без картинок. */
const W = 130, H = 22;

function build() {
  const by = {};
  const px = (x, y, w, h, c) => { if (w > 0 && h > 0) (by[c] ||= []).push(`M${x} ${y}h${w}v${h}h-${w}z`); };
  const hill = (x) => Math.round(4 + 2.2 * Math.sin(x / 7) + 1.4 * Math.sin(x / 2.9 + 1));
  const top = (x) => H - 5 - hill(x);
  for (let x = 0; x < W; x++) {
    const t = top(x);
    px(x, t, 1, 1, "#8df27a"); px(x, t + 1, 1, 1, "#5ccf4e"); px(x, t + 2, 1, 1, "#3fae3a"); px(x, t + 3, 1, H - t - 3, "#8a5a2b");
    if ((x * 7) % 11 === 0 && t + 5 < H) px(x, t + 5, 1, 1, "#6e4520");
    if ((x * 5) % 13 === 0 && t + 7 < H) px(x, t + 7, 1, 1, "#a2713a");
  }
  for (const tx of [9, 22, 38, 74, 96, 112]) {
    const t = top(tx);
    px(tx, t - 3, 1, 3, "#6b3f1d");
    px(tx - 1, t - 6, 3, 3, "#2f9a3b"); px(tx, t - 8, 1, 2, "#2f9a3b"); px(tx - 1, t - 6, 1, 1, "#5ccf4e"); px(tx, t - 7, 1, 1, "#5ccf4e");
  }
  const cx = 56, ct = Math.max(...Array.from({ length: 11 }, (_, k) => top(cx - 1 + k)));
  px(cx, ct - 6, 9, 6, "#aeb4d2"); px(cx, ct - 6, 9, 1, "#dfe3f3");
  for (const x of [0, 2, 4, 6, 8]) px(cx + x, ct - 7, 1, 1, "#aeb4d2");
  px(cx - 1, ct - 9, 3, 9, "#9097b8"); px(cx + 7, ct - 9, 3, 9, "#9097b8");
  for (const x of [-1, 1, 7, 9]) px(cx + x, ct - 10, 1, 1, "#9097b8");
  px(cx + 3, ct - 3, 3, 3, "#6b3f1d"); px(cx + 4, ct - 5, 1, 1, "#ffd84a"); px(cx, ct - 8, 1, 1, "#7f84a0");
  px(cx + 4, ct - 7, 1, 1, "#241a4a"); px(cx + 4, ct - 11, 1, 4, "#241a4a"); px(cx + 5, ct - 11, 3, 1, "#ff4d6a"); px(cx + 5, ct - 10, 2, 1, "#ff4d6a");
  return Object.entries(by).map(([c, d]) => <path key={c} fill={c} d={d.join("")} />);
}

export const Scenery = memo(function Scenery() {
  return (
    <svg className="scenery" width={W * 6} height={H * 6} viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" aria-hidden="true">{build()}</svg>
  );
});

export const Backdrop = memo(function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <i className="cloud" style={{ top: "9%" }} /><i className="cloud" /><i className="cloud" />
      <Scenery />
    </div>
  );
});
