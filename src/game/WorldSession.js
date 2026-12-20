/* Сесія режиму «Світ»: клієнт лише надсилає наміри (click / capture), а істину тримає сервер.
   Щоб гра не гальмувала, захоплення спершу застосовуються локально (прогноз за тими самими правилами shared/rules.js),
   а після відповіді сервера підтверджуються або відкочуються до серверного стану. */

import { CFG } from "../../shared/config.js";
import { getMap } from "../../shared/terrain.js";
import { chunkLayout, applyChunk } from "../../shared/chunks.js";
import { planCapture, priceFor } from "../../shared/rules.js";
import { api } from "../net/api.js";
import { ME_COLOR, worldColor } from "./colors.js";

const W = CFG.world;
const retryable = (e) => e.status === 0 || e.status === 429 || e.status === 409 || e.status >= 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class WorldSession {
  constructor() {
    this.kind = "world";
    this.map = getMap(W.mapId, W.cities);
    this.L = chunkLayout(this.map.W, this.map.H, W.chunk.w, W.chunk.h);
    this.owners = new Uint16Array(this.map.N);   // те, що бачить гравець (із прогнозом)
    this.auth = new Uint16Array(this.map.N);     // підтверджений серверний стан
    this.seq = -1;
    this.me = null; this.meAt = 0;
    this.names = new Map();
    this.changes = []; this.fullDirty = false;
    this.pendingTaps = 0; this.outbox = []; this.predicted = new Map();
    this.busy = { poll: false, click: false, capture: false };
    this.lastClick = 0; this.lastCapture = 0;
    this.status = "connecting"; this.online = true; this.failures = 0;
    this.timers = []; this.stopped = false;
    this.leaders = []; this.myCells = 0;
    this.onNotice = null;
  }

  get myId() { return this.me?.pid || 0; }
  colorOf(id) { return id === this.myId ? ME_COLOR : worldColor(id); }
  nameOf(id) { return this.names.get(id) || `#${id}`; }

  /* ---------- життєвий цикл ---------- */
  async start() {
    await this.poll(true);
    if (this.stopped) return;
    this.timers.push(setInterval(() => this.poll(), W.pollMs), setInterval(() => this.flush(), 120));
  }
  stop() { this.stopped = true; this.timers.forEach(clearInterval); this.timers = []; }

  /* ---------- синхронізація стану ---------- */
  async poll(first = false) {
    if (this.busy.poll || this.stopped) return;
    this.busy.poll = true;
    try {
      const r = await api("world", { op: "state", ...(this.seq >= 0 ? { since: this.seq } : {}) });
      this.apply(r);
      this.online = true; this.failures = 0;
      this.status = r.me.joined ? "ready" : "needJoin";
    } catch (e) {
      if (first) throw e;
      if (e.status === 401) this.status = "unauthorized";
      else if (e.status !== 429 && ++this.failures >= 2) this.online = false;
    } finally { this.busy.poll = false; }
  }

  apply(r) {
    const { auth, owners } = this;
    if (!this.me) { this.me = r.me; this.meAt = performance.now(); }
    if (r.resync || this.seq < 0) {
      auth.fill(0);
      for (const c of r.full.chunks) applyChunk(this.L, auth, c.id, c.owners);
      this.names = new Map(Object.entries(r.names || {}).map(([k, v]) => [Number(k), v]));
      owners.set(auth);
      for (const cell of this.predicted.keys()) owners[cell] = this.myId;   // непідтверджені мої захоплення лишаються
      this.fullDirty = true;
    } else {
      for (const e of r.events) {
        for (const c of e.c) { auth[c] = e.p; if (!this.predicted.has(c)) { owners[c] = e.p; this.changes.push(c); } }
        if (e.n) this.names.set(e.p, e.n);
      }
    }
    this.seq = r.seq;
    this.world = r.world;
    if (this.isBusy()) this.me = { ...this.me, level: r.me.level, emax: r.me.emax, regen: r.me.regen, tap: r.me.tap, levelFrom: r.me.levelFrom, levelNext: r.me.levelNext, joined: r.me.joined, nick: r.me.nick, pid: r.me.pid };
    else { this.me = r.me; this.meAt = performance.now(); }
    this.recount();
  }

  isBusy() { return this.busy.click || this.busy.capture || this.pendingTaps > 0 || this.predicted.size > 0 || this.outbox.length > 0; }

  recount() {
    const counts = new Map();
    const { cells } = this.map, o = this.owners;
    for (let k = 0; k < cells.length; k++) { const p = o[cells[k]]; if (p) counts.set(p, (counts.get(p) || 0) + 1); }
    this.myCells = counts.get(this.myId) || 0;
    this.leaders = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([pid, n]) => ({ pid, name: this.nameOf(pid), cells: n, me: pid === this.myId }));
  }

  async join(country) {
    const r = await api("world", { op: "join", ...(country ? { country } : {}) });
    this.me = r.me; this.meAt = performance.now();
    this.seq = -1;
    while (this.busy.poll) await sleep(40);
    for (let i = 0; ; i++) {
      try { await this.poll(true); break; }
      catch (e) { if (e.status !== 429 || i >= 3) throw e; await sleep(700); }
    }
    return r;
  }

  /* ---------- клікер ---------- */
  energy() {
    const me = this.me;
    if (!me) return 0;
    const regen = ((performance.now() - this.meAt) / 1000) * me.regen;
    return Math.max(0, Math.min(me.emax, me.energy + regen) - this.pendingTaps);
  }
  get power() {
    if (!this.me) return 0;
    let cost = 0;
    for (const c of this.predicted.values()) cost += c;
    return Math.max(0, this.me.power + this.pendingTaps * this.me.tap - cost);
  }
  tap() {
    if (this.status !== "ready" || !this.me || this.energy() < 1) return null;
    this.pendingTaps++;
    return { gain: this.me.tap };
  }

  /* ---------- команди гравця ---------- */
  dispatch(cmd) {
    if (this.status !== "ready" || !cmd || cmd.type !== "capture") return { taken: [], spent: 0, need: 0 };
    const plan = planCapture(this.map, this.owners, this.myId, cmd.cells, this.power, W.maxCellsPerCommand);
    for (let k = 0; k < plan.taken.length; k++) {
      const c = plan.taken[k];
      this.predicted.set(c, priceFor(this.map.land[c], plan.prev[k]));
      this.outbox.push(c);
      this.changes.push(c);
    }
    return { taken: plan.taken, spent: plan.spent, need: plan.need };
  }

  drainChanges() { const c = this.changes; this.changes = []; return c; }

  /* ---------- відправлення ---------- */
  flush() {
    if (this.status !== "ready" || this.stopped) return;
    const now = performance.now();
    if (this.pendingTaps > 0 && !this.busy.click && now - this.lastClick >= 800) this.sendClicks(now);
    if (this.outbox.length && !this.busy.capture && now - this.lastCapture >= 140) this.sendCaptures(now);
  }

  async sendClicks(now) {
    this.busy.click = true; this.lastClick = now;
    const n = this.pendingTaps;
    try {
      const r = await api("world", { op: "click", n });
      this.pendingTaps = Math.max(0, this.pendingTaps - n);
      this.me = r.me; this.meAt = performance.now(); this.online = true;
    } catch (e) {
      if (!retryable(e)) this.pendingTaps = Math.max(0, this.pendingTaps - n);
      this.onError(e);
    } finally { this.busy.click = false; }
  }

  async sendCaptures(now) {
    this.busy.capture = true; this.lastCapture = now;
    const batch = this.outbox.splice(0, W.maxCellsPerCommand);
    try {
      const r = await api("world", { op: "capture", cells: batch });
      const taken = new Set(r.taken);
      for (const c of batch) {
        this.predicted.delete(c);
        if (taken.has(c)) this.auth[c] = this.myId;
        else { this.owners[c] = this.auth[c]; this.changes.push(c); }
      }
      this.me = r.me; this.meAt = performance.now(); this.online = true;
      if (r.taken.length < batch.length) this.onNotice?.("rejected", r);
    } catch (e) {
      if (retryable(e)) this.outbox.unshift(...batch);
      else for (const c of batch) { this.predicted.delete(c); this.owners[c] = this.auth[c]; this.changes.push(c); }
      this.onError(e);
    } finally { this.busy.capture = false; }
  }

  onError(e) {
    if (e.status === 401) this.status = "unauthorized";
    else if (e.status === 403) { this.seq = -1; this.poll(); }
    else if (e.status === 0) this.online = false;
    if (e.status === 429) this.onNotice?.("slow");
  }

  hud() {
    const me = this.me || {};
    const next = me.levelNext, from = me.levelFrom || 0;
    return {
      status: this.status, online: this.online, power: this.power, energy: this.energy(), emax: me.emax || 100, regen: me.regen || 1,
      level: me.level || 1, tap: me.tap || 1, progress: next ? Math.min(1, ((me.taps || 0) - from) / (next - from)) : 1,
      cells: this.myCells, leaders: this.leaders, pid: this.myId,
    };
  }
}
