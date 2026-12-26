// Typo correction that works offline: which common word did the writer mean?
import { SLANG } from "./everyday.js";
import { lower } from "./dictkey.js";
let load = async () => "";
const lists = new Map();
export function setSpellLoader(fn) { load = fn; lists.clear(); }
export const SPELL_LANGS = ["de", "en", "tr"];

async function list(lang) {
  if (!lists.has(lang)) {
    const p = load(lang).then((s) => {
      const words = s.split(" "), rank = new Map(), byLen = [];
      words.forEach((w, i) => {
        const k = lower(w, lang);
        if (!rank.has(k)) rank.set(k, i);
        const f = plain(k); (byLen[f.length] ??= []).push([w, k, f, i]);
      });
      return { rank, byLen, exact: new Set(words) };
    });
    p.catch(() => lists.delete(lang));
    lists.set(lang, p);
  }
  return lists.get(lang);
}
const plain = (s) => s.replace(/ß/g, "ss").replace(/'/g, "");
const FOLD = { ä: "a", ö: "o", ü: "u", ı: "i", ş: "s", ğ: "g", ç: "c", é: "e", è: "e", â: "a", î: "i", û: "u" };
const SOUND = new Set(["dt", "bp", "gk", "fv", "vw", "sz", "ck", "mn", "iy", "jy", "ei", "ae", "ou"].flatMap((x) => [x, x[1] + x[0]]));
const VOWEL = /[aeiouäöüıy]/;
function swap(a, b) {
  if (a === b) return 0;
  if ((FOLD[a] || a) === (FOLD[b] || b)) return .2;
  return SOUND.has(a + b) ? .65 : VOWEL.test(a) && VOWEL.test(b) ? .75 : 1;
}
/** How far typed `a` is from the word `b`. Small slips such as a missing dot or a doubled letter count less. */
export function distance(a, b, max = 3) {
  let p2 = [], p1 = [0];
  for (let j = 1; j <= b.length; j++) p1[j] = p1[j - 1] + (b[j - 1] === b[j - 2] ? .4 : .8);
  for (let i = 1; i <= a.length; i++) {
    const extra = a[i - 1] === a[i - 2] ? .4 : .9, row = [p1[0] + extra]; let least = row[0];
    for (let j = 1; j <= b.length; j++) {
      const missing = b[j - 1] === b[j - 2] ? .4 : b[j - 1] === "h" || b[j - 1] === "ğ" || (b[j - 1] === "e" && b[j - 2] === "i") ? .6 : .8;
      let v = Math.min(p1[j - 1] + swap(a[i - 1], b[j - 1]), p1[j] + extra, row[j - 1] + missing);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + .7);
      row[j] = v; if (v < least) least = v;
    }
    if (least > max) return 9;
    p2 = p1; p1 = row;
  }
  return p1[b.length];
}
export async function isCommon(word, lang) { return (await list(lang)).rank.has(lower(word, lang)); }
export async function hasSpelling(word, lang) { return (await list(lang)).exact.has(word); }
export async function rankOf(word, lang) { return (await list(lang)).rank.get(lower(word, lang)) ?? Infinity; }
export const slangOf = (word, lang) => SLANG[lang]?.get(lower(word, lang)) || null;

/** Up to three likely words, best first: [{ word, cost, sure }]. */
export async function suggest(word, lang) {
  if (!SPELL_LANGS.includes(lang)) return [];
  const { byLen } = await list(lang), key = lower(word, lang), typed = [plain(key)];
  if (lang === "de" && /[aou]e/.test(key)) typed.push(plain(key.replace(/ae/g, "ä").replace(/oe/g, "ö").replace(/ue/g, "ü")));
  if (lang === "de" && /^sh|[^c]h?sh/.test(key)) typed.push(plain(key.replace(/sh/g, "sch")));
  // "sooooo", "heyyy"
  if (/(.)\1\1/.test(key)) typed.push(plain(key.replace(/(.)\1{2,}/g, "$1")), plain(key.replace(/(.)\1{2,}/g, "$1$1")));
  const n = typed[0].length, max = n <= 2 ? .5 : n === 3 ? .95 : n === 4 ? 1.3 : n <= 6 ? 1.6 : 2.1, best = new Map();
  for (const t of typed) for (let len = Math.max(1, t.length - 2); len <= t.length + 2; len++) for (const [w, k, f, i] of byLen[len] || []) {
    let c = distance(t, f, max);
    // The right letters in the wrong order: "leik" for "like".
    if (c > .9 && t.length > 3 && t.length === f.length && t[0] === f[0] && [...t].sort().join() === [...f].sort().join()) c = .9;
    if (c > max) continue;
    if (swap(t[0], f[0]) > .2) c += t[0] === f[1] && t[1] === f[0] ? .2 : .5;
    if (k !== key && c === 0) c = .1; // only ß/ss or an apostrophe
    // In German a lower-case typo is more often a verb than a noun without its capital.
    const score = c + .09 * Math.log2(i + 8) + (lang === "de" && c && w[0] !== w[0].toLowerCase() && word[0] === word[0].toLowerCase() ? .3 : 0);
    if (!best.has(k) || best.get(k).score > score) best.set(k, { word: w, cost: c, score });
  }
  const out = [...best.values()].sort((a, b) => a.score - b.score).slice(0, 3);
  if (out[0]) out[0].sure = out[0].cost <= max && (!out[1] || out[1].score - out[0].score > .2);
  return out.filter((x) => x.score - out[0].score < .6).map((x) => ({ word: x.word, cost: x.cost, sure: !!x.sure }));
}
/** The language most of the words belong to; works for one line with typos too. Null when nothing is recognised. */
export async function detect(text) {
  const words = (text.match(/[\p{L}\p{M}'’]+/gu) || []).slice(0, 300), score = { de: .1, en: .1, tr: 0 };
  for (const l of SPELL_LANGS) for (const w of words) {
    const r = await rankOf(w, l);
    score[l] += r < Infinity ? 1.5 - Math.log2(r + 8) / 15 : slangOf(w, l) ? .8 : 0;
  }
  // Missing Turkish dots ("bugun okula gitim") hide words, so look a little harder there.
  if (words.length <= 40) for (const w of words) for (const l of SPELL_LANGS) if (await rankOf(w, l) === Infinity && w.length > 3) { const s = (await suggest(w, l))[0]; if (s) score[l] += Math.max(0, .7 - s.cost / 2); }
  const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return top[1] > .2 ? top[0] : null;
}
