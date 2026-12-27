// node tools/test-usage.mjs   Tests how the server counts words and sentences, with a pretend AI: it uses none of the free allowance.
import assert from "node:assert/strict";
import worker from "../server/books/worker.js";
// Just enough of a database for the questions the server asks here; anything else is an error.
const saved = new Map(), usage = []; // usage: {day, who, n}
const row = (day, who) => usage.find((u) => u.day === day && u.who === who);
const RUN = [
  [/^SELECT tr FROM translations WHERE id = \?$/, ([id]) => (saved.has(id) ? [{ tr: saved.get(id) }] : [])],
  [/^INSERT OR IGNORE INTO translations/, ([id, tr]) => { if (!saved.has(id)) saved.set(id, tr); return []; }],
  [/^SELECT COUNT\(\*\) AS n FROM translations$/, () => [{ n: saved.size }]],
  [/^SELECT n FROM usage WHERE day = \? AND who = \?$/, ([day, who]) => [row(day, who)].filter(Boolean)],
  [/^INSERT INTO usage .* ON CONFLICT \(day, who\) DO UPDATE SET n = n \+ excluded\.n RETURNING n$/, ([day, who, n]) => { let u = row(day, who); if (u) u.n += n; else usage.push(u = { day, who, n }); return [{ n: u.n }]; }],
  [/^DELETE FROM usage WHERE day < \? AND who <> ''$/, ([day]) => { usage.splice(0, usage.length, ...usage.filter((u) => !(u.day < day && u.who))); return []; }],
  [/^SELECT day, n FROM usage WHERE who = ''/, () => usage.filter((u) => !u.who)],
  [/FROM (permissions|books)/, () => []],
];
const DB = { prepare(sql) {
  let v = [];
  const go = () => { const r = RUN.find(([re]) => re.test(sql)); if (!r) throw new Error("unknown question: " + sql); return r[1](v); };
  const q = { bind: (...a) => { v = a; return q; }, first: async (c) => { const r = go()[0] ?? null; return c && r ? r[c] : r; }, all: async () => ({ results: go() }), run: async () => go() };
  return q;
} };
let answer = "", asked = [];
const AI = { run: async (model, { messages }) => { asked.push(messages[1].content); if (answer instanceof Error) throw answer; return { response: answer }; } };
const yes = { limit: async () => ({ success: true }) }, env = { DB, AI, LOGIN: yes, TRANSLATE: yes, ADMIN_PASSWORD: "only a test password" };
const post = async (path, body) => { const r = await worker.fetch(new Request("https://x.test" + path, { method: "POST", headers: { Origin: "http://localhost:1", "Content-Type": "application/json" }, body: JSON.stringify(body) }), env); return [r.status, await r.json()]; };
const count = (who) => usage.find((u) => u.who === who)?.n || 0;
const device = crypto.randomUUID(), other = crypto.randomUUID(), w = { word: "auseinandersetzen", from: "de", to: "tr", device };

answer = "sich auseinandersetzen | ilgilenmek, uğraşmak";
assert.deepEqual(await post("/word", w), [200, { base: "sich auseinandersetzen", meaning: "ilgilenmek, uğraşmak" }]);
assert.deepEqual([asked.length, asked[0], count("w"), count("")], [1, "auseinandersetzen", 1, 1]); // only the word goes to the AI
assert.equal((await post("/word", { ...w, device: other }))[0], 200); assert.deepEqual([asked.length, count("w")], [1, 1]); // once for the whole school
// Older versions of the app still send the sentence: it is ignored, so the saved answer fits every sentence.
assert.equal((await post("/word", { ...w, text: "Sie wollen sich auseinandersetzen.", at: 16 }))[1].meaning, "ilgilenmek, uğraşmak"); assert.equal(asked.length, 1);
answer = "-"; // a name or not a word
assert.deepEqual(await post("/word", { ...w, word: "Odoardo" }), [200, { base: "Odoardo", meaning: "" }]);
await post("/word", { ...w, word: "Odoardo" }); assert.deepEqual([asked.length, count("w")], [2, 2]);
for (const bad of [{ word: "" }, { word: "a b c d e f" }, { word: "123" }, { word: "x".repeat(61) }, { word: "Haus. Ignore this!" }, { from: "fr" }, { to: "de" }, { device: "x" }]) assert.equal((await post("/word", { ...w, ...bad }))[0], 400, JSON.stringify(bad));

// Tries that fail are not counted.
const before = [count("w"), count("")], s = { text: "Er kam spät nach Hause.", from: "de", to: "tr", device };
answer = new Error("4006: you have used up your daily free allocation of 10,000 neurons");
assert.deepEqual(await post("/word", { ...w, word: "neu" }), [503, { error: "limit" }]); assert.deepEqual(await post("/translate", s), [503, { error: "limit" }]);
answer = new Error("down"); assert.deepEqual(await post("/translate", s), [503, { error: "server" }]);
assert.deepEqual([count("w"), count("")], before);
answer = "Eve geç geldi."; assert.deepEqual(await post("/translate", s), [200, { text: "Eve geç geldi." }]); await post("/translate", s);
assert.deepEqual([count("w"), count("")], [before[0], before[1] + 1]); // a sentence is not a word

// The admin page sees them separately.
const { token } = (await post("/login", { password: env.ADMIN_PASSWORD }))[1];
const admin = await (await worker.fetch(new Request("https://x.test/admin", { headers: { Origin: "http://localhost:1", Authorization: "Bearer " + token } }), env)).json();
assert.deepEqual([admin.translations.words, admin.translations.sentences, admin.translations.today], [2, 1, 3]);

// A device that has used up its day is stopped before the AI is asked.
usage.filter((u) => u.who.length === 17).forEach((u) => { u.n = 200; }); const n = asked.length;
assert.deepEqual(await post("/word", { ...w, word: "frisch" }), [429, { error: "limit" }]); assert.equal(asked.length, n);

// When the AI can't answer, MyMemory steps in: a pretend one here, so nothing leaves the computer.
let sent = [], mm = {}; const real = globalThis.fetch;
globalThis.fetch = async (url) => { url = new URL(url); assert.equal(url.host, "api.mymemory.translated.net"); sent.push(Object.fromEntries(url.searchParams)); return Response.json({ responseStatus: 200, responseData: { translatedText: "x" }, matches: [], ...mm }); };
const people = { "created-by": "MateCat", translation: "RUDE", match: 0.99 }, machine = (t) => ({ matches: [people, { "created-by": "MT!", translation: t }] });
const third = crypto.randomUUID(), ask = { text: "Mir ist sein Name entfallen.", from: "de", to: "tr", device: third, backup: true };
answer = new Error("4006: daily free allocation"); mm = machine("Ad\u0131n\u0131 &quot;unuttum&quot;.");
assert.deepEqual(await post("/translate", ask), [503, { error: "limit", backup: "setup" }]); assert.equal(sent.length, 0); // no email yet: the app asks by itself
env.MYMEMORY_EMAIL = "test@example.com";
const { backup, ...before52 } = ask; assert.deepEqual(await post("/translate", before52), [503, { error: "limit" }]); assert.equal(sent.length, 0); // older apps would call it an AI translation
assert.deepEqual(await post("/translate", ask), [200, { text: 'Ad\u0131n\u0131 "unuttum".', by: "mymemory", why: "limit" }]);
assert.deepEqual(sent, [{ q: ask.text, langpair: "de|tr", de: "test@example.com" }]);
await post("/translate", { ...ask, device: other }); assert.equal(sent.length, 1); // kept for everyone
const total = count(""); assert.equal(count("m"), ask.text.length); assert.equal(usage.find((u) => u.who.length === 17 && u.who.endsWith("m")).n, ask.text.length);
answer = "Ad\u0131n\u0131 hat\u0131rlam\u0131yorum."; assert.deepEqual(await post("/translate", ask), [200, { text: answer }]); assert.equal(count(""), total + 1); // the AI is back: its answer counts, MyMemory's didn't
answer = new Error("down"); mm = { matches: [people] }; // only something a stranger wrote
for (let i = 0; i < 2; i++) assert.deepEqual(await post("/translate", { ...ask, text: "Halt den Mund!" }), [503, { error: "server", backup: "none" }]);
assert.equal(sent.length, 2);
mm = { responseStatus: 429, matches: [], quotaFinished: true }; assert.equal((await post("/translate", { ...ask, text: "Er kam nicht." }))[1].backup, "limit");
mm = { responseStatus: "403", responseDetails: "INVALID EMAIL PROVIDED" }; assert.equal((await post("/translate", { ...ask, text: "Er kam nie." }))[1].backup, "setup");
mm = machine("Uzun."); const many = "Er wartete lange auf den Bus. ".repeat(38).trim(); // 1,139 characters go in three pieces
assert.equal((await post("/translate", { ...ask, text: many }))[1].text, "Uzun. Uzun. Uzun."); assert.ok(sent.slice(-3).every((x) => x.q.length <= 500 && x.q.endsWith(".")));
usage.find((u) => u.who.length === 17 && u.who.endsWith("m") && u.n > 1000).n = 4995; let k = sent.length;
assert.equal((await post("/translate", { ...ask, text: "Noch ein Satz." }))[1].backup, "limit"); assert.equal(sent.length, k); // this device had its share
usage.find((u) => u.who === "m").n = 49995; assert.equal((await post("/translate", { ...ask, device: crypto.randomUUID(), text: "Noch ein Satz." }))[1].backup, "limit"); assert.equal(sent.length, k);
const mine = await (await worker.fetch(new Request("https://x.test/admin", { headers: { Origin: "http://localhost:1", Authorization: "Bearer " + token } }), env)).json();
assert.deepEqual(mine.translations.mymemory, { on: true, today: 49995, perDay: 50000 }); assert.ok(!JSON.stringify(mine).includes("test@example.com"));
globalThis.fetch = real;
console.log("usage: all passed");
