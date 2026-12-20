/* Компоненти дизайн-системи (стилі — src/styles/kit.css). Одні кнопки, панелі й модальні вікна на всю гру. */
import { useEffect } from "react";
import { Icon } from "./Icon.jsx";
import { haptic } from "../tg/telegram.js";
import { sfx } from "../audio/sfx.js";

export function Button({ variant, size, block, icon, iconSize = 24, pressed, children, onClick, className = "", silent, ...rest }) {
  const cls = ["btn", variant && `btn--${variant}`, size && `btn--${size}`, block && "btn--block", !children && icon && "btn--icon", className].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} aria-pressed={pressed} onClick={(e) => { if (!silent) { haptic.select(); sfx.click(); } onClick?.(e); }} {...rest}>
      {icon ? <Icon name={icon} size={iconSize} /> : null}
      {children}
    </button>
  );
}

export const Panel = ({ tight, flat, className = "", children, ...rest }) => (
  <div className={["panel", tight && "panel--tight", flat && "panel--flat", className].filter(Boolean).join(" ")} {...rest}>{children}</div>
);

export function Switch({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => { haptic.select(); sfx.click(); onChange(!checked); }} />;
}

export const Bar = ({ value, tone }) => (
  <div className={"bar" + (tone ? ` bar--${tone}` : "")} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ "--v": `${Math.max(0, Math.min(1, value)) * 100}%` }} />
  </div>
);

export function Modal({ title, onClose, children, footer, center }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={"modal" + (center ? " modal--center" : "")} onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal__sheet" role="dialog" aria-modal="true" aria-label={title}>
        {title || onClose ? (
          <div className="modal__head">
            <h2 className="modal__title">{title}</h2>
            {onClose ? <Button size="sm" icon="close" aria-label="×" onClick={onClose} /> : null}
          </div>
        ) : null}
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export const Toast = ({ children }) => <div className="toast" role="status">{children}</div>;

const CONFETTI = ["#ffcf33", "#ff4d6a", "#5ccf4e", "#3fb4ff", "#9b5cff", "#ff8a1e"];
export function Confetti() {
  const items = Array.from({ length: 36 }, (_, i) => ({ left: (i * 97) % 100, c: CONFETTI[i % CONFETTI.length], d: 2.6 + ((i * 37) % 20) / 10, w: ((i * 53) % 25) / 10 }));
  return (
    <div className="confetti" aria-hidden="true">
      {items.map((x, i) => <i key={i} style={{ left: `${x.left}%`, "--c": x.c, "--d": `${x.d}s`, "--w": `-${x.w}s` }} />)}
    </div>
  );
}
