/* Піксельні спрайти 8×8 для гір і міст (малюються поверх кольору власника) */
const PAL = { k: "#1d1a2f", w: "#ffffff", m: "#9a9eb4", d: "#656880", s: "#d7dae8", y: "#ffd84a", b: "#7a4b2a", r: "#e0504a" };

export const SPRITES = {
  mountain: ["...ww...", "..wwmm..", "..wmmmd.", ".mmmmmdd", ".mmmmddd", "mmmmdddd", "mmmddddd", "dddddddd"],
  city: ["s.s..s.s", "ssssssss", "sysssysd", "ssssssss", "sssbbsss", "sssbbsss", "dddddddd", "kkkkkkkk"],
};

export function drawSprite(g, px, py, rows) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      if (ch === ".") { x++; continue; }
      let e = x;
      while (e < row.length && row[e] === ch) e++;
      g.fillStyle = PAL[ch];
      g.fillRect(px + x, py + y, e - x, 1);
      x = e;
    }
  }
}
