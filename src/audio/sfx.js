/* Прості 8-бітні звуки через WebAudio (без файлів). Звук вмикається налаштуванням і лише після жесту користувача. */
let ctx = null;
let enabled = true;
let combo = 0, comboT = 0;

export const setSoundEnabled = (v) => { enabled = !!v; };

function audio() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function beep(freq, dur = 0.08, { type = "square", vol = 0.05, at = 0, slide = 0 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  /* захоплення: висота росте з серією, щоб малювання «співало» */
  capture() {
    const now = performance.now();
    combo = now - comboT < 500 ? Math.min(combo + 1, 14) : 0;
    comboT = now;
    beep(360 + combo * 38, 0.06, { vol: 0.04 });
  },
  tap() { beep(520 + Math.random() * 120, 0.05, { type: "triangle", vol: 0.06 }); },
  click() { beep(440, 0.04, { vol: 0.03 }); },
  error() { beep(160, 0.14, { type: "sawtooth", vol: 0.04, slide: -40 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.16, { at: i * 0.12, vol: 0.06 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => beep(f, 0.2, { at: i * 0.14, type: "triangle", vol: 0.06 })); },
};
