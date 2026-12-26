import React, { useState } from "react";
import App from "./App.jsx";

const card = { display: "block", width: "100%", padding: 24, marginTop: 16, border: 0, borderRadius: 16, textAlign: "left", font: "inherit", fontSize: 20, color: "#fff", cursor: "pointer" };

export default function Catalog() {
  const [pixel, setPixel] = useState(false);
  if (pixel) return <App />;
  return (
    <main style={{ position: "fixed", inset: 0, overflow: "auto", padding: "90px 20px 20px", background: "#101a30", color: "#fff" }}>
      <h1>Мої ігри</h1>
      <button style={{ ...card, background: "#2f8f4e" }} onClick={() => setPixel(true)}>
        Pixel Lands<br /><small>Захоплюй території</small>
      </button>
      <button style={{ ...card, background: "#8a2432" }} onClick={() => location.assign("/ether/index.html" + location.hash)}>
        Прямий Ефір<br /><small>Інтерв’ю та дебати на твою тему</small>
      </button>
      <button style={{ ...card, background: "#5b3fa8" }} onClick={() => location.assign("/scene/index.html" + location.hash)}>
        Жива Сцена<br /><small>3D-сцена з твого опису</small>
      </button>
    </main>
  );
}
