// Searching the free classics.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PICKS, prepare, search, tidy } from "../js/gutenberg.js";
const L = {};
for (const l of ["de", "en"]) L[l] = prepare(JSON.parse(await readFile(new URL(`../data/classics/${l}.json`, import.meta.url))), l);
for (const l of ["de", "en"]) for (const id of PICKS[l]) assert.ok(L[l].some((b) => b.id === id), "pick " + id);
for (const [l, q, id] of [["de", "verwandlung", 22367], ["de", "Kafka Prozess", 69327], ["de", "faust", 2229], ["de", "effi briest", 5323], ["de", "Effi Brist", 5323], ["de", "raeuber", 47804], ["de", "räuber schiller", 47804], ["de", "rauber", 47804], ["de", "nathan", 9186], ["de", "schimelreiter", 74008], ["de", "goldene topf", 17362], ["de", "emilia galotti", 9108],
  ["en", "pride and prejudice", 1342], ["en", "frankenstein", 84], ["en", "dracula", 345], ["en", "great gatsby", 64317], ["en", "shakespear hamlet", 1524], ["en", "Romeo and Juliet", 1513], ["en", "sherlok holmes", null], ["en", "jane austen", 1342], ["en", "alices adventures in wonderland", 11]]) {
  const t = performance.now(), r = search(L[l], q), ms = performance.now() - t;
  assert.ok(r.length, q); if (id) assert.equal(r[0].id, id, `${q}: ${r.slice(0, 3).map((b) => b.id + " " + b.title).join(" | ")}`);
  assert.ok(ms < 1500, `${q} took ${ms} ms`);
}
assert.equal(search(L.de, "qqqqxyz").length, 0); assert.equal(search(L.de, " ").length, 0);
const p = (s, h = 0) => ({ h, s }), long = "Ein langer Absatz. ".repeat(9), body = Array.from({ length: 20 }, () => p(long));
assert.deepEqual(tidy([p("Produced by Someone"), p("Anmerkungen zur Transkription:"), p(long), p("FRANZ KAFKA"), p("Erstes Kapitel"), ...body, p("Zweites Kapitel."), ...body, p("Ende dieses Projekt Gutenberg Etextes"), p("x")]), [p("FRANZ KAFKA"), p("Erstes Kapitel", 1), ...body, p("Zweites Kapitel.", 1), ...body]);
assert.equal(tidy([p("Logo")]).length, 1); // never an empty book
console.log("classics: all passed", L.de.length, L.en.length);
