// node tools/test-mymemory.mjs   The backup translator, with a pretend MyMemory: nothing leaves this computer.
import assert from "node:assert/strict";
import { askMyMemory, pieces } from "../js/mymemory.js";
let sent = [], answer = {}, status = 200;
globalThis.fetch = async (url) => { assert.equal(url.host, "api.mymemory.translated.net"); sent.push(Object.fromEntries(url.searchParams)); return status === 403 ? new Response("<h1>403 Forbidden</h1>", { status }) : Response.json({ responseStatus: 200, responseData: { translatedText: "RUDE" }, matches: [], ...answer }, { status }); };
const people = { "created-by": "MateCat", translation: "RUDE", match: 0.99 }, machine = (t) => ({ matches: [people, { "created-by": "MT!", translation: t }] });
const code = (p) => p.then(() => "none", (e) => e.code);

answer = machine("Adını &quot;unuttum&quot;, o&#39;nun.");
assert.equal(await askMyMemory("Mir ist sein Name entfallen.", "de", "tr"), "Adını \"unuttum\", o'nun.");
assert.deepEqual(sent, [{ q: "Mir ist sein Name entfallen.", langpair: "de|tr" }]);
answer = { matches: [people] }; assert.equal(await askMyMemory("Halt den Mund!", "de", "tr"), null); // only something a stranger wrote
answer = { quotaFinished: true }; assert.equal(await code(askMyMemory("Er kam.", "de", "tr")), "limit");
answer = { responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY." } }; assert.equal(await code(askMyMemory("Er kam.", "de", "tr")), "limit");
answer = {}; status = 429; assert.equal(await code(askMyMemory("Er kam.", "de", "tr")), "limit");
status = 403; assert.equal(await code(askMyMemory("Er kam.", "de", "tr")), "server"); status = 200;

const long = "Er wartete lange auf den Bus. ".repeat(38).trim(); sent = []; answer = machine("Uzun.");
assert.equal(await askMyMemory(long, "de", "tr"), "Uzun. Uzun. Uzun.");
assert.ok(sent.every((x) => x.q.length <= 450 && x.q.endsWith("."))); assert.equal(sent.map((x) => x.q).join(" "), long);
assert.equal(pieces("x".repeat(1000)).join(""), "x".repeat(1000)); assert.deepEqual(pieces("  "), []);
console.log("mymemory: all passed");
