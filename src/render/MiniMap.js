/* Мінікарта: один піксель на клітинку; оновлюється лише змінені клітинки */
import { hexToRgb } from "../game/colors.js";

const pack = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
const WATER = pack(20, 69, 111), LAND = pack(86, 150, 84), SNOW = pack(210, 226, 236);

export class MiniMap {
  constructor(canvas, session) {
    this.s = session; this.map = session.map; this.owners = session.owners;
    const { W, H } = this.map;
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext("2d");
    this.img = this.ctx.createImageData(W, H);
    this.px = new Uint32Array(this.img.data.buffer);
    this.cache = new Map();
    this.refresh();
  }
  colorAt(i) {
    if (!this.map.ctry[i]) return WATER;
    const o = this.owners[i];
    if (!o) return this.map.snow ? SNOW : LAND;
    let c = this.cache.get(o);
    if (c === undefined) { const [r, g, b] = hexToRgb(this.s.colorOf(o)); c = pack(r, g, b); this.cache.set(o, c); }
    return c;
  }
  refresh() {
    for (let i = 0; i < this.map.N; i++) this.px[i] = this.colorAt(i);
    this.dirty = true;
  }
  update(list) {
    for (const i of list) this.px[i] = this.colorAt(i);
    if (list.length) this.dirty = true;
  }
  flush() {
    if (!this.dirty) return;
    this.ctx.putImageData(this.img, 0, 0);
    this.dirty = false;
  }
}
