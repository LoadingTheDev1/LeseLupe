// Sentence translation, tried in order:
//  0. Finished translations that come with a school book, then the AI on the Leselupe server (unless turned off in Settings)
//  1. Chrome's built-in on-device translator, when the browser already has it
//  2. Mozilla's models running in the page (engine.js), once the reader has downloaded them
//  3. MyMemory (online, daily limit), only if the reader allowed it in Settings
// Words come from the offline dictionary (dictionary.js); the Wiktionary lookup here covers other languages.
// Every result is cached on the device, so tapping the same thing again costs nothing.
import { T } from "./i18n.js";
import * as db from "./db.js";
import * as engine from "./engine.js";
import { translateOnline, wordOnline, BOOKS_URL } from "./online.js";
import { sentenceKey } from "./text.js";
import { EN_IRREGULAR } from "./lemma.js";

// Read when shown, so the names follow the language of the site.
const LANGS = {
  de: "German", en: "English", tr: "Turkish", fr: "French", es: "Spanish", it: "Italian",
  nl: "Dutch", pt: "Portuguese", pl: "Polish", sv: "Swedish",
};
export const LANG_NAMES = {};
for (const [k, name] of Object.entries(LANGS)) Object.defineProperty(LANG_NAMES, k, { enumerable: true, get: () => T(name) });

async function cached(key, compute) {
  try {
    const hit = await db.get("cache", key);
    if (hit) return hit.v;
  } catch (e) { /* cache is optional */ }
  const v = await compute();
  if (v != null) db.put("cache", { k: key, v, t: Date.now() }).catch(() => {});
  return v;
}

// ---------- on-device (Chrome) ----------
// Some browsers expose the API but never answer, or need to download a language model first.
// We never let that block a lookup: slow or missing on-device translation falls back to online.
function withTimeout(promise, ms, fallback) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]);
}
const statusMemo = new Map();
const translators = new Map(); // key -> Translator instance
const pending = new Map(); // key -> Promise<Translator> while a model downloads

export async function onDeviceStatus(src, tgt) {
  if (!("Translator" in self)) return "missing";
  const key = src + ">" + tgt;
  if (translators.has(key)) return "available";
  if (statusMemo.has(key)) return statusMemo.get(key);
  let st;
  try {
    st = await withTimeout(self.Translator.availability({ sourceLanguage: src, targetLanguage: tgt }), 1500, "unresponsive");
  } catch (e) {
    st = "unavailable";
  }
  statusMemo.set(key, st);
  return st;
}
function startCreate(src, tgt) {
  const key = src + ">" + tgt;
  if (translators.has(key)) return Promise.resolve(translators.get(key));
  if (!pending.has(key)) {
    const p = self.Translator.create({ sourceLanguage: src, targetLanguage: tgt })
      .then((tr) => { translators.set(key, tr); statusMemo.set(key, "available"); return tr; })
      .finally(() => pending.delete(key));
    p.catch(() => {});
    pending.set(key, p);
  }
  return pending.get(key);
}
// Returns translated text, or null when on-device translation isn't ready right now.
async function onDeviceTranslate(text, src, tgt, waitForDownload) {
  const st = await onDeviceStatus(src, tgt);
  if (st === "missing" || st === "unavailable" || st === "unresponsive") return null;
  let tr = translators.get(src + ">" + tgt);
  if (!tr) {
    const creating = startCreate(src, tgt);
    // "available" models load fast; "downloadable" ones download in the background while online translation is used
    tr = await withTimeout(creating, st === "available" || waitForDownload ? (waitForDownload ? 120000 : 4000) : 50, null);
    if (!tr) return null;
  }
  return withTimeout(tr.translate(text), 10000, null);
}

// ---------- MyMemory ----------
function decodeEntities(s) {
  const el = document.createElement("textarea");
  el.innerHTML = s;
  return el.value;
}
function today() {
  return new Date().toISOString().slice(0, 10);
}
export async function onlineCharsToday() {
  return (await db.kvGet("mm-" + today(), 0)) || 0;
}
async function addChars(n) {
  const k = "mm-" + today();
  await db.kvSet(k, ((await db.kvGet(k, 0)) || 0) + n);
}
function chunks(text, max = 450) {
  if (text.length <= max) return [text];
  const out = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(". ", max);
    if (cut < max * 0.4) cut = rest.lastIndexOf(", ", max);
    if (cut < max * 0.4) cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1);
  }
  if (rest.trim()) out.push(rest.trim());
  return out;
}
export class QuotaError extends Error {}
async function myMemoryTranslate(text, src, tgt, email) {
  const parts = [];
  for (const piece of chunks(text)) {
    let url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(piece)}&langpair=${src}|${tgt}`;
    if (email) url += `&de=${encodeURIComponent(email)}`;
    const res = await fetch(url);
    if (res.status === 429) throw new QuotaError(T("Today's free online translations are used up."));
    if (!res.ok) throw new Error(T("The online translator didn't answer."));
    const j = await res.json();
    const out = j?.responseData?.translatedText || "";
    if (/MYMEMORY WARNING|USED ALL AVAILABLE FREE/i.test(out) || String(j.responseStatus) === "429") {
      throw new QuotaError(T("Today's free online translations are used up."));
    }
    if (String(j.responseStatus) !== "200") throw new Error(j.responseDetails || T("The online translator returned an error."));
    parts.push(decodeEntities(out));
    addChars(piece.length).catch(() => {});
  }
  return parts.join(" ");
}

// ---------- public: translate ----------
/** Thrown when a one-time download would make on-device translation work. */
export class NeedsDownload extends Error { constructor(mb) { super("Download needed"); this.mb = mb; } }

/** True while the server says that today's AI allowance (everyone's or this device's) is used up. */
let limited = false;
export const aiLimited = () => limited;
const noteLimit = (e) => { limited = e?.code === "limit"; };

export const cloudFits = (src, tgt) => !!BOOKS_URL && ["de-tr", "en-tr", "de-en"].includes(src + "-" + tgt);

const bookFiles = new Map(); // address -> Promise of {sentence: translation}
/** A finished translation that is already on this device, or null. `file` holds the translations that come with a book. */
export async function readyTranslation(text, src, tgt, file) {
  text = text.trim();
  if (file) {
    if (!bookFiles.has(file)) { const p = fetch(file).then((r) => { if (!r.ok) throw new Error(); return r.json(); }); bookFiles.set(file, p); p.catch(() => bookFiles.delete(file)); }
    const hit = (await bookFiles.get(file).catch(() => null))?.[sentenceKey(text)];
    if (hit) return { text: hit, engine: "book" };
  }
  if (!cloudFits(src, tgt)) return null;
  return (await db.get("cache", `ai1|${src}|${tgt}|${sentenceKey(text)}`).catch(() => null))?.v || null;
}

/** What a word means, from the AI, for words the dictionary has nothing for: {base, meaning}, with an empty meaning for a name. Null when the AI isn't available. */
export async function explainWord(word, src, tgt, settings, still = () => true) {
  if (!cloudFits(src, tgt)) return null;
  const key = `aw2|${src}|${tgt}|${word}`, hit = await db.get("cache", key).catch(() => null);
  if (hit) return hit.v;
  if (!settings.cloud || !navigator.onLine) return null;
  await new Promise((ok) => setTimeout(ok, 250)); // a window closed again at once was a slip of the finger
  if (!still()) return null;
  try {
    const { base, meaning } = await wordOnline(word, src, tgt), v = { base, meaning: meaning || "" };
    limited = false;
    db.put("cache", { k: key, v, t: Date.now() }).catch(() => {});
    return v;
  } catch (e) { noteLimit(e); return null; }
}

export async function translate(text, src, tgt, settings, { online = settings.online, download = false, file = null, local = false } = {}) {
  text = text.trim();
  if (!text || src === tgt) return { text, engine: "none" };
  const ready = await readyTranslation(text, src, tgt, file);
  if (ready) return ready;
  if (cloudFits(src, tgt) && !local && !download && navigator.onLine && text.length <= 1200) {
    if (settings.cloud) try {
      const v = { text: await translateOnline(text, src, tgt), engine: "ai" };
      limited = false;
      db.put("cache", { k: `ai1|${src}|${tgt}|${sentenceKey(text)}`, v, t: Date.now() }).catch(() => {});
      return v;
    } catch (e) { noteLimit(e); /* no connection or the limit is reached: the translator on the device takes over */ }
  }
  const key = `t5|${src}|${tgt}|${text}`;
  const hit = await db.get("cache", key).catch(() => null);
  if (hit?.v?.text?.trim()) return hit.v;
  let result = null, lastErr = null;
  const mb = await engine.missingMB(src, tgt).catch(() => null);
  if (mb === 0 || (mb && download)) {
    try {
      const out = await engine.translate(text, src, tgt);
      result = { text: out.text, engine: "device", uncertain: out.uncertain };
    } catch (e) { console.error(e); lastErr = new Error(navigator.onLine ? T("The translator didn't start on this device ({0}).", String(e?.message || e).slice(0, 120)) : T("The translation files aren't on this device yet. Connect to the internet once to download them.")); }
  }
  if (!result && "Translator" in self) {
    const out = await onDeviceTranslate(text, src, tgt, false).catch(() => null);
    if (out?.trim()) result = { text: out, engine: "device" };
  }
  if (!result && online) {
    try { result = { text: await myMemoryTranslate(text, src, tgt, settings.email), engine: "online" }; } catch (e) { lastErr = e; }
  }
  if (!result) {
    if (mb && !lastErr) throw new NeedsDownload(mb);
    throw lastErr || new Error(T("There is no on-device translation for this language. You can allow online translation in Settings."));
  }
  db.put("cache", { k: key, v: result, t: Date.now() }).catch(() => {});
  return result;
}

// ---------- Wiktionary ----------
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}
function formOfTarget(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html"), form = doc.querySelector(".form-of-definition");
  // Only real forms ("plural of", "past of"). "Synonym of domesticated" under "kitchen" is another word, and links to the glossary only explain grammar.
  if (!form || !/\b(plural|singular|participle|gerund|past|preterite|tense|person|comparative|superlative|inflection|genitive|dative|accusative|definite|imperative|subjunctive|possessive)\b/i.test(form.textContent) || /^\W*(synonym|alternative|abbreviation|clipping|obsolete|archaic|misspelling|diminutive)/i.test(form.textContent)) return null;
  const link = form.querySelector(".form-of-definition-link a"), t = link && (link.getAttribute("title") || link.textContent);
  return t && !/:/.test(t) ? t.replace(/#.*$/, "").trim() : null;
}
async function wiktionaryRaw(word) {
  return cached(`w|${word}`, async () => {
    const res = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}?redirect=true`);
    if (res.status === 404) return {};
    if (!res.ok) throw new Error(T("Wiktionary didn't answer."));
    return res.json();
  });
}
function entriesFor(data, lang) {
  const list = (data && data[lang]) || [];
  return list.map((e) => {
    const defs = (e.definitions || []).filter((d) => d.definition && d.definition.trim());
    let formOf = null;
    const texts = [];
    for (const d of defs) {
      const f = formOfTarget(d.definition);
      if (f && !formOf) formOf = f;
      const t = htmlToText(d.definition);
      if (t && !/^ISO \d/.test(t)) texts.push(t); // "see" is also a language code
    }
    const plain = texts.filter((t) => !/^Synonym of \p{Lu}/u.test(t)); // "Synonym of Tits building"
    return { pos: e.partOfSpeech || "", defs: (plain.length ? plain : texts).slice(0, 4), formOf };
  }).filter((e) => e.defs.length);
}

// Look a word up in Wiktionary. Returns {lemma, entries:[{pos, defs, formOf}], lemmaEntries} or null.
export async function lookupWord(word, lang) {
  const variants = [...new Set([word, word.toLowerCase(), word[0].toUpperCase() + word.slice(1).toLowerCase()])];
  let found = null, used = word;
  for (const v of variants) {
    let data;
    try { data = await wiktionaryRaw(v); } catch (e) { if (!found) throw e; }
    const entries = entriesFor(data, lang);
    if (entries.length) { found = entries; used = v; break; }
  }
  if (!found) return null;
  // "building" is first of all a noun and only then a form of "build". But "saw" is nearly always "see", not the tool.
  const irregular = lang === "en" && Object.hasOwn(EN_IRREGULAR, used.toLowerCase()) ? EN_IRREGULAR[used.toLowerCase()] : null;
  const lemma = irregular || found[0].formOf;
  let lemmaEntries = [];
  if (lemma && lemma.toLowerCase() !== used.toLowerCase()) {
    try {
      lemmaEntries = entriesFor(await wiktionaryRaw(lemma), lang).filter((e) => !e.formOf);
    } catch (e) { /* the form entry is still useful */ }
  }
  return { word: used, lemma: lemma || used, entries: found, lemmaEntries };
}
