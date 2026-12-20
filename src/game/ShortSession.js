/* Сесія короткої гри: обгортка над shared/sim.js для екрана гри (без мережі й клікера) */
import { CFG } from "../../shared/config.js";
import { getMap } from "../../shared/terrain.js";
import { createShortGame, update, dispatch, income, sharePct } from "../../shared/sim.js";
import { PLAYER_COLORS } from "./colors.js";

export class ShortSession {
  constructor({ mapId, country, nick, nameOf, rnd = Math.random }) {
    this.kind = "short";
    this.map = getMap(mapId, CFG.short.cities);
    this.mapId = mapId;
    this.game = createShortGame({ map: this.map, myCountry: country, nick, rnd });
    this.owners = this.game.owners;
    this.myId = 1;
    this.paused = false;
    this.captured = 0;
    this.nameOf = nameOf || ((id) => (id === 1 ? nick : `#${id}`));
    this.onEnd = null; this.onCapture = null; this.onNeed = null;
    this.ended = false;
  }

  colorOf(id) { return PLAYER_COLORS[id - 1]; }
  get power() { return this.game.players[0].power; }
  get status() { return this.game.over ? "over" : "ready"; }

  tick(dt) {
    if (this.paused || this.game.over) return;
    update(this.game, Math.min(dt, 0.25));
    if (this.game.over && !this.ended) { this.ended = true; this.onEnd?.(this.game.result); }
  }

  dispatch(cmd) {
    const r = dispatch(this.game, cmd);
    if (r.taken.length) { this.captured += r.taken.length; this.onCapture?.(r); }
    else if (r.need) this.onNeed?.(r.need);
    return r;
  }

  drainChanges() { const c = this.game.changes; this.game.changes = []; return c; }

  hud() {
    const g = this.game, me = g.players[0];
    return {
      power: me.power, income: income(g, me), cells: me.cells, pct: sharePct(g, me),
      timeLeft: Math.max(0, CFG.short.time - g.elapsed), elapsed: g.elapsed, over: g.over,
      scores: g.players.map((p) => ({ id: p.id, name: this.nameOf(p.id), color: PLAYER_COLORS[p.id - 1], pct: sharePct(g, p), cells: p.cells, me: p.id === 1, alive: p.cells > 0 })),
    };
  }
}
