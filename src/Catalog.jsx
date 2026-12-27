import React, { useEffect, useState } from "react";
import Admin, { hub } from "./Admin.jsx";
import App from "./App.jsx";

const card = { display: "block", width: "100%", padding: 24, marginTop: 16, border: 0, borderRadius: 16, textAlign: "left", font: "inherit", fontSize: 20, color: "#fff", cursor: "pointer" };

export default function Catalog() {
  const [pixel, setPixel] = useState(false);
  const [info, setInfo] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [taps, setTaps] = useState(0);
  useEffect(() => {
    hub({ op: "open" }).then(setInfo).catch(() => setInfo({ disabled: [] }));
  }, [admin]);
  if (pixel) return <App />;
  if (admin) return <Admin onClose={() => setAdmin(false)} />;
  const screen = { position: "fixed", inset: 0, overflow: "auto", padding: "90px 20px 20px", background: "#101a30", color: "#fff" };
  if (!info) return <main style={screen}>Завантаження…</main>;
  if (info.blocked) return <main style={screen}><h1>{info.blocked}</h1></main>;
  const on = (f) => !info.disabled.includes(f);
  const tree = () => {
    if (taps >= 2) { setTaps(0); setAdmin(true); } else setTaps(taps + 1);
  };
  return (
    <main style={{ position: "fixed", inset: 0, overflow: "auto", padding: "90px 20px 20px", background: "#101a30", color: "#fff" }}>
      <h1>Мої ігри</h1>
      {info.owner && <button aria-label="Адмін" onClick={tree} style={{ position: "absolute", right: 12, bottom: 16, border: 0, background: "none", fontSize: 28 }}>🌳</button>}
      {info.notice && <p>{info.notice}</p>}
      {on("pixel") && <button style={{ ...card, background: "#2f8f4e" }} onClick={() => setPixel(true)}>
        Pixel Lands<br /><small>Захоплюй території</small>
      </button>}
      {on("ether") && <button style={{ ...card, background: "#8a2432" }} onClick={() => location.assign("/ether/index.html" + location.hash)}>
        Прямий Ефір<br /><small>Інтерв’ю та дебати на твою тему</small>
      </button>}
      {on("scene") && <button style={{ ...card, background: "#5b3fa8" }} onClick={() => location.assign("/scene/index.html" + location.hash)}>
        Жива Сцена<br /><small>3D-сцена з твого опису</small>
      </button>}
    </main>
  );
}
