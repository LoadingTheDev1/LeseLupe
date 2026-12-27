// Offline support: keeps the app itself on the device.
// Change VERSION with every release so installed copies refresh.
// The dictionary and translation models have their own caches (see js/dictionary.js and js/engine.js).
const VERSION = "leselupe-v52";
const ENGINE = "leselupe-engine-2";
const KEEP = [VERSION, ENGINE, "leselupe-dict-1", "leselupe-models-v1"];
const SHELL = [
  "./",
  "./books/emilia-galotti.json",
  "./books/emilia-galotti.tr.json",
  "./books/emilia-galotti.en.json",
  "./books/zerbrochne-krug.json",
  "./books/zerbrochne-krug.tr.json",
  "./books/zerbrochne-krug.en.json",
  "./css/app.css",
  "./data/catalog.json",
  "./data/classics/de.json",
  "./data/titles.json",
  "./data/wordlists/emilia-galotti.json",
  "./data/wordlists/kindred.json",
  "./data/wordlists/richter-und-sein-henker.json",
  "./fonts/barlow-condensed-latin-700-normal.woff2",
  "./fonts/barlow-condensed-latin-ext-700-normal.woff2",
  "./fonts/ibm-plex-sans-latin-400-normal.woff2",
  "./fonts/ibm-plex-sans-latin-500-normal.woff2",
  "./fonts/ibm-plex-sans-latin-600-normal.woff2",
  "./fonts/ibm-plex-sans-latin-ext-400-normal.woff2",
  "./fonts/ibm-plex-sans-latin-ext-500-normal.woff2",
  "./fonts/ibm-plex-sans-latin-ext-600-normal.woff2",
  "./fonts/literata-latin-400-italic.woff2",
  "./fonts/literata-latin-400-normal.woff2",
  "./fonts/literata-latin-600-normal.woff2",
  "./fonts/literata-latin-ext-400-italic.woff2",
  "./fonts/literata-latin-ext-400-normal.woff2",
  "./fonts/literata-latin-ext-600-normal.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/icon.svg",
  "./index.html",
  "./js/app.js",
  "./js/db.js",
  "./js/dictionary.js",
  "./js/dictkey.js",
  "./js/engine.js",
  "./js/gutenberg.js",
  "./js/i18n.js",
  "./js/importers.js",
  "./js/pages.js",
  "./js/pagetext.js",
  "./js/lemma.js",
  "./js/play.js",
  "./js/reward.js",
  "./js/recognize.js",
  "./js/repair.js",
  "./js/small.js",
  "./js/meaning.js",
  "./js/sample.js",
  "./js/common.js",
  "./js/common-de.js",
  "./js/common-en.js", "./js/ease.js", "./js/siz.js", "./js/speech.js", "./js/mymemory.js",
  "./js/everyday.js",
  "./js/fix.js",
  "./js/flip.js",
  "./js/gamelogic.js",
  "./js/games.js",
  "./js/online.js",
  "./js/admin.js",
  "./js/share.js",
  "./js/spell.js",
  "./data/spell/de.json",
  "./data/spell/en.json",
  "./data/spell/tr.json",
  "./js/srs.js",
  "./js/text.js",
  "./js/textwords.js",
  "./js/translate.js",
  "./manifest.webmanifest",
  "./vendor/jszip.min.js",
  "./vendor/pdf.min.mjs",
  "./vendor/pdf.worker.min.mjs"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("leselupe-") && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // APIs and downloads: straight to the network

  if (/\/(models|data\/dict)\//.test(url.pathname)) return; // the page stores these itself

  if (url.pathname.includes("/vendor/bergamot/")) {
    event.respondWith(caches.open(ENGINE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  const put = (res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req.mode === "navigate" ? "./" : req, copy)); }
    return res;
  };
  const isCode = req.mode === "navigate" || /\.(html|js|css|json|webmanifest)$/.test(url.pathname) && !url.pathname.includes("/vendor/");
  if (isCode) {
    // network first, so updates arrive right away; the cached copy is used offline
    event.respondWith(
      fetch(req, { cache: "no-cache" }).then(put).catch(() =>
        caches.match(req.mode === "navigate" ? "./" : req).then((r) => r || caches.match("./index.html")))
    );
    return;
  }
  // fonts, icons and libraries: cache first
  event.respondWith(caches.match(req).then((cached) => cached || fetch(req).then(put)));
});
