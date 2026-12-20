import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppCtx } from "./ctx.js";
import { makeT, orderedLanguages, normalizeLang } from "./i18n/index.js";
import { getSettings, saveSettings } from "./store/settings.js";
import { inTelegram, initTelegram, setBack, setHapticsEnabled, telegramLang, telegramName } from "./tg/telegram.js";
import { setSoundEnabled } from "./audio/sfx.js";
import { api } from "./net/api.js";
import { Toast } from "./ui/kit.jsx";
import { LanguageScreen } from "./screens/LanguageScreen.jsx";
import { NicknameScreen } from "./screens/NicknameScreen.jsx";
import { MenuScreen } from "./screens/MenuScreen.jsx";
import { SetupScreen } from "./screens/SetupScreen.jsx";
import { GameScreen } from "./screens/GameScreen.jsx";
import { SettingsModal, BoardModal } from "./screens/modals.jsx";
import { ShortSession } from "./game/ShortSession.js";
import { WorldSession } from "./game/WorldSession.js";
import { countryName } from "./i18n/index.js";
import { Backdrop } from "./ui/Scenery.jsx";

export default function App() {
  const [settings, setSettings] = useState(getSettings);
  const [lang, setLang] = useState(() => settings.lang || orderedLanguages(telegramLang())[0]);
  const [nick, setNick] = useState(settings.nick || "");
  const [screen, setScreen] = useState("boot");      // boot | lang | nick | menu | setup | short | world
  const [editing, setEditing] = useState(false);     // lang/nick відкриті з меню (а не при першому вході)
  const [modal, setModal] = useState(null);          // settings | board
  const [board, setBoard] = useState({ top: [], me: null });
  const [toastMsg, setToastMsg] = useState(null);
  const [run, setRun] = useState(null);              // { kind, params, id } поточна партія
  const langBefore = useRef(lang);

  const t = useMemo(() => makeT(lang), [lang]);
  const toast = useCallback((m) => { setToastMsg({ m, id: Math.random() }); setTimeout(() => setToastMsg(null), 2300); }, []);
  const setSetting = useCallback((patch) => setSettings(saveSettings(patch)), []);

  /* звук і вібрація підлаштовуються під налаштування */
  useEffect(() => { setSoundEnabled(settings.sound); setHapticsEnabled(settings.haptics); }, [settings.sound, settings.haptics]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const loadBoard = useCallback(async () => {
    if (!inTelegram) { setBoard({ top: [], me: null, offline: true }); return; }
    try { const r = await api("profile", { op: "board", limit: 20 }); setBoard({ top: r.top, me: r.me }); }
    catch { setBoard((b) => ({ ...b, offline: true })); }
  }, []);

  /* ---- запуск: тема Telegram, збережений вибір або профіль із сервера ---- */
  useEffect(() => {
    initTelegram();
    let alive = true;
    (async () => {
      let s = getSettings();
      if ((!s.lang || !s.nick) && inTelegram) {
        try {
          const r = await api("profile", { op: "login" }, { timeout: 4000 });
          if (r.profile.onboarded && alive) s = saveSettings({ lang: normalizeLang(r.profile.lang) || s.lang, nick: s.nick || r.profile.nick });
        } catch { /* офлайн — пройдемо вибір вручну */ }
      }
      if (!alive) return;
      setSettings(s);
      if (s.lang) setLang(s.lang);
      if (s.nick) setNick(s.nick);
      setScreen(!s.lang ? "lang" : !s.nick ? "nick" : "menu");
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (screen === "menu") loadBoard(); }, [screen, loadBoard]);

  /* ---- вибір мови й ніка ---- */
  const syncProfile = (patch) => { if (inTelegram) api("profile", { op: "set", ...patch }).catch(() => {}); };
  const doneLang = (l) => {
    setLang(l); setSetting({ lang: l }); syncProfile({ lang: l });
    if (editing) { setEditing(false); setScreen("menu"); } else setScreen(nick ? "menu" : "nick");
  };
  const doneNick = (n) => {
    setNick(n); setSetting({ nick: n }); syncProfile({ nick: n, lang, onboarded: true });
    setEditing(false); setScreen("menu");
  };
  const edit = (to) => { langBefore.current = lang; setEditing(true); setModal(null); setScreen(to); };
  const cancelEdit = () => { setLang(langBefore.current); setEditing(false); setScreen("menu"); };

  /* ---- партії ---- */
  const startShort = (params) => {
    if (inTelegram) api("profile", { op: "game-start", map: params.mapId }).catch(() => {});
    setRun({ kind: "short", params, id: Date.now() }); setScreen("short");
  };
  const startWorld = () => { setRun({ kind: "world", params: {}, id: Date.now() }); setScreen("world"); };
  const toMenu = useCallback(() => { setRun(null); setScreen("menu"); }, []);
  const again = useCallback(() => setRun((r) => (r ? { ...r, id: Date.now() } : r)), []);
  const onFinished = useCallback((res) => {
    if (!inTelegram || !run || run.kind !== "short") return;
    api("profile", { op: "game-end", map: run.params.mapId, won: !!res.won }).then(loadBoard).catch(() => {});
  }, [run, loadBoard]);

  const session = useMemo(() => {
    if (!run) return null;
    if (run.kind === "world") return new WorldSession();
    const { mapId, country } = run.params;
    const s = new ShortSession({ mapId, country, nick: nick || telegramName() });
    s.nameOf = (id) => (id === 1 ? nick : countryName(lang, s.map.countries[s.game.players[id - 1].country].id));
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  /* ---- кнопка «Назад» Telegram для екранів меню (ігрові екрани керують нею самі) ---- */
  useEffect(() => {
    if (screen === "short" || screen === "world") return undefined;
    let h = null;
    if (modal) h = () => setModal(null);
    else if (screen === "setup") h = () => setScreen("menu");
    else if ((screen === "lang" || screen === "nick") && editing) h = cancelEdit;
    setBack(h);
    return () => setBack(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, modal, editing]);

  const ctx = useMemo(() => ({ t, lang, nick, settings, setSetting, toast, showBack: !inTelegram }), [t, lang, nick, settings, setSetting, toast]);

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        {screen === "boot" ? <div className="boot"><div className="boot__bar"><i /></div></div> : null}
        {["lang", "nick", "menu", "setup"].includes(screen) ? <Backdrop /> : null}
        {screen === "lang" ? <LanguageScreen initial={lang} onPreview={setLang} onDone={doneLang} onCancel={editing ? cancelEdit : null} /> : null}
        {screen === "nick" ? <NicknameScreen initial={editing ? nick : ""} onDone={doneNick} onCancel={editing ? cancelEdit : null} /> : null}
        {screen === "menu" ? <MenuScreen board={board} onQuick={() => setScreen("setup")} onWorld={startWorld} onNick={() => edit("nick")} onLang={() => edit("lang")} onSettings={() => setModal("settings")} onBoard={() => { loadBoard(); setModal("board"); }} /> : null}
        {screen === "setup" ? <SetupScreen onStart={startShort} onBack={() => setScreen("menu")} /> : null}
        {(screen === "short" || screen === "world") && session ? <GameScreen key={run.id} session={session} onExit={toMenu} onAgain={again} onFinished={onFinished} /> : null}
        {modal === "settings" && screen === "menu" ? <SettingsModal onClose={() => setModal(null)} onLang={() => edit("lang")} onNick={() => edit("nick")} /> : null}
        {modal === "board" ? <BoardModal board={board} onClose={() => setModal(null)} /> : null}
        {toastMsg ? <Toast key={toastMsg.id}>{toastMsg.m}</Toast> : null}
      </div>
    </AppCtx.Provider>
  );
}
