// node tools/test-engine.mjs: real translations with the real engine, and what the Safari 27.2 bug would do to them
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { readFile, mkdtemp, writeFile, copyFile, rm } from "node:fs/promises";
import { gunzipSync } from "node:zlib"; import { tmpdir } from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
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
      await ask("loadTranslationModel", { from, to }, { model: await file("model.bin.gz"), shortlist: await file("lex.bin.gz"), vocabs: [await file("vocab.spm.gz")] });
    }
    const out = [], de = { from: "de", to: "en" }, tr = { from: "en", to: "tr" };
    for (const models of [[de], [de, tr]]) out.push(...(await ask("translate", { models, texts: texts.map((text) => ({ text, html: false, qualityScores: false })) })).map((r) => r.target.text));
    return out; // English, then Turkish
  } finally { await w.terminate(); await rm(tmp, { recursive: true, force: true }); }
}
const T = ["Sie ist gestern in die Stadt gekommen."];
// Which arguments of each function are decimal numbers: only those are hit by the bug.
const FLOATS = "({ int8PrepareAFallback: [1, 2], int8PrepareBFallback: [1, 2], int8PrepareBFromTransposedFallback: [1, 2], int8PrepareBiasFallback: [1, 2, 3, 4], int8MultiplyAndAddBiasFallback: [1, 2, 4, 5, 7] })";
const [good, broken] = await Promise.all([run(code, T), run(code.replace(call, `const result = Module['asm'][name](...args.map((x, i) => (x === 0 || x === 1) && ${FLOATS}[name]?.includes(i) ? NaN : x)); return result;`), T).catch((e) => ["error: " + e.message])]);
console.log("normal:", JSON.stringify(good), "| with the Safari bug:", JSON.stringify(broken));
assert.match(good[0], /yesterday/); assert.match(good[1], /dün.*geldi/i); assert.notEqual(broken[1], good[1]);
console.log("engine: all passed");
