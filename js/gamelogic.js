// The rules of the word games, without any screen code (tested by tools/test-games.mjs).
import { T } from "./i18n.js";
import { distance } from "./spell.js";
import { lower } from "./dictkey.js";

const ART = { m: "der", f: "die", n: "das" };
/** The first meaning, short enough for a tile. */
export function brief(s) {
  const first = String(s || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/[;,]/).map((x) => x.replace(/\s+/g, " ").trim()).find(Boolean) || String(s || "").trim();
  return first.length > 46 ? first.slice(0, 45).replace(/\s+\S*$/, "") + "…" : first;
}
/** A saved entry that is a sentence, not a word or a short phrase ("auf jeden Fall"). */
export const isSentence = (w) => {
  if (w.pos === "sentence") return true;
  const t = (w.word || "").trim(), n = t.split(/\s+/).length;
  return n > 1 && (n > 5 || /[.!?…]["”“»«’')]*$/.test(t));
};
export const fromSaved = (w) => ({ front: w.lemma || w.word, back: brief(w.tr), full: w.tr, lang: w.lang, target: w.target, pos: (w.pos || "").split(",")[0], word: w });
export function fromClass(x, lang, target) {
  const [pos, g] = x.pos.split(",").map((s) => s.trim()), tr = target === "tr" ? x.tr : x.en;
  return { front: (lang === "de" && ART[g] ? ART[g] + " " : "") + x.w, back: brief(tr), full: tr, lang, target, pos };
}
/** Leaves out whole sentences, words without a translation, and pairs that would look the same in a game. */
export function usable(cards) {
  const f = new Set(), b = new Set();
  return cards.filter((c) => {
    const x = lower(c.front, c.lang), y = lower(c.back, c.target);
    if (!x || !y || x === y || c.front.length > 40 || f.has(x) || b.has(y)) return false;
    f.add(x); b.add(y); return true;
  });
}
export function shuffle(a, rnd = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const senses = (c) => new Set(String(c.full || c.back || "").split(/[;,+]/).map((s) => lower(s.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim(), c.target)).filter(Boolean));
/** Do two words share a meaning? Then both answers would be right ("sagen" and "sprechen": söylemek). */
export const alike = (a, b) => { const x = senses(a); return [...senses(b)].some((s) => x.has(s)); };
/** Up to n cards that can be told apart by their meaning. */
export function distinct(cards, n) {
  const out = [];
  for (const c of cards) if (out.length < n && !out.some((o) => alike(o, c))) out.push(c);
  return out;
}
/** Four answers for a card. The wrong ones come from the same language and, if possible, the same kind of word. */
export function choices(card, cards, side, rnd = Math.random) {
  const other = shuffle(cards.filter((c) => c !== card && c.lang === card.lang && c.target === card.target && c[side] !== card[side]), rnd);
  const order = [...other.filter((c) => c.pos === card.pos), ...other.filter((c) => c.pos !== card.pos)];
  const clear = distinct([card, ...order], 4);
  return shuffle([...clear, ...order.filter((c) => !clear.includes(c)).slice(0, 4 - clear.length)], rnd);
}
const bare = (s, lang) => lower(s, lang).replace(/[.,!?;:"“”„()]/g, "").replace(/\s+/g, " ").trim();
const noArticle = (s) => s.replace(/^(der|die|das|to|the|a|an) (?=\S)/, "");
const spelled = (s) => s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
/** "right", "article" (word right, article wrong or missing), "almost" (a small slip) or "wrong". */
export function judge(typed, card) {
  const a = bare(typed, card.lang), b = bare(card.front, card.lang);
  if (!a) return "wrong";
  const eq = (x, y) => x === y || (card.lang === "de" && spelled(x) === spelled(y));
  if (eq(a, b)) return "right";
  const x = noArticle(a), y = noArticle(b);
  if (eq(x, y)) return card.lang === "de" && b !== y ? "article" : "right";
  return y.length > 3 && distance(x, y, 2) <= (y.length > 7 ? 1.3 : .9) ? "almost" : "wrong";
}
export const clock = (ms) => { const t = Math.floor(ms / 100); return t < 600 ? `${Math.floor(t / 10)}.${t % 10}${T(" s")}` : `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, "0")}${T(" min")}`; };
