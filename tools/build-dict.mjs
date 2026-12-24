// Builds the offline dictionary files in data/dict from open data.
//   node tools/build-dict.mjs de <kaikki German .jsonl.gz>      Wiktionary, CC BY-SA
//   node tools/build-dict.mjs tr <kaikki Turkish .jsonl.gz>     Wiktionary, CC BY-SA
//   node tools/build-dict.mjs de-tr <freedict deu-tur.tei>      FreeDict, GPL 2+
//   node tools/build-dict.mjs en-tr <freedict eng-tur.tei>      FreeDict, GPL 2+
import { createReadStream, readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { lower, shardOf, SHARDS } from "../js/dictkey.js";

const [name, file] = process.argv.slice(2);
const src = name.slice(0, 2), out = fileURLToPath(new URL(`../data/dict/${name}/`, import.meta.url));
const shards = Array.from({ length: SHARDS[name] }, () => ({}));
const slot = (key) => { const s = shards[shardOf(key, SHARDS[name])]; return Object.hasOwn(s, key) ? s[key] : (s[key] = []); };
let nEntries = 0, nForms = 0;

if (name.includes("-")) {
  const xml = readFileSync(file, "utf8");
  const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  for (const [, e] of xml.matchAll(/<entry[^>]*>([\s\S]*?)<\/entry>/g)) {
    const word = plain(e.match(/<orth>([\s\S]*?)<\/orth>/)?.[1] || "").replace(/^(der|die|das|to) /, "");
    const tr = [...new Set([...e.matchAll(/<quote>([\s\S]*?)<\/quote>/g)].map((m) => plain(m[1])).filter((t) => t && t.length < 60))];
    if (!word || !tr.length) continue;
    const list = slot(lower(word, src));
    for (const t of tr) if (list.length < 6 && !list.includes(t)) { list.push(t); nEntries++; }
  }
} else {
  const POS = { noun: "noun", verb: "verb", adj: "adjective", adv: "adverb", name: "name", pron: "pronoun", prep: "preposition", postp: "postposition", conj: "conjunction", intj: "interjection", num: "number", article: "article", det: "determiner", particle: "particle", contraction: "contraction", phrase: "phrase", prep_phrase: "phrase", proverb: "proverb", prefix: "prefix", suffix: "suffix" };
  const SKIP = new Set(["table-tags", "inflection-template", "class", "auxiliary", "romanization", "alternative", "error-unknown-tag", "error-unrecognized-form"]);
  const forms = new Map();
  const addForm = (form, lemma) => {
    if (!form || form === lemma || /[^\p{L}\p{M}'’-]/u.test(form)) return;
    const k = form + "\t" + lemma;
    if (!forms.has(k)) forms.set(k, 1);
  };
  const lemmas = new Set();
  for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!line) continue;
    const x = JSON.parse(line), pos = POS[x.pos];
    if (!pos || x.word.length > 60) continue;
    const gloss = [];
    let gender = "";
    for (const s of x.senses || []) {
      const of = s.form_of || s.alt_of;
      if (s.form_of) { for (const f of s.form_of) addForm(x.word, f.word.replace(/#.*$/, "")); continue; }
      if (of && /spelling|form of|superseded|archaic|obsolete/i.test(s.glosses?.[0] || "")) { for (const f of of) addForm(x.word, f.word); if (gloss.length) continue; }
      const g = (s.glosses || []).at(-1)?.replace(/\s+/g, " ").trim();
      if (!g || /^(a |an )?(\w+ )?surname\b/i.test(g)) continue;
      if (src === "de" && pos === "noun") for (const t of s.tags || []) if (!gender && { masculine: 1, feminine: 1, neuter: 1 }[t]) gender = t[0];
      if (gloss.length < 4 && !gloss.includes(g)) gloss.push(g.length > 160 ? g.slice(0, 157) + "…" : g);
    }
    if (src === "de" && pos === "noun") gender = x.head_templates?.[0]?.expansion?.match(/ (m|f|n)\b/)?.[1] || gender;
    if (!gloss.length) continue;
    slot(lower(x.word, src)).push([x.word, pos, gender, gloss]);
    lemmas.add(x.word); nEntries++;
    for (const f of x.forms || []) if (f.form && !(f.tags || []).some((t) => SKIP.has(t))) addForm(f.form, x.word);
  }
  for (const k of forms.keys()) {
    const [form, lemma] = k.split("\t");
    if (!lemmas.has(lemma)) continue;
    // Regular Turkish cases are handled by the suffix rules in lemma.js; long inflected forms only add weight.
    if (src === "tr" && (form.length > lemma.length + 4 || lower(form, src).startsWith(lower(lemma, src)))) continue;
    const list = slot(lower(form, src)); // a plain string means "form of this word"
    if (!list.includes(lemma)) { list.push(lemma); nForms++; }
  }
}
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
let bytes = 0;
shards.forEach((s, i) => { const j = JSON.stringify(s); bytes += Buffer.byteLength(j); writeFileSync(`${out}${i}.json`, j); });
console.log(name, nEntries, "entries", nForms, "forms", (bytes / 1e6).toFixed(1) + " MB in", shards.length, "files");
