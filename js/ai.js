// Ask AI: sends one sentence to our own small server (server/worker.js), only when a student taps the button.
import * as db from "./db.js";
export const AI_URL = "https://leselupe-ai.tekinemretuna.workers.dev/"; // while it's empty the button stays hidden
export const AI_MAX = 400;
export const AI_DAILY = 20; // answers per device and day, so the free amount lasts for everyone
const today = () => new Date().toISOString().slice(0, 10); // UTC, when Cloudflare's free amount starts again
export async function aiLeft() {
  const u = await db.kvGet("aiUsed").catch(() => null);
  return Math.max(0, AI_DAILY - (u?.day === today() ? u.n : 0));
}
export const aiReady = (from, to) => !!AI_URL && [from, to].every((l) => ["de", "en", "tr"].includes(l));

const SAY = {
  busy: "That was a lot of questions at once. Wait a minute and try again.",
  "used-up": "The free AI amount for today is used up. It works again tomorrow.",
  long: "This sentence is too long for the AI.",
};
export async function askAI(text, from, to, url = AI_URL) {
  text = text.trim();
  if (text.length > AI_MAX) throw new Error(SAY.long);
  const k = `ai1|${from}|${to}|${text}`, hit = await db.get("cache", k).catch(() => null);
  if (hit) return hit.v;
  const left = await aiLeft();
  if (!left) throw new Error(`You've used your ${AI_DAILY} AI questions for today. The dictionary and translator still work.`);
  if (!navigator.onLine) throw new Error("The AI needs internet.");
  // A random number, only used to limit how often one device can ask.
  let device = await db.kvGet("aiDevice").catch(() => null);
  if (!device) { device = db.uid(); await db.kvSet("aiDevice", device).catch(() => {}); }
  let res, data;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, from, to, device }), referrerPolicy: "no-referrer", signal: AbortSignal.timeout(30000) });
    data = await res.json();
  } catch (e) { throw new Error("The AI couldn't be reached. Try again in a moment."); }
  if (!res.ok || typeof data?.corrected !== "string") throw new Error(SAY[data?.error] || "The AI couldn't answer this time. Try again.");
  const v = { corrected: data.corrected, translation: String(data.translation || ""), note: String(data.note || "") };
  await db.kvSet("aiUsed", { day: today(), n: AI_DAILY - left + 1 }).catch(() => {});
  db.put("cache", { k, v, t: Date.now() }).catch(() => {});
  return v;
}
