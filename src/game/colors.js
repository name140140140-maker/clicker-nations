/* Кольори гравців. Короткa гра: фіксована четвірка, «Світ»: свій колір + стабільний колір із хешу id. */

export const ME_COLOR = "#ff3b5c";
export const PLAYER_COLORS = [ME_COLOR, "#ffd23f", "#a64dff", "#ff8a1e"];

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return "#" + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

/* Відтінки лише з тих дуг, що не плутаються з червоним (свій колір), зеленою сушею й синьою водою */
const ARCS = [[28, 68], [156, 184], [248, 336]];
const cache = new Map();
export function worldColor(pid) {
  let c = cache.get(pid);
  if (!c) {
    const total = ARCS.reduce((s, [a, b]) => s + (b - a), 0);
    let pos = ((pid * 0.6180339887) % 1) * total, hue = ARCS[0][0];
    for (const [a, b] of ARCS) { if (pos < b - a) { hue = a + pos; break; } pos -= b - a; }
    c = hslToHex(hue, 72 + (pid % 3) * 8, 54 + (pid % 4) * 2);
    cache.set(pid, c);
  }
  return c;
}
