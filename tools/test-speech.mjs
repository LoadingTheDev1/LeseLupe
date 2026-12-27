// node tools/test-speech.mjs: reading aloud, with a pretend browser that behaves as badly as Safari
import assert from "node:assert/strict";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const V = (name, lang, localService = true) => ({ name, lang, localService, default: false });
let said, tries, voices, mode, cancelled;
const synth = { speaking: false, pending: false, paused: false, getVoices: () => voices, resume() { this.paused = false; }, cancel() { cancelled = Date.now(); const u = this.now; this.now = null; this.speaking = false; if (u) u.onerror?.({ error: "interrupted" }); },
  speak(u) { if (Date.now() - cancelled < 20 || this.paused || mode === "mute" || (mode === "once" && !tries++)) return; // Safari: swallowed without an event
    if (mode === "error") return void setTimeout(() => u.onerror({ error: "synthesis-failed" }), 1);
    said.push(u.text + "|" + u.lang + "|" + (u.voice?.name || "")); this.now = u; this.speaking = true; setTimeout(() => { if (this.now === u) { u.onstart?.(); setTimeout(() => { if (this.now === u) { this.now = null; this.speaking = false; u.onend?.(); } }, 60); } }, 5); } };
globalThis.speechSynthesis = synth; globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
globalThis.Audio = class { play() { return Promise.reject(new Error("blocked")); } };
const session = { type: "auto" }; Object.defineProperty(globalThis, "navigator", { value: { onLine: true, audioSession: session }, configurable: true });
const button = () => { const c = new Set(); return { on: () => c.has("speaking"), classList: { add: (x) => c.add(x), remove: (x) => c.delete(x) } }; };
const { say, bestVoice } = await import("../js/speech.js");
const reset = (m = "") => { said = []; tries = 0; mode = m; cancelled = 0; synth.now = null; synth.speaking = synth.paused = false; voices = [V("Tolga", "tr-TR"), V("Rocko (Deutsch)", "de-DE"), V("Anna", "de-DE"), V("Petra", "de_AT")]; };
const problems = []; const o = (b) => ({ button: b, patience: 60, problem: (p) => problems.push(p) });

reset(); let b = button(); say("Haus", "de", o(b)); assert.deepEqual(said, ["Haus|de-DE|Anna"]); assert.ok(b.on()); assert.equal(session.type, "playback"); await wait(110); assert.ok(!b.on()); assert.equal(session.type, "auto");
reset(); say("eins", "de", o()); await wait(15); b = button(); say("zwei", "de", o(b)); await wait(200); assert.deepEqual(said.map((x) => x.split("|")[0]), ["eins", "zwei"]); assert.ok(!b.on()); // a second tap while the first word is still being read
reset(); synth.paused = true; say("Haus", "de", o()); assert.equal(said.length, 1); await wait(100); // Safari after the app was in the background
reset("once"); say("Haus", "de", o()); await wait(320); assert.equal(said.length, 1); // swallowed once, second try works
assert.deepEqual(problems, []);
for (const m of ["mute", "error"]) { reset(m); b = button(); say("Haus", "de", o(b)); await wait(400); assert.deepEqual(problems.splice(0), ["silent"], m); assert.ok(!b.on()); }
reset(); say("house", "en", o()); assert.equal(said.length, 0); assert.deepEqual(problems.splice(0), ["voice"]); // never English with a Turkish voice
reset(); voices = []; say("house", "en", o()); assert.deepEqual(said, ["house|en-GB|"]); await wait(100); // the list isn't loaded yet
assert.equal(bestVoice([V("Google Deutsch", "de-DE", false), V("Hedda", "de-DE")], "de").name, "Hedda"); assert.equal(bestVoice([V("Google Deutsch", "de-DE", false)], "de", false), null); assert.equal(bestVoice([V("Samantha", "en-US")], "en").name, "Samantha"); assert.equal(bestVoice([V("Rocko", "de-DE")], "de").name, "Rocko");
const s = globalThis.speechSynthesis; globalThis.speechSynthesis = undefined; say("Haus", "de", o()); assert.deepEqual(problems.splice(0), ["none"]); globalThis.speechSynthesis = s;
console.log("speech: all passed");
