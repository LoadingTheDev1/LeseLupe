// node tools/test-engine.mjs: real translations with the real engine, and what the Safari 27.2 bug would do to them
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { readFile, mkdtemp, writeFile, copyFile, rm } from "node:fs/promises";
import { gunzipSync } from "node:zlib"; import { tmpdir } from "node:os"; import path from "node:path"; import { easeEnglish, easeGerman, finishTurkish, moreWords, nameBack, noAm, phrase, speaker, undouble } from "../js/ease.js"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = path.join(root, "vendor/bergamot"), code = await readFile(path.join(dir, "translator-worker.js"), "utf8");
const call = /const result = Module\['asm'\]\[name\]\(\.\.\.args\); return result;/;
assert.match(code, call, "the engine must not be called in tail position"); assert.doesNotMatch(code, /=> Module\['asm'\]\[name\]\(/);
async function run(source, texts) {
  const tmp = await mkdtemp(path.join(tmpdir(), "leselupe-engine-"));
  await writeFile(path.join(tmp, "worker.cjs"), source.replace("readFile(url.pathname)", "readFile(url)"));
  for (const f of ["bergamot-translator-worker.js", "bergamot-translator-worker.wasm"]) await copyFile(path.join(dir, f), path.join(tmp, f));
  const w = new Worker(path.join(tmp, "worker.cjs")), waiting = new Map(); let n = 0;
  w.on("message", ({ id, result, error }) => { const [ok, no] = waiting.get(id); error ? no(new Error(error.message)) : ok(result); });
  w.on("error", (e) => { for (const [, no] of waiting.values()) no(e); });
  const ask = (name, ...args) => new Promise((ok, no) => { waiting.set(++n, [ok, no]); w.postMessage({ id: n, name, args }); });
  try {
    await ask("initialize", { cacheSize: 0 });
    for (const [from, to] of [["de", "en"], ["en", "tr"]]) {
      const file = async (f) => { const b = gunzipSync(await readFile(path.join(root, "models", `${from}-${to}`, f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
      await ask("loadTranslationModel", { from, to }, { model: await file("model.bin.gz"), shortlist: moreWords(await file("lex.bin.gz")), vocabs: [await file("vocab.spm.gz")] });
    }
    const out = [], de = { from: "de", to: "en" }, tr = { from: "en", to: "tr" };
    for (const models of [[de], [de, tr]]) out.push(...(await ask("translate", { models, texts: texts.map((text) => ({ text, html: false, qualityScores: false })) })).map((r) => r.target.text));
    // The way js/engine.js does it: one sentence at a time, English first, made easier, then Turkish.
    const step = async (model, text) => (await ask("translate", { models: [model], texts: [{ text, html: false, qualityScores: false }] }))[0].target.text;
    const one = async (t) => {
      const who = speaker(t, "tr"); if (who) return `${who.label} ${await one(who.rest)}`;
      const set = phrase(t, "de", "tr"); if (set) return set;
      const e = easeEnglish(noAm(undouble(await step(de, easeGerman(t)), t), t));
      return nameBack(finishTurkish(undouble(await step(tr, e.text), t), e.quoted, t, e.text), t);
    };
    for (const t of texts) out.push(await one(t));
    return out; // English, Turkish in one go, Turkish the way the app does it
  } finally { await w.terminate(); await rm(tmp, { recursive: true, force: true }); }
}
const T = ["Sie ist gestern in die Stadt gekommen."];
// Which arguments of each function are decimal numbers: only those are hit by the bug.
const FLOATS = "({ int8PrepareAFallback: [1, 2], int8PrepareBFallback: [1, 2], int8PrepareBFromTransposedFallback: [1, 2], int8PrepareBiasFallback: [1, 2, 3, 4], int8MultiplyAndAddBiasFallback: [1, 2, 4, 5, 7] })";
const [good, broken] = await Promise.all([run(code, T), run(code.replace(call, `const result = Module['asm'][name](...args.map((x, i) => (x === 0 || x === 1) && ${FLOATS}[name]?.includes(i) ? NaN : x)); return result;`), T).catch((e) => ["error: " + e.message])]);
console.log("normal:", JSON.stringify(good), "| with the Safari bug:", JSON.stringify(broken));
assert.match(good[0], /yesterday/); assert.match(good[1], /dün.*geldi/i); assert.notEqual(broken[1], good[1]);
const D = [["Willst du weitergehen?", /^Devam etmek ist/], ["»Willst du weitergehen?«", /^“Devam etmek ist.*”$/], ["»Pass auf!«", /^“Dikkat et!”$/], ["»Mach weiter.«", /^“Devam et\.”$/], ["»Willst du mitkommen?«", /^“Gelmek ist.*”$/], ["»Ich weiß es nicht«, sagte er.", /Bilmiyorum.*dedi/], ["Er will weitergehen.", /devam etmek istiyor/i],
  // December 2026: made-up words, because the translator had too few words to choose from
  ["Er ging nach Hause, weil er müde war.", /^Yorgun olduğu için eve gitti\.$/], ["Je mehr er liest, desto besser versteht er.", /^Ne kadar çok okursa/], ["Hab keine Angst!", /^Korkma!$/], ["Sie ist größer als ihr Bruder.", /^Kardeşinden daha uzun\.$/],
  ["Um halb acht ging er nach Hause.", /7:30/], ["»Hast du Angst?«", /^“Korkuyor musun\?”$/], ["Gern geschehen.", /^Rica ederim\.$/], ["Er hat Angst vor dem Hund.", /^Köpekten korkuyor\.$/], ["Er zog seine Jacke an.", /^Ceketini giydi\.$/],
  ["DER LEHRER »Wir müssen Ill helfen.«", /^ÖĞRETMEN “Ill'e yardım et/], ["Ills Laden war leer.", /^Ill'in dükk/], ["DER POLIZIST kommt herein.", /polis/i]];
const talk = await run(code, D.map((d) => d[0]));
D.forEach(([de, want], i) => { const got = talk[i + 2 * D.length]; console.log(de, "|", talk[i + D.length], "|", got); assert.match(got, want); });
assert.equal(easeEnglish("They go on a trip.").text, "They go on a trip.");
assert.equal(easeEnglish("At a quarter to nine or half past two.").text, "At 8:45 or 2:30.");
assert.equal(easeGerman("Es ist viertel vor eins, nicht halb eins. Die Halbzwei gibt es nicht."), "Es ist 12:45 Uhr, nicht 12:30 Uhr. Die Halbzwei gibt es nicht.");
assert.equal(undouble("You're right. You're right.", "Du hast recht."), "You're right."); assert.equal(undouble("Yes. Yes.", "Ja. Ja."), "Yes. Yes.");
assert.equal(phrase("Gern geschehen, sagte er.", "de", "tr"), null); assert.equal(phrase("constructor", "de", "tr"), null); assert.equal(phrase("You’re welcome!", "en", "tr"), "Rica ederim.");
assert.equal(finishTurkish("O zaman gitti.", false, "", "He left."), "O zaman gitti."); assert.equal(finishTurkish("O içeri girdi.", false, "", "She came in."), "İçeri girdi."); assert.equal(finishTurkish("O adamı tanıyor.", false, "", "He knows that man."), "O adamı tanıyor.");
console.log("engine: all passed");
