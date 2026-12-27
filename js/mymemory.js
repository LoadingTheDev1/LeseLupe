// MyMemory (https://mymemory.translated.net), a free translation service that steps in when the AI can't answer.
// Used by the app and by the server (server/books/worker.js). Anyone can add translations there, and some are wrong or
// obscene (the first answer for "Halt den Mund!" was). So only its machine translation is used, never what people wrote.
const MAX = 450; // it takes 500 characters at a time

/** Long texts in pieces, cut after a sentence, a comma or a word. */
export function pieces(text, max = MAX) {
  const out = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = Math.max(...[". ", "! ", "? "].map((s) => rest.lastIndexOf(s, max - 1)));
    if (cut < max * 0.4) cut = rest.lastIndexOf(", ", max - 1);
    if (cut < max * 0.4) cut = rest.lastIndexOf(" ", max - 1);
    if (cut <= 0) cut = max - 1;
    out.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  return rest ? [...out, rest] : out;
}
const SIGNS = { quot: '"', apos: "'", lt: "<", gt: ">", amp: "&" };
const plain = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(quot|apos|lt|gt|amp);/g, (_, n) => SIGNS[n]).replace(/\s+/g, " ").trim();
const fail = (code) => Object.assign(new Error("MyMemory: " + code), { code });

/** The translation, or null when only people's translations exist. Throws an error with code "limit", "email" or "server". */
export async function askMyMemory(text, from, to, email = "") {
  const done = [];
  for (const piece of pieces(text)) {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.search = new URLSearchParams({ q: piece, langpair: from + "|" + to, ...(email ? { de: email } : {}) });
    let res, data;
    try { res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined }); data = res.status === 429 ? null : await res.json(); } catch { throw fail("server"); }
    const said = String(data?.responseDetails || "") + " " + String(data?.responseData?.translatedText || "");
    if (!data || data.quotaFinished || String(data.responseStatus) === "429" || /MYMEMORY WARNING|USED ALL AVAILABLE FREE/i.test(said)) throw fail("limit");
    if (String(data.responseStatus) !== "200") throw fail(/INVALID EMAIL/i.test(said) ? "email" : "server");
    const machine = (data.matches || []).find((m) => m["created-by"] === "MT!")?.translation;
    if (!machine || !/\p{L}/u.test(machine)) return null;
    done.push(plain(machine));
  }
  return done.join(" ") || null;
}
