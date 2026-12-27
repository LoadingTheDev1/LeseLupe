// node tools/test-games.mjs: the rules of the word games
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isSentence, brief, fromClass, fromSaved, usable, choices, judge, clock } from "../js/gamelogic.js";
assert.equal(brief("çalışma odası (hükümdarın), oda"), "çalışma odası"); assert.equal(brief("(x)"), "(x)"); assert.ok(brief("a very long explanation that goes on and on without any comma at all").length <= 46);
const c = (front, lang = "de") => ({ front, lang });
for (const [t, card, want] of [["die Schule", c("die Schule"), "right"], ["Schule", c("die Schule"), "article"], ["der schule", c("die Schule"), "article"], ["die Shule", c("die Schule"), "almost"], ["schoen", c("schön"), "right"], ["schon", c("schön"), "almost"], ["gross", c("groß"), "right"],
  ["Haus", c("das Maus"), "wrong"], ["ein", c("aus"), "wrong"], ["", c("Haus"), "wrong"], ["go", c("to go", "en"), "right"], ["ıslak", c("ıslak", "tr"), "right"], ["İyi", c("iyi", "tr"), "right"], ["die", c("die Schule"), "wrong"], ["der", c("der"), "right"]]) assert.equal(judge(t, card), want, `${t} / ${card.front}`);
for (const id of ["emilia-galotti", "richter-und-sein-henker", "kindred"]) for (const target of ["tr", "en"]) {
  const l = JSON.parse(await readFile(new URL(`../data/wordlists/${id}.json`, import.meta.url))), all = l.words.map((x) => fromClass(x, l.lang, target)), cards = usable(all);
  assert.ok(cards.length > 40, id);
  for (const card of cards) for (const side of ["front", "back"]) { const o = choices(card, cards, side); assert.equal(o.length, 4); assert.ok(o.includes(card)); assert.equal(new Set(o.map((x) => x[side])).size, 4); }
  for (const card of cards) assert.equal(judge(card.front, card), "right");
  console.log(id, target, cards.length, "of", all.length, cards.slice(0, 3).map((x) => x.front + " = " + x.back).join(" | "));
}
assert.equal(usable([fromSaved({ word: "x", tr: "", lang: "de", target: "tr" }), fromSaved({ word: "ok", tr: "ok", lang: "en", target: "tr" })]).length, 0);
assert.equal(clock(12340), "12.3 s"); assert.equal(clock(75000), "1:15 min");
for (const [word, pos, want] of [["Haus", "noun", 0], ["auf jeden Fall", "selection", 0], ["Ich?", "sentence", 1], ["Guten Morgen, Conti.", "selection", 1], ["etc.", "", 0], ["der Prinz von Guastalla", "selection", 0], ["Sie ist gestern in die Stadt", "selection", 1], ["„Wer bist du?“", "selection", 1], [undefined, undefined, 0]]) assert.equal(isSentence({ word, pos }), !!want, word);
// Saved in different languages, played in one
const { meaningIn } = await import("../js/meaning.js"), { setLoader } = await import("../js/lemma.js"), { alike } = await import("../js/gamelogic.js");
setLoader(async (d, i) => JSON.parse(await readFile(new URL(`../data/dict/${d}/${i}.json`, import.meta.url))));
const sv = (word, tr, target, x = {}) => ({ word, lemma: "", pos: "noun", tr, def: "", sentence: "", lang: "de", target, bookId: "b", ...x });
for (const [w, target, want] of [
  [sv("einen", "to unite", "tr", { pos: "verb", def: "to unite", sentence: "Er hat einen Hund." }), "tr", "bir"], [sv("Häuser", "house", "en"), "tr", /^ev/], [sv("Häuser", "ev", "tr"), "en", /house/],
  [sv("Haus", "ev", "tr"), "tr", "ev"], [sv("Haus", "house", "tr", { def: "house; home" }), "tr", /^ev/], [sv("running", "to run", "en", { lang: "en" }), "tr", "koşmak"], [sv("Xyzabc", "thing", "en"), "tr", null],
  [sv("Prinz", "prens", "tr", { bookId: "class-x" }), "en", "prince"]]) {
  const r = await meaningIn(w, target, async () => ({ words: [{ w: "Prinz", tr: "prens", en: "prince" }] }));
  assert.ok(want === null ? r === null : want.test ? want.test(r?.tr) && r.target === target : r?.tr === want && r.target === target, `${w.word} ${target}: ${r?.tr}`);
}
assert.ok(alike({ full: "söylemek, demek" }, { full: "demek" })); assert.ok(!alike({ full: "ev" }, { full: "evlilik" })); assert.equal(brief("[with dative] in, inside"), "in");
// Points and levels
const { level, points, stars } = await import("../js/reward.js");
assert.deepEqual(level(0), { n: 1, into: 0, need: 200 }); assert.deepEqual(level(199), { n: 1, into: 199, need: 200 }); assert.deepEqual(level(200), { n: 2, into: 0, need: 400 }); assert.deepEqual(level(650), { n: 3, into: 50, need: 600 });
assert.deepEqual([1, 2, 6, 20].map((c) => points(c, false)), [10, 12, 20, 20]); assert.equal(points(9, true), 5); assert.deepEqual([1, .9, .7, .1].map(stars), [3, 3, 2, 1]);
console.log("games: all passed");
