// node tools/test-i18n.mjs: every text of the site has a Turkish version with the same blanks
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { T, setUi, posLabel, listLabel } from "../js/i18n.js";
const dir = new URL("../js/", import.meta.url), keys = new Set();
for (const f of await readdir(dir)) if (f !== "i18n.js") for (const m of (await readFile(new URL(f, dir), "utf8")).matchAll(/\bT\(("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]));
for (const m of (await readFile(new URL("../index.html", import.meta.url), "utf8")).matchAll(/data-t(?:-label)?="([^"]+)"/g)) keys.add(m[1]);
for (const b of JSON.parse(await readFile(new URL("../data/catalog.json", import.meta.url))).books) if (b.note) keys.add(b.note);
const same = new Set(["Android: "]), blanks = (s) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();
assert.equal(T("Save"), "Save");
setUi("tr");
for (const k of keys) { const a = ["{0}", "{1}"], t = T(k, ...a); assert.ok(t !== k || same.has(k), "no Turkish: " + k); assert.equal(blanks(t), blanks(k), k); }
assert.equal(T("{0} of {1} right the first time.", 7, 10), "10 kelimeden 7 tanesini ilk seferde bildin.");
assert.equal(T(T("{0} days"), 3), "3 gün");
assert.equal(posLabel("noun, m"), "isim, m"); assert.equal(listLabel("Kindred (class)"), "Kindred (sınıf)"); assert.equal(listLabel("Prüfung"), "Prüfung");
setUi("en"); assert.equal(listLabel("My words"), "My words");
console.log(`i18n: ${keys.size} texts, all passed`);
