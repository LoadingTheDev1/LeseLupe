// Free, legal books from Project Gutenberg (public domain).
// The list to search in comes with the app (data/classics, made by tools/build-classics.py), so searching is instant.
// Gutenberg doesn't let other websites download its books, so our own server passes them on (server/books/worker.js).
import { T } from "./i18n.js";
import { BOOKS_URL } from "./online.js";
import { distance } from "./spell.js";

/** Books shown before anything is searched: read often at school, and old enough to be free in Turkey and Germany too. */
export const PICKS = {
  de: [22367, 5323, 2229, 5322, 69327, 6498, 47804, 77182, 9186, 74008, 35312, 6651, 17362, 45798, 6079, 31538, 21593, 45091, 17161, 24571],
  en: [1342, 84, 1661, 345, 42, 11, 1513, 1524, 174, 46, 1260, 35, 215, 120, 64317],
};
const plain = (s) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const short = (s) => s.replace(/([aou])e/g, "$1"); // "Kaltblütig", "kaltbluetig" and "kaltblutig" are the same

const lists = new Map();
export function loadList(lang) {
  if (!lists.has(lang)) {
    const job = fetch(`data/classics/${lang}.json`).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((rows) => prepare(rows, lang));
    job.catch(() => lists.delete(lang)); // so that it is tried again
    lists.set(lang, job);
  }
  return lists.get(lang);
}
export const prepare = (rows, lang) => rows.map(([id, title, author, known]) => ({ id, title, author, known, lang, t: short(plain(title)), all: short(plain(title + " " + author)) }));

/** All books with every word of the query in the title or author, the best ones first. Small typing mistakes are forgiven if nothing fits. */
export function search(list, query) {
  const q = short(plain(query)), words = q.split(" ").filter(Boolean);
  if (!words.length) return [];
  let hits = list.filter((b) => words.every((w) => b.all.includes(w)));
  if (!hits.length) {
    const ok = (w, x) => x.startsWith(w) || (w.length > 3 && Math.abs(x.length - w.length) < 3 && distance(w, x, 2) <= (w.length > 6 ? 2 : 1));
    hits = list.filter((b) => { const has = b.all.split(" "); return words.every((w) => has.some((x) => ok(w, x))); });
  }
  const starts = (b) => (b.t === q ? 0 : b.t.startsWith(q + " ") ? 1 : words.every((w) => (" " + b.all + " ").includes(" " + w + " ")) ? 2 : 3);
  const rank = (b) => starts(b) * 2 + (b.known ? 0 : 1) + (PICKS[b.lang]?.includes(b.id) ? -3 : 0);
  const seen = new Set();
  return hits.map((b) => [rank(b), b]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).map((x) => x[1])
    .filter((b) => { const k = b.t + "|" + plain(b.author); if (seen.has(k)) return false; seen.add(k); return true; }); // the same book is often there twice
}

const CREDITS = /^(?:produced by|e-?text prepared|this e-?(?:book|text) (?:was|is)|this book content|projekt-de\b|dieses buch wurde uns|obtained from|there is an illustrated edition|there are several editions|[^.]{0,40}distributed proofread|\W{4,}$|logo$|verlagssignet$)|project gutenberg/i;
const NOTES = /^(?:anmerkungen? zur transkription|transcriber.?s.? notes?)/i;
const OVER = /^\W*(?:ende dies(?:es|er) projekt|end of (?:the |this )?project|end of ["“„]|anmerkungen? zur transkription|transcriber.?s.? notes?)/i;
const CHAPTER = /^(?:\p{Lu}\p{L}+ (?:kapitel|akt|aufzug|auftritt|szene|scene|teil|buch|gesang)|(?:kapitel|chapter|act|akt|scene|szene|teil|part|book) (?:\d{1,3}|[ivxlc]+))\.?$/iu;
/** Takes out the volunteers' technical notes around the text, and marks chapter titles if the file didn't. */
export function tidy(blocks) {
  const all = blocks;
  const end = blocks.findIndex((b, i) => i > blocks.length * 0.7 && OVER.test(b.s));
  if (end > 0) blocks = blocks.slice(0, end);
  let notes = false;
  blocks = blocks.filter((b, i) => {
    if (i > 14) return true;
    if (NOTES.test(b.s)) { notes = true; return false; }
    if (CREDITS.test(b.s)) return false;
    if (b.h || b.s.length <= 80) notes = false; // the notes end at the first short line, usually the author or the title
    return !notes;
  });
  if (blocks.filter((b) => b.h).length < 3) blocks = blocks.map((b) => (!b.h && b.s.length < 50 && CHAPTER.test(b.s) ? { h: 1, s: b.s } : b));
  return blocks.length ? blocks : all;
}

/** Downloads and reads a book. */
export async function fetchClassic(item) {
  let res;
  try { res = await fetch(`${BOOKS_URL}/classic/${item.id}`, { signal: AbortSignal.timeout?.(40000) }); } catch (e) { /* offline or too slow */ }
  if (!res?.ok) throw new Error(T("The book couldn't be loaded. Check your connection and try again."));
  const { parseEpub, stripGutenbergBoilerplate } = await import("./importers.js");
  const book = await parseEpub(await res.arrayBuffer());
  return { ...book, blocks: tidy(stripGutenbergBoilerplate(book.blocks.filter((b) => b.s?.trim()))) };
}
