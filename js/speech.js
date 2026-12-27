// Reads words and sentences aloud with the voices of the device.
// Safari needs care: it drops a text that comes right after cancel(), can stay paused after the app was in the background, forgets a text
// that nothing points to, and says nothing at all in silent mode.
export const LOCALES = { de: "de-DE", en: "en-GB", tr: "tr-TR", fr: "fr-FR", es: "es-ES", it: "it-IT", nl: "nl-NL", pt: "pt-PT", pl: "pl-PL", sv: "sv-SE" };
const code = (v) => v.lang.replace("_", "-").toLowerCase();
// Joke voices and the robot voices of iOS: understandable, but no model for a learner.
const ODD = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|espeak/i;
/** The best voice for a language, or null. `online`: voices that need the internet count too. */
export function bestVoice(voices, lang, online = true) {
  const want = (LOCALES[lang] || lang).toLowerCase(), short = want.slice(0, 2);
  const score = (v) => (code(v) === want ? 4 : 0) + (ODD.test(v.name) ? -8 : 0) + (/premium|enhanced|natural|siri/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0) + (v.default ? .5 : 0);
  return voices.filter((v) => code(v).slice(0, 2) === short && (online || v.localService)).sort((a, b) => score(b) - score(a))[0] || null;
}

let turn = 0, keep = null, quiet = null, light = null;
const glow = (on) => { light?.classList.remove("speaking"); light = on; on?.classList.add("speaking"); };
// A short silent sound in the tap, and the "playback" setting: without them an iPad in silent mode stays silent.
function wake() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older Safari */ }
  try {
    if (!quiet) {
      const n = 800, v = new DataView(new ArrayBuffer(44 + n)), put = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
      put(0, "RIFF"); v.setUint32(4, 36 + n, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, "data"); v.setUint32(40, n, true);
      for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
      quiet = new Audio(URL.createObjectURL(new Blob([v], { type: "audio/wav" })));
    }
    quiet.play()?.catch?.(() => {});
  } catch { /* the voice may still work */ }
}
const calm = () => { try { if (navigator.audioSession) navigator.audioSession.type = "auto"; } catch { /* older Safari */ } };

/** Speaks `text`. Call it directly in the tap. `problem` is called with "none" (no speech here), "voice" (no voice for the language) or "silent" (nothing was heard). `button` lights up meanwhile. */
export function say(text, lang, { problem = () => {}, button = null, patience = 2500 } = {}) {
  const s = globalThis.speechSynthesis, mine = ++turn;
  glow(null);
  if (!s || !globalThis.SpeechSynthesisUtterance) return problem("none");
  const voices = s.getVoices(), online = navigator.onLine !== false, voice = bestVoice(voices, lang, online);
  // Another language's voice would teach the wrong sounds. An empty list only means that the browser hasn't loaded it yet.
  if (voices.length && !voice) { s.cancel(); return problem("voice"); }
  wake(); glow(button);
  const over = () => { if (mine === turn) { keep = null; glow(null); calm(); } };
  const go = (last) => {
    if (mine !== turn) return;
    const u = keep = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang.replace("_", "-") || LOCALES[lang] || lang; u.rate = .9;
    if (voice) u.voice = voice;
    let state = "waiting";
    const failed = () => {
      if (mine !== turn || state !== "waiting") return;
      state = "given up";
      if (last) { over(); return problem("silent"); }
      s.cancel(); setTimeout(go, 120, true);
    };
    const timer = setTimeout(failed, patience);
    u.onstart = () => { if (state === "waiting") { state = "speaking"; clearTimeout(timer); } };
    u.onend = () => { clearTimeout(timer); if (state !== "given up") { state = "done"; over(); } };
    u.onerror = (e) => { clearTimeout(timer); if (state === "speaking" || /^(interrupted|canceled)$/.test(e.error)) { if (state !== "given up") over(); } else failed(); };
    if (s.paused) s.resume();
    s.speak(u);
  };
  if (s.speaking || s.pending) { s.cancel(); setTimeout(go, 80, false); } else go(false);
}
/** Browsers load their voices only when somebody asks. */
export function loadVoices() { try { globalThis.speechSynthesis?.getVoices(); } catch { /* no speech here */ } }
