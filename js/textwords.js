// The words worth learning in a short text, each with its base form, meaning and sentence.
import { WORD_RE, sentenceSpans, isStopword } from "./text.js";
import { fixWord } from "./fix.js";
import { lookup, toTurkish, englishTurkish } from "./lemma.js";

const ARTICLE = { m: "der", f: "die", n: "das" };
// Little words nobody needs a flashcard for.
const SMALL = /^(pronoun|preposition|article|determiner|conjunction|particle|postposition)$/;
const MORE = {
  de: new Set("aus einen einem einer eines kein keine keinen keinem keiner mehr sehr dann hier dort dass daß bei nach vor über unter durch ohne gegen bis seit".split(" ")),
  en: new Set("she him her his its our your their them who will would could should can did does been being than then there here when which while into out over about after before very just also only some any other these those has more".split(" ")),
  tr: new Set("ben biz siz onlar bunu onu buna ona bana sana beni seni ise ya hem ki diye".split(" ")),
};
export async function textWords(blocks, lang, target, onProgress = () => {}) {
  const seen = new Set(), todo = [];
  for (const b of blocks) {
    for (const span of sentenceSpans(b.s)) {
      const sentence = b.s.slice(span.start, span.end);
      for (const m of sentence.matchAll(new RegExp(WORD_RE))) {
        const key = m[0].toLowerCase();
        if (m[0].length < 2 || seen.has(key) || isStopword(key, lang) || MORE[lang].has(key)) continue;
        seen.add(key); todo.push({ word: m[0], sentence, at: m.index });
      }
    }
  }
  const out = [], lemmas = new Set();
  for (let i = 0; i < todo.length; i += 24) {
    const found = await Promise.all(todo.slice(i, i + 24).map((t) => one(t, lang, target)));
    for (const f of found) if (f && !lemmas.has(f.lemma)) { lemmas.add(f.lemma); out.push(f); }
    onProgress(Math.min(1, (i + 24) / todo.length));
  }
  return out;
}
async function one({ word: typed, sentence, at }, lang, target) {
  const fix = await fixWord(typed, lang, !sentence.slice(0, at).trim());
  const line = sentence.trim().replace(/^[–—-]\s*/, ""), fixed = fix?.sure && fix.kind !== "caps" ? typed : "";
  if (fix?.kind === "slang") return { typed, fixed, word: fix.word, lemma: fix.word, pos: "slang", tr: target === "tr" ? fix.slang.tr : fix.slang.en, def: fix.slang.en, unsure: false, sentence: line };
  const word = fix?.sure ? fix.word : typed, key = word.toLowerCase();
  if (word !== typed) { sentence = sentence.slice(0, at) + word + sentence.slice(at + typed.length); if (isStopword(key, lang) || MORE[lang].has(key)) return null; }
  let lemma = word, pos = "", def = "", unsure = false, article = "", known = null;
  if (lang !== "en") {
    const f = await lookup(word, lang, sentence, at);
    if (!f) return null;
    const first = f.entries[0];
    if (f.entries.every((e) => e.pos === "name")) return null;
    if (f.kind !== "separable" && f.kind !== "compound" && SMALL.test(first.pos)) return null;
    lemma = f.lemma; known = f.tr; unsure = f.uncertain; pos = f.kind === "compound" ? "noun" : first.pos;
    def = f.kind === "compound" ? f.parts.map((p) => `${p.lemma}: ${p.entries[0].defs[0]}`).join("; ") : first.defs[0] || "";
    if (lang === "de" && first.pos === "noun") article = ARTICLE[first.gender] || "";
  }
  let tr = "";
  if (lang === "en") { const t = await englishTurkish(word); lemma = t.base; tr = t.list.slice(0, 3).join(", "); if (t.list[0] === "özel isim") return null; }
  else if (target === "tr" && lang === "de") tr = (known || await toTurkish(lemma, "de")).slice(0, 3).join(", ");
  if (!tr && !def) return null;
  return { typed, fixed, word, lemma: (article ? article + " " : "") + lemma, pos, tr: tr || def, inEnglish: !tr && target === "tr", def, unsure, sentence: line };
}
