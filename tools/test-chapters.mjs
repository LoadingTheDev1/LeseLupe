// node tools/test-chapters.mjs: how a book is divided into chapters
import assert from "node:assert/strict";
import { buildSections } from "../js/importers.js";
const T = (s) => ({ h: 1, s }), P = (n = 300) => ({ h: 0, s: "x".repeat(n) }), many = (k, n) => Array.from({ length: k }, () => P(n));
const names = (b) => buildSections(b).map((s) => s.title);
const whole = (b) => { let at = 0; for (const s of buildSections(b)) { assert.equal(s.start, at); assert.ok(s.end > s.start); at = s.end; } assert.equal(at, b.length); };
assert.deepEqual(names([T("Erstes Kapitel"), ...many(20), T("Zweites Kapitel"), ...many(20)]), ["Erstes Kapitel", "Zweites Kapitel"]);
assert.deepEqual(names([T("Teil 1"), T("I"), ...many(5), T("II"), ...many(5)]), ["Teil 1 – I", "II"]);
// A short chapter is not swallowed by the next one, and a chapter with many short lines stays whole.
assert.deepEqual(names([T("A"), P(900), T("B"), ...many(4)]), ["A", "B"]);
assert.deepEqual(names([T("A"), ...many(143, 40), T("B"), ...many(4)]), ["A", "B"]);
// A very long chapter is cut into even parts, never into one with a line or two.
const long = [T("Lang"), ...many(310), T("Ende"), ...many(4)], parts = buildSections(long).filter((s) => s.title.startsWith("Lang")), sizes = parts.map((s) => s.end - s.start);
assert.deepEqual(parts.map((s) => s.title), ["Lang", "Lang (2)", "Lang (3)"]); assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 3, sizes.join());
for (const b of [long, [P()], [T("x")], [P(5), T("A"), P(5)], many(700, 3)]) whole(b);
assert.deepEqual(buildSections([]), []);
console.log("chapters: all passed");
