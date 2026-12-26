// Works out what a student meant: slang, typos and forgotten capitals. Real spellings are left alone.
import { lookup, englishTurkish } from "./lemma.js";
import { suggest, slangOf, isCommon, rankOf, hasSpelling, detect, SPELL_LANGS } from "./spell.js";
import { WORD_RE, guessLanguage } from "./text.js";

const cap = (w) => w[0].toUpperCase() + w.slice(1), isUp = (w) => w[0] !== w[0].toLowerCase();
const memo = new Map();
// 2: certainly a word, 1: only a guess fits (a made-up compound, a chain of endings), 0: unknown
async function known(word, lang) {
  if (await isCommon(word, lang)) return 2;
  if (lang === "en") { const t = await englishTurkish(word); return !t.list.length ? 0 : t.base === word.toLowerCase() ? 2 : 1; }
  const f = await lookup(word, lang);
  return !f ? 0 : f.kind === "compound" || f.kind === "suffix" ? 1 : 2;
}
/**
 * null when the word is fine, else { word, kind: "slang" | "typo" | "caps", sure, options, slang }.
 * `start` says the word opens a sentence, where a capital means nothing.
 */
export function fixWord(word, lang, start = false) {
  const id = `${lang}|${start}|${word}`;
  if (!memo.has(id)) { const p = find(word, lang, start); p.catch(() => memo.delete(id)); if (memo.size > 5000) memo.clear(); memo.set(id, p); }
  return memo.get(id);
}
// Short but correct forms that the word lists miss.
const KEEP = new Set("andern anderm andrer andres andre unsre unsrer unsrem unsren eure".split(" "));
// "arme" belongs to "arm"; it is not "Arme" without its capital.
const isAdjective = async (word) => (await lookup(cap(word), "de", "x " + cap(word), 2))?.lemma !== cap(word) && /^adj|^adv/.test((await lookup(word, "de", "x " + word, 2))?.entries[0].pos || "");
async function find(word, lang, start) {
  if (!SPELL_LANGS.includes(lang)) return null;
  const slang = slangOf(word, lang);
  if (slang) return { word: slang.full, kind: "slang", sure: true, options: [], slang };
  const up = isUp(word);
  if (lang === "de" && !up && !(await hasSpelling(word, lang)) && await hasSpelling(cap(word), lang) && !(await isAdjective(word))) return { word: cap(word), kind: "caps", sure: true, options: [cap(word)] };
  if (word.length < 2 || KEEP.has(word) || await isCommon(word, lang)) return null;
  // Names: "Deniz" in a German text is a person, not a slip.
  if (up && !start && lang !== "tr" && await isCommon(word, "tr")) return null;
  const k = await known(word, lang), limit = k === 2 ? .65 : k === 1 ? .7 : up ? (start ? 1.25 : .65) : 9;
  const found = (await suggest(word, lang)).filter((s) => s.cost <= limit);
  if (!found.length || (k && await rankOf(found[0].word, lang) > 9000)) return null;
  // A rare but real word: change it only for a very common one ("gee" to "gehe"), otherwise just ask.
  const rare = k === 2 && (found[0].cost <= .1 || await rankOf(found[0].word, lang) < 1500);
  const keep = (w) => (up && start ? cap(w) : w);
  return { word: keep(found[0].word), kind: "typo", sure: (k < 2 || rare) && found[0].sure, options: found.map((s) => keep(s.word)) };
}
/** Every slip in a text, and the text with the certain ones put right. */
export async function correct(text, lang, onProgress = () => {}) {
  const fixes = [], words = [...text.matchAll(new RegExp(WORD_RE))]; // a copy: the shared one remembers its last position
  for (const [n, m] of words.entries()) {
    const start = m.index === 0 || /[.!?…:\n]["„“»«(\s–—-]*$/.test(text.slice(Math.max(0, m.index - 6), m.index));
    const f = await fixWord(m[0], lang, start);
    if (f) fixes.push({ ...f, from: m[0], at: m.index, to: f.word.replace(/\?$/, "") });
    if (n % 50 === 0) onProgress(n / words.length);
  }
  let out = "", at = 0;
  for (const f of fixes) if (f.sure) { out += text.slice(at, f.at) + f.to; at = f.at + f.from.length; }
  return { text: out + text.slice(at), fixes };
}
/** Where a position in the original text ends up in the corrected one. */
export const shift = (fixes, pos) => fixes.reduce((n, f) => (f.sure && f.at < pos ? n + f.to.length - f.from.length : n), pos);
export async function detectLanguage(text) {
  return (text.length < 1500 && await detect(text).catch(() => null)) || guessLanguage(text);
}
