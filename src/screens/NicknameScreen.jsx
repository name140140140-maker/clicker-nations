import { useState } from "react";
import { Button } from "../ui/kit.jsx";
import { telegramName } from "../tg/telegram.js";
import { CFG } from "../../shared/config.js";
import { useApp } from "../ctx.js";

/* Підказка (сірий напівпрозорий текст) — ім'я з Telegram. Порожнє поле + «ОК» = ім'я з Telegram. */
export function NicknameScreen({ initial = "", onDone, onCancel }) {
  const { t, showBack } = useApp();
  const tgName = telegramName() || t("nick.defaultName");
  const [value, setValue] = useState(initial);
  const submit = () => onDone(Array.from(value.replace(/\s+/g, " ").trim()).slice(0, CFG.nickMax).join("") || tgName);
  return (
    <main className="screen">
      {onCancel && showBack ? <div><Button size="sm" icon="back" aria-label={t("common.back")} onClick={onCancel} /></div> : null}
      <h1 className="screen__title">{t("nick.title")}</h1>
      <p className="screen__lead">{t("nick.lead")}</p>
      <input
        className="input" value={value} placeholder={tgName} maxLength={CFG.nickMax * 2} autoComplete="off" autoCapitalize="off" spellCheck={false}
        aria-label={t("nick.title")} enterKeyHint="done"
        onChange={(e) => setValue(Array.from(e.target.value).slice(0, CFG.nickMax).join(""))}
        onKeyDown={(e) => e.key === "Enter" && submit()}
      />
      <div className="nick-count">{Array.from(value).length}/{CFG.nickMax}</div>
      <p className="nick-hint">{t("nick.help", { max: CFG.nickMax })}</p>
      <div className="screen__spacer" />
      <Button block variant="success" size="lg" onClick={submit}>{t("common.ok")}</Button>
    </main>
  );
}
