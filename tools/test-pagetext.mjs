// node tools/test-pagetext.mjs: finding words on a page, with a pretend PDF page (400 x 600, every letter 5 wide)
import assert from "node:assert/strict";
import { readPage, joinPages } from "../js/pagetext.js";
import { sentenceInBlocks, withoutNotes } from "../js/text.js";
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
const next = await readPage(page([item("Hund auf ihn. Er bellte.", 50, 500)]), { OPS, Util });
const end = at(62, 475); assert.ok(end.last); assert.equal(joinPages(end, null, next).sentence, "Dort wartete der Hund auf ihn.");
const h = next.hit(57 / 400, 97 / 600), j = joinPages(h, p, null);
assert.equal(j.sentence, "Dort wartete der Hund auf ihn."); assert.equal(j.sentence.slice(j.at, j.at + 4), "Hund");
// A sentence goes on in the next column, below a picture, and on the next page past a footer and a header.
const read = (items) => readPage(page(items), { OPS, Util }), L1 = "Er sagte uns gestern, dass wir", L2 = "am Abend alle zusammen mit der", L3 = "Familie im alten Haus und dem";
const tap = (q, x, y) => q.hit(x / 400, (600 - y) / 600), lines = (x, y, ls) => ls.map((s, i) => item(s, x, y - i * 14));
const cols = await read([...lines(20, 500, [L1, L2, L3]), ...lines(210, 500, ["Garten feiern wollen. Dann", "gingen wir alle nach Hause."])]), whole = `${L1} ${L2} ${L3} Garten feiern wollen.`;
for (const [x, y] of [[25, 503], [213, 503]]) assert.equal(tap(cols, x, y).sentence, whole);
const g = tap(cols, 213, 503); assert.equal(g.word, "Garten"); assert.equal(g.sentence.slice(g.at, g.at + 6), "Garten"); assert.ok(g.sentenceBoxes.length === 4 && g.wordBoxes[0].left > 0.5);
assert.equal(tap(await read([...lines(20, 500, [L1, L2, L3]), ...lines(20, 300, ["Garten feiern wollen. Dann", "gingen wir."])]), 25, 503).sentence, whole);
const one = await read([item("Kapitel Eins", 20, 580), ...lines(20, 200, [L1, L2, L3]), item("Page 2 of 12", 150, 20)]), two = await read([item("Kapitel Eins", 20, 580), ...lines(20, 500, ["Garten feiern wollen. Dann", "gingen wir."])]);
assert.equal(joinPages(tap(one, 25, 203), null, two).sentence, whole);
const back = joinPages(tap(two, 25, 503), one, null); assert.equal(back.sentence, whole); assert.equal(back.sentence.slice(back.at, back.at + 6), "Garten");
// Headings and short list entries stay alone.
const list = await read([item("Erster Auftritt", 20, 560, 14), ...lines(20, 500, [L1, L2, "Familie feiern."]), item("Haus", 20, 400), item("Hund", 20, 370), item("Katze", 20, 340)]);
assert.equal(tap(list, 25, 563).sentence, "Erster Auftritt"); assert.equal(tap(list, 25, 373).sentence, "Hund");
// A lone space that is stored far too wide does not start a new line.
assert.equal((await read([item("durch den", 20, 500), { ...item(" ", 65, 500), width: 90 }, item("dunklen Wald.", 110, 500)])).text, "durch den dunklen Wald.");
// Footnote numbers and the line numbers in the margin are no part of a sentence and don't end it.
const foot = await read([item("Nick starrt", 50, 500), item("1", 105, 504, 6), item(" ", 108, 504, 6), item("auf die Tasche. Er ahnt", 111, 500), item("2", 226, 504, 6), item(", worum es", 229, 500), item(" ", 279, 500), item("5", 361, 500, 7), item("heute geht. »Mach schon.«", 50, 486), item("10", 20, 472, 7), item("Dann ging er.", 50, 472)]);
assert.equal(tap(foot, 60, 503).sentence, "Nick starrt auf die Tasche."); assert.equal(tap(foot, 107, 505).word, "starrt"); assert.equal(tap(foot, 230, 503).sentence, "Er ahnt, worum es heute geht."); assert.equal(tap(foot, 60, 475).sentence, "Dann ging er.");
for (const [s, w, l = "de"] of [["»Das geht dich 5 nichts an.«10", "»Das geht dich nichts an.«"], ["So etwas tust du doch5 nicht!", "So etwas tust du doch nicht!"], ["Du schenkst der Person 20 eine neue Welt.", "Du schenkst der Person eine neue Welt."], ["Es waren 20 Kinder da."], ["Er sah 20 alte Männer."], ["Es kostet 3.50 Euro, um 10 oder 15 dort."], ["Stufe B1 und 2027."], ["9 kaufen, 10 gestohlen, 11 Gericht, 12 Tod"], ["He paid $3.50 for 10 old books."  , , "en"], ["There they go.8", "There they go.", "en"]]) assert.equal(withoutNotes(s, l), w || s);
// The same in the text view.
const B = (...s) => s.map((x) => ({ s: x })), sen = (b, i, o) => { const r = sentenceInBlocks(b, i, o); return r.full; };
assert.equal(sen(B("Ich weiß. Er ging,", "wie immer spät,", "nach Hause. Ende."), 1, 2), "Er ging, wie immer spät, nach Hause.");
const m = sentenceInBlocks(B("Ich weiß. Er ging,", "wie immer spät."), 1, 4); assert.equal(m.full.slice(m.front, m.front + 3), "wie");
assert.equal(sen([{ s: "Der Titel", h: 1 }, { s: "der Mann kam." }], 1, 2), "der Mann kam."); assert.equal(sen(B("Hund", "Katze"), 0, 1), "Hund");
assert.equal(sen(B("Er sagt, dass Kinder [...] Handys lieben. Gut."), 0, 3), "Er sagt, dass Kinder [...] Handys lieben.");
assert.equal(sen(B("Siehe Abb. Drei im Buch. Gut."), 0, 3), "Siehe Abb. Drei im Buch.");
console.log("pagetext: all passed");
