// On-device sentence translation (Mozilla models + Bergamot WASM). Nothing leaves the device.
const base = new URL('../', import.meta.url);
const FILES = { model: 'model.bin.gz', shortlist: 'lex.bin.gz', vocab: 'vocab.spm.gz' };
const CACHE = 'leselupe-models-v1';
const WORKER = 'translator-worker.js?v=2'; // raise the number whenever that file changes, because devices keep a copy
let worker, ready, seq = 0;
const waiting = new Map(), loaded = new Map();

function call(name, ...args) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, name, args });
  });
}
function reset(error) {
  worker?.terminate(); worker = ready = undefined; loaded.clear();
  for (const w of waiting.values()) w.reject(error);
  waiting.clear();
}
function start() {
  return ready ??= (async () => {
    worker = new Worker(new URL(`vendor/bergamot/${WORKER}`, base));
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id); if (!w) return;
      waiting.delete(data.id);
      data.error ? w.reject(new Error(data.error.message)) : w.resolve(data.result);
    };
    worker.onerror = e => reset(new Error(e.message || 'Translation engine stopped'));
    await call('initialize', { cacheSize: 0 });
  })().catch(e => { reset(e); throw e; });
}
/** Progress of the running download, shared by everything that waits for it. */
let got = 0, goal = 0, busy = 0;
const listeners = new Set();
const tell = () => { for (const fn of listeners) fn(got / 1e6, goal); };
/** Calls fn(megabytes so far, megabytes in total) while translation files are downloading. Returns a function that stops it. */
export function onDownload(fn) { listeners.add(fn); if (goal) fn(got / 1e6, goal); return () => listeners.delete(fn); }
async function getFile(url) {
  // caches is missing on plain http (local testing), so it is optional.
  const cache = self.caches ? await caches.open(CACHE) : null;
  let res = await cache?.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const parts = [], reader = res.body.getReader();
    for (let p; !(p = await reader.read()).done;) { parts.push(p.value); got += p.value.length; tell(); }
    const blob = new Blob(parts);
    if (cache) await cache.put(url, new Response(blob)).catch(() => {});
    res = new Response(blob);
  }
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// Keep the engine itself too, so translation works offline even if the service worker wasn't running yet.
async function keepEngine() {
  if (!self.caches) return;
  const cache = await caches.open('leselupe-engine-2');
  for (const f of [WORKER, 'bergamot-translator-worker.js', 'bergamot-translator-worker.wasm']) {
    const url = new URL(`vendor/bergamot/${f}`, base).href;
    if (!await cache.match(url)) await cache.add(url);
  }
}
function load(pair) {
  if (!loaded.has(pair)) loaded.set(pair, (async () => {
    const [from, to] = pair.split('-');
    const [model, shortlist, vocab] = await Promise.all(urls(pair).map(getFile));
    await call('loadTranslationModel', { from, to }, { model, shortlist, vocabs: [vocab] });
  })().catch(e => { loaded.delete(pair); throw e; }));
  return loaded.get(pair);
}
/** Models needed for a direction; German to Turkish goes through English. */
export function route(from, to) {
  if (from === to) return [];
  return { 'de-en': ['de-en'], 'en-tr': ['en-tr'], 'tr-en': ['tr-en'], 'de-tr': ['de-en', 'en-tr'] }[`${from}-${to}`] ?? null;
}
const MB = { 'de-en': 25, 'en-tr': 15, 'tr-en': 15 };
const urls = pair => Object.values(FILES).map(f => new URL(`models/${pair}/${f}`, base).href);
async function isStored(pair) {
  if (loaded.has(pair)) return true;
  if (!self.caches) return false;
  const cache = await caches.open(CACHE);
  return (await Promise.all(urls(pair).map(u => cache.match(u)))).every(Boolean);
}
/** Megabytes still to download for this direction: 0 when ready, null when there is no model. */
export async function missingMB(from, to) {
  const r = route(from, to);
  if (!r) return null;
  let n = 0;
  for (const p of r) if (!await isStored(p)) n += MB[p];
  return n;
}
export async function prepare(from, to) {
  const r = route(from, to);
  if (!r) throw new Error(`No model for ${from} to ${to}`);
  if (!r.length) return;
  if (!busy++) { got = 0; goal = await missingMB(from, to).catch(() => 0) || 0; }
  try {
    await start();
    for (const pair of r) await load(pair);
  } finally { if (!--busy) goal = 0; }
  keepEngine().catch(() => {});
}
// The small English-Turkish model trips over quotation marks and "go on" ("Willst du weitergehen?" became " demek istiyor musun").
/** English (from the first step or from the book) made easier for the Turkish step: {text, quoted}. */
export function easeEnglish(text) {
  const inner = /^\s*[“”"„»«‘‚]([^“”"„»«]+)[”“"«»’]\s*$/u.exec(text);
  const plain = (inner ? inner[1] : text).trim()
    .replace(/\b([Gg])o on(?=\s*[?.!,"”]|\s*$)/g, (m, g) => (g === 'G' ? 'Continue' : 'continue'))
    .replace(/^You want to ([^?.!]*\?)/, 'Do you want to $1');
  return { text: plain, quoted: !!inner };
}
/** The Turkish without the dialogue dash the model likes to add, and with the quotation marks back. */
export function finishTurkish(text, quoted, source = '') {
  const t = /^\s*[-–—]/.test(source) ? text.trim() : text.trim().replace(/^[-–]\s+/, '');
  return quoted && t ? `“${t}”` : t;
}
export async function translate(text, from, to) {
  if (from === to) return { text, uncertain: false };
  await prepare(from, to);
  const r = route(from, to);
  const step = async (pair, t) => { const [from, to] = pair.split('-'); return (await call('translate', { models: [{ from, to }], texts: [{ text: t, html: false, qualityScores: false }] }))[0]; };
  let out = { target: { text } };
  for (const p of r) {
    const e = p === 'en-tr' ? easeEnglish(out.target.text) : null;
    out = await step(p, e ? e.text : out.target.text);
    if (e) out = { target: { text: finishTurkish(out.target.text, e.quoted, text) } };
  }
  if (!out.target.text.trim() && /\p{L}/u.test(text)) { reset(new Error('Translation engine restarted')); throw new Error('empty translation'); }
  return { text: out.target.text, uncertain: r.length > 1 };
}
