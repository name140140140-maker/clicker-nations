import { useEffect, useRef, useState } from "react";
import { MapView } from "../render/MapView.js";
import { MiniMap } from "../render/MiniMap.js";
import { attachGestures, BRUSH_RADIUS } from "../render/gestures.js";
import { Button, Bar } from "../ui/kit.jsx";
import { Icon } from "../ui/Icon.jsx";
import { CountryPicker } from "./CountryPicker.jsx";
import { PauseModal, EndModal, SettingsModal } from "./modals.jsx";
import { CFG } from "../../shared/config.js";
import { useApp } from "../ctx.js";
import { fmtNum, fmtPct, fmtTime } from "../util.js";
import { sfx } from "../audio/sfx.js";
import { haptic, setBack, confirmClosing, inTelegram } from "../tg/telegram.js";

const TIER_COLOR = { free: "#ffffff", mountain: "#ffb347", enemy: "#ff5a5a", city: "#ffd84a" };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/* Екран гри для обох режимів: канвас карти + HUD. session — ShortSession або WorldSession (однаковий інтерфейс). */
export function GameScreen({ session, onExit, onAgain, onFinished }) {
  const app = useApp();
  const { t, settings, setSetting, toast } = app;
  const isWorld = session.kind === "world";
  const canvasRef = useRef(null), miniCanvas = useRef(null), miniBox = useRef(null), miniRect = useRef(null);
  const viewRef = useRef(null), attackRef = useRef(false), live = useRef({});
  const [hud, setHud] = useState(() => session.hud());
  const [attack, setAttack] = useState(false);
  const [showMini, setShowMini] = useState(true);
  const [paused, setPaused] = useState(false);
  const [modal, setModal] = useState(null);
  const [end, setEnd] = useState(null);
  const [need, setNeed] = useState(null);
  const [tutorial, setTutorial] = useState(!settings.tutorialSeen);
  const canMount = !isWorld || hud.status === "ready" || hud.status === "needJoin";
  const playing = canMount && hud.status !== "needJoin";
  live.current = { end, paused, modal };

  /* ---- підключення світу ---- */
  useEffect(() => {
    if (!isWorld) return undefined;
    if (!inTelegram) { session.status = "noTelegram"; return undefined; }
    session.start().catch((e) => { session.status = e.status === 401 ? "unauthorized" : "error"; });
    return () => session.stop();
  }, [session, isWorld]);

  /* ---- HUD ---- */
  useEffect(() => {
    const id = setInterval(() => setHud(session.hud()), 130);
    return () => clearInterval(id);
  }, [session]);

  const flashNeed = (n) => {
    sfx.error(); haptic.notify("warning");
    setNeed(n);
    clearTimeout(flashNeed.t);
    flashNeed.t = setTimeout(() => setNeed(null), 2200);
  };

  /* ---- карта, мінікарта, жести, цикл кадрів ---- */
  useEffect(() => {
    if (!canMount || !canvasRef.current || !miniCanvas.current) return undefined;
    const view = new MapView(canvasRef.current, session, { showPrices: settings.prices });
    const mini = new MiniMap(miniCanvas.current, session);
    viewRef.current = view;
    view.resize(); view.fit();
    if (!view.centerOnMine(16)) view.fit();
    view.setAttack(attackRef.current);
    const { W, H } = session.map;

    const consume = () => {
      const ch = session.drainChanges();
      if (ch.length) { view.markChanged(ch, performance.now()); mini.update(ch); }
    };
    const onBrush = (cells) => {
      const r = session.dispatch({ type: "capture", cells });
      consume();
      if (r.taken.length) { sfx.capture(); haptic.impact("light"); }
      else if (r.need) flashNeed(r.need);
    };
    const ro = new ResizeObserver(() => view.resize());
    ro.observe(canvasRef.current);
    const detach = attachGestures(canvasRef.current, view, { getAttack: () => attackRef.current, onBrush });

    let raf, last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      session.tick?.(dt);
      consume();
      if (session.fullDirty) {
        session.fullDirty = false;
        view.repaintAll(); mini.refresh();
        if (isWorld && !view.mineCentered && session.myCells) { view.mineCentered = view.centerOnMine(16); }
      }
      view.draw(now);
      mini.flush();
      const el = miniRect.current;
      if (el) {
        const c = view.cam, vw = view.w / c.s, vh = view.h / c.s;
        const l = clamp01((c.x - vw / 2) / W), tp = clamp01((c.y - vh / 2) / H);
        el.style.left = `${l * 100}%`; el.style.top = `${tp * 100}%`;
        el.style.width = `${clamp01(Math.min(1 - l, vw / W)) * 100}%`; el.style.height = `${clamp01(Math.min(1 - tp, vh / H)) * 100}%`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); detach(); viewRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canMount, session]);

  useEffect(() => { if (viewRef.current) viewRef.current.showPrices = settings.prices; }, [settings.prices]);

  /* ---- завершення, пауза, кнопка «Назад» ---- */
  useEffect(() => {
    session.onEnd = (res) => {
      setEnd(res);
      if (res.won) sfx.win(); else sfx.lose();
      haptic.notify(res.won ? "success" : "error");
      confirmClosing(false);
      onFinished?.(res);
    };
    return () => { session.onEnd = null; };
  }, [session, onFinished]);

  useEffect(() => { if (!isWorld) session.paused = paused || tutorial || !!end || modal === "settings"; }, [paused, tutorial, end, modal, isWorld, session]);

  useEffect(() => {
    if (isWorld) return undefined;
    const onVis = () => { if (document.hidden && !live.current.end) setPaused(true); };
    document.addEventListener("visibilitychange", onVis);
    confirmClosing(true);
    return () => { document.removeEventListener("visibilitychange", onVis); confirmClosing(false); };
  }, [isWorld]);

  useEffect(() => {
    setBack(() => {
      const s = live.current;
      if (isWorld || s.end) onExit();
      else if (s.modal) setModal(null);
      else setPaused((p) => !p);
    });
    return () => setBack(null);
  }, [isWorld, onExit]);

  /* ---- дії ---- */
  const toggleAttack = () => {
    const v = !attackRef.current;
    attackRef.current = v; setAttack(v);
    viewRef.current?.setAttack(v);
    haptic.select();
  };
  const locate = () => { const v = viewRef.current; if (v && !v.centerOnMine(Math.max(v.cam.s, 14))) v.fit(); };
  const jumpFromMini = (e) => {
    const v = viewRef.current, box = miniBox.current;
    if (!v || !box || (e.type === "pointermove" && e.buttons !== 1)) return;
    const r = box.getBoundingClientRect();
    v.cam.x = ((e.clientX - r.left) / r.width) * session.map.W; v.cam.y = ((e.clientY - r.top) / r.height) * session.map.H; v.clampCam();
  };
  const closeTutorial = () => { setTutorial(false); setSetting({ tutorialSeen: true }); };

  /* ---- клікер «Світу» ---- */
  const [fx, setFx] = useState([]);
  const fxId = useRef(0), tapEl = useRef(null);
  const doTap = (e) => {
    e.preventDefault();
    const r = session.tap();
    if (!r) { if (session.status === "ready") { sfx.error(); haptic.notify("warning"); toast(t("world.noEnergy")); } return; }
    sfx.tap(); haptic.impact("light");
    const id = ++fxId.current;
    setFx((f) => [...f.slice(-5), { id, x: 30 + Math.random() * 40, gain: r.gain }]);
    setTimeout(() => setFx((f) => f.filter((z) => z.id !== id)), 800);
    tapEl.current?.classList.add("hit");
    setTimeout(() => tapEl.current?.classList.remove("hit"), 70);
  };

  const scores = hud.scores || [];
  return (
    <div className={"game" + (attack ? " attack" : "") + (isWorld ? " world" : "")}>
      <canvas ref={canvasRef} className="map" />

      {/* ---------- верхній HUD ---------- */}
      {playing || (!isWorld) ? (
        <div className="hud">
          {isWorld ? (
            <>
              <div className="hud__row">
                <button type="button" className="hud-btn" aria-label={t("hud.menu")} onClick={onExit}><Icon name="home" size={24} /></button>
                <div className="hud-chip"><Icon name="bolt" size={24} />{fmtNum(hud.power)}</div>
                <div className="hud-chip world-stats">
                  <span>{t("world.level", { n: hud.level })} · <small>{t("world.perTap", { n: hud.tap })}</small></span>
                  <div className="energy"><Icon name="bolt" size={12} /><Bar value={hud.emax ? hud.energy / hud.emax : 0} tone="sky" />{Math.floor(hud.energy)}/{hud.emax}</div>
                </div>
              </div>
              <div className="hud__row"><span className={"conn" + (hud.online ? "" : " bad")}><i />{hud.online ? t("world.territory") + ": " + fmtNum(hud.cells) : t("world.reconnecting")}</span></div>
            </>
          ) : (
            <>
              <div className="hud__row">
                <button type="button" className="hud-btn" aria-label={t("hud.pause")} onClick={() => setPaused(true)}><Icon name="pause" size={24} /></button>
                <div className={"hud-chip hud-chip--time" + (hud.timeLeft < 30 ? " warn" : "")}>{fmtTime(hud.timeLeft)}</div>
                <div className="hud-chip"><Icon name="bolt" size={24} />{fmtNum(hud.power)}<small>+{hud.income.toFixed(1)}{t("hud.perSec")}</small></div>
              </div>
              <div className="scores">
                {scores.map((s) => (
                  <div key={s.id} className={"score" + (s.me ? " me" : "") + (s.alive ? "" : " dead")}>
                    <i style={{ "--c": s.color }} /><span className="ellipsis" style={{ maxWidth: 74 }}>{s.name}</span><b>{fmtPct(s.pct)}%</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      {isWorld && playing && hud.leaders.length ? (
        <div className="leaders">
          {hud.leaders.map((l) => <div key={l.pid} className={l.me ? "me" : ""}><b>{fmtNum(l.cells)}</b><span className="ellipsis">{l.name}</span></div>)}
        </div>
      ) : null}

      {/* ---------- мінікарта й бічні кнопки ---------- */}
      {canMount ? (
        <div className="minimap" ref={miniBox} style={{ display: showMini ? undefined : "none" }} onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); jumpFromMini(e); }} onPointerMove={jumpFromMini}>
          <canvas ref={miniCanvas} />
          <div className="minimap__view" ref={miniRect} />
        </div>
      ) : null}
      {canMount ? (
        <div className={"side" + (isWorld ? " side--world" : "")}>
          <button type="button" className="hud-btn" aria-label={t("hud.zoomIn")} onClick={() => viewRef.current?.zoomBy(1.6)}><Icon name="plus" size={24} /></button>
          <button type="button" className="hud-btn" aria-label={t("hud.zoomOut")} onClick={() => viewRef.current?.zoomBy(1 / 1.6)}><Icon name="minus" size={24} /></button>
          <button type="button" className="hud-btn" aria-label={t("hud.locate")} onClick={locate}><Icon name="locate" size={24} /></button>
          <button type="button" className="hud-btn" aria-label={t("hud.minimap")} aria-pressed={showMini} onClick={() => setShowMini((v) => !v)}><Icon name="map" size={24} /></button>
        </div>
      ) : null}

      {/* ---------- підказка про ціни ---------- */}
      {playing && (attack || need) ? (
        <div className="price-hint">
          {need ? t("tips.need", { n: need }) : (
            <div className="legend">{["free", "mountain", "enemy", "city"].map((k) => <span key={k}><i style={{ "--c": TIER_COLOR[k] }} />{t(`legend.${k}`)} {CFG.price[k]}</span>)}</div>
          )}
        </div>
      ) : null}

      {/* ---------- нижня панель ---------- */}
      {playing ? (
        <div className="dock">
          <Button className="attack-btn" variant="sky" icon="sword" iconSize={36} pressed={attack} silent onClick={toggleAttack}>{attack ? t("hud.attackOn") : t("hud.attack")}</Button>
          {isWorld ? (
            <div className="tap-zone">
              {fx.map((f) => <span key={f.id} className="tap-fx" style={{ left: `${f.x}%` }}>+{f.gain}</span>)}
              <button ref={tapEl} type="button" className={"tap-btn" + (hud.energy < 1 ? " empty" : "")} aria-label={t("world.tap")} onPointerDown={doTap}><Icon name="crystal" size={72} /></button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ---------- стани світу ---------- */}
      {isWorld && hud.status === "connecting" ? <div className="modal modal--center"><div className="modal__sheet" style={{ textAlign: "center" }}><div className="spinner" /><p style={{ marginTop: 12 }}>{t("world.connecting")}</p></div></div> : null}
      {isWorld && ["noTelegram", "unauthorized", "error"].includes(hud.status) ? (
        <div className="modal modal--center"><div className="modal__sheet" style={{ textAlign: "center" }}>
          <Icon name="globe" size={60} />
          <p style={{ margin: "12px 0" }}>{hud.status === "noTelegram" || hud.status === "unauthorized" ? t("world.needTelegram") : t("world.error")}</p>
          <div className="modal__foot">{hud.status === "error" ? <Button variant="primary" onClick={onAgain}>{t("common.retry")}</Button> : null}<Button onClick={onExit}>{t("hud.menu")}</Button></div>
        </div></div>
      ) : null}
      {isWorld && hud.status === "needJoin" ? <JoinPanel session={session} onExit={onExit} /> : null}

      {/* ---------- туторіал, пауза, кінець ---------- */}
      {tutorial && playing && !end ? (
        <div className="tutorial-wrap">
          <div className="tutorial panel fx-pop">
            <Icon name="sword" size={48} />
            <p style={{ margin: "8px 0 12px" }}>{t("tips.draw")}</p>
            <Button variant="success" onClick={closeTutorial}>{t("tips.gotIt")}</Button>
          </div>
        </div>
      ) : null}
      {paused && !end && modal !== "settings" ? <PauseModal onResume={() => setPaused(false)} onQuit={onExit} onSettings={() => setModal("settings")} /> : null}
      {modal === "settings" ? <SettingsModal onClose={() => setModal(null)} /> : null}
      {end ? <EndModal res={end} session={session} onAgain={onAgain} onMenu={onExit} onToast={toast} /> : null}
    </div>
  );
}

function JoinPanel({ session, onExit }) {
  const { t } = useApp();
  const [country, setCountry] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    try { await session.join(country == null ? null : session.map.countries[country].id); sfx.win(); haptic.notify("success"); }
    catch (e) { setErr(e.status === 409 ? t("world.noSpace") : t("world.error")); setBusy(false); }
  };
  return (
    <div className="modal">
      <div className="modal__sheet" style={{ maxHeight: "92%" }}>
        <div className="modal__head"><h2 className="modal__title">{t("world.joinTitle")}</h2><Button size="sm" icon="home" aria-label={t("hud.menu")} onClick={onExit} /></div>
        <div className="modal__body">
          <p className="soft" style={{ margin: "0 0 8px" }}>{t("world.joinLead")}</p>
          <CountryPicker mapId={session.map.id} value={country} onChange={setCountry} allowAny anyLabel={t("world.random")} />
          {err ? <p style={{ color: "var(--coral-lo)", fontWeight: 700, margin: "8px 0" }}>{err}</p> : null}
        </div>
        <div className="modal__foot"><Button block variant="success" size="lg" disabled={busy} onClick={go}>{busy ? t("common.loading") : t("world.join")}</Button></div>
      </div>
    </div>
  );
}
