import { useState } from "react";
import { Button, Modal, Switch, Confetti } from "../ui/kit.jsx";
import { Icon } from "../ui/Icon.jsx";
import { useApp } from "../ctx.js";
import { fmtTime, fmtPct } from "../util.js";
import { shareText, openLink } from "../tg/telegram.js";
import { inTelegram } from "../tg/telegram.js";

/* Імена бота підтримки задається змінною збірки VITE_SUPPORT_BOT_USERNAME (необов'язково) */
const SUPPORT_BOT = import.meta.env?.VITE_SUPPORT_BOT_USERNAME || "";

export function SettingsModal({ onClose, onLang, onNick }) {
  const { t, settings, setSetting } = useApp();
  const Row = ({ icon, label, children }) => (
    <div className="row"><Icon name={icon} size={36} /><span className="row__grow">{label}</span>{children}</div>
  );
  return (
    <Modal title={t("settings.title")} onClose={onClose}>
      <Row icon={settings.sound ? "sound" : "mute"} label={t("settings.sound")}><Switch label={t("settings.sound")} checked={settings.sound} onChange={(v) => setSetting({ sound: v })} /></Row>
      <Row icon="vibrate" label={t("settings.haptics")}><Switch label={t("settings.haptics")} checked={settings.haptics} onChange={(v) => setSetting({ haptics: v })} /></Row>
      <Row icon="castle" label={t("settings.prices")}><Switch label={t("settings.prices")} checked={settings.prices} onChange={(v) => setSetting({ prices: v })} /></Row>
      {SUPPORT_BOT ? <Row icon="chat" label={t("settings.support")}><Button size="sm" onClick={() => openLink(`https://t.me/${SUPPORT_BOT}`)}>@{SUPPORT_BOT}</Button></Row> : null}
      {onLang || onNick ? (
        <div className="modal__foot" style={{ marginTop: 12 }}>
          {onNick ? <Button size="sm" icon="user" onClick={onNick}>{t("menu.nickname")}</Button> : null}
          {onLang ? <Button size="sm" icon="globe" onClick={onLang}>{t("menu.language")}</Button> : null}
        </div>
      ) : null}
    </Modal>
  );
}

export function BoardModal({ board, onClose }) {
  const { t, nick } = useApp();
  const rows = board?.top || [];
  const me = board?.me;
  return (
    <Modal title={`${t("board.title")} · ${t("board.sub")}`} onClose={onClose}>
      {!inTelegram || board?.offline ? <p className="soft" style={{ margin: "8px 0" }}>{t("board.offline")}</p> : null}
      {rows.length === 0 && inTelegram && !board?.offline ? <p className="soft" style={{ margin: "8px 0" }}>{t("board.empty")}</p> : null}
      {rows.map((r) => (
        <div key={r.rank} className={"row" + (me && r.rank === me.rank && r.nick === me.nick ? " fx-pop" : "")} style={me && r.rank === me.rank && r.nick === me.nick ? { background: "var(--sun)", color: "var(--night)" } : undefined}>
          <b className="pix" style={{ width: 36, fontSize: 20 }}>{r.rank}</b>
          <span className="row__grow ellipsis"><b>{r.nick}</b></span>
          <span className="num"><b>{r.wins}</b> <small className="soft">/ {r.games}</small></span>
        </div>
      ))}
      {me && me.wins >= 0 && !rows.some((r) => r.rank === me.rank && r.nick === me.nick) ? (
        <div className="row" style={{ background: "var(--sun)", color: "var(--night)", marginTop: 8 }}>
          <b className="pix" style={{ width: 36, fontSize: 20 }}>{me.wins > 0 ? me.rank : "–"}</b>
          <span className="row__grow ellipsis"><b>{me.nick || nick}</b> <small>({t("board.you")})</small></span>
          <span className="num"><b>{me.wins}</b> <small>/ {me.games}</small></span>
        </div>
      ) : null}
    </Modal>
  );
}

export function ConfirmModal({ text, onYes, onNo }) {
  const { t } = useApp();
  return (
    <Modal center title={t("pause.title")} onClose={onNo} footer={<><Button onClick={onNo}>{t("common.cancel")}</Button><Button variant="danger" onClick={onYes}>{t("common.yes")}</Button></>}>
      <p style={{ margin: "4px 0 8px" }}>{text}</p>
    </Modal>
  );
}

export function PauseModal({ onResume, onQuit, onSettings }) {
  const { t } = useApp();
  const [ask, setAsk] = useState(false);
  if (ask) return <ConfirmModal text={t("pause.quitAsk")} onYes={onQuit} onNo={() => setAsk(false)} />;
  return (
    <Modal center title={t("pause.title")}>
      <div className="stack" style={{ padding: "4px 0" }}>
        <Button block variant="primary" size="lg" icon="play" onClick={onResume}>{t("pause.resume")}</Button>
        <Button block icon="gear" onClick={onSettings}>{t("settings.title")}</Button>
        <Button block variant="danger" icon="home" onClick={() => setAsk(true)}>{t("pause.quit")}</Button>
      </div>
    </Modal>
  );
}

export function EndModal({ res, session, onAgain, onMenu, onToast }) {
  const { t, nick } = useApp();
  const hud = session.hud();
  const pct = fmtPct(res.pct);
  const leaderName = session.nameOf(res.leader);
  const reason = res.reason === "win" ? t("end.reasonWin", { pct })
    : res.reason === "lostAll" ? t("end.reasonLostAll")
    : res.reason === "lostShare" ? t("end.reasonLostShare", { name: leaderName, pct: fmtPct(res.leaderPct) })
    : t("end.reasonLostTime", { name: leaderName });
  const time = fmtTime(res.elapsed);
  const share = () => {
    const r = shareText(t("end.shareText", { name: nick, pct, time }));
    if (r === "copied") onToast?.(t("common.copied"));
  };
  return (
    <>
      {res.won ? <Confetti /> : null}
      <Modal center>
        <div style={{ textAlign: "center" }}>
          <Icon name={res.won ? "trophy" : "flag"} size={72} />
          <h2 className={"end-title " + (res.won ? "win" : "lose")}>{res.won ? t("end.win") : t("end.lose")}</h2>
          <p>{reason}</p>
        </div>
        <div className="stat-grid">
          <div className="stat"><b>{pct}%</b><span>{t("end.share")}</span></div>
          <div className="stat"><b>{time}</b><span>{t("end.time")}</span></div>
          <div className="stat"><b>{hud.cells}</b><span>{t("end.cells")}</span></div>
          <div className="stat"><b>{session.captured}</b><span>{t("end.captured")}</span></div>
        </div>
        <div className="stack">
          <Button block variant="primary" size="lg" icon="play" onClick={onAgain}>{t("end.again")}</Button>
          <div style={{ display: "flex", gap: 8 }}>
            <Button style={{ flex: 1 }} icon="home" onClick={onMenu}>{t("end.menu")}</Button>
            <Button style={{ flex: 1 }} icon="share" onClick={share}>{t("end.shareBtn")}</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
