// node tools/test-pdf.mjs: how lines from a PDF become paragraphs
import assert from "node:assert/strict";
import { cleanGlyphs, joinRows, markBreaks } from "../js/importers.js";
assert.equal(cleanGlyphs("ﬁnden s¸u ¨uber da˘g \uF0B7 x"), "finden şu über dağ • x");
const L = (s, y, r, x = 50, o = {}) => ({ s, y, r, x, h: 11, page: 1, ...o });
assert.deepEqual(joinRows([L("Kral Lear", 700, 120), L("Çalıkuşu", 680, 110), L("Remzi", 700, 400, 350)]).map((l) => l.s), ["Kral Lear Remzi", "Çalıkuşu"]);
const stops = (ls) => { markBreaks(ls); return ls.map((l) => l.stop); };
const full = "Dies ist eine ganz normale Zeile in einem Roman hier", w = 350;
assert.deepEqual(stops([L(full, 700, w), L(full, 686, w - 4), L("und hier endet er.", 672, 150), L(full, 658, w), L(full, 644, w), L(full, 630, w), L("Ende.", 616, 80)]).slice(0, 4), [false, false, true, false]);
assert.ok(stops(["çocuklar", "sokakta koşar", "bir martı geçer üstümüzden", "akşam olur", "ben", "seni beklerim", "yine"].map((s, i) => L(s, 700 - i * 14, 50 + s.length * 6))).slice(0, 6).every(Boolean));
console.log("pdf: all passed");
// The version shown in Settings and the one in the service worker must match, or the app would reload for nothing.
const { readFile } = await import("node:fs/promises"), src = (f) => readFile(new URL("../" + f, import.meta.url), "utf8");
assert.equal((await src("js/app.js")).match(/const APP = "([^"]+)"/)[1], (await src("sw.js")).match(/const VERSION = "([^"]+)"/)[1]);
