// Plays: who speaks, what is a stage direction, and which scenes belong together.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isPlay, joinScenes, pieces, speakers } from "../js/play.js";
for (const [id, some, acts] of [["emilia-galotti", ["Der Prinz", "Emilia", "Marinelli", "Der Kammerdiener", "Camillo Rota"], 6], ["zerbrochne-krug", ["Adam", "Licht", "Frau Marthe"], 0]]) {
  const b = JSON.parse(await readFile(new URL(`../books/${id}.json`, import.meta.url))), blocks = [], toc = [];
  for (const c of b.chapters) { toc.push({ title: c.title, start: blocks.length, end: 0 }); blocks.push({ h: 2, s: c.title }, ...c.paras.map((s) => ({ s }))); toc.at(-1).end = blocks.length; }
  const names = speakers(blocks), size = (a, z) => blocks.slice(a, z).reduce((n, x) => n + x.s.length, 0), parts = joinScenes(toc, size);
  assert.ok(isPlay(toc)); for (const n of some) assert.ok(names.has(n), n);
  for (const x of blocks) assert.equal(pieces(x.s, names).map((p) => p[0]).join(""), x.s); // nothing is lost
  assert.equal(parts[0].start, 0); assert.equal(parts.at(-1).end, blocks.length); parts.forEach((p, i) => i && assert.equal(p.start, parts[i - 1].end));
  if (acts) assert.equal(parts.length, acts);
  console.log(id, "speakers:", [...names].join(", "), "| parts:", parts.map((p) => p.title + " " + size(p.start, p.end)).join("; "));
}
assert.deepEqual(pieces("Der Prinz (steht auf). Nein. (Ab.)", new Set(["Der Prinz"])), [["Der Prinz", "who"], [" ", ""], ["(steht auf)", "stage"], [". Nein. ", ""], ["(Ab.)", "stage"]]);
const novel = [1, 2, 3, 4, 5].map((n) => ({ title: "Kapitel " + n, start: n, end: n + 1 })); assert.equal(joinScenes(novel, () => 1), novel);
console.log("play: all passed");
