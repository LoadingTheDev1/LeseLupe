// Kept apart from worker.js, because Cloudflare only allows the server itself to be exported there.
export const MAX = 400; // characters in one sentence

/** Models answer in slightly different shapes, sometimes with text or a code fence around the JSON. */
export function parseAnswer(out) {
  let t = out?.choices?.[0]?.message?.content ?? out?.response ?? out;
  if (typeof t === "string") { const a = t.lastIndexOf("{"), b = t.lastIndexOf("}"); try { t = JSON.parse(t.slice(a, b + 1)); } catch { return null; } }
  const s = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX * 3) : "");
  const r = { corrected: s(t?.corrected), translation: s(t?.translation), note: s(t?.note) };
  return r.corrected ? r : null;
}
