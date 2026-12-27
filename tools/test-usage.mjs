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
  [/^SELECT n FROM usage WHERE day = \? AND who = 'w'$/, ([day]) => [row(day, "w")].filter(Boolean)],
  [/^INSERT INTO usage .* ON CONFLICT \(day, who\) DO UPDATE SET n = n \+ 1 RETURNING n$/, ([day, who]) => { let u = row(day, who); if (u) u.n++; else usage.push(u = { day, who, n: 1 }); return [{ n: u.n }]; }],
  [/^INSERT INTO usage \(day, who, n\) VALUES \(\?, \?, \?\) ON CONFLICT \(day, who\) DO UPDATE SET n = n \+ excluded\.n$/, ([day, who, n]) => { const u = row(day, who); if (u) u.n += n; else usage.push({ day, who, n }); return []; }],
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
const AI = { run: async (model, { messages }) => { asked.push(messages.at(-1).content); if (answer instanceof Error) throw answer; return { response: answer }; } };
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

// Only an app that says it can use MyMemory gets the project's email, and only when the AI can't answer.
answer = new Error("4006: daily free allocation"); const ask = { ...s, text: "Er kam nie.", device: crypto.randomUUID() };
assert.deepEqual(await post("/translate", { ...ask, backup: true }), [503, { error: "limit" }]); // none is set up
env.MYMEMORY_EMAIL = "test@example.com";
assert.deepEqual(await post("/translate", ask), [503, { error: "limit" }]);
assert.deepEqual(await post("/translate", { ...ask, backup: true }), [503, { error: "limit", email: "test@example.com" }]);
answer = "O hi\u00e7 gelmedi."; assert.deepEqual(await post("/translate", { ...ask, backup: true }), [200, { text: answer }]);
usage.filter((u) => u.who.length === 16).forEach((u) => { u.n = 150; }); // this device has used up its share of the AI
assert.deepEqual(await post("/translate", { ...ask, text: "Er kam selten.", backup: true }), [429, { error: "limit", email: "test@example.com" }]);
assert.deepEqual(await post("/word", { ...w, word: "gar", device: crypto.randomUUID() }), [200, { base: "O hi\u00e7 gelmedi.", meaning: "" }].map((x, i) => (i ? { error: "server" } : 502))); // not in the form asked for
assert.deepEqual(await post("/word", { ...w, word: "gar", device: crypto.randomUUID(), backup: true }), [502, { error: "server", email: "test@example.com" }]);

// The apps report what they sent to MyMemory, for the admin page.
const total = count("");
for (const [n, email] of [[40, false], [25, true], [35, true]]) assert.deepEqual(await post("/used", { n, email }), [200, {}]);
for (const bad of [{}, { n: 0, email: true }, { n: 1.5, email: true }, { n: 5000, email: true }, { n: "9", email: true }, { n: 9 }]) assert.equal((await post("/used", bad))[0], 400, JSON.stringify(bad));
const now = (await (await worker.fetch(new Request("https://x.test/admin", { headers: { Origin: "http://localhost:1", Authorization: "Bearer " + token } }), env)).json()).translations;
assert.deepEqual(now.mymemory, { email: true, today: 60, free: 40, perDay: 50000 }); assert.equal(now.today, total); // apart from the AI's count
// The admin page says whether the AI really answers: the app's count can be low while the account's free part is empty.
const alive = async () => (await (await worker.fetch(new Request("https://x.test/admin", { headers: { Origin: "http://localhost:1", Authorization: "Bearer " + token } }), env)).json()).translations.ai;
answer = "Hi"; assert.equal(await alive(), "ok");
answer = new Error("4006: you have used up your daily free allocation of 10,000 neurons"); assert.equal(await alive(), "limit");
answer = new Error("down"); assert.equal(await alive(), "server"); assert.equal(count(""), total);
console.log("usage: all passed");
