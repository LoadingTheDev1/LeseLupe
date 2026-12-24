// Shared by the app and tools/build-dict.mjs: which file a word is stored in.
export const SHARDS = { de: 128, tr: 64, "de-tr": 16, "en-tr": 32 };
export const lower = (s, lang) => (lang === "tr" ? s.toLocaleLowerCase("tr") : s.toLowerCase()).normalize("NFC").replace(/’/g, "'");
export function shardOf(key, n) {
  let x = 2166136261;
  for (let i = 0; i < key.length; i++) x = Math.imul(x ^ key.charCodeAt(i), 16777619) >>> 0;
  return x % n;
}
