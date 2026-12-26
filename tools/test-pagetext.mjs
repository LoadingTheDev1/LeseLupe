// node tools/test-pagetext.mjs: finding words on a page, with a pretend PDF page (400 x 600, every letter 5 wide)
import assert from "node:assert/strict";
import { readPage, joinPages } from "../js/pagetext.js";
const OPS = { setFont: 1, showText: 2 }, Util = { transform: (a, b) => [a[0] * b[0], a[3] * b[1], a[0] * b[2], a[3] * b[3], a[0] * b[4] + a[4], a[3] * b[5] + a[5]] };
const item = (str, x, y, size = 10) => ({ str, fontName: "f", width: str.length * size / 2, transform: [size, 0, 0, size, x, y] });
const page = (items) => ({ getViewport: () => ({ width: 400, height: 600, transform: [1, 0, 0, -1, 0, 600] }), getTextContent: async () => ({ items }),
  getOperatorList: async () => ({ fnArray: [1, 2], argsArray: [["f", 10], [[..."abcdefghijklmnopqrstuvwxyzäöüßABCDEFGHIJKLMNOPQRSTUVWXYZ .,-!"].map((unicode) => ({ unicode, width: 500 }))]] }) });
const p = await readPage(page([item("7", 200, 20), item("Der alte Mann ging ver-", 50, 500), item("gnügt nach Hause! Dort", 50, 486), item("wartete der", 50, 472)]), { OPS, Util });
assert.equal(p.text, "7\nDer alte Mann ging vergnügt nach Hause! Dort wartete der");
const at = (x, y) => p.hit(x / 400, (600 - y) / 600);
assert.equal(at(57, 503).word, "Der"); assert.equal(at(72, 503).word, "alte");
const split = at(150, 503); assert.equal(split.word, "vergnügt"); assert.equal(split.wordBoxes.length, 2); assert.equal(split.sentence, "Der alte Mann ging vergnügt nach Hause!"); assert.equal(split.sentence.slice(split.at, split.at + 8), "vergnügt");
assert.equal(at(133, 489).word, "Hause"); assert.equal(at(300, 300), null); // on the "!", and on empty paper
const end = at(62, 475); assert.ok(end.last); assert.equal(joinPages(end, null, "Hund auf ihn. Er bellte.").sentence, "Dort wartete der Hund auf ihn.");
const next = await readPage(page([item("Hund auf ihn. Er bellte.", 50, 500)]), { OPS, Util }), h = next.hit(57 / 400, 97 / 600), j = joinPages(h, p.body, null);
assert.equal(j.sentence, "Dort wartete der Hund auf ihn."); assert.equal(j.sentence.slice(j.at, j.at + 4), "Hund");
console.log("pagetext: all passed");
