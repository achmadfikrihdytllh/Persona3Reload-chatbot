import { CHARACTERS, MOODS } from "../../../lib/characters";

function rules(c) {
  return `Kamu memerankan ${c.name} di chatbot bergaya visual novel. Sifat: ${c.bio}
Balas dalam bahasa Indonesia, 1-3 kalimat pendek yang enak diucapkan, tanpa emoji.
Kalau pengguna tampak dalam bahaya atau ingin menyakiti diri, tanggapi serius dan hangat, ajak menghubungi orang terdekat atau 112.
Jawab HANYA JSON: {"text":"...","mood":"${MOODS.join("|")}"}`;
}

async function askAnthropic(system, messages) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5", max_tokens: 1024, system, messages }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

async function askOllama(system, messages) {
  const res = await fetch(`${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL,
      messages: [{ role: "system", content: system }, ...messages],
      stream: false,
      format: "json",
    }),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  return (await res.json()).message.content;
}

function parse(raw) {
  try {
    const data = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    if (typeof data.text === "string" && data.text) {
      return { text: data.text, mood: MOODS.includes(data.mood) ? data.mood : "biasa" };
    }
  } catch {}
  return { text: raw.trim() || "Maaf, bisa diulang?", mood: "biasa" };
}

export async function POST(req) {
  const body = await req.json().catch(() => null);
  const c = CHARACTERS[body?.character];
  const messages = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content)
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!c || !messages.length) return Response.json({ error: "Permintaan tidak valid" }, { status: 400 });

  try {
    if (process.env.ANTHROPIC_API_KEY) return Response.json(parse(await askAnthropic(rules(c), messages)));
    if (process.env.OLLAMA_MODEL) return Response.json(parse(await askOllama(rules(c), messages)));
    return Response.json({ text: `Ini balasan contoh dari ${c.name}. Isi .env.local supaya aku bisa menjawab sungguhan.`, mood: "senang" });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "AI gagal menjawab. Cek terminal untuk detailnya." }, { status: 502 });
  }
}
