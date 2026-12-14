"use client";
import { useEffect, useRef, useState } from "react";
import { CHARACTERS } from "../lib/characters";

function Portrait({ id, mood, talking }) {
  // coba <id>-<mood>.png, lalu <id>.png, lalu huruf inisial
  const sources = [`/characters/${id}-${mood}.png`, `/characters/${id}.png`];
  const [n, setN] = useState(0);
  return (
    <div className={talking ? "face talking" : "face"}>
      {n < sources.length
        ? <img src={sources[n]} alt={CHARACTERS[id].name} onError={() => setN(n + 1)}
            ref={(el) => { if (el?.complete && !el.naturalWidth) setN(n + 1); }} />
        : <span>{CHARACTERS[id].name[0]}</span>}
    </div>
  );
}

export default function Page() {
  const [view, setView] = useState("home");
  const [who, setWho] = useState("sera");
  const [chats, setChats] = useState({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sound, setSound] = useState(true);
  const [talking, setTalking] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const player = useRef(null);
  const turn = useRef(0);
  const end = useRef(null);
  const log = chats[who] || [];
  const c = CHARACTERS[who];

  useEffect(() => {
    try { setChats(JSON.parse(localStorage.getItem("chats")) || {}); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem("chats", JSON.stringify(chats)); }, [chats, loaded]);
  useEffect(() => { end.current?.scrollIntoView(); }, [log.length, who, busy, view]);

  function stop() {
    turn.current++;
    player.current?.pause();
    window.speechSynthesis?.cancel();
    setTalking(null);
  }

  async function speak(id, line, key) {
    stop();
    const mine = turn.current;
    const done = () => { if (mine === turn.current) setTalking(null); };
    setTalking(key);
    try {
      const res = await fetch("/api/tts", { method: "POST", body: JSON.stringify({ character: id, text: line }) });
      if (mine !== turn.current) return;
      if (res.status === 200) {
        const url = URL.createObjectURL(await res.blob());
        if (mine !== turn.current) return;
        player.current = new Audio(url);
        player.current.onended = () => { URL.revokeObjectURL(url); done(); };
        await player.current.play();
        return;
      }
      if (!window.speechSynthesis) return done();
      const u = new SpeechSynthesisUtterance(line);
      u.lang = "id-ID";
      const v = window.speechSynthesis.getVoices().find((x) => x.lang.startsWith("id"));
      if (v) u.voice = v;
      u.pitch = CHARACTERS[id].pitch;
      u.rate = CHARACTERS[id].rate;
      u.onend = u.onerror = done;
      window.speechSynthesis.speak(u);
    } catch {
      done();
    }
  }

  async function send(e) {
    e.preventDefault();
    const content = text.trim();
    if (!content || busy) return;
    const id = who;
    const history = [...log, { role: "user", content }];
    setChats((all) => ({ ...all, [id]: history }));
    setText("");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/chat", { method: "POST", body: JSON.stringify({ character: id, messages: history }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setChats((all) => ({ ...all, [id]: [...history, { role: "assistant", content: data.text, mood: data.mood }] }));
      if (sound) speak(id, data.text, `${id}-${history.length}`);
    } catch (err) {
      setError(err.message || "Gagal mengirim pesan.");
      setChats((all) => ({ ...all, [id]: history.slice(0, -1) }));
      setText(content);
    }
    setBusy(false);
  }

  function go(next, id = who) {
    stop();
    setError("");
    if (id !== who) setText("");
    setWho(id);
    setView(next);
  }

  const messages = [{ role: "assistant", content: c.hello, mood: "senang" }, ...log];
  const latest = messages.map((m) => m.role).lastIndexOf("assistant");
  const lastLine = messages[latest].content;
  const menu = [["home", "⌂", "Beranda"], ["pick", "✦", "Pilih karakter"], ["chat", "◉", "Percakapan"]];

  return (
    <div className={`shell view-${view}`} style={{ "--c": c.color }}>
      <aside className="side">
        <div className="brand"><i>P</i><div><b>POS MALAM</b><small>TEMAN NGOBROL / AI</small></div></div>
        <span className="label">MENU</span>
        <nav aria-label="Menu utama">
          {menu.map(([id, icon, name]) => (
            <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => go(id)}>
              <span aria-hidden="true">{icon}</span>{name}
            </button>
          ))}
        </nav>
        <footer>JAGA MALAM<br />TERHUBUNG</footer>
      </aside>

      {view === "home" && (
        <main className="page">
          <div className="crumb"><span>POS MALAM / BERANDA</span><em>● TERHUBUNG</em></div>
          <section className="hero">
            <div className="hero-text">
              <hr />
              <small>MALAM INI MILIKMU</small>
              <h1>Satu malam.<br />Banyak cerita.</h1>
              <p>Temui tim pos malam dan mulai percakapan yang terasa lebih hidup.</p>
              <button className="primary" onClick={() => go("chat")}>Mulai percakapan →</button>
            </div>
            <div className="hero-art"><Portrait key={who} id={who} mood="biasa" /></div>
          </section>
          <h2>Lanjutkan cerita</h2>
          <p className="muted">Kembali ke percakapan terakhirmu</p>
          <div className="cards2">
            <button className="resume" onClick={() => go("chat")}>
              <Portrait key={who} id={who} mood="biasa" />
              <span><small>TERAKHIR DIBUKA</small><b>{c.name}</b><q>{lastLine}</q><small>LANJUTKAN →</small></span>
            </button>
            <button className="voice" onClick={() => { if (sound) stop(); setSound(!sound); }}>
              <span className="note" aria-hidden="true">♫</span>
              <span><b>Suara yang lebih hidup</b>Dengarkan balasan karakter dan atur pemutarannya.<small>SUARA / {sound ? "NYALA" : "MATI"}</small></span>
            </button>
          </div>
        </main>
      )}

      {view === "pick" && (
        <main className="page">
          <div className="crumb"><span>POS MALAM / PILIH KARAKTER</span><em>● TERHUBUNG</em></div>
          <small className="eyebrow">PILIH ANGGOTA</small>
          <h1>Siapa yang ingin kamu temui?</h1>
          <p className="muted">Setiap anggota punya cerita dan cara bicara yang berbeda.</p>
          <div className="grid">
            {Object.entries(CHARACTERS).map(([id, x], n) => (
              <button key={id} className="card" onClick={() => go("chat", id)}>
                <em>{String(n + 1).padStart(2, "0")}</em>
                <Portrait id={id} mood="biasa" />
                <span><small>{x.role.toUpperCase()}</small><b>{x.name}</b>{x.tags}<i>MULAI CHAT <u>→</u></i></span>
              </button>
            ))}
          </div>
        </main>
      )}

      {view === "chat" && (
        <>
          <div className="list">
            <small className="eyebrow">TEMAN NGOBROL</small>
            <h2>Percakapan</h2>
            <button className="primary" onClick={() => go("pick")}>+ Percakapan baru</button>
            <span className="label">TERAKHIR</span>
            {Object.keys(CHARACTERS).filter((id) => id === who || chats[id]?.length).map((id) => (
              <button key={id} className="thread" aria-current={id === who ? "true" : undefined} onClick={() => go("chat", id)}>
                <Portrait id={id} mood="biasa" />
                <span><b>{CHARACTERS[id].name}</b><small>{chats[id]?.at(-1)?.content || CHARACTERS[id].hello}</small></span>
              </button>
            ))}
          </div>
          <main className="chat">
            <header>
              <button className="back" aria-label="Kembali" onClick={() => go("pick")}>‹</button>
              <Portrait key={who} id={who} mood="biasa" />
              <div><b>{c.name}</b><small>● Siap berbicara</small></div>
              <button onClick={() => { if (sound) stop(); setSound(!sound); }}>♫ Suara {sound ? "aktif" : "mati"}</button>
            </header>
            <section className="log">
              {messages.map((m, i) => {
                const key = `${who}-${i - 1}`;
                if (m.role === "user") return <div className="me" key={key}><small>KAMU</small><p>{m.content}</p></div>;
                return (
                  <article key={key} className={i === latest ? "latest" : ""}>
                    {i === latest && <Portrait key={`${who}-${m.mood}`} id={who} mood={m.mood || "biasa"} talking={talking === key} />}
                    <div className="say">
                      <b>{c.name}</b>
                      <p>{m.content}</p>
                      <button onClick={() => speak(who, m.content, key)}><span>▶</span> PUTAR SUARA</button>
                    </div>
                  </article>
                );
              })}
              {busy && <p className="hint">Sedang mengetik...</p>}
              <div ref={end} />
            </section>
            {error && <p className="error" role="alert">{error}</p>}
            <form onSubmit={send}>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
                placeholder={`Tulis pesan untuk ${c.name}...`} aria-label="Pesan" />
              <button className="primary" aria-label="Kirim" disabled={busy || !loaded}>➜</button>
            </form>
            <p className="fine">Karakter AI dapat membuat respons yang tidak akurat.</p>
          </main>
        </>
      )}
    </div>
  );
}
