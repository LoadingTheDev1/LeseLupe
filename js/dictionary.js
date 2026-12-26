// Loads the offline dictionary files and keeps every file it has used on the device.
import { SHARDS } from "./dictkey.js";
import { setLoader } from "./lemma.js";
import { setSpellLoader } from "./spell.js";
const CACHE = "leselupe-dict-1";
const url = (dict, i) => new URL(`../data/dict/${dict}/${i}.json`, import.meta.url).href;
async function file(dict, i) {
  const cache = self.caches ? await caches.open(CACHE).catch(() => null) : null, u = url(dict, i);
  const hit = await cache?.match(u);
  if (hit) return hit;
  const res = await fetch(u);
  if (!res.ok) throw new Error("The dictionary couldn't be loaded.");
  if (cache) await cache.put(u, res.clone()).catch(() => {});
  return res;
}
setLoader(async (dict, i) => (await file(dict, i)).json());
setSpellLoader(async (lang) => {
  const res = await fetch(new URL(`../data/spell/${lang}.json`, import.meta.url));
  if (!res.ok) throw new Error("The word list couldn't be loaded.");
  return res.json();
});

const all = () => Object.entries(SHARDS).flatMap(([d, n]) => Array.from({ length: n }, (_, i) => [d, i]));
export async function storedShare() {
  if (!self.caches) return 0;
  return (await (await caches.open(CACHE)).keys()).length / all().length;
}
// One download at a time: asking again joins the one that's running.
let running = null;
const watchers = new Set();
export const downloading = () => !!running;
export async function downloadAll(onProgress = () => {}) {
  watchers.add(onProgress);
  running ??= (async () => {
    const todo = all(), total = todo.length; let done = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (todo.length) {
        try { await file(...todo.pop()); } catch (e) { todo.length = 0; throw e; }
        done++; for (const w of watchers) w(done, total);
      }
    }));
  })().finally(() => { running = null; });
  try { await running; } finally { watchers.delete(onProgress); }
}
/** Fetches the dictionary in the background. Does nothing if it's already here; says whether it's complete. */
export async function autoDownload() {
  if (!self.caches || navigator.connection?.saveData) return false;
  if (await storedShare() >= 1) return true;
  if (!navigator.onLine) return false;
  await downloadAll();
  return true;
}
