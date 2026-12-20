import { useMemo, useState } from "react";
import { Button } from "../ui/kit.jsx";
import { Icon } from "../ui/Icon.jsx";
import { DICTS, orderedLanguages } from "../i18n/index.js";
import { telegramLang } from "../tg/telegram.js";
import { useApp } from "../ctx.js";

/* Три кнопки в стовпчик, внизу «ОК». Перша — мова Telegram (вибрана за замовчуванням); невідома мова — англійська першою. */
export function LanguageScreen({ initial, onPreview, onDone, onCancel }) {
  const { t, showBack } = useApp();
  const order = useMemo(() => orderedLanguages(telegramLang()), []);
  const [sel, setSel] = useState(initial || order[0]);
  const pick = (l) => { setSel(l); onPreview?.(l); };
  return (
    <main className="screen">
      {onCancel && showBack ? <div><Button size="sm" icon="back" aria-label={t("common.back")} onClick={onCancel} /></div> : null}
      <h1 className="screen__title">{t("lang.title")}</h1>
      <p className="screen__lead">{t("lang.lead")}</p>
      <div className="lang-list" role="radiogroup" aria-label={t("lang.title")}>
        {order.map((l) => (
          <Button key={l} block size="lg" className="lang-btn" pressed={sel === l} role="radio" aria-checked={sel === l} onClick={() => pick(l)}>
            <span>{DICTS[l].name}</span>
            {sel === l ? <Icon name="check" size={36} /> : <small>{l.toUpperCase()}</small>}
          </Button>
        ))}
      </div>
      <div className="screen__spacer" />
      <Button block variant="success" size="lg" onClick={() => onDone(sel)}>{t("common.ok")}</Button>
    </main>
  );
}
