// A saved word keeps the language it was saved in. Games and flashcards need all meanings in one language, so this looks up the missing ones on the device.
import { lookup, toTurkish, englishTurkish } from "./lemma.js";
import { small } from "./small.js";

const first3 = (list) => (list || []).slice(0, 3).join(", ");
/** An English definition that was saved because there was no Turkish one. */
export const onlyEnglish = (w) => w.target === "tr" && w.lang !== "en" && !!w.def && !!w.tr && (w.def === w.tr || w.def.startsWith(w.tr + "; "));
/** The word with its meaning in `target`, or null if there is none. `classList(id)` gives the word list of a school book. */
export async function meaningIn(w, target, classList = async () => null) {
  const at = w.sentence ? w.sentence.indexOf(w.word) : -1, begins = at <= 0 || /[.!?:„“"»«–—\n]\s*$/.test((w.sentence || "").slice(0, at));
  const little = w.lang === "de" && !/\s/.test(w.word || " ") && small(w.word, w.sentence || "", at, begins);
  if (little) return { ...w, lemma: little.lemma === w.word ? "" : little.lemma, pos: little.entries[0].pos, tr: target === "tr" ? first3(little.tr) : little.entries[0].defs[0], target };
  if (w.target === target && !onlyEnglish(w)) return w;
  if (String(w.bookId).startsWith("class-")) {
    const x = (await classList(w.bookId.slice(6)))?.words.find((x) => x.w === w.word);
    return x ? { ...w, tr: target === "tr" ? x.tr : x.en, target } : null;
  }
  if (w.lang === target || /\s/.test((w.word || "").trim())) return null;
  let tr = "";
  if (w.lang === "en") tr = target === "tr" ? first3((await englishTurkish(w.word)).list) : "";
  else if (w.lang === "de" || w.lang === "tr") {
    // The base form that was saved, as if in the middle of a sentence, so that "Haus" stays a noun.
    const base = (w.lemma || w.word).replace(/^(der|die|das) (?=\S)/, ""), f = await lookup(base, w.lang, "x " + base, 2);
    if (target === "tr") tr = first3(f?.tr || await toTurkish(f?.lemma || base, w.lang));
    else if (f) tr = f.kind === "compound" ? f.parts.map((p) => p.entries[0].defs[0]).join(" + ") : f.entries[0].defs[0];
  }
  return tr ? { ...w, tr, target } : null;
}
export async function meaningsIn(words, target, classList) {
  return Promise.all(words.map((w) => meaningIn(w, target, classList).catch(() => (w.target === target && !onlyEnglish(w) ? w : null))));
}
