import { Button, Panel } from "../ui/kit.jsx";
import { Icon } from "../ui/Icon.jsx";
import { CFG } from "../../shared/config.js";
import { useApp } from "../ctx.js";

export function MenuScreen({ onQuick, onWorld, onNick, onLang, onSettings, onBoard, board }) {
  const { t, lang, nick } = useApp();
  const top = (board?.top || []).slice(0, 3);
  return (
    <main className="screen">

      <header className="menu-top">
        <div className="menu-top__left">
          <button type="button" className="chip chip--user" onClick={onNick} aria-label={t("menu.nickname")}>
            <Icon name="user" size={24} />
            <span className="nick ellipsis">{nick}</span>
            <Icon name="edit" size={24} />
          </button>
          <div className="menu-top__row">
            <button type="button" className="chip chip--pix" onClick={onLang} aria-label={t("menu.language")}><Icon name="globe" size={24} />{lang.toUpperCase()}</button>
            <button type="button" className="chip" onClick={onSettings} aria-label={t("menu.settings")}><Icon name="gear" size={24} /></button>
          </div>
        </div>
        <Panel tight className="board-mini" role="button" tabIndex={0} aria-label={t("board.title")} onClick={onBoard} onKeyDown={(e) => e.key === "Enter" && onBoard()}>
          <div className="board-mini__head"><Icon name="trophy" size={24} />{t("menu.leaders")}</div>
          {top.length ? top.map((r) => (
            <div key={r.rank} className="board-mini__row"><i>{r.rank}</i><span className="ellipsis">{r.nick}</span><b>{r.wins}</b></div>
          )) : <div className="board-mini__empty">{t("menu.noWins")}</div>}
          {board?.me && board.me.wins > 0 && !top.some((r) => r.nick === board.me.nick && r.wins === board.me.wins) ? (
            <div className="board-mini__row me"><i>{board.me.rank}</i><span className="ellipsis">{board.me.nick}</span><b>{board.me.wins}</b></div>
          ) : null}
        </Panel>
      </header>

      <section className="hero">
        <h1 className="logo">Pixel<small>Lands</small></h1>
      </section>

      <section className="modes">
        <Button block variant="primary" className="mode" onClick={onQuick}>
          <span className="mode__art"><Icon name="clock" size={36} a="#fff" /></span>
          <span className="mode__text">
            <span className="mode__title">{t("menu.quick")}</span>
            <span className="mode__sub">{t("menu.quickSub", { min: Math.round(CFG.short.time / 60), bots: CFG.short.bots })}</span>
          </span>
          <Icon className="chev" name="chevron" size={24} />
        </Button>
        <Button block variant="sky" className="mode" onClick={onWorld}>
          <span className="mode__art"><Icon name="globe" size={36} /></span>
          <span className="mode__text">
            <span className="mode__title">{t("menu.world")}</span>
            <span className="mode__sub">{t("menu.worldSub")}</span>
          </span>
          <Icon className="chev" name="chevron" size={24} />
        </Button>
      </section>
    </main>
  );
}
