// Student texts travel inside the link itself: #/t/<code>. The part after # is never sent to the website's server.
// Code: "1" + base64url(deflate(JSON [title, by, lang, text])), or "0" + the same without deflate on old browsers.
import { guessLanguage } from "./text.js";

export const TEXT_LANGS = ["de", "en", "tr"];
export const MAX_TEXT = 40000; // characters in one text
export const MAX_LINK = 7000; // longer links get cut off by some chat apps, so those texts are sent as a file
const MAX_BYTES = 400000; // stops a tiny malicious code from unpacking into something huge

const toB64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function pump(bytes, stream, max) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => {}); throw new Error("too big"); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const oneLine = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Cleans anything typed, pasted or received. Throws with a message for the reader. */
export function cleanText({ title, by, lang, text }) {
  const body = String(text ?? "").replace(/\r\n?/g, "\n").replace(/[ \t ]+/g, " ").split("\n").map((x) => x.trim()).filter(Boolean).join("\n");
  if (!body) throw new Error("There is no text yet.");
  if (body.length > MAX_TEXT) throw new Error(`This text is too long (${body.length.toLocaleString("en")} of ${MAX_TEXT.toLocaleString("en")} characters). Import long files in the Library instead.`);
  return { title: oneLine(title, 120) || oneLine(body.split("\n")[0], 60), by: oneLine(by, 40), lang: TEXT_LANGS.includes(lang) ? lang : guess(body), text: body };
}
function guess(body) { const l = guessLanguage(body); return TEXT_LANGS.includes(l) ? l : "de"; }

export async function encodeText(t) {
  const bytes = new TextEncoder().encode(JSON.stringify([t.title, t.by, t.lang, t.text]));
  if (!("CompressionStream" in globalThis)) return "0" + toB64(bytes);
  return "1" + toB64(await pump(bytes, new CompressionStream("deflate-raw"), Infinity));
}
export async function decodeText(code) {
  let row;
  try {
    let bytes = fromB64(code.slice(1));
    if (code[0] === "1") bytes = await pump(bytes, new DecompressionStream("deflate-raw"), MAX_BYTES);
    else if (code[0] !== "0") throw new Error("unknown");
    row = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(row) || typeof row[3] !== "string") throw new Error("shape");
  } catch (e) { throw new Error("This link is incomplete or damaged. Ask for it again."); }
  return cleanText({ title: row[0], by: row[1], lang: row[2], text: row[3] });
}
/** Finds the code in a pasted link, or in a whole chat message around it. */
export function findCode(s) { return String(s).match(/#\/t\/([01][\w-]+)/)?.[1] || null; }

// ---------- long texts: a plain .txt file with three lines on top
export const toFile = (t) => `Title: ${t.title}\nAuthor: ${t.by}\nLanguage: ${t.lang}\n\n${t.text}\n`;
export function fromFile(raw) {
  const m = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").match(/^Title: (.*)\nAuthor: (.*)\nLanguage: (de|en|tr)\n\n([\s\S]*)$/);
  return m ? { title: m[1], by: m[2], lang: m[3], text: m[4].trim() } : null;
}
