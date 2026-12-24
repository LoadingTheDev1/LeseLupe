// How many of the words in Emilia Galotti does the offline dictionary explain?
import { readFile } from "node:fs/promises";
import { setLoader, lookup } from "../js/lemma.js";
setLoader(async (d, i) => JSON.parse(await readFile(new URL(`../data/dict/${d}/${i}.json`, import.meta.url))));
const b = JSON.parse(await readFile(new URL("../books/emilia-galotti.json", import.meta.url)));
const seen = new Set(), miss = [], kinds = {}; const sep = [];
for (const p of b.chapters.flatMap((c) => c.paras)) for (const m of p.matchAll(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu)) {
  if (seen.has(m[0])) continue; seen.add(m[0]);
  const s = p.slice(Math.max(0, m.index - 60), m.index + 100), at = m.index - Math.max(0, m.index - 60);
  const r = await lookup(m[0], "de", s, at);
  if (!r) miss.push(m[0]); else { kinds[r.kind] = (kinds[r.kind] || 0) + 1; if (r.kind === "separable" && sep.length < 45) sep.push(m[0] + ">" + r.lemma); }
}
console.log(seen.size, "words", kinds, "missing", miss.length, (100 - miss.length / seen.size * 100).toFixed(1) + "%"); console.log(miss.slice(0, 70).join(" ")); console.log(sep.join(" "));
