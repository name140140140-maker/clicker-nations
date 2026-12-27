import React, { useEffect, useState } from "react";

export async function hub(body) {
  const r = await fetch("/api/hub", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData: window.Telegram?.WebApp?.initData || "", ...body }), signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Помилка");
  return j;
}

const NAMES = { pixel: "Pixel Lands", ether: "Прямий Ефір", scene: "Жива Сцена", video: "Збереження відео" };
const btn = { border: 0, borderRadius: 8, padding: "7px 12px", margin: 3, background: "#34456b", color: "#fff", font: "inherit", fontSize: 14 };
const row = { borderBottom: "1px solid #ffffff22", padding: "6px 0", fontSize: 14, wordBreak: "break-word" };
const input = { font: "inherit", padding: 8, borderRadius: 8, border: 0, width: "100%", boxSizing: "border-box" };

export default function Admin({ onClose }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("Функції");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const run = (body) => hub(body).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  useEffect(() => { run({ op: "admin" }); }, []);
  const c = data?.config || {};
  const save = (patch) => run({ op: "config", config: { ...c, ...patch } });
  const off = c.disabled || [], ex = c.exceptions || [];
  return (
    <main style={{ position: "fixed", inset: 0, overflow: "auto", padding: "90px 14px 20px", background: "#101a30", color: "#fff" }}>
      <button style={btn} onClick={onClose}>← Меню</button>
      <button style={btn} onClick={() => run({ op: "admin" })}>↻</button>
      <div>{["Функції", "Гравці", "Черга", "Логи"].map((t) => <button key={t} style={{ ...btn, background: t === tab ? "#2f8f4e" : btn.background }} onClick={() => { setTab(t); setText(""); }}>{t}</button>)}</div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Завантаження…</p>}
      {data && tab === "Функції" && <>
        <div style={row}>Технічна перерва <button style={btn} onClick={() => save({ maintenance: !c.maintenance })}>{c.maintenance ? "УВІМКНЕНА" : "вимкнена"}</button></div>
        {Object.keys(NAMES).map((f) => <div key={f} style={row}>{NAMES[f]} <button style={btn} onClick={() => save({ disabled: off.includes(f) ? off.filter((x) => x !== f) : [...off, f] })}>{off.includes(f) ? "приховано" : "видно всім"}</button></div>)}
        <h3>Винятки з перерви</h3>
        {ex.map((id) => <div key={id} style={row}>{id} <button style={btn} onClick={() => save({ exceptions: ex.filter((x) => x !== id) })}>прибрати</button></div>)}
        <input style={input} inputMode="numeric" placeholder="Telegram ID" value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, ""))} />
        <button style={btn} onClick={() => { if (text) { save({ exceptions: [...new Set([...ex, Number(text)])] }); setText(""); } }}>Додати виняток</button>
        <h3>Оголошення в меню</h3>
        <input key={c.notice} style={input} maxLength={200} defaultValue={c.notice} placeholder="Порожньо = без оголошення" onBlur={(e) => e.target.value !== (c.notice || "") && save({ notice: e.target.value })} />
      </>}
      {data && tab === "Гравці" && <>
        <p>Усього: {data.users.length}{data.users.length === 500 ? "+" : ""}</p>
        <input style={input} placeholder="Пошук: ім’я, @нік або ID" value={text} onChange={(e) => setText(e.target.value)} />
        {data.users.filter((u) => `${u.name} ${u.username} ${u.tg_id}`.toLowerCase().includes(text.toLowerCase())).map((u) => <div key={u.tg_id} style={row}>{u.banned && "⛔ "}{u.name} {u.username && "@" + u.username}<br />{u.tg_id} · {new Date(u.last_seen).toLocaleString("uk")}<br /><button style={btn} onClick={() => run({ op: "ban", id: u.tg_id, value: !u.banned })}>{u.banned ? "Розблокувати" : "Заблокувати"}</button></div>)}
      </>}
      {data && tab === "Черга" && (data.queue.length ? data.queue.map((q) => <div key={q.id} style={row}>{q.status === "playing" ? "▶ " : ""}{q.name}: {q.topic}<br /><button style={btn} onClick={() => run({ op: "remove", id: q.id })}>Прибрати</button></div>) : <p>Черга порожня</p>)}
      {data && tab === "Логи" && data.logs.map((l, i) => <div key={i} style={row}>{new Date(l.at).toLocaleString("uk")} · {l.type} · {l.tg_id}<br />{l.detail}</div>)}
    </main>
  );
}
