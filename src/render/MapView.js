/* Рендерер карти на <canvas> без бібліотек.
   Карта малюється один раз у «базове» полотно (8×8 пікселів на клітинку) і далі перемальовуються лише змінені клітинки,
   тож кадр — це кілька drawImage + дрібні накладки (60 fps навіть на слабкому телефоні). */

import { CITY, MOUNTAIN } from "../../shared/terrain.js";
import { canTake, priceOf } from "../../shared/rules.js";
import { CFG } from "../../shared/config.js";
import { SPRITES, drawSprite } from "./sprites.js";
import { shade } from "../game/colors.js";

export const CP = 8;                        // пікселів базового полотна на клітинку
const SEA_BG = "#1f6fb5";
const WATER = ["#2a7fd6", "#2e86de", "#3b93e6"], SHORE = "#4ba6ee";
const LAND = ["#69c957", "#64c352", "#70d05e"], SNOW = ["#eef6fb", "#e4eff7", "#f4f9fd"];
const COAST = "rgba(10,48,44,0.55)", BORDER = "rgba(16,52,24,0.38)";
const TIER = { free: "#ffffff", mountain: "#ffb347", enemy: "#ff5a5a", city: "#ffd84a" };
const hash = (i) => { let h = Math.imul(i + 1, 2654435761) >>> 0; h ^= h >>> 15; return h >>> 0; };
const tierOf = (p) => (p >= CFG.price.city ? "city" : p >= CFG.price.enemy ? "enemy" : p >= CFG.price.mountain ? "mountain" : "free");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class MapView {
  constructor(canvas, session, { showPrices = true } = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.s = session;
    this.map = session.map;
    this.owners = session.owners;
    this.myId = session.myId;
    const { W, H, N } = this.map;
    const mk = () => Object.assign(document.createElement("canvas"), { width: W * CP, height: H * CP });
    this.base = mk(); this.bctx = this.base.getContext("2d");
    this.over = mk(); this.octx = this.over.getContext("2d");
    this.fr = new Uint8Array(N);            // 1 — цю клітинку я можу захопити (суміжна з моєю)
    this.cam = { x: W / 2, y: H / 2, s: 8 };
    this.dpr = 1; this.w = 1; this.h = 1; this.minS = 2; this.maxS = 64;
    this.attack = false;
    this.showPrices = showPrices;
    this.brush = null;
    this.anims = [];
    this.dirty = new Set();
    this.ovDirty = new Set();
    this.colors = new Map();
    this.paintAll();
    this.recomputeFrontier();
  }

  colorsOf(id) {
    let c = this.colors.get(id);
    if (!c) { const fill = this.s.colorOf(id); c = { fill, edge: shade(fill, 0.5) }; this.colors.set(id, c); }
    return c;
  }

  /* ---------- розмір і камера ---------- */
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    const { W, H } = this.map;
    this.minS = Math.max(1.5, Math.min(this.w / W, this.h / H) * 0.85);
    this.cam.s = clamp(this.cam.s, this.minS, this.maxS);
    this.clampCam();
  }
  fit() {
    const { W, H } = this.map;
    this.cam.s = clamp(Math.min(this.w / W, this.h / H) * 1.02, this.minS, this.maxS);
    this.cam.x = W / 2; this.cam.y = H / 2;
    this.clampCam();
  }
  clampCam() {
    const { W, H } = this.map, c = this.cam;
    c.x = clamp(c.x, 0, W); c.y = clamp(c.y, 0, H);
  }
  zoomAt(sx, sy, f) {
    const c = this.cam;
    const wx = c.x + (sx - this.w / 2) / c.s, wy = c.y + (sy - this.h / 2) / c.s;
    c.s = clamp(c.s * f, this.minS, this.maxS);
    c.x = wx - (sx - this.w / 2) / c.s; c.y = wy - (sy - this.h / 2) / c.s;
    this.clampCam();
  }
  zoomBy(f) { this.zoomAt(this.w / 2, this.h / 2, f); }
  panBy(dx, dy) { this.cam.x -= dx / this.cam.s; this.cam.y -= dy / this.cam.s; this.clampCam(); }
  centerOn(i, scale) {
    const { W } = this.map;
    this.cam.x = (i % W) + 0.5; this.cam.y = ((i / W) | 0) + 0.5;
    if (scale) this.cam.s = clamp(scale, this.minS, this.maxS);
    this.clampCam();
  }
  /* Центр моїх земель (найближча моя клітинка до середньої точки) */
  centerOnMine(scale) {
    const { W, cells } = this.map, o = this.owners;
    let n = 0, sx = 0, sy = 0;
    for (let k = 0; k < cells.length; k++) { const i = cells[k]; if (o[i] === this.myId) { n++; sx += i % W; sy += (i / W) | 0; } }
    if (!n) return false;
    const mx = sx / n, my = sy / n;
    let best = -1, bd = 1e9;
    for (let k = 0; k < cells.length; k++) { const i = cells[k]; if (o[i] !== this.myId) continue; const d = (i % W - mx) ** 2 + (((i / W) | 0) - my) ** 2; if (d < bd) { bd = d; best = i; } }
    this.centerOn(best, scale ?? Math.max(this.cam.s, 14));
    return true;
  }
  screenToWorld(sx, sy) {
    const c = this.cam;
    return [c.x + (sx - this.w / 2) / c.s, c.y + (sy - this.h / 2) / c.s];
  }
  cellAtScreen(sx, sy) {
    const [wx, wy] = this.screenToWorld(sx, sy), { W, H } = this.map;
    const x = Math.floor(wx), y = Math.floor(wy);
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
  }
  /* Клітинки під пальцем, які можна захопити, від найближчої до найдальшої */
  targetsAt(sx, sy, radiusPx, max = CFG.world.maxCellsPerCommand) {
    const { W, H } = this.map, c = this.cam;
    const [wx, wy] = this.screenToWorld(sx, sy), r = radiusPx / c.s;
    const out = [];
    for (let y = Math.max(0, Math.floor(wy - r)); y <= Math.min(H - 1, Math.floor(wy + r)); y++) {
      for (let x = Math.max(0, Math.floor(wx - r)); x <= Math.min(W - 1, Math.floor(wx + r)); x++) {
        const i = y * W + x;
        if (!this.fr[i]) continue;
        const d = Math.hypot(x + 0.5 - wx, y + 0.5 - wy);
        if (d <= r) out.push([d, i]);
      }
    }
    out.sort((a, b) => a[0] - b[0]);
    return out.slice(0, max).map((v) => v[1]);
  }

  /* ---------- малювання клітинок у базове полотно ---------- */
  paintAll() {
    for (let i = 0; i < this.map.N; i++) this.paintCell(i);
  }

  paintCell(i) {
    const { W, H, ctry, land } = this.map, o = this.owners, g = this.bctx;
    const x = i % W, y = (i / W) | 0, px = x * CP, py = y * CP, c = ctry[i], h = hash(i);
    const L = x > 0 ? i - 1 : -1, R = x < W - 1 ? i + 1 : -1, U = y > 0 ? i - W : -1, D = y < H - 1 ? i + W : -1;
    if (!c) {
      const near = (L >= 0 && ctry[L]) || (R >= 0 && ctry[R]) || (U >= 0 && ctry[U]) || (D >= 0 && ctry[D]);
      g.fillStyle = near ? SHORE : WATER[h % 11 === 0 ? 1 : h % 7 === 0 ? 2 : 0];
      g.fillRect(px, py, CP, CP);
      if (!near && h % 23 === 0) { g.fillStyle = "#7cc2f7"; g.fillRect(px + 2 + ((h >> 8) % 3), py + 3, 3, 1); }
      return;
    }
    const own = o[i];
    g.fillStyle = own ? this.colorsOf(own).fill : (this.map.snow ? SNOW : LAND)[h % 3];
    g.fillRect(px, py, CP, CP);
    if (land[i] === MOUNTAIN) drawSprite(g, px, py, SPRITES.mountain);
    else if (land[i] === CITY) drawSprite(g, px, py, SPRITES.city);

    const edge = own ? this.colorsOf(own).edge : null;
    const side = (n, sx, sy, sw, sh, sx2, sy2) => {
      if (n < 0 || !ctry[n]) { g.fillStyle = COAST; g.fillRect(px + sx, py + sy, sw, sh); return; }       // узбережжя
      if (own && o[n] !== own) { g.fillStyle = edge; g.fillRect(px + sx2, py + sy2, sw === 1 ? 2 : sw, sh === 1 ? 2 : sh); return; }  // межа території
      if (o[n] === own && ctry[n] !== c && (sx2 > 0 || sy2 > 0)) { g.fillStyle = BORDER; g.fillRect(px + sx, py + sy, sw, sh); }       // межа країн
    };
    side(L, 0, 0, 1, CP, 0, 0);
    side(R, CP - 1, 0, 1, CP, CP - 2, 0);
    side(U, 0, 0, CP, 1, 0, 0);
    side(D, 0, CP - 1, CP, 1, 0, CP - 2);
  }

  paintOverlay(i) {
    const { W } = this.map, g = this.octx, px = (i % W) * CP, py = ((i / W) | 0) * CP;
    g.clearRect(px, py, CP, CP);
    if (!this.fr[i]) return;
    g.fillStyle = "rgba(255,255,255,0.42)"; g.fillRect(px + 1, py + 1, CP - 2, CP - 2);
    g.fillStyle = "rgba(20,12,50,0.6)"; g.fillRect(px + 2, py + 2, 4, 4);
    g.fillStyle = TIER[tierOf(priceOf(this.map, this.owners, i))]; g.fillRect(px + 3, py + 3, 2, 2);
  }
  paintOverlayAll() {
    this.octx.clearRect(0, 0, this.over.width, this.over.height);
    for (const i of this.map.cells) if (this.fr[i]) this.paintOverlay(i);
    this.ovDirty.clear();
  }

  recomputeFrontier() {
    const { cells } = this.map;
    for (let k = 0; k < cells.length; k++) this.fr[cells[k]] = canTake(this.map, this.owners, cells[k], this.myId) ? 1 : 0;
    if (this.attack) this.paintOverlayAll();
  }

  setAttack(on) {
    this.attack = !!on;
    if (on) this.paintOverlayAll();
  }

  /* Сесія змінила власників цих клітинок: оновити «межі, які можна захопити» одразу, а малюнок — у кадрі */
  markChanged(list, now = performance.now()) {
    if (!list || !list.length) return;
    const { W, H, nbOff, nbIdx } = this.map;
    const flash = list.length <= 60;
    for (const i of list) {
      this.dirty.add(i);
      const x = i % W, y = (i / W) | 0;
      if (x > 0) this.dirty.add(i - 1);
      if (x < W - 1) this.dirty.add(i + 1);
      if (y > 0) this.dirty.add(i - W);
      if (y < H - 1) this.dirty.add(i + W);
      this.ovDirty.add(i);
      this.updateFrontier(i);
      for (let k = nbOff[i]; k < nbOff[i + 1]; k++) this.updateFrontier(nbIdx[k]);
      if (flash && this.anims.length < 240) this.anims.push({ i, t0: now, mine: this.owners[i] === this.myId });
    }
  }
  updateFrontier(j) {
    const v = canTake(this.map, this.owners, j, this.myId) ? 1 : 0;
    if (this.fr[j] !== v) { this.fr[j] = v; this.ovDirty.add(j); }
  }
  repaintAll() { this.paintAll(); this.recomputeFrontier(); }

  flushPaint() {
    if (this.dirty.size) { for (const i of this.dirty) this.paintCell(i); this.dirty.clear(); }
    if (this.attack && this.ovDirty.size) { for (const i of this.ovDirty) this.paintOverlay(i); }
    this.ovDirty.clear();
  }

  /* ---------- кадр ---------- */
  draw(now) {
    this.flushPaint();
    const { ctx, cv, dpr, cam } = this, w = cv.width, h = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SEA_BG; ctx.fillRect(0, 0, w, h);
    const k = (cam.s * dpr) / CP, ox = w / 2 - cam.x * cam.s * dpr, oy = h / 2 - cam.y * cam.s * dpr;
    ctx.imageSmoothingEnabled = k < 1;
    ctx.setTransform(k, 0, 0, k, ox, oy);
    const bw = this.base.width, bh = this.base.height;
    const x0 = Math.max(0, Math.floor(-ox / k)), y0 = Math.max(0, Math.floor(-oy / k));
    const x1 = Math.min(bw, Math.ceil((w - ox) / k)), y1 = Math.min(bh, Math.ceil((h - oy) / k));
    if (x1 > x0 && y1 > y0) {
      ctx.drawImage(this.base, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      if (this.attack) ctx.drawImage(this.over, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawLinks(ox, oy, k);
    this.drawAnims(now, ox, oy, k);
    if (this.attack && this.showPrices) this.drawPrices();
    this.drawBrush();
  }

  /* Морські переправи: пунктир між островами */
  drawLinks(ox, oy, k) {
    const { W, links } = this.map, ctx = this.ctx, dpr = this.dpr, s = this.cam.s;
    if (!links.length) return;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = Math.max(1, Math.min(3, s * 0.12)) * dpr;
    ctx.setLineDash([Math.max(3, s * 0.45) * dpr, Math.max(3, s * 0.35) * dpr]);
    ctx.beginPath();
    for (const [a, b] of links) {
      const ax = ox + ((a % W) + 0.5) * CP * k, ay = oy + (((a / W) | 0) + 0.5) * CP * k;
      const bx = ox + ((b % W) + 0.5) * CP * k, by = oy + (((b / W) | 0) + 0.5) * CP * k;
      if ((ax < -50 && bx < -50) || (ay < -50 && by < -50) || (ax > this.cv.width + 50 && bx > this.cv.width + 50) || (ay > this.cv.height + 50 && by > this.cv.height + 50)) continue;
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* Коротка анімація захоплення: біла вспишка, що розширюється й гасне */
  drawAnims(now, ox, oy, k) {
    if (!this.anims.length) return;
    const { W } = this.map, ctx = this.ctx, size = CP * k;
    let keep = 0;
    for (const a of this.anims) {
      const p = (now - a.t0) / 340;
      if (p >= 1) continue;
      this.anims[keep++] = a;
      const x = ox + (a.i % W) * size, y = oy + ((a.i / W) | 0) * size;
      if (x < -size || y < -size || x > this.cv.width || y > this.cv.height) continue;
      const grow = size * (0.55 * p);
      ctx.fillStyle = `rgba(255,255,255,${(a.mine ? 0.85 : 0.45) * (1 - p)})`;
      ctx.fillRect(x - grow, y - grow, size + grow * 2, size + grow * 2);
    }
    this.anims.length = keep;
  }

  /* Ціни на клітинках, які можна захопити (лише при великому масштабі) */
  drawPrices() {
    const s = this.cam.s;
    if (s < 20) return;
    const { W, H } = this.map, ctx = this.ctx, dpr = this.dpr, o = this.owners;
    const c = this.cam, power = this.s.power ?? 0;
    const x0 = Math.max(0, Math.floor(c.x - this.w / 2 / s)), x1 = Math.min(W - 1, Math.ceil(c.x + this.w / 2 / s));
    const y0 = Math.max(0, Math.floor(c.y - this.h / 2 / s)), y1 = Math.min(H - 1, Math.ceil(c.y + this.h / 2 / s));
    ctx.font = `700 ${Math.round(clamp(s * 0.36, 10, 22) * dpr)}px "Fira Sans", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = "rgba(20,12,50,0.9)";
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        if (!this.fr[i]) continue;
        const p = priceOf(this.map, o, i);
        const sx = ((x + 0.5 - c.x) * s + this.w / 2) * dpr, sy = ((y + 0.5 - c.y) * s + this.h / 2) * dpr;
        ctx.strokeText(p, sx, sy); ctx.fillStyle = power >= p ? "#ffffff" : "#ff9a9a"; ctx.fillText(p, sx, sy);
      }
    }
  }

  drawBrush() {
    if (!this.brush) return;
    const ctx = this.ctx, d = this.dpr, b = this.brush;
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x * d, b.y * d, b.r * d, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
    ctx.setLineDash([6 * d, 5 * d]); ctx.lineWidth = 2 * d; ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.stroke();
    ctx.restore();
  }
}
