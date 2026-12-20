/* Жести на карті (Pointer Events):
   • «Атакувати» ВИМКНЕНО: один палець рухає карту;
   • «Атакувати» УВІМКНЕНО: один палець малює — захоплює клітинки під пензлем;
   • два пальці завжди масштабують і рухають карту; колесо миші — масштаб. */

export const BRUSH_RADIUS = 26;   // px
const PAINT_DELAY = 80;           // мс: чекаємо, чи не з'явиться другий палець (щипок), перш ніж малювати
const MOVE_SLOP = 6;              // px

export function attachGestures(canvas, view, { getAttack, onBrush, onStroke }) {
  const ptrs = new Map();
  let mode = "none";            // none | pending | pan | paint | pinch
  let last = null, pinch = null, timer = null;

  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const mid = () => { const [a, b] = [...ptrs.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };

  const brushAt = (x, y) => {
    view.brush = { x, y, r: BRUSH_RADIUS };
    const cells = view.targetsAt(x, y, BRUSH_RADIUS);
    if (cells.length) onBrush(cells);
  };

  /* Малювання стартує не одразу: другий палець за мить — це масштабування, а не захоплення */
  const startPaint = () => {
    clearTimeout(timer); timer = null;
    if (mode !== "pending") return;
    mode = "paint";
    onStroke?.(true);
    brushAt(last.x, last.y);
  };
  const startSingle = (p) => {
    last = p;
    if (getAttack()) { mode = "pending"; timer = setTimeout(startPaint, PAINT_DELAY); }
    else mode = "pan";
  };
  const endPaint = () => { if (mode === "paint") { view.brush = null; onStroke?.(false); } };
  const cancelPending = () => { clearTimeout(timer); timer = null; };

  const down = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    canvas.setPointerCapture?.(e.pointerId);
    ptrs.set(e.pointerId, pos(e));
    if (ptrs.size === 1) startSingle(pos(e));
    else if (ptrs.size === 2) { cancelPending(); endPaint(); mode = "pinch"; view.brush = null; const m = mid(); pinch = { x: m.x, y: m.y, d: m.d }; }
  };

  const move = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const p = pos(e);
    ptrs.set(e.pointerId, p);
    if (mode === "pending" && Math.hypot(p.x - last.x, p.y - last.y) > MOVE_SLOP) startPaint();
    if (mode === "pinch" && ptrs.size >= 2) {
      const m = mid();
      view.panBy(m.x - pinch.x, m.y - pinch.y);
      view.zoomAt(m.x, m.y, m.d / pinch.d);
      pinch = m;
    } else if (mode === "pan") {
      view.panBy(p.x - last.x, p.y - last.y);
      last = p;
    } else if (mode === "paint") {
      /* малюємо по всій лінії руху, а не лише в точках подій */
      const dx = p.x - last.x, dy = p.y - last.y, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (BRUSH_RADIUS * 0.6)));
      for (let k = 1; k <= steps; k++) brushAt(last.x + (dx * k) / steps, last.y + (dy * k) / steps);
      last = p;
    }
  };

  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const p = pos(e);
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0) {
      if (mode === "pending") { last = p; startPaint(); }     // короткий дотик = один мазок
      endPaint(); mode = "none"; pinch = null;
    } else if (ptrs.size === 1) {
      pinch = null; last = [...ptrs.values()][0]; mode = "pan"; view.brush = null;   // після масштабування не малюємо випадково
    }
  };

  const wheel = (e) => {
    e.preventDefault();
    const p = pos(e);
    view.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("wheel", wheel);
  };
}
