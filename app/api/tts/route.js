import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { CHARACTERS } from "../../../lib/characters";

const CACHE = path.join(process.cwd(), ".cache", "tts");
const audio = (buf) => new Response(buf, { headers: { "content-type": "audio/mpeg" } });

export async function POST(req) {
  const body = await req.json().catch(() => null);
  const c = CHARACTERS[body?.character];
  const text = typeof body?.text === "string" ? body.text.slice(0, 500) : "";
  if (!c || !text) return new Response(null, { status: 400 });

  const key = process.env.ELEVENLABS_API_KEY;
  const voice = process.env[c.voiceEnv];
  // 204 = belum diatur, browser akan memakai suara bawaannya
  if (!key || !voice) return new Response(null, { status: 204 });

  const file = path.join(CACHE, createHash("sha256").update(`${voice}|${text}`).digest("hex") + ".mp3");
  try { return audio(await readFile(file)); } catch {}

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}`, {
    method: "POST",
    headers: { "content-type": "application/json", "xi-api-key": key },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
  });
  if (!res.ok) {
    console.error("ElevenLabs", res.status, await res.text());
    return new Response(null, { status: 502 });
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, buf);
  return audio(buf);
}
