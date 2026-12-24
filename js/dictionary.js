// Loads the offline dictionary files and keeps every file it has used on the device.
import { SHARDS } from "./dictkey.js";
import { setLoader } from "./lemma.js";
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

const all = () => Object.entries(SHARDS).flatMap(([d, n]) => Array.from({ length: n }, (_, i) => [d, i]));
export async function storedShare() {
  if (!self.caches) return 0;
  return (await (await caches.open(CACHE)).keys()).length / all().length;
}
export async function downloadAll(onProgress) {
  const todo = all(); let done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (todo.length) { await file(...todo.pop()); onProgress(++done, done + todo.length); }
  }));
}
