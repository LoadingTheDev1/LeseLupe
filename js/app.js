import * as db from "./db.js";
import { importFile, buildSections, finalizeBook } from "./importers.js";
import { loadPages, openPdf } from "./pages.js";
import { joinPages } from "./pagetext.js";
import { WORD_RE, wordAt, sentenceInBlocks, countWords } from "./text.js";
import { translate, lookupWord, LANG_NAMES, onlineCharsToday, QuotaError, NeedsDownload, readyTranslation, cloudFits, explainWord, aiLimited } from "./translate.js";
import * as engine from "./engine.js";
import { lookup, toTurkish, englishStems, isName, looksLikeName } from "./lemma.js";
import { TEXT_LANGS, MAX_TEXT, MAX_LINK, cleanText, encodeText, decodeText, findCode, toFile, fromFile } from "./share.js";
import { textWords } from "./textwords.js";
import { bookSize, endTurn, makePages, offsetIn, openAt, pageControls, pdfSize, rangeIn, splitsWords, turnPage } from "./flip.js";
import { isPlay, joinScenes, pieces, speakers } from "./play.js";
import { BOOKS_URL, knownBooks, listSeen, refreshBooks, fetchBook } from "./online.js";
import { renderAdmin } from "./admin.js";
import { GAMES, play } from "./games.js";
import { ART, award, resultPanel, score, scoreCard } from "./reward.js";
import { fromSaved, fromClass, usable, isSentence } from "./gamelogic.js";
import { fixWord, correct, shift, detectLanguage } from "./fix.js";
import { storedShare, downloadAll, downloading, autoDownload } from "./dictionary.js";
import { recognize } from "./recognize.js";
import { isDue, schedule, queue, daysUntil } from "./srs.js";
import { PICKS, fetchClassic, loadList, search } from "./gutenberg.js";
import { SAMPLES } from "./sample.js";
import { repair } from "./repair.js";
import { meaningsIn } from "./meaning.js";
import { say, loadVoices } from "./speech.js";
import { T, setUi, locale, listLabel, posLabel } from "./i18n.js";

// ---------------------------------------------------------------- helpers
const $ = (sel, root = document) => root.querySelector(sel);
const view = $("#view");
const HL = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v; // trusted static markup only (icons)
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "style" && typeof v === "object") for (const [n, x] of Object.entries(v)) n.startsWith("--") ? el.style.setProperty(n, x) : (el.style[n] = x);
    else if (typeof v === "boolean" || k === "value") el[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const I = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  speak: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
  upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg>',
  toc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
  type: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18l5-12 5 12M5.8 14h6.4M15 18l3-7 3 7M15.9 16h4.2"/></svg>',
};
const icon = (name, cls = "ico") => h("span", { class: cls, html: I[name] });

function fmtDuration(sec) {
  sec = Math.round(sec || 0);
  if (sec < 60) return `${sec > 0 ? "<1" : "0"} ${T("min")}`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} ${T("min")}`;
  const hh = Math.floor(m / 60), mm = m % 60;
  return mm ? `${hh} ${T("h")} ${mm} ${T("min")}` : `${hh} ${T("h")}`;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function speak(text, lang) {
  say(text, lang, {
    button: window.event?.target?.closest?.("button"),
    problem: (what) => toast(what === "none" ? T("Your browser can't read text aloud.") : what === "voice" ? T("This device has no voice for this language. You can add one in the device settings.") : T("No sound came out. Check the volume and turn off silent mode."), "error"),
  });
}
loadVoices();

function toast(msg, kind = "") {
  const box = $("#toasts");
  const t = h("div", { class: "toast " + kind, role: kind === "error" ? "alert" : "status" }, msg);
  while (box.children.length >= 2) box.firstElementChild.remove();
  box.append(t);
  setTimeout(() => t.classList.add("out"), 3200);
  setTimeout(() => t.remove(), 3700);
}
function busy(msg) {
  const b = $("#busy");
  if (msg == null) { b.hidden = true; return; }
  $("#busyMsg").textContent = msg;
  b.hidden = false;
}
function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = h("a", { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
// Covers are coloured by the language you read in, like a series of school paperbacks.
const toBase64 = (buf) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(",") + 1)); f.onerror = () => no(f.error); f.readAsDataURL(new Blob([buf])); });
const langClass = (lang) => "l-" + (["de", "en", "tr"].includes(lang) ? lang : "x");
async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* optional */ }
}

// ---------------------------------------------------------------- settings
let settings = {
  ui: "tr", // the language of the site itself: Turkish, or English if picked in Settings
  target: "tr", // Turkish by default; English can be picked in Settings or in the reader
  targetChosen: false, // true once the reader picks a language
  cloud: true, // sentences go to the Leselupe server for a better translation; can be turned off in Settings
  online: undefined, // MyMemory; decided in loadSettings, off by default
  shelf: "",
  theme: "system",
  fontSize: 0, // 0 = the size that suits the device, see textSize
  lineHeight: 0,
  sizes: 2,
  email: "",
  tapMode: "word",
  lastList: "My words",
  zoom: "page", // real pages: "page" = the whole page fits the screen, 1 = as wide as the screen
  sentenceToo: true, // a tapped word also gets its sentence translated, once the translator is on the device
};
// Phones get smaller text, so that a page holds about as much as a page of a pocket book.
const onPhone = () => Math.min(screen.width, screen.height) < 500;
const textSize = () => settings.fontSize || (onPhone() ? 12 : 18);
const lineSpace = () => settings.lineHeight || (onPhone() ? 1.45 : 1.6);
async function loadSettings() {
  const s = await db.kvGet("settings").catch(() => null);
  if (s) settings = { ...settings, ...s };
  // Before version 38 the size was always saved, also when nobody had picked one.
  if (s && s.sizes === undefined) { if (s.fontSize === 19) settings.fontSize = 0; if (s.lineHeight === 1.7) settings.lineHeight = 0; }
  settings.cloud ??= true; // version 17 saved an empty answer until the reader chose
  // People who chose the online translator or gave an email before keep it.
  if (settings.online === undefined) settings.online = settings.engine === "online" || !!settings.email;
  delete settings.engine;
  // English used to be the default. Move people who never picked it to Turkish, once.
  if (s && s.targetChosen === undefined) { settings.target = "tr"; settings.targetChosen = false; db.kvSet("settings", settings).catch(() => {}); }
  applyLook();
}
function chooseTarget(t) {
  settings.target = t; settings.targetChosen = true;
  saveSettings();
}
function saveSettings() {
  db.kvSet("settings", settings).catch(() => {});
  applyLook();
}
function applyLook() {
  const root = document.documentElement;
  setUi(settings.ui);
  if (settings.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", settings.theme);
  root.style.setProperty("--read-size", textSize() + "px");
  root.style.setProperty("--read-lh", String(lineSpace()));
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue(document.body.classList.contains("reading") ? "--bg" : "--hero").trim() || "#17675f";
}

// Sharing student texts is built but switched off. To bring it back: set this to true and add a "Texts" link (#/texts) to the menu in index.html.
const TEXTS_ON = false;
const APP = "leselupe-v51"; // the same as VERSION in sw.js
// Shown in the footer and in Settings.
const MADE_BY = "LoadingTheDev1", MADE_BY_URL = "https://github.com/LoadingTheDev1";
const credit = () => h("p", { class: "credit" }, T("Made by "), h("a", { href: MADE_BY_URL, target: "_blank", rel: "noopener" }, MADE_BY));

// ---------------------------------------------------------------- router
let cleanup = null;
async function route() {
  if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
  closeSheet();
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  let name = parts[0] || "library";
  if (!TEXTS_ON && ["texts", "addtext", "textwords", "t"].includes(name)) name = "library";
  document.body.classList.toggle("reading", name === "read");
  applyLook();
  document.querySelectorAll(".tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.route === ({ class: "words", play: "words", practice: parts[2] ? "texts" : "words", addtext: "texts", textwords: "texts", t: "texts" }[name] || name) ? "page" : "false"));
  view.textContent = "";
  window.scrollTo(0, 0);
  try {
    if (name === "read" && parts[1]) await renderReader(decodeURIComponent(parts[1]));
    else if (name === "discover") await renderDiscover();
    else if (name === "words") await renderWords();
    else if (name === "class" && parts[1]) await renderClass(parts[1]);
    else if (name === "practice") await renderPractice(decodeURIComponent(parts[1] || ""), decodeURIComponent(parts[2] || ""), parts[3] || "");
    else if (name === "texts") await renderTexts();
    else if (name === "addtext") await renderAddText(decodeURIComponent(parts[1] || ""));
    else if (name === "textwords" && parts[1]) await renderTextWords(decodeURIComponent(parts[1]));
    else if (name === "t") await renderShared(parts[1] || "");
    else if (name === "play") await renderPlay(decodeURIComponent(parts[1] || "all"), parts[2] || "");
    else if (name === "admin") await renderAdmin({ h, view, dialog, toast, busy, catalog, shelves, langNames: LANG_NAMES, shelf: settings.shelf });
    else if (name === "stats") await renderStats();
    else if (name === "settings") await renderSettings();
    else await renderLibrary();
  } catch (e) {
    console.error(e);
    view.append(h("div", { class: "wrap" }, h("p", { class: "error" }, T("Something went wrong: ") + e.message)));
  }
}

// ---------------------------------------------------------------- school catalog
let catalog = { grades: [], books: [] };
let shelves = [];
async function loadCatalog() {
  try { catalog = await (await fetch("data/catalog.json")).json(); } catch (e) { console.error(e); }
  shelves = [...catalog.grades, { id: "other", get name() { return T("Other"); } }];
}
const schoolBook = (id) => (id ? catalog.books.find((b) => b.id === id) : null) || null;
const classLists = new Map();
async function classList(id) {
  if (!schoolBook(id)?.words) return null;
  if (!classLists.has(id)) {
    classLists.set(id, fetch(`data/wordlists/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((l) => { if (!l) classLists.delete(id); return l; }));
  }
  return classLists.get(id);
}
// Books saved before the grade shelves existed are matched once.
async function matchOldBooks(books) {
  for (const b of books) {
    if (b.catalogId !== undefined) continue;
    b.catalogId = recognize(catalog.books, { title: b.title, author: b.author, fileName: b.title })?.id || null;
    await db.put("books", b);
  }
}
const shelfOf = (b) => schoolBook(b.catalogId)?.grade || b.shelf || "other";

// ---------------------------------------------------------------- dialog
function dialog(title, body, actions) {
  return new Promise((done) => {
    const d = h("dialog", { class: "dialog", "aria-label": title }, h("h2", {}, title), body,
      h("div", { class: "dialog-actions" }, actions.map((a) => h("button", { class: "btn " + (a.class || ""), onclick: () => { a.run?.(); d.close(a.value); } }, a.label))));
    d.addEventListener("close", () => { d.remove(); done(d.returnValue || ""); });
    d.addEventListener("click", (e) => { if (e.target === d) d.close(""); });
    document.body.append(d);
    d.showModal();
  });
}

// ---------------------------------------------------------------- library
async function saveNewBook(book, extra = {}) {
  const id = extra.id || db.uid();
  const sections = extra.sections || buildSections(book.blocks);
  const totalWords = book.blocks.reduce((n, b) => n + countWords(b.s), 0);
  const pages = startsAsPages(book) ? book.pageCount : 0;
  await db.put("content", { id, blocks: book.blocks, ...(book.pdf ? { pdf: book.pdf } : {}) });
  await db.put("books", {
    title: book.title, author: book.author, lang: book.lang, totalWords,
    blockCount: pages || book.blocks.length, pages, pageTotal: book.pageCount || 0, addedAt: Date.now(), lastOpenedAt: 0,
    progress: { block: 0, percent: 0, seconds: 0, finishedAt: null }, catalogId: null, ...extra, id, sections,
  });
  requestPersist();
  return id;
}
/** The same place in a new version of a book. */
const samePlace = (old, count) => ({ ...old.progress, block: Math.max(0, Math.min(count - 1, Math.round((old.progress.block / Math.max(1, old.blockCount)) * count))) });
/** PDFs open on their real pages. */
const startsAsPages = (book) => !!book.pdf;
const placesIn = (book) => (startsAsPages(book) ? book.pageCount : book.blocks.length);
/** Opens a book from the admin. It's stored on the device the first time, and again when the admin replaced it. */
async function openOnline(o) {
  const id = "online-" + o.id, old = await db.get("books", id), here = old && await db.get("content", id);
  if (!here || (old.version !== o.version && navigator.onLine)) {
    busy(T("Opening the book…"));
    try {
      const { version, ...got } = await fetchBook(o.id, (p) => busy(T("Loading the pages, {0}%", Math.round(p * 100)))), book = { title: o.title, author: o.author, lang: o.lang, ...got };
      await saveNewBook(book, { id, source: "online", version, catalogId: schoolBook(o.catalogId)?.id || null, shelf: o.grade, ...(old ? { addedAt: old.addedAt, lastOpenedAt: old.lastOpenedAt, progress: samePlace(old, placesIn(book)) } : {}) });
    } catch (e) {
      if (!here) { if (e.code === "gone") { await refreshBooks(true).catch(() => {}); route(); } toast(e.name === "QuotaExceededError" ? T("There isn't enough free storage on this device.") : e.message, "error"); return; }
    } finally { busy(null); }
  }
  location.hash = "#/read/" + encodeURIComponent(id);
}
async function openBundled(c) {
  const id = "school-" + c.id;
  if (!(await db.get("books", id)) || !(await db.get("content", id))) {
    busy(T("Opening the book…"));
    try {
      const res = await fetch(c.bundled);
      if (!res.ok) throw new Error();
      const data = await res.json(), blocks = [], sections = [];
      for (const ch of data.chapters) {
        const start = blocks.length;
        blocks.push({ h: 1, s: ch.title }, ...ch.paras.map((s) => ({ h: 0, s })));
        sections.push({ title: ch.title, start, end: blocks.length });
      }
      await saveNewBook({ title: c.title, author: c.author, lang: c.lang, blocks }, { id, sections, source: "school", catalogId: c.id });
    } catch (e) { toast(T("The book couldn't be loaded. Check your connection and try again."), "error"); return; } finally { busy(null); }
  }
  location.hash = "#/read/" + id;
}

const sameBytes = (a, b) => { if (a.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); return x.every((v, i) => v === y[i]); };
/** Has this file been imported before? Returns "same" (identical text), "skip", "replace:<id>" or "" (add it). */
async function checkCopies(book, catalogId) {
  const mine = (await db.getAll("books")).filter((b) => b.source === "file"), text = book.blocks.map((b) => b.s).join("\n");
  for (const b of mine.filter((b) => !catalogId || !b.catalogId || b.catalogId === catalogId)) {
    const c = await db.get("content", b.id);
    if (!c || c.blocks.length !== book.blocks.length || c.blocks.map((x) => x.s).join("\n") !== text) continue;
    if (book.pdf && !c.pdf && text) return { how: "replace", book: b }; // imported as text before; now it gets its pages
    if (!!c.pdf !== !!book.pdf || (!text && !sameBytes(c.pdf, book.pdf))) continue;
    // The same text, but now with titles that an older version of the app didn't find: update it.
    if (c.blocks.some((x, i) => !!x.h !== !!book.blocks[i].h || !!x.g !== !!book.blocks[i].g)) return { how: "replace", book: b };
    return { how: "same", book: b };
  }
  const old = catalogId && mine.filter((b) => b.catalogId === catalogId).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
  if (!old) return { how: "add" };
  busy(null);
  const how = await dialog(T("You already have this book"), h("p", {}, T("“{0}” is on your shelf, but this file is a different version. If you replace it, your words stay and you keep roughly the same place.", old.title)),
    [{ label: T("Cancel") }, { label: T("Keep both"), value: "add" }, { label: T("Replace"), value: "replace", class: "primary" }]);
  return { how: how || "skip", book: old };
}
async function handleFiles(files, wanted = null) {
  let last = null;
  for (const f of files) {
    busy(T("Importing {0}…", f.name));
    try {
      const book = await importFile(f, (m) => busy(`${f.name}: ${m}`), { pages: true });
      const front = book.blocks.slice(0, 120).map((b) => b.s).join("\n").slice(0, 8000);
      const c = schoolBook(wanted) || recognize(catalog.books, { fileName: f.name, title: book.title, author: book.author, front });
      if (c) { book.title = c.title; book.author = c.author; if (book.pdf) book.lang = c.lang; }
      const { how, book: old } = await checkCopies(book, c?.id);
      if (how === "skip") continue;
      if (how === "same") { last = shelfOf(old); toast(T("You already have “{0}”.", old.title)); continue; }
      const again = how === "replace" ? { id: old.id, addedAt: old.addedAt, lastOpenedAt: old.lastOpenedAt, progress: samePlace(old, placesIn(book)) } : {};
      await saveNewBook(book, { source: "file", catalogId: c?.id || null, ...again });
      last = c ? c.grade : "other";
      const shelf = shelves.find((s) => s.id === last).name;
      toast(c ? T("“{0}” is in {1}.", c.title, shelf) : T("“{0}” isn't on a school list, so it's in {1}.", book.title, shelf));
      if (!book.blocks.length && book.lang !== "tr") toast(T("This PDF is a scan. You can read its pages, but you can't tap words."));
    } catch (e) {
      console.error(e);
      busy(null);
      await dialog(T("This file couldn't be added"), h("div", {}, h("p", { class: "fine" }, f.name), h("p", {}, e.name === "QuotaExceededError" ? T("There isn't enough free storage on this device.") : e.message)), [{ label: T("OK"), class: "primary" }]);
    }
  }
  busy(null);
  if (last) { settings.shelf = last; saveSettings(); }
  if (location.hash.replace(/^#\/?/, "").split("/")[0] in { "": 1, library: 1 }) route();
}
let pickFor = null;
const picker = h("input", { type: "file", accept: ".epub,.pdf,.txt,application/epub+zip,application/pdf,text/plain", multiple: true, hidden: true });
picker.addEventListener("change", () => { const files = [...picker.files]; picker.value = ""; if (files.length) handleFiles(pickFor ? files.slice(0, 1) : files, pickFor); });
document.body.append(picker);
function pickFiles(catalogId = null) { pickFor = catalogId; picker.multiple = !catalogId; picker.click(); }
const importButton = (label = T("Import a book")) => h("button", { class: "btn primary", onclick: () => pickFiles() }, icon("upload"), label);

async function renderLibrary() {
  let books = await db.getAll("books"), online = await knownBooks(), gone = false, seen = await listSeen(), failed = false;
  await matchOldBooks(books);
  const words = await db.getAll("words");
  const wcount = {};
  words.forEach((w) => { wcount[w.bookId] = (wcount[w.bookId] || 0) + 1; });
  const recent = books.filter((b) => (TEXTS_ON || b.source !== "text") && b.lastOpenedAt && (b.progress?.percent || 0) < 99).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
  if (!shelves.some((s) => s.id === settings.shelf)) settings.shelf = recent && recent.source !== "text" ? shelfOf(recent) : shelves[0].id;
  const due = words.filter((w) => isDue(w)).length;
  const now = recent || due ? h("div", { class: "now" },
    recent ? h("a", { class: "now-card", href: "#/read/" + encodeURIComponent(recent.id) }, cover(recent, "tiny"),
      h("span", { class: "now-text" }, h("span", { class: "fine" }, T("Continue reading")), h("strong", {}, recent.title),
        h("span", { class: "bar" }, h("span", { style: { width: Math.round(recent.progress.percent) + "%" } }))), h("span", { class: "now-num num" }, Math.round(recent.progress.percent) + "%")) : null,
    due ? h("a", { class: "now-card", href: "#/practice" }, h("span", { class: "due-count num" }, String(due)),
      h("span", { class: "now-text" }, h("span", { class: "fine" }, T("Flashcards")), h("strong", {}, due === 1 ? T("card to practise") : T("cards to practise"))), icon("next")) : null) : null;
  const hero = h("div", { class: "hero" }, h("div", { class: "hero-in" },
    h("div", { class: "emblem", html: '<svg viewBox="0 0 512 512" aria-hidden="true"><use href="#emblem"/></svg>' }),
    h("h1", { class: "slogan", lang: "tr" }, h("span", {}, "Alman Liseliler için, "), h("span", {}, "Alman Liselilerden.")),
    h("p", { class: "lede" }, T("Read your school books and tap any word to see what it means.")),
    importButton(), now));
  const wrap = h("div", { class: "wrap library" });

  const tabs = h("div", { class: "grades", role: "tablist", "aria-label": T("Grade") });
  const panel = h("div", { id: "shelf", role: "tabpanel", class: "shelf" });
  // A book from the admin opens through openOnline, so a replaced version is fetched.
  const tileOf = (b) => { const o = b.source === "online" && online.find((x) => "online-" + x.id === b.id); return ownTile(b, wcount[b.id] || 0, o ? () => openOnline(o) : null); };
  const draw = (focus) => {
    tabs.replaceChildren(...shelves.map((s) => h("button", { role: "tab", id: "grade-" + s.id, "aria-controls": "shelf", "aria-selected": String(s.id === settings.shelf), "aria-label": s.name, tabindex: s.id === settings.shelf ? 0 : -1,
      onclick: () => { settings.shelf = s.id; saveSettings(); draw(true); } }, /^\d+/.test(s.name) ? h("b", {}, parseInt(s.name, 10) + ".") : h("span", {}, s.name))));
    panel.setAttribute("aria-labelledby", "grade-" + settings.shelf);
    if (focus) { const t = tabs.querySelector('[aria-selected="true"]'); t.focus({ preventScroll: true }); t.scrollIntoView({ block: "nearest", inline: "center" }); }
    panel.textContent = "";
    if (failed && !seen) panel.append(h("p", { class: "error" }, T("The online books couldn't be loaded."), " ", h("button", { class: "btn small", onclick: () => { failed = false; draw(); getList(); } }, T("Try again"))));
    const here = books.filter((b) => b.source !== "text" && shelfOf(b) === settings.shelf && !(settings.shelf === "other" && sampleOf(b)));
    const langs = ["de", "en", "tr", ...new Set([...here, ...online].map((b) => b.lang).filter((l) => !["de", "en", "tr"].includes(l)))];
    for (const lang of langs) {
      const tiles = [];
      for (const c of catalog.books.filter((x) => x.grade === settings.shelf && x.lang === lang)) {
        const mine = here.filter((b) => b.catalogId === c.id);
        const more = online.filter((o) => schoolBook(o.catalogId) === c && !books.some((b) => b.id === "online-" + o.id));
        if (mine.length || more.length) tiles.push(...mine.map(tileOf), ...more.map(onlineTile));
        else tiles.push(schoolTile(c, !seen && !failed ? () => openLater(c) : null));
      }
      tiles.push(...online.filter((o) => !schoolBook(o.catalogId) && o.lang === lang && shelfOf({ shelf: o.grade }) === settings.shelf && !books.some((b) => b.id === "online-" + o.id)).map(onlineTile));
      tiles.push(...here.filter((b) => !b.catalogId && b.lang === lang).sort((a, b) => b.addedAt - a.addedAt).map(tileOf));
      if (tiles.length) panel.append(h("section", {}, h("h2", { class: "shelf-title " + langClass(lang) }, LANG_NAMES[lang] || lang), lang === "tr" ? h("p", { class: "fine shelf-note" }, T("There is no translation for Turkish books, so don't use it for those")) : null, h("div", { class: "covers" }, tiles)));
    }
    if (!panel.querySelector(".covers")) {
      panel.append(h("div", { class: "empty" }, h("h2", {}, T("Your own books go here")), h("p", {}, T("Anything you import that isn't on a school list shows up in this tab.")),
        h("div", { class: "row-actions" }, h("a", { class: "btn", href: "#/discover" }, T("Find free classics")))));
    } else if (settings.shelf !== "other") panel.append(h("p", { class: "fine" }, T("White covers need your own PDF, EPUB or TXT. Your file stays on this device.")));
    if (settings.shelf === "other") panel.append(h("section", {}, h("h2", { class: "shelf-title l-de" }, T("Practice texts")), h("p", { class: "fine shelf-note" }, T("Short stories and texts to try the app with, from easy (A1) to hard (B2).")),
      h("div", { class: "covers" }, SAMPLES.map((s) => { const b = books.find((x) => sampleOf(x) === s); return b ? tileOf(b) : sampleTile(s); }))));
  };
  tabs.addEventListener("keydown", (e) => {
    const i = shelves.findIndex((s) => s.id === settings.shelf), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: shelves.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); settings.shelf = shelves[(n + shelves.length) % shelves.length].id; saveSettings(); draw(true);
  });
  hero.append(tabs);
  wrap.append(panel, h("footer", { class: "site-foot" }, credit(), h("p", {}, T("Unofficial student project")), h("p", {}, T("Free, no ads, no tracking."))));
  view.append(hero, wrap);
  draw();
  // The first visit starts without the list of online books. Until it is here, no book claims to need the reader's own file.
  let pressed = false, release = null;
  const down = () => { pressed = true; }, up = () => setTimeout(() => { pressed = false; release?.(); release = null; }, 350);
  panel.addEventListener("pointerdown", down); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  const getList = async () => {
    for (let i = 0; i < 3 && !gone; i++) {
      try { await refreshBooks(); failed = false; break; } catch (e) { failed = i === 2; if (!failed) await new Promise((ok) => setTimeout(ok, 1500)); }
    }
    const list = await knownBooks(), own = await db.getAll("books"), now = await listSeen(), ids = (l) => l.map((b) => b.id + "|" + (b.version || 0)).join();
    if (!now) failed = true; // no internet
    if (seen === now && !failed && JSON.stringify(list) === JSON.stringify(online) && ids(own) === ids(books)) return;
    if (pressed) await new Promise((ok) => { release = ok; }); // never swap the covers under a finger, the tap would get lost
    if (gone) return;
    online = list; books = own; seen = now; draw();
  };
  const listed = getList();
  /** A tap before the list is here: wait for it, then open the book right away. */
  const openLater = async (c) => {
    const here = location.hash;
    busy(T("Opening the book…"));
    await listed.catch(() => {});
    busy(null);
    if (gone || location.hash !== here) return;
    const o = online.find((x) => schoolBook(x.catalogId) === c);
    if (o) return openOnline(o);
    toast(seen ? T("This book isn't online. Tap it again to add your own copy.") : T("The online books couldn't be loaded."), seen ? undefined : "error");
  };
  const sel = tabs.querySelector('[aria-selected="true"]');
  tabs.scrollLeft = Math.max(0, sel.offsetLeft - 60);

  const onDrag = (e) => { e.preventDefault(); document.body.classList.add("dragging"); };
  const onLeave = (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); };
  const onDrop = (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) handleFiles(files);
  };
  window.addEventListener("dragover", onDrag);
  window.addEventListener("dragleave", onLeave);
  window.addEventListener("drop", onDrop);
  cleanup = () => {
    gone = true; release?.();
    window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
    window.removeEventListener("dragover", onDrag);
    window.removeEventListener("dragleave", onLeave);
    window.removeEventListener("drop", onDrop);
  };
}

function cover(b, size = "", wanted = false) {
  const initial = [...(b.title || "?")][0];
  return h("span", { class: `cover ${size} ${langClass(b.lang)}` + (wanted ? " wanted" : ""), "aria-hidden": "true" },
    size ? initial : [h("span", { class: "cover-title", lang: b.lang }, b.title), h("span", { class: "cover-author" }, b.author || ""), h("span", { class: "lens" }, initial)]);
}
/** `later` is set while nobody knows yet whether this book is online. */
function schoolTile(c, later = null) {
  const ready = !!c.bundled || !!later;
  return h("div", { class: "tile-book" },
    h("button", { class: "tile-main", "aria-label": ready ? T("Read {0} by {1}", c.title, c.author) : T("Add your copy of {0} by {1}", c.title, c.author), onclick: () => (c.bundled ? openBundled(c) : later ? later() : pickFiles(c.id)) },
      cover(c, "", !ready), h("span", { class: "tile-state" }, later && !c.bundled ? T("Loading…") : ready ? T("Ready to read") : h("span", { class: "add" }, icon("plus"), T("Add copy")))),
    c.note ? h("p", { class: "tile-note" }, T(c.note)) : null,
    c.words ? h("a", { class: "tile-link", href: "#/class/" + c.id }, T("Class words")) : null);
}
const onlineTile = (o) => h("div", { class: "tile-book" },
  h("button", { class: "tile-main", "aria-label": T("Read {0} by {1}", o.title, o.author), onclick: () => openOnline(o) }, cover(o), h("span", { class: "tile-state" }, T("Ready to read"))),
  schoolBook(o.catalogId)?.words ? h("a", { class: "tile-link", href: "#/class/" + o.catalogId }, T("Class words")) : null);
const sampleOf = (b) => (b.source === "sample" && SAMPLES.find((s) => s.title === b.title)) || null;
const sampleTile = (s) => h("div", { class: "tile-book" },
  h("button", { class: "tile-main", "aria-label": T("Read {0} by {1}", s.title, s.author), onclick: async () => { location.hash = "#/read/" + await saveNewBook(finalizeBook(structuredClone(s)), { source: "sample", id: s.id }); } }, cover(s), h("span", { class: "tile-state" }, T("Ready to read"))));
function ownTile(b, saved, open = null) {
  const pct = Math.round(b.progress?.percent || 0);
  const state = pct >= 99 ? T("Finished") : b.lastOpenedAt ? T("{0}% read", pct) : T("Ready to read");
  return h("div", { class: "tile-book" },
    h("a", { class: "tile-main", href: "#/read/" + encodeURIComponent(b.id), onclick: open && ((e) => { e.preventDefault(); open(); }), "aria-label": T("Read {0}. {1}", b.title, state) }, cover(b),
      h("span", { class: "bar" }, h("span", { style: { width: pct + "%" } })),
      h("span", { class: "tile-state" }, state + (saved ? T(saved === 1 ? T(", {0} word") : T(", {0} words"), saved) : ""))),
    b.source === "school" && schoolBook(b.catalogId)?.note ? h("p", { class: "tile-note" }, T(schoolBook(b.catalogId).note)) : null,
    schoolBook(b.catalogId)?.words ? h("a", { class: "tile-link", href: "#/class/" + b.catalogId }, T("Class words")) : null,
    h("button", { class: "icon-btn tile-more", "aria-label": T("Options for {0}", b.title), html: I.more, onclick: () => bookOptions(b) }));
}
async function bookOptions(b) {
  const which = h("select", {}, h("option", { value: "" }, T("Not on a school list")),
    catalog.grades.map((g) => h("optgroup", { label: g.name }, catalog.books.filter((c) => c.grade === g.id).map((c) => h("option", { value: c.id, selected: c.id === b.catalogId }, c.title)))));
  const shelf = h("select", {}, shelves.map((s) => h("option", { value: s.id, selected: s.id === shelfOf(b) }, s.name)));
  const lang = h("select", {}, Object.entries(LANG_NAMES).map(([k, v]) => h("option", { value: k, selected: k === b.lang }, v)));
  const shelfField = h("label", { class: "field", hidden: !!b.catalogId }, h("span", {}, T("Show in")), shelf);
  which.addEventListener("change", () => { shelfField.hidden = !!which.value; });
  const r = await dialog(b.title, h("div", { class: "fields" },
    h("label", { class: "field" }, h("span", {}, T("School book")), which), shelfField,
    h("label", { class: "field" }, h("span", {}, T("Language of the text")), lang)),
  [{ label: T("Delete"), value: "delete", class: "ghost danger" }, { label: T("Cancel") }, { label: T("Save"), value: "save", class: "primary" }]);
  if (r === "save") {
    const c = schoolBook(which.value);
    if (c && c.id !== b.catalogId) { b.title = c.title; b.author = c.author; }
    b.catalogId = c?.id || null; b.shelf = c ? null : shelf.value; b.lang = lang.value;
    const kept = await db.get("content", b.id), pages = b.lang === "tr" ? b.pages || b.pageTotal : b.pages;
    if (kept?.pdf && kept.blocks.length && !!pages !== !!b.pages) { // the same PDF as text or as pages
      const count = pages || kept.blocks.length;
      Object.assign(b, { progress: samePlace(b, count), blockCount: count, pageTotal: b.pages || b.pageTotal, pages });
    }
    await db.put("books", b);
    settings.shelf = shelfOf(b); saveSettings();
    route();
  } else if (r === "delete") {
    const ok = await dialog(T("Delete this book?"), h("p", {}, T("“{0}” and your place in it will be removed from this device. Saved words stay.", b.title)), [{ label: T("Cancel") }, { label: T("Delete book"), value: "yes", class: "primary danger-fill" }]);
    if (ok !== "yes") return;
    await db.del("books", b.id);
    await db.del("content", b.id);
    toast(T("Deleted “{0}”.", b.title));
    route();
  }
}

// ---------------------------------------------------------------- reader
let R = null;

/** The two buttons that decide what a tap does, for text and for real pages. */
function tapButtons() {
  const targetBtn = h("button", { class: "btn small", title: T("Switch the translation language") });
  const drawTarget = () => { targetBtn.textContent = "→ " + settings.target.toUpperCase(); targetBtn.setAttribute("aria-label", T("Translate into {0}. Tap to switch.", LANG_NAMES[settings.target])); };
  targetBtn.addEventListener("click", () => { chooseTarget(settings.target === "tr" ? "en" : "tr"); drawTarget(); closeSheet(); toast(T("Translating into {0}", LANG_NAMES[settings.target])); });
  drawTarget(); targetChanged = drawTarget;
  const modeBtn = h("button", { class: "btn small mode", "aria-pressed": settings.tapMode === "sentence" ? "true" : "false", title: T("Switch between tapping words and tapping sentences") }, settings.tapMode === "sentence" ? T("Sentence") : T("Word"));
  modeBtn.addEventListener("click", () => {
    settings.tapMode = settings.tapMode === "sentence" ? "word" : "sentence";
    saveSettings();
    modeBtn.textContent = settings.tapMode === "sentence" ? T("Sentence") : T("Word");
    modeBtn.setAttribute("aria-pressed", settings.tapMode === "sentence" ? "true" : "false");
    toast(settings.tapMode === "sentence" ? T("Tap a sentence to translate it") : T("Tap a word to look it up"));
  });
  return [targetBtn, modeBtn];
}
/** Switches a PDF between its real pages and its text. For a built-in book the pages are loaded the first time. */
function viewButton(book, content) {
  const extra = book.source === "school" && schoolBook(book.catalogId)?.pages;
  if (book.lang === "tr" || !content.blocks.length || !(content.pdf || extra)) return null;
  return h("button", { class: "btn small view", title: book.pages ? T("Read as text") : T("Read on the real pages"), onclick: () => switchView(book, extra) }, book.pages ? T("Text") : T("Pages"));
}
/** Turns a book to its real pages at the same place, measured in words. Loads them first if they are missing. */
async function toPages(book, content, extra) {
  let count;
  if (!content.pdf) {
    busy(T("Loading the pages…"));
    try { const res = await fetch(extra.file); if (!res.ok) throw new Error(); content.pdf = await res.arrayBuffer(); await db.put("content", content); }
    catch (e) { delete content.pdf; return T("The pages couldn't be loaded. Check your connection and try again."); } finally { busy(null); }
  }
  try { const doc = await openPdf(content.pdf.slice(0)); count = doc.numPages; doc.destroy(); }
  catch (e) { delete content.pdf; await db.put("content", content); return T("The pages of this book can't be shown."); }
  const block = Math.min(count - 1, Math.round(((book.progress?.percent || 0) / 100) * count));
  await db.put("books", Object.assign(book, { view: "pages", pages: count, pageTotal: count, blockCount: count, progress: { ...book.progress, block } }));
  return "";
}
/** The other way round: from the real pages to the text, at the same place. */
async function toText(book, content) {
  const total = content.blocks.reduce((n, b) => n + countWords(b.s), 0);
  let seen = 0, block = content.blocks.findIndex((b) => (seen += countWords(b.s)) > ((book.progress?.percent || 0) / 100) * total);
  if (block < 0) block = content.blocks.length - 1;
  await db.put("books", Object.assign(book, { view: "text", pageTotal: book.pages, pages: 0, blockCount: content.blocks.length, progress: { ...book.progress, block } }));
}
async function switchView(book, extra) {
  await flushProgress();
  const content = await db.get("content", book.id);
  if (!book.pages) {
    const problem = await toPages(book, content, extra);
    if (problem) { toast(problem, "error"); return; }
  } else await toText(book, content);
  await db.put("books", Object.assign(book, { picked: true }));
  if (R) R.dirty = false;
  route();
}

async function renderReader(id) {
  const book = await db.get("books", id);
  const content = book && (await db.get("content", id));
  if (book && !content && book.source === "online") { // for example after restoring a backup
    const o = (await knownBooks()).find((x) => "online-" + x.id === id);
    if (o) { await openOnline(o); if (await db.get("content", id)) return route(); location.hash = "#/library"; return; }
  }
  if (!book || !content) { toast(T("That book isn't in your library anymore.")); location.hash = "#/library"; return; }
  if (!content.pdf && ["online", "file"].includes(book.source)) { // books from before version 32 get their missing titles
    const at = location.hash, fixed = await repair(content.blocks).catch(() => null);
    if (location.hash !== at) return;
    if (fixed) {
      content.blocks = fixed.blocks;
      Object.assign(book, { sections: buildSections(fixed.blocks), blockCount: fixed.blocks.length, progress: { ...book.progress, block: fixed.place(book.progress?.block || 0) } });
      await db.put("content", content);
    }
  }
  book.lastOpenedAt = Date.now();
  db.put("books", book);
  if (book.pages && !content.pdf && content.blocks.length) { // the pages are gone, the text is still here
    const count = content.blocks.length;
    Object.assign(book, { progress: samePlace(book, count), blockCount: count, pages: 0 });
  }
  // Pages come first, unless the reader chose the text of this book.
  const extra = book.source === "school" && schoolBook(book.catalogId)?.pages, here = location.hash;
  // On a phone the pages of a built-in book are too small to read, so its text comes first there.
  const small = extra && onPhone() && !book.picked && content.blocks.length > 0;
  if (small && book.pages) { await toText(book, content); if (location.hash !== here) return; }
  if (!small && !book.pages && book.view !== "text" && content.blocks.length && (content.pdf || extra)) {
    await toPages(book, content, extra);
    if (location.hash !== here) return;
  }
  if (book.pages && content.pdf) return renderPages(book, content.pdf, book.lang !== "tr" && content.blocks.length > 0, viewButton(book, content));
  const translate = book.lang !== "tr"; // Turkish books are only for reading
  const blocks = content.blocks;
  const before = new Array(blocks.length + 1);
  before[0] = 0;
  for (let i = 0; i < blocks.length; i++) before[i + 1] = before[i] + countWords(blocks[i].s);
  let sections = book.source === "school" && book.sections?.length ? book.sections : buildSections(blocks);
  // `toc` is the list of chapters. In a play the scenes of an act are laid out together, as one of the `sections`.
  const toc = sections, names = isPlay(toc) ? speakers(blocks) : null;
  if (names) sections = joinScenes(toc, (from, to) => { let n = 0; for (let i = from; i < to; i++) n += blocks[i].s.length; return n; });

  R = { book, blocks, before, sections, toc, names, sec: 0, pendingSecs: 0, lastActivity: Date.now() };

  const tocSel = h("select", { class: "toc", "aria-label": T("Chapter") }, toc.map((s, i) => h("option", { value: String(i) }, s.title)));
  tocSel.addEventListener("change", () => { endTurn(); const at = toc[+tocSel.value].start; showSection(sections.findIndex((s) => at >= s.start && at < s.end), { i: at, off: 0 }); });
  const typeBtn = h("button", { class: "icon-btn", "aria-label": T("Theme and text size"), html: I.type });
  const typePanel = h("div", { class: "type-panel card", hidden: true }, themePicker(), sizeSlider(),
    h("label", { class: "field" }, h("span", {}, T("Line spacing")),
      h("input", { type: "range", min: 1.3, max: 2.1, step: 0.05, value: String(lineSpace()), oninput: (e) => { settings.lineHeight = +e.target.value; saveSettings(); } })));
  typeBtn.addEventListener("click", () => { typePanel.hidden = !typePanel.hidden; });
  const wordsLink = schoolBook(book.catalogId)?.words ? h("a", { class: "icon-btn", href: "#/class/" + book.catalogId, "aria-label": T("Class words for this book"), html: I.toc }) : null;

  const pctEl = h("span", { class: "pct" }, "0%"), switcher = viewButton(book, content); // on phones it sits at the bottom, so that the title fits
  // One page at a time: `flow` holds the chapter, `article` is the sheet of paper around it.
  const flow = h("div", { class: "flow" }), leafHead = h("div", { class: "leaf-head", "aria-hidden": "true" }, h("span"), h("span")), leafNo = h("div", { class: "leaf-no" }, h("span"), h("span"));
  const article = h("article", { class: "page", lang: book.lang, id: "page" }, leafHead, flow, leafNo), bookEl = h("div", { class: "book" }, article), stage = h("div", { class: "stage" }, bookEl);
  const barFill = h("span");
  const prevBtn = h("button", { class: "btn small", onclick: () => flip(-1) }, icon("prev"), T("Previous"));
  const nextBtn = h("button", { class: "btn small", onclick: () => flip(1) }, T("Next"), icon("next"));
  const selBtn = h("button", { class: "btn primary sel-btn", hidden: true }, T("Translate selection"));

  view.append(h("div", { class: "reader flip" },
    h("header", { class: "rbar" },
      h("a", { class: "icon-btn", href: book.source === "text" ? "#/texts" : "#/library", "aria-label": book.source === "text" ? "Back to texts" : T("Back to library"), html: I.back }),
      h("div", { class: "rtitle" }, h("strong", {}, book.title), tocSel),
      translate ? tapButtons() : null, onPhone() ? null : switcher, wordsLink, typeBtn, pctEl),
    typePanel,
    stage,
    h("nav", { class: "secnav", "aria-label": T("Pages") }, prevBtn, h("div", { class: "bar thin" }, barFill), onPhone() ? switcher : null, nextBtn),
    selBtn));
  R.els = { tocSel, stage, bookEl, article, flow, leafHead, leafNo, pctEl, barFill, prevBtn, nextBtn, selBtn };
  R.pager = makePages(flow);
  R.splits = splitsWords(book.lang);

  // start where the reader left off
  const startBlock = book.progress?.block || 0;
  let startSec = sections.findIndex((s) => startBlock >= s.start && startBlock < s.end);
  if (startSec < 0) startSec = 0;
  const within = book.progress?.within;
  showSection(startSec, startBlock > sections[startSec].start || within?.off ? { i: Math.max(startBlock, sections[startSec].start), off: within?.block === startBlock ? within.off : 0 } : null);

  // interactions
  const onAct = () => { if (R) R.lastActivity = Date.now(); };
  const selecting = () => { const sel = getSelection(); return !!sel && !sel.isCollapsed && sel.toString().trim().length > 1; };
  // A tap on the text looks up a word. A tap beside it flips the page, or closes what is open.
  let busy = false;
  stage.addEventListener("pointerdown", () => { busy = !sheet.hidden || !typePanel.hidden || selecting(); });
  stage.addEventListener("click", (e) => {
    typePanel.hidden = true;
    if (flow.contains(e.target)) { if (translate) onTextClick(e); return; }
    if (busy) { closeSheet(); return; }
    const r = flow.getBoundingClientRect();
    if (e.clientX < r.left) flip(-1); else if (e.clientX > r.right) flip(1);
  });
  const stopControls = pageControls(stage, (d) => { typePanel.hidden = true; flip(d); }, { onAct, swipe: () => !selecting() });
  flow.addEventListener("scroll", () => { if (R?.pager.settle()) { R.place = R.pager.place(); updateProgress(); } });
  // The pages are made again when the screen, the text size or the font changes.
  let again = 0;
  const redo = () => { closeSheet(); endTurn(); cancelAnimationFrame(again); again = requestAnimationFrame(relayout); };
  const onFont = () => relayout(); // the word window can load a font too, so it stays open
  let size = stage.clientWidth + "x" + stage.clientHeight;
  const watch = new ResizeObserver(() => { const now = stage.clientWidth + "x" + stage.clientHeight; if (now !== size) { size = now; redo(); } });
  watch.observe(stage);
  typePanel.addEventListener("input", redo);
  document.fonts?.addEventListener?.("loadingdone", onFont);
  const onSel = () => {
    const sel = getSelection();
    const ok = translate && sel && !sel.isCollapsed && article.contains(sel.anchorNode) && sel.toString().trim().length > 1;
    selBtn.hidden = !ok;
  };
  selBtn.addEventListener("mousedown", (e) => e.preventDefault());
  selBtn.addEventListener("click", () => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().replace(/\s+/g, " ").trim();
    const range = sel.getRangeAt(0).cloneRange();
    selBtn.hidden = true;
    openPhrase(text, range);
  });
  window.addEventListener("pointerdown", onAct);
  document.addEventListener("selectionchange", onSel);
  const stopClock = readingClock();

  cleanup = () => {
    stopClock();
    cancelAnimationFrame(again); watch.disconnect();
    document.fonts?.removeEventListener?.("loadingdone", onFont);
    window.removeEventListener("pointerdown", onAct);
    stopControls();
    document.removeEventListener("selectionchange", onSel);
    flushProgress();
    if (HL) { CSS.highlights.delete("lu-active"); CSS.highlights.delete("lu-saved"); }
    R = null;
  };
}

/** Counts reading time and saves the place now and then. Returns a function that stops it. */
function readingClock() {
  const timer = setInterval(tick, 5000), onHide = () => { if (document.visibilityState === "hidden") flushProgress(); };
  document.addEventListener("visibilitychange", onHide);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onHide); };
}

/** The reader for books shown as their real PDF pages, which turn like the pages of a book. With `tap`, words on the page can be looked up. */
async function renderPages(book, pdf, tap = false, switcher = null) {
  const count = book.pages, here = location.hash;
  // `at` is the page the reader is on, `open` what lies open: one page, or two with null for an empty half.
  let tapCount = 0, at = Math.min(count - 1, book.progress?.block || 0), open = [at], size = null, pages = null, over = false, busy = false, saveSoon = 0;
  R = { book, pendingSecs: 0, lastActivity: Date.now() };
  const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]; // zoom: 1 = as wide as the screen
  const smaller = h("button", { class: "btn small", "aria-label": T("Zoom out"), onclick: () => step(-1) }, "−"), bigger = h("button", { class: "btn small", "aria-label": T("Zoom in"), onclick: () => step(1) }, "+");
  const fitBtn = h("button", { class: "btn small fit", onclick: () => zoomTo(settings.zoom === "page" ? 1 : "page") });
  const pageSel = h("select", { class: "toc", "aria-label": T("Page") }, Array.from({ length: count }, (_, i) => h("option", { value: String(i) }, T("{0} of {1}", i + 1, count))));
  const pctEl = h("span", { class: "pct" }, "0%"), barFill = h("span"), loading = h("p", { class: "loading pdf-loading" }, T("Opening the pages"));
  const paper = h("div", { class: "pdf-paper" + (tap ? " tap" : ""), lang: book.lang }), bookEl = h("div", { class: "book", hidden: true }, paper), stage = h("div", { class: "stage pdf-stage" }, loading, bookEl);
  const prevBtn = h("button", { class: "btn small", onclick: () => flipTo(-1) }, icon("prev"), T("Previous")), nextBtn = h("button", { class: "btn small", onclick: () => flipTo(1) }, T("Next"), icon("next"));
  view.append(h("div", { class: "reader flip" },
    h("header", { class: "rbar" }, h("a", { class: "icon-btn", href: "#/library", "aria-label": T("Back to library"), html: I.back }), h("div", { class: "rtitle" }, h("strong", {}, book.title), pageSel), tap ? tapButtons() : null, onPhone() ? null : switcher, tap && schoolBook(book.catalogId)?.words ? h("a", { class: "icon-btn", href: "#/class/" + book.catalogId, "aria-label": T("Class words for this book"), html: I.toc }) : null, pctEl),
    stage, h("nav", { class: "secnav pages-nav", "aria-label": T("Pages") }, prevBtn, h("div", { class: "bar thin" }, barFill), h("div", { class: "zoom", role: "group", "aria-label": T("Zoom") }, smaller, fitBtn, bigger), onPhone() ? switcher : null, nextBtn)));

  const shown = () => open.filter((i) => i != null);
  /** Lays the pages at `at` open in the right size and has them drawn. */
  const layout = () => {
    if (!pages || over) return;
    const st = getComputedStyle(stage), W = Math.floor(stage.offsetWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)), H = Math.floor(stage.offsetHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom));
    size = pdfSize(W, H, pages.slots[at].ratio, settings.zoom === "page" ? "page" : +settings.zoom || 1);
    const { per, page, height, scale } = size, box = page / height;
    open = openAt(at, count, per);
    paper.classList.toggle("spread", per === 2);
    bookEl.classList.toggle("only-right", open[0] == null); bookEl.classList.toggle("only-left", per === 2 && open[1] == null);
    paper.style.width = page * per + "px"; paper.style.height = height + "px";
    stage.classList.toggle("fits", page * per <= W && height <= H + 1);
    paper.replaceChildren(...open.map((i) => {
      if (i == null) return h("div", { class: "half none" });
      const { el, ratio } = pages.slots[i]; // a page of another shape is fitted into its half
      el.style.width = Math.min(1, ratio / box) * 100 + "%"; el.style.height = Math.min(1, box / ratio) * 100 + "%";
      return h("div", { class: "half" }, el);
    }));
    fitBtn.textContent = Math.round(scale * 100) + "%";
    fitBtn.setAttribute("aria-label", settings.zoom === "page" ? T("Fit the width of the screen") : T("Show the whole page"));
    fitBtn.title = fitBtn.getAttribute("aria-label");
    smaller.disabled = scale <= STEPS[0]; bigger.disabled = scale >= STEPS.at(-1);
    const seen = shown(), near = [1, 2, -1, -2].slice(0, per === 2 ? 4 : 3).map((d) => (d > 0 ? seen.at(-1) : seen[0]) + d).filter((i) => i >= 0 && i < count && (per === 2 || Math.abs(i - at) === 1));
    pages.show(seen, near, page);
    mark();
  };
  const mark = () => {
    const seen = shown(), last = seen.at(-1) === count - 1, pct = last ? 100 : (at / count) * 100, p = R.book.progress;
    if (p.block !== at || p.percent !== pct) { p.block = at; p.percent = pct; R.dirty = true; }
    if (pct === 100 && !p.finishedAt) { p.finishedAt = Date.now(); R.dirty = true; }
    pctEl.textContent = Math.round(pct) + "%"; barFill.style.width = pct + "%"; pageSel.value = String(at); prevBtn.disabled = seen[0] === 0; nextBtn.disabled = last;
    clearTimeout(saveSoon);
    saveSoon = setTimeout(() => { if (!over && R?.dirty) { R.dirty = false; db.put("books", R.book).catch(() => {}); } }, 400);
  };
  const flipTo = (d) => {
    const seen = shown(), next = d > 0 ? seen.at(-1) + 1 : seen[0] - 1;
    if (!pages || next < 0 || next >= count) return;
    closeSheet();
    turnPage(bookEl, paper, d, () => { at = size.per === 2 ? openAt(next, count, 2).find((i) => i != null) : next; layout(); });
    stage.scrollTop = 0;
  };
  // Zooming keeps the middle of the screen where it is.
  const zoomTo = (z) => {
    if (!pages) return;
    const fx = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth, fy = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    settings.zoom = z; saveSettings(); closeSheet(); endTurn(); layout();
    stage.scrollLeft = fx * stage.scrollWidth - stage.clientWidth / 2; stage.scrollTop = fy * stage.scrollHeight - stage.clientHeight / 2;
  };
  const step = (d) => { const z = size?.scale || 1, next = d > 0 ? STEPS.find((x) => x > z + 0.01) : STEPS.findLast((x) => x < z - 0.01); if (next) zoomTo(next); };
  const onAct = () => { if (R) R.lastActivity = Date.now(); };
  const put = (el, boxes, cls) => boxes.map((b) => { const m = h("span", { class: "pdf-mark " + cls, style: { left: b.left * 100 + "%", top: b.top * 100 + "%", width: (b.right - b.left) * 100 + "%", height: (b.bottom - b.top) * 100 + "%" } }); el.append(m); return m; });
  // Words saved from any book get a dotted line, as in the text view.
  const underline = async (i) => {
    const words = await pages.words(i), s = pages.slots[i], keys = await savedKeys();
    if (over || !s.canvas) return;
    s.el.querySelectorAll(".pdf-mark.saved").forEach((m) => m.remove());
    put(s.el, words.find((w) => keys.has(w.toLowerCase())), "saved");
  };
  if (tap) R.markSaved = () => pages?.slots.forEach((s, i) => { if (s.canvas) underline(i).catch(console.error); });
  /** Looks up what was tapped. Returns false if there is no word at that place. */
  const lookUp = async (e, el) => {
    const r = el.getBoundingClientRect(), i = +el.dataset.i, tapped = ++tapCount, stale = () => over || tapped !== tapCount || !el.isConnected;
    const found = (await pages.words(i)).hit((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (stale()) return true;
    const whole = settings.tapMode === "sentence";
    if (!found || (!whole && !found.word)) return false;
    const [before, after] = await Promise.all([found.first ? pages.words(i - 1) : null, found.last ? pages.words(i + 1) : null]);
    if (stale()) return true;
    const { sentence, at: start } = joinPages(found, before, after);
    let marks = [];
    // behaves like a text range for the popup
    const range = { paint() { marks = put(el, whole ? found.sentenceBoxes : found.wordBoxes, "active"); }, getBoundingClientRect: () => { const a = marks.map((m) => m.getBoundingClientRect()), left = Math.min(...a.map((x) => x.left)), top = Math.min(...a.map((x) => x.top)), right = Math.max(...a.map((x) => x.right)), bottom = Math.max(...a.map((x) => x.bottom)); return { left, top, right, bottom, width: right - left, height: bottom - top }; } };
    highlightRange(range);
    if (whole) openSentence(sentence, range); else openWord(found.word, sentence, range.getBoundingClientRect(), start);
    return true;
  };
  // A tap on a word looks it up. A tap near the left or right edge turns the page, or closes what is open.
  stage.addEventListener("pointerdown", () => { busy = !sheet.hidden; });
  stage.addEventListener("click", async (e) => {
    if (!pages) return;
    const el = e.target.closest(".pdf-page"), wasBusy = busy;
    if (tap && el && (await lookUp(e, el))) return;
    if (over) return;
    if (wasBusy) { closeSheet(); return; }
    const r = stage.getBoundingClientRect(), b = paper.getBoundingClientRect(), left = Math.max(r.left, b.left), right = Math.min(r.right, b.right), edge = (right - left) * (tap ? 0.12 : 0.3);
    if (e.clientX < left + edge) flipTo(-1); else if (e.clientX > right - edge) flipTo(1);
  });
  // On a zoomed page a swipe or the wheel moves the page instead, as long as it is bigger than the screen.
  const stopControls = pageControls(stage, flipTo, { onAct, swipe: () => stage.scrollWidth <= stage.clientWidth + 2, wheel: () => stage.scrollHeight <= stage.clientHeight + 2 });
  pageSel.addEventListener("change", () => { closeSheet(); endTurn(); at = +pageSel.value; layout(); stage.scrollTop = 0; });
  let was = "";
  const watch = new ResizeObserver(() => { const now = stage.offsetWidth + "x" + stage.offsetHeight; if (now !== was) { was = now; closeSheet(); endTurn(); layout(); } });
  watch.observe(stage);
  const stopClock = readingClock();
  window.addEventListener("pointerdown", onAct);
  cleanup = () => {
    over = true; stopClock(); stopControls(); watch.disconnect(); clearTimeout(saveSoon); pages?.close();
    window.removeEventListener("pointerdown", onAct);
    flushProgress();
    R = null;
  };
  try {
    const loaded = await loadPages(pdf, { onDrawn: (i) => { if (tap) underline(i).catch(console.error); }, onShape: () => layout() });
    if (over) return loaded.close();
    pages = loaded; loading.remove(); bookEl.hidden = false; layout();
  } catch (e) {
    if (over || location.hash !== here) return;
    console.error(e); loading.className = "error pdf-loading"; loading.textContent = T("The pages of this PDF can't be shown.");
  }
}

/** Opens a chapter. `where` is a paragraph { i, off }, "end" for its last page, or null for its first. */
function showSection(i, where = null) {
  const s = R.sections[i];
  R.sec = i;
  closeSheet();
  const { flow } = R.els, { names } = R;
  flow.textContent = "";
  flow.classList.toggle("verse", R.blocks.slice(s.start, s.end).some((b) => b.s.includes("\n")));
  flow.classList.toggle("play", !!names);
  for (let k = s.start; k < s.end; k++) {
    const b = R.blocks[k];
    flow.append(h(b.h ? "h2" : "p", { class: b.h ? null : /^[*·•⁂~#\s–—-]{1,12}$/.test(b.s) ? "sep" : b.g ? "gap" : names && k > s.start && R.blocks[k - 1].h && b.s.length < 160 ? "cast" : null, dataset: { i: String(k) } },
      !names || b.h ? b.s : pieces(b.s, names).map(([text, kind]) => (kind ? h(kind === "who" ? "b" : "i", {}, text) : text))));
  }
  if (i === R.sections.length - 1) flow.append(h("div", { class: "endnav" }, T("End of the book.")));
  paintSaved();
  layoutBook();
  R.pager.go(where === "end" ? R.pager.count - 1 : where ? R.pager.viewOfPlace(where.i, where.off) : 0);
  R.place = where?.i != null ? where : R.pager.place();
  updateProgress();
}
/** Sizes the paper for this screen and lays the text out on it. */
function layoutBook() {
  const { stage, article } = R.els, st = getComputedStyle(stage);
  const { per, page, height, margin } = bookSize(Math.floor(stage.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)), Math.floor(stage.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom)));
  article.classList.toggle("spread", per === 2);
  article.style.width = page * per + "px"; article.style.height = height + "px";
  article.style.setProperty("--margin", margin + "px");
  // Even line ends need words that can be split, or lines long enough to hide the gaps.
  article.classList.toggle("even", R.splits || (page - 2 * margin) / (textSize() * 0.48) > 46);
  R.pager.layout(per, page - 2 * margin, 2 * margin);
}
/** One page forward (1) or back (-1), into the next chapter if needed. */
function flip(d) {
  if (!R?.pager) return;
  const { pager } = R;
  if (pager.at + d >= 0 && pager.at + d < pager.count) {
    closeSheet();
    turnPage(R.els.bookEl, R.els.article, d, () => { pager.go(pager.at + d); R.place = pager.place(); updateProgress(); });
  } else if (R.sections[R.sec + d]) { closeSheet(); turnPage(R.els.bookEl, R.els.article, d, () => showSection(R.sec + d, d < 0 ? "end" : null)); }
}
/** After turning the iPad or changing the text size: new pages, same place. */
function relayout() {
  if (!R?.pager) return;
  layoutBook();
  R.pager.go(R.pager.viewOfPlace(R.place.i, R.place.off));
  updateProgress();
}

function topOffset() {
  const bar = $(".rbar");
  return bar ? bar.getBoundingClientRect().bottom : 0;
}

let saveSoon = 0;
function updateProgress() {
  if (!R?.pager) return;
  const { pager, place, els } = R, last = pager.at === pager.count - 1, lastSec = R.sec === R.sections.length - 1;
  const total = R.before[R.before.length - 1] || 1;
  // The last page counts as read, and part of a long paragraph counts in part.
  const words = last ? R.before[R.sections[R.sec].end] : R.before[place.i] + (R.before[place.i + 1] - R.before[place.i]) * (place.off / (R.blocks[place.i].s.length || 1));
  const pct = last && lastSec ? 100 : (words / total) * 100;
  const p = R.book.progress || (R.book.progress = { block: 0, percent: 0, seconds: 0 });
  p.block = place.i;
  p.within = { block: place.i, off: place.off }; // only counts while `block` is the same
  p.percent = pct;
  if (pct >= 99.5 && !p.finishedAt) p.finishedAt = Date.now();
  els.pctEl.textContent = Math.round(pct) + "%";
  els.barFill.style.width = pct + "%";
  // Page numbers, and on top the book on the left page and the chapter on the right one. A chapter starts without them.
  const scene = Math.max(0, R.toc.findLastIndex((s) => s.start <= place.i)), title = R.toc[scene].title;
  els.tocSel.value = String(scene);
  const first = pager.at * pager.per + 1, nos = els.leafNo.children, heads = els.leafHead.children;
  nos[0].textContent = `${first} / ${pager.sheets}`;
  nos[1].textContent = pager.per === 2 && first < pager.sheets ? `${first + 1} / ${pager.sheets}` : "";
  heads[0].textContent = pager.at === 0 ? "" : pager.per === 2 ? R.book.title : title;
  heads[1].textContent = pager.at === 0 || pager.per === 1 ? "" : title;
  els.prevBtn.disabled = pager.at === 0 && R.sec === 0;
  els.nextBtn.disabled = last && lastSec;
  R.dirty = true;
  // Save the place soon after a turn, also when the app is closed right away.
  clearTimeout(saveSoon);
  saveSoon = setTimeout(() => { if (R?.pager && R.dirty) { R.dirty = false; db.put("books", R.book).catch(() => {}); } }, 400);
}

async function tick() {
  if (!R) return;
  if (document.visibilityState !== "visible" || Date.now() - R.lastActivity > 90000) return;
  R.book.progress.seconds = (R.book.progress.seconds || 0) + 5;
  R.pendingSecs += 5;
  R.dirty = true;
  if (R.pendingSecs >= 15) flushProgress();
}
async function flushProgress() {
  if (!R) return;
  const secs = R.pendingSecs;
  R.pendingSecs = 0;
  if (R.dirty) { R.dirty = false; await db.put("books", R.book).catch(() => {}); }
  if (secs > 0) {
    const k = today();
    const row = (await db.get("days", k).catch(() => null)) || { date: k, seconds: 0 };
    row.seconds += secs;
    await db.put("days", row).catch(() => {});
  }
}

async function savedKeys() {
  const lang = R?.book.lang;
  return new Set((await db.getAll("words")).filter((w) => w.lang === lang && !/\s/.test(w.key)).map((w) => w.key));
}
async function paintSaved() {
  if (R?.markSaved) return R.markSaved();
  if (!HL || !R?.els || R.book.lang === "tr") return;
  const keys = await savedKeys();
  if (!R?.els) return;
  const ranges = [];
  if (keys.size) {
    for (const el of R.els.article.querySelectorAll("[data-i]")) {
      const text = el.textContent;
      WORD_RE.lastIndex = 0;
      let m;
      while ((m = WORD_RE.exec(text))) {
        if (keys.has(m[0].toLowerCase())) {
          ranges.push(rangeIn(el, m.index, m.index + m[0].length));
        }
      }
    }
  }
  CSS.highlights.set("lu-saved", new Highlight(...ranges));
}

// --- tapping text
let activeMark = null;
function highlightRange(range) {
  clearHighlight();
  if (range.paint) { range.paint(); return; } // a place on a real page
  if (HL) CSS.highlights.set("lu-active", new Highlight(range));
  else {
    const m = h("mark", { class: "lu-active" });
    try { range.surroundContents(m); activeMark = m; } catch (e) { /* skip highlight */ }
  }
}
function clearHighlight() {
  document.querySelectorAll(".pdf-mark.active").forEach((m) => m.remove());
  if (HL) { CSS.highlights.delete("lu-active"); return; }
  if (activeMark && activeMark.parentNode) {
    const p = activeMark.parentNode;
    p.replaceChild(document.createTextNode(activeMark.textContent), activeMark);
    p.normalize();
  }
  activeMark = null;
}
function caretAt(x, y) {
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  }
  return null;
}
function rangeContains(range, x, y) {
  for (const r of range.getClientRects()) {
    if (x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) return true;
  }
  return false;
}

function onTextClick(e) {
  const sel = getSelection();
  if (sel && !sel.isCollapsed && sel.toString().trim().length > 1) return; // selection is handled by the floating button
  if (!HL) clearHighlight();
  const hit = caretAt(e.clientX, e.clientY);
  if (!hit || hit.node.nodeType !== 3) { closeSheet(); return; }
  const el = hit.node.parentElement && hit.node.parentElement.closest("[data-i]");
  if (!el) { closeSheet(); return; }
  const text = el.textContent, offset = offsetIn(el, hit.node, hit.offset);
  if (offset < 0) { closeSheet(); return; }
  const sentence = sentenceInBlocks(R.blocks, +el.dataset.i, offset);
  if (settings.tapMode === "sentence") {
    const r = rangeIn(el, sentence.start, Math.min(sentence.end, text.length));
    if (!rangeContains(r, e.clientX, e.clientY)) { closeSheet(); return; }
    highlightRange(r);
    openSentence(sentence.full, r);
    return;
  }
  const w = wordAt(text, offset);
  if (!w) { closeSheet(); return; }
  const r = rangeIn(el, w.start, w.end);
  if (!rangeContains(r, e.clientX, e.clientY)) { closeSheet(); return; }
  const anchorRect = r.getBoundingClientRect();
  highlightRange(r);
  openWord(w.word, sentence.full, anchorRect, w.start - sentence.start + sentence.front);
}

// ---------------------------------------------------------------- lookup sheet
const sheet = $("#sheet");
let lookupToken = 0;

function closeSheet() {
  sheet.hidden = true;
  sheet.textContent = "";
  lookupToken++;
  clearHighlight();
}
const phone = () => window.matchMedia("(max-width: 700px)").matches;
/** Puts the window where it doesn't cover the tapped word: below it, or above it when the word is low on the screen. The side depends only on the word, so the window doesn't jump while it fills. */
function placeSheet(rect) {
  const small = phone(), vh = window.innerHeight, vw = document.documentElement.clientWidth, gap = 10;
  const want = Math.round(small ? vh * 0.62 : Math.min(vh * 0.7, 560));
  const below = rect ? vh - rect.bottom - gap : want, above = rect ? rect.top - gap : 0;
  const under = below >= Math.min(want, 400) || below >= above;
  const height = Math.min(want, Math.max(240, (under ? below : above) - (small ? 0 : 8)));
  sheet.dataset.phone = small;
  sheet.style.maxHeight = height + "px";
  sheet.style.left = sheet.style.top = sheet.style.bottom = sheet.style.width = "";
  sheet.classList.toggle("bottom", (small || !rect) && under);
  sheet.classList.toggle("top", small && !under);
  if (small || !rect) return;
  const left = rect.left - 20, right = vw - rect.right - 20, beside = Math.max(left, right);
  if (Math.max(below, above) < 240 && beside >= 260) { // a phone on its side: next to the word
    const wide = Math.min(380, beside);
    Object.assign(sheet.style, { width: wide + "px", left: (right >= left ? rect.right + 10 : rect.left - 10 - wide) + "px", top: "8px", maxHeight: vh - 16 + "px" });
    return;
  }
  const w = sheet.offsetWidth;
  sheet.style.left = Math.min(Math.max(12, rect.left + rect.width / 2 - w / 2), vw - w - 12) + "px";
  if (under) sheet.style.top = Math.max(8, Math.min(rect.bottom + gap, vh - height - 8)) + "px";
  else sheet.style.bottom = Math.max(8, Math.min(vh - rect.top + gap, vh - height - 8)) + "px"; // grows upwards from the word
}
function errorText(e) {
  if (e instanceof QuotaError) return T("Today's free online translations are used up. Download the on-device translator in Settings to keep going.");
  return e.message || T("Couldn't translate this right now.");
}
function engineNote(engine) {
  const ai = engine === "ai" || engine === "book", warn = R?.book.lang === "de" && (ai || engine === "device") ? T("Heads up: the AI can mess up, especially with old German books") : "";
  return [engine === "device" ? T("Translated on your device") : engine === "online" ? T("Translated online by MyMemory") : ai && !warn ? T("Translated by AI, can contain mistakes") : "", warn].filter(Boolean).join(". ");
}

let targetChanged = () => {}; // keeps the button in the reader's top bar up to date
/** Turkish or English, right in the window. `again` opens the same word or sentence in the other language. */
function targetSwitch(again) {
  return h("div", { class: "to-lang", role: "group", "aria-label": T("Translate into") }, h("span", { "aria-hidden": "true" }, T("Translate into")), ["tr", "en"].map((t) =>
    h("button", { "aria-pressed": String(settings.target === t), onclick: () => { if (settings.target === t) return; chooseTarget(t); targetChanged(); again(); } }, LANG_NAMES[t])));
}
function sheetFrame(titleNode, onSpeak, again) {
  sheet.textContent = "";
  const body = h("div", { class: "sheet-body" });
  sheet.append(
    h("div", { class: "sheet-head" }, titleNode,
      onSpeak ? h("button", { class: "icon-btn", "aria-label": T("Read aloud"), html: I.speak, onclick: onSpeak }) : null,
      h("button", { class: "icon-btn close", "aria-label": T("Close"), html: I.close, onclick: closeSheet })),
    targetSwitch(again), body);
  sheet.hidden = false;
  return body;
}

async function listNames() {
  const lists = (await db.getAll("lists")).map((l) => l.name);
  if (!lists.includes("My words")) lists.unshift("My words");
  return lists;
}

const plainName = (s) => s.trim().toLocaleLowerCase(locale());
/** Makes a list and returns its name. If there already is one with this name, that one is used. */
async function makeList(name) {
  const old = (await listNames()).find((n) => [n, listLabel(n)].some((x) => plainName(x) === plainName(name)));
  if (old) return old;
  await db.put("lists", { name: name.trim(), createdAt: Date.now() });
  return name.trim();
}
const canName = (s) => !!s.trim() && ![plainName("All"), plainName(T("All"))].includes(plainName(s)); // "All" is the tab with every word
/** Asks for the name of a new list. Returns the list, or "" if the reader changed their mind. */
async function askNewList(label) {
  const input = h("input", { class: "wide", placeholder: T("New list name"), "aria-label": T("New list name"), maxlength: 40, autocomplete: "off" });
  const answer = dialog(T("New list"), input, [{ label: T("Cancel"), value: "" }, { label, value: "ok", class: "primary" }]);
  const ok = input.closest("dialog").querySelector(".primary"), check = () => { ok.disabled = !canName(input.value); };
  input.addEventListener("input", check);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ok.click(); } });
  check();
  return (await answer) === "ok" ? makeList(input.value) : "";
}
/** The choices of a list menu, with "+ New list" at the end. */
const listOptions = (lists, chosen) => [...lists.map((n) => h("option", { value: n, selected: n === chosen }, listLabel(n))), h("option", { value: "", "data-new": "1" }, T("+ New list"))];
const wantsNew = (sel) => !!sel.selectedOptions[0]?.dataset.new;

async function saveControls(getEntry) {
  const lists = await listNames();
  if (!lists.includes(settings.lastList)) settings.lastList = "My words";
  const sel = h("select", { class: "list-sel", "aria-label": T("Word list") }, listOptions(lists, settings.lastList));
  const btn = h("button", { class: "btn primary small save" }, icon("star"), T("Save"));
  let savedId = null;
  async function refresh() {
    const e = getEntry();
    const all = await db.getAll("words");
    const hit = all.find((w) => w.key === e.key && w.bookId === e.bookId && w.list === sel.value);
    savedId = hit ? hit.id : null;
    btn.classList.toggle("on", !!savedId);
    btn.lastChild.textContent = savedId ? T("Saved") : T("Save");
  }
  sel.addEventListener("change", async () => {
    if (!wantsNew(sel)) { settings.lastList = sel.value; saveSettings(); refresh(); return; }
    sel.value = settings.lastList;
    const name = await askNewList(T("Create and save"));
    if (!name) return;
    settings.lastList = name; saveSettings();
    sel.replaceChildren(...listOptions(await listNames(), name));
    await refresh();
    if (!savedId) btn.click();
  });
  btn.addEventListener("click", async () => {
    if (savedId) {
      await db.del("words", savedId);
      toast(T("Removed from {0}", listLabel(sel.value)));
    } else {
      const e = getEntry();
      await db.put("words", { ...e, id: db.uid(), list: sel.value, addedAt: Date.now() });
      toast(T("Saved to {0}", listLabel(sel.value)));
    }
    await refresh();
    paintSaved();
  });
  refresh();
  return h("div", { class: "save-row" }, btn, sel);
}

const GENDER = { m: "der", f: "die", n: "das" };
const plainKey = (s) => s.toLowerCase().replace(/^sich /, "");
async function classHit(...forms) {
  const list = await classList(R?.book.catalogId);
  if (!list) return null;
  const keys = new Set(forms.filter(Boolean).map(plainKey));
  return list.words.find((x) => keys.has(plainKey(x.w))) || null;
}
function whyText(r) {
  if (r.kind === "separable") return T("Separable verb: “{0} … {1}” belongs together.", r.parts[0], r.parts[1]);
  if (r.kind === "compound") return T("Put together from {0}.", r.parts.map((p) => p.lemma).join(" + "));
  if (r.kind === "suffix") return T("Base form worked out from the word's endings.");
  if (r.kind === "old") return T("Older spelling or form.");
  return "";
}

async function openWord(typed, sentence, rect, at = null, choice = null, asked = false) {
  const token = ++lookupToken;
  const startAt = at, src = R.book.lang, tgt = settings.target, student = R.book.source === "text", original = sentence;
  let word = typed, full = sentence, fix = null, meant = "";
  // Classmates make typos, so their sentences are corrected first. Books are left as printed.
  if (student && choice !== typed) {
    try {
      const c = await correct(full, src);
      if (token !== lookupToken) return;
      const pos = at ?? full.indexOf(typed);
      fix = c.fixes.find((f) => f.at === pos) || null;
      at = shift(c.fixes, pos); full = c.text;
      if (choice) { full = full.slice(0, at) + choice + full.slice(at + (fix?.sure ? fix.to : typed).length); word = choice; }
      else if (fix?.sure) word = fix.to;
      if (c.text !== sentence || choice) meant = full;
    } catch (e) { console.error(e); }
  }
  // "As written" was chosen: keep the word, but still offer the way back.
  if (student && choice === typed) { fix = await fixWord(typed, src).catch(() => null); if (token !== lookupToken) return; }
  const shown = sentence; sentence = full;
  sentence = sentence.replace(/^[–—-]\s*/, "");
  const entry = {
    key: typed.toLowerCase(), word, lemma: "", pos: "", tr: "", def: "", sentence, sentenceTr: "", uncertain: false,
    bookId: R.book.id, bookTitle: R.book.title, lang: src, target: tgt,
  };
  const posEl = h("span", { class: "pos" });
  const body = sheetFrame(h("div", { class: "sheet-title" }, h("span", { class: "w", lang: src }, word), posEl), () => speak(word, src), () => openWord(typed, original, rect, startAt, choice, ctxTr.asked));
  const mainEl = h("div", { class: "meaning" }, h("p", { class: "loading" }, T("Looking up…")));
  const extraEl = h("div", { class: "extra" });
  const ctxTr = h("div", { class: "ctx-tr" });
  const note = h("p", { class: "source-note" });
  const notes = new Set();
  const addNote = (t) => { if (t) { notes.add(t); note.textContent = [...notes].join(". "); } };
  const pick = (w, label = w) => h("button", { class: "btn small", onclick: () => openWord(typed, original, rect, startAt, w) }, label);
  const hint = h("div", { class: "typo" });
  const drawHint = (f) => {
    hint.textContent = "";
    if (word !== typed) hint.append(h("p", {}, f?.kind === "slang" ? null : f?.kind === "caps" ? "Nouns need a capital: " : T("Written as "), f?.kind === "caps" ? null : h("s", { lang: src }, typed), f?.kind === "slang" ? ` is short for “${f.word}”` : f?.kind === "caps" ? h("b", { lang: src }, word) : T(", probably means {0}", word)));
    const options = [...new Set([...(f?.options || []), ...(word !== typed && f?.kind === "typo" ? [typed] : [])])].filter((w) => w !== word);
    if (f?.kind === "typo" && options.length) hint.append(h("div", { class: "typo-row" }, h("span", { class: "fine" }, word === typed ? T("Did you mean") : T("Or")), options.map((w) => pick(w))));
    hint.hidden = !hint.childNodes.length;
  };
  drawHint(fix);
  body.append(hint, mainEl, extraEl, await saveControls(() => entry),
    h("div", { class: "ctx" }, h("p", { class: "ctx-src", lang: src }, shown.replace(/^[–—-]\s*/, "")), meant ? h("p", { class: "fine", lang: src }, "Corrected: " + sentence) : null, src === tgt ? null : ctxTr), note);
  if (token !== lookupToken) return;
  placeSheet(rect);

  if (src !== tgt) {
    const show = () => translateInto(ctxTr, sentence, src, tgt, token, (r) => { entry.sentenceTr = r.text; addNote(engineNote(r.engine)); }, () => placeSheet(rect));
    ctxTr.append(h("button", { class: "btn small ctx-btn", onclick: () => { ctxTr.asked = true; show(); } }, T("Translate sentence")));
    // Shown right away if it costs nothing: finished translations, or the translator on the device where no better one exists.
    if (asked) { ctxTr.asked = true; show(); }
    else if (settings.sentenceToo) (async () => {
      const free = await readyTranslation(sentence, src, tgt, bookTranslations(tgt)) || (!cloudFits(src, tgt) || settings.cloud === false) && await engine.missingMB(src, tgt) === 0;
      if (free && token === lookupToken && !ctxTr.run) show();
    })().catch(() => {});
  }

  const offline = ["de", "en", "tr"].includes(src);
  if (fix?.kind === "slang" && !choice) {
    entry.tr = tgt === "tr" ? fix.slang.tr : fix.slang.en; entry.pos = "slang"; posEl.textContent = posLabel(entry.pos);
    mainEl.replaceChildren(h("p", { class: "main-tr", lang: tgt }, entry.tr)); placeSheet(rect);
    return;
  }
  let found = null, failed = null;
  try {
    if (src === "de" || src === "tr") found = await lookup(word, src, full, at);
    else if (!(src === "en" && tgt === "tr")) {
      const d = await lookupWord(word, src);
      if (d) { const list = d.lemmaEntries.length ? d.lemmaEntries : d.entries; found = { lemma: d.lemma, entries: list.map((e) => ({ word: d.lemma, pos: e.pos.toLowerCase(), gender: "", defs: e.defs })), kind: "exact", uncertain: false, others: [] }; }
    }
  } catch (e) { failed = e; }
  let turkish = [];
  if (tgt === "tr" && (src === "de" || src === "en")) {
    try { turkish = found?.tr || await toTurkish(found?.lemma || word, src); } catch (e) { failed = e; }
  }
  if (token !== lookupToken) return;
  const name = isName(found) || (src === "en" && !turkish.length && !failed && looksLikeName(word, full, at));
  if (name && tgt === "tr" && !turkish.length) turkish = ["özel isim"]; // nothing to look up, and nothing to ask the AI
  const inClass = await classHit(word, found?.lemma, ...(src === "en" ? englishStems(word) : []));
  if (token !== lookupToken) return;

  // In a book a suggestion appears only when the word is unknown.
  if (!student && !found && !turkish.length && offline) { const f = await fixWord(word, src).catch(() => null); if (token !== lookupToken) return; if (f?.kind === "typo") drawHint({ ...f, sure: false }); }
  mainEl.textContent = "";
  let guessed = !!found?.uncertain;
  if (found) {
    const first = found.entries[0];
    entry.pos = found.kind === "compound" ? "noun" : first.pos;
    posEl.textContent = posLabel(entry.pos);
    const article = src === "de" && first.pos === "noun" ? GENDER[first.gender] : "";
    if (found.lemma !== word || article) mainEl.append(h("p", { class: "lemma" }, T("Base form: "), h("b", { lang: src }, (article ? article + " " : "") + found.lemma)));
    entry.lemma = (article ? article + " " : "") + found.lemma;
    if (entry.lemma === word) entry.lemma = "";
  }
  if (inClass) {
    const t = tgt === "tr" ? inClass.tr : inClass.en;
    mainEl.append(h("p", { class: "main-tr" }, t), h("p", { class: "tag-class" }, T("On your class list")));
    entry.tr = t; guessed = false;
    if (!entry.pos) { entry.pos = inClass.pos; posEl.textContent = posLabel(entry.pos); }
  }
  const defs = !found ? [] : found.kind === "compound"
    ? found.parts.map((p) => `${p.lemma}: ${p.entries[0].defs[0]}`)
    : [...new Set(found.entries.flatMap((e, i) => e.defs.slice(0, i ? 2 : 3)))].slice(0, 5);
  if (defs.length) entry.def = defs.slice(0, 2).join("; ");
  if (!entry.tr && turkish.length) { entry.tr = turkish.slice(0, 3).join(", "); mainEl.append(h("p", { class: "main-tr", lang: "tr" }, entry.tr)); }
  if (defs.length && (tgt === "en" || src === tgt)) {
    if (!entry.tr) entry.tr = found.kind === "compound" ? defs.join(" + ") : defs[0];
    mainEl.append(h("ol", { class: "senses" }, defs.map((d) => h("li", {}, d))));
  }
  if (defs.length && tgt !== "en" && src !== tgt) extraEl.append(h("p", { class: "fine" }, h("b", {}, T("English: ")), entry.def));
  // The dictionary has no meaning in this language: the AI is asked, once for everyone.
  const missing = !entry.tr && src !== tgt;
  let fromAI = false;
  const doubtBox = () => {
    // The base form may be the mistake, so the word is sent as it stands in the book. Only split verbs and compounds go in their full form.
    const ask = !found ? word : ["separable", "compound"].includes(found.kind) ? found.lemma : /^\p{Lu}/u.test(word) && /^\p{Ll}/u.test(found.lemma) ? word[0].toLowerCase() + word.slice(1) : word;
    const box = h("div", { class: "doubt" }), btn = h("button", { class: "linklike", type: "button", onclick: async () => {
      box.replaceChildren(h("p", { class: "loading" }, T("Asking the AI…"))); placeSheet(rect);
      const r = await explainWord(ask, src, tgt, settings, () => token === lookupToken);
      if (token !== lookupToken) return;
      if (!r) box.replaceChildren(h("p", { class: "fine" }, aiLimited() && navigator.onLine ? T("Today's AI limit is used up. Try again later.") : T("The AI can't be reached right now. Try again later.")));
      else if (!r.meaning) box.replaceChildren(h("p", { class: "fine" }, T("The AI doesn't know a better meaning. It may be a name.")));
      else {
        const before = entry.tr, saved = before ? (await db.getAll("words")).filter((x) => x.key === entry.key && x.lang === src && x.target === tgt && x.tr === before) : [];
        entry.tr = r.meaning; entry.uncertain = false;
        const other = r.base.toLowerCase() !== (entry.lemma || word).toLowerCase().replace(/^(der|die|das|sich) /, "");
        if (other) { entry.lemma = r.base.toLowerCase() === word.toLowerCase() ? "" : r.base; entry.def = ""; }
        // Already saved with the wrong meaning: corrected too, unless the student has rewritten it.
        for (const x of saved) await db.put("words", { ...x, tr: entry.tr, lemma: entry.lemma, def: entry.def, uncertain: false });
        box.classList.add("answer");
        box.replaceChildren(h("p", { class: "small-label" }, T("According to the AI")), h("p", { class: "main-tr", lang: tgt }, r.meaning), other && entry.lemma ? h("p", { class: "lemma" }, T("Base form: "), h("b", { lang: src }, r.base)) : "");
        addNote(engineNote("ai"));
      }
      placeSheet(rect);
    } }, T("Wrong meaning?"));
    box.append(btn);
    return box;
  };
  if (missing) {
    const sure = found && (!found.uncertain || found.kind === "compound"), base = sure ? found.lemma : word;
    let r = null, err = null, info = null;
    if (!name && cloudFits(src, tgt)) {
      const line = settings.cloud && navigator.onLine ? h("p", { class: "loading" }, T("Asking the AI…")) : null;
      if (line) { mainEl.append(line); placeSheet(rect); }
      info = await explainWord(base, src, tgt, settings, () => token === lookupToken);
      if (token !== lookupToken) return;
      line?.remove();
      if (!info && line && aiLimited()) addNote(T("Today's AI limit is used up, so this is only the dictionary"));
    }
    if (info?.meaning) {
      entry.tr = info.meaning;
      if (!sure) { // the dictionary had no base form, or only a guess
        const plain = (x) => plainKey(x).replace(/^(der|die|das|to|sich) /, "");
        if (found && plain(info.base) !== plain(found.lemma)) { extraEl.textContent = ""; entry.def = ""; entry.pos = ""; posEl.textContent = ""; found = null; }
        mainEl.querySelector(".lemma")?.remove();
        entry.lemma = info.base.toLowerCase() === word.toLowerCase() ? "" : info.base;
        if (entry.lemma) mainEl.append(h("p", { class: "lemma" }, T("Base form: "), h("b", { lang: src }, info.base)));
        guessed = false;
      }
      mainEl.append(h("p", { class: "main-tr", lang: tgt }, info.meaning));
      addNote(engineNote("ai")); fromAI = true;
    } else {
      // The small model invents words, so it is only asked when nothing else has an answer.
      if (!defs.length && !info) {
        const line = h("p", { class: "loading" }, T("Translating…"));
        mainEl.append(line);
        try { r = await translate(base, src, tgt, settings, { local: true }); } catch (e) { err = e; }
        line.remove();
      }
      if (token !== lookupToken) return;
      if (r) { entry.tr = r.text; guessed = true; mainEl.append(h("p", { class: "main-tr", lang: tgt }, r.text)); addNote(engineNote(r.engine)); }
      else if (defs.length) entry.tr = defs[0];
      else if (failed && !navigator.onLine) mainEl.append(h("p", { class: "err" }, T("This part of the dictionary isn't on your device yet. Connect once, or download everything in Settings.")));
      else mainEl.append(h("p", {}, T("Not in the dictionary. It may be a name.")), err instanceof NeedsDownload ? h("p", { class: "fine" }, T("Translating the whole sentence can help.")) : "");
    }
  } else if (!entry.tr && !defs.length) mainEl.append(h("p", {}, failed ? T("The dictionary couldn't be reached.") : T("Not in the dictionary. It may be a name.")));

  entry.uncertain = guessed;
  // The dictionary can be wrong. The AI is asked only when a student taps this, and its answer is kept for everyone.
  if (src !== tgt && cloudFits(src, tgt) && settings.cloud && !fromAI && !name && (turkish.length || defs.length) && !inClass) extraEl.append(doubtBox());
  if (found && whyText(found)) extraEl.append(h("p", { class: "fine" }, whyText(found)));
  if (guessed) mainEl.prepend(h("p", { class: "unsure" }, T("Best guess, check it against the sentence")));
  if (found?.others.length) {
    extraEl.append(h("div", { class: "others" }, h("span", { class: "fine" }, T("Could also be")), found.others.map((o) => h("details", {}, h("summary", { lang: src }, o.lemma), h("p", {}, o.entries[0].defs.slice(0, 2).join("; "))))));
  }
  if (found) addNote(T("Dictionary: Wiktionary") + (turkish.length ? T(" and FreeDict") : ""));
  else if (turkish.length) addNote(T("Dictionary: FreeDict"));
  if (!offline) addNote(T("Looked up online"));
  placeSheet(rect);
}

/** Finished translations that come with the open book. */
const bookTranslations = (tgt) => (R?.book.source === "school" && schoolBook(R.book.catalogId)?.translations?.[tgt]) || null;

/** Puts a translation into `box`, or offers the download that makes it possible. */
async function translateInto(box, text, src, tgt, token, onDone, onLayout, opts = {}) {
  const run = box.run = (box.run || 0) + 1, old = () => token !== lookupToken || run !== box.run;
  const again = (o) => () => translateInto(box, text, src, tgt, token, onDone, onLayout, o);
  const online = () => h("button", { class: "btn small ghost", onclick: again({ online: true }) }, T("Translate online once"));
  const line = h("p", { class: "loading" }, T("Translating…"));
  box.replaceChildren(line);
  let stop = null;
  if (opts.download) { // only the first time: the files stay on the device
    const bar = h("span");
    line.textContent = T("Getting the translator ready…");
    stop = engine.onDownload((mb, all) => {
      line.textContent = mb >= all * 0.97 ? T("Almost ready…") : T("Getting the translator ready: {0} of {1} MB", Math.floor(mb), all);
      bar.style.width = Math.min(100, (100 * mb) / all) + "%";
    });
    box.append(h("div", { class: "bar thin" }, bar), h("p", { class: "fine" }, T("Only the first time. After that, sentences are translated right away, also offline.")), online(), h("p", { class: "fine" }, T("Online sends this sentence to MyMemory.")));
    onLayout();
  }
  try {
    const r = await translate(text, src, tgt, settings, { ...opts, file: bookTranslations(tgt) });
    if (old()) return;
    box.replaceChildren(h("p", { lang: tgt }, r.text));
    const backup = cloudFits(src, tgt) && settings.cloud && (r.engine === "device" || r.engine === "online");
    if (r.uncertain || backup) box.append(h("p", { class: "unsure" }, backup ? aiLimited() ? T("Today's AI limit is used up, so this is less exact. Try again later.") : T("Less exact: the better translator can't be reached right now") : T("Translated through English, so details can be wrong")));
    onDone(r);
  } catch (e) {
    if (old()) return;
    if (e instanceof NeedsDownload) {
      if (!navigator.connection?.saveData) return again({ download: true, mb: e.mb })();
      box.replaceChildren(h("p", { class: "fine" }, T("Sentences are translated on your device after one download of about {0} MB. Use Wi-Fi if you can.", e.mb)),
        h("div", { class: "row-actions" }, h("button", { class: "btn small primary", onclick: again({ download: true, mb: e.mb }) }, T("Download")), online()),
        h("p", { class: "fine" }, T("Online sends this sentence to MyMemory.")));
    } else box.replaceChildren(h("p", { class: "err" }, errorText(e)), h("div", { class: "row-actions" }, h("button", { class: "btn small", onclick: again(opts) }, T("Try again")), opts.online || !navigator.onLine ? null : online()));
  } finally { stop?.(); }
  onLayout();
}

async function openSentence(text, range) {
  return openText(text.replace(/^[–—-]\s*/, ""), range, "Sentence");
}
async function openPhrase(text, range) {
  if (text.length > 1200) text = text.slice(0, 1200);
  return openText(text, range, "Selection");
}
async function openText(text, range, label) {
  if (!R) return;
  if (range) highlightRange(range);
  const token = ++lookupToken;
  const src = R.book.lang, tgt = settings.target;
  const rect = range ? range.getBoundingClientRect() : null;
  const entry = { key: text.toLowerCase(), word: text, lemma: "", pos: label.toLowerCase(), tr: "", def: "", sentence: text, sentenceTr: "", uncertain: false, bookId: R.book.id, bookTitle: R.book.title, lang: src, target: tgt };
  const body = sheetFrame(h("div", { class: "sheet-title" }, h("span", { class: "label" }, T(label))), () => speak(text, src), () => openText(text, range, label));
  const out = h("div", { class: "main-tr" });
  const note = h("p", { class: "source-note" });
  body.append(h("p", { class: "ctx-src big", lang: src }, text), src === tgt ? h("p", { class: "fine" }, T("This book is already in {0}. Choose the other language above to translate it.", LANG_NAMES[tgt])) : out, await saveControls(() => entry), note);
  if (token !== lookupToken) return;
  placeSheet(rect);
  if (src === tgt) return;
  await translateInto(out, text, src, tgt, token, (r) => { entry.tr = entry.sentenceTr = r.text; entry.uncertain = !!r.uncertain; note.textContent = engineNote(r.engine); }, () => placeSheet(rect));
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden && !document.querySelector("dialog[open]")) closeSheet(); });
document.addEventListener("pointerdown", (e) => {
  if (sheet.hidden) return;
  if (sheet.contains(e.target) || (e.target.closest && e.target.closest("#page, .sel-btn, .pdf-paper.tap, dialog"))) return;
  closeSheet();
});
window.addEventListener("resize", () => { if (!sheet.hidden && sheet.dataset.phone !== String(phone())) placeSheet(null); });

// ---------------------------------------------------------------- words
const wordsState = { kind: "words", list: "All", book: "", q: "" };

async function renderWords() {
  const lists = await listNames();
  const saved = (await db.getAll("words")).sort((a, b) => b.addedAt - a.addedAt);
  const sentences = wordsState.kind === "sentences", all = saved.filter((w) => isSentence(w) === sentences);
  const books = await db.getAll("books");
  const titles = Object.fromEntries(books.map((b) => [b.id, b.title]));
  if (wordsState.list !== "All" && !lists.includes(wordsState.list)) wordsState.list = "All";

  const wrap = h("div", { class: "wrap" });
  const filtered = () => all.filter((w) =>
    (wordsState.list === "All" || w.list === wordsState.list) &&
    (!wordsState.book || w.bookId === wordsState.book) &&
    (!wordsState.q || (w.word + " " + w.lemma + " " + w.tr).toLowerCase().includes(wordsState.q.toLowerCase())));

  const kinds = h("div", { class: "kinds", role: "tablist", "aria-label": T("Words or sentences") }, [["words", "Words"], ["sentences", "Sentences"]].map(([id, name]) =>
    h("button", { role: "tab", "aria-selected": String(wordsState.kind === id), onclick: () => { const y = scrollY; wordsState.kind = id; route().then(() => scrollTo(0, y)); } }, T(name), " ", h("span", { class: "count" }, String(saved.filter((w) => isSentence(w) === (id === "sentences")).length)))));
  const chips = h("div", { class: "chips", role: "tablist", "aria-label": T("Lists") });
  const drawChips = () => {
    chips.textContent = "";
    ["All", ...lists].forEach((n) => {
      const count = n === "All" ? all.length : all.filter((w) => w.list === n).length;
      chips.append(h("button", { class: "chip-btn", role: "tab", "aria-selected": wordsState.list === n ? "true" : "false", onclick: () => { wordsState.list = n; route(); } }, listLabel(n), h("span", { class: "count" }, String(count))));
    });
    const input = h("input", { class: "new-list", placeholder: T("New list name"), "aria-label": T("New list name"), maxlength: 40 });
    const add = h("button", { class: "chip-btn add" }, T("+ New list"));
    add.addEventListener("click", async () => {
      if (input.hidden) { input.hidden = false; input.focus(); return; }
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      if (!canName(name)) { input.select(); return; }
      wordsState.list = settings.lastList = await makeList(name);
      saveSettings();
      route();
    });
    input.hidden = true;
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") add.click(); });
    chips.append(add, input);
  };
  drawChips();

  const search = h("input", { type: "search", placeholder: T(wordsState.kind === "sentences" ? T("Search sentences") : T("Search words")), "aria-label": T(wordsState.kind === "sentences" ? T("Search sentences") : T("Search words")), value: wordsState.q });
  const bookSel = h("select", { "aria-label": T("Filter by book") }, h("option", { value: "" }, T("All books")),
    books.map((b) => h("option", { value: b.id, selected: b.id === wordsState.book }, b.title)));
  const listEl = h("ul", { class: "wordlist" });
  const countEl = h("p", { class: "fine" });

  const draw = () => {
    const items = filtered();
    countEl.textContent = T(items.length === 1 ? T("{0} entry") : T("{0} entries"), items.length);
    listEl.textContent = "";
    if (!items.length) {
      listEl.append(h("li", { class: "empty-li" }, all.length ? T("Nothing matches these filters.") : sentences ? T("No saved sentences yet. While reading, switch from Word to Sentence at the top, tap a sentence and press Save.") : T("No saved words yet. While reading, tap a word and press Save.")));
      return;
    }
    for (const w of items) {
      const move = h("select", { "aria-label": T("Move to list") }, listOptions(lists, w.list));
      move.addEventListener("change", async () => {
        let to = move.value;
        if (wantsNew(move)) { move.value = w.list; to = await askNewList(T("Create and move")); if (!to) return; }
        w.list = to; await db.put("words", w); toast(T("Moved to {0}", listLabel(w.list))); route(); });
      const del = h("button", { class: "icon-btn", "aria-label": T("Delete {0}", w.word), html: I.close });
      del.addEventListener("click", async () => { await db.del("words", w.id); toast(T("Deleted “{0}”", w.word)); route(); });
      listEl.append(h("li", { class: "wcard" },
        h("div", { class: "wtop" },
          h("span", { class: "w", lang: w.lang }, w.word),
          w.lemma ? h("span", { class: "lem", lang: w.lang }, w.lemma) : null,
          w.pos ? h("span", { class: "pos" }, posLabel(w.pos.toLowerCase())) : null,
          h("span", { class: "spacer" }),
          h("button", { class: "icon-btn", "aria-label": T("Read aloud"), html: I.speak, onclick: () => speak(w.word, w.lang) }),
          del),
        w.tr ? h("p", { class: "tr", lang: w.target }, w.tr) : null,
        w.uncertain ? h("p", { class: "unsure" }, T("Best guess")) : null,
        w.sentence && w.sentence !== w.word ? h("p", { class: "sent", lang: w.lang }, w.sentence) : null,
        w.sentenceTr && w.sentenceTr !== w.tr ? h("p", { class: "sent-tr", lang: w.target }, w.sentenceTr) : null,
        h("div", { class: "wmeta" }, h("span", {}, titles[w.bookId] || w.bookTitle || ""), h("span", {}, new Date(w.addedAt).toLocaleDateString(locale())), move)));
    }
  };
  search.addEventListener("input", () => { wordsState.q = search.value; draw(); });
  bookSel.addEventListener("change", () => { wordsState.book = bookSel.value; draw(); });

  const inList = all.filter((w) => wordsState.list === "All" || w.list === wordsState.list);
  const dueNow = queue(inList).length;
  const practise = wordsState.kind !== "sentences" ? null : h("a", { class: "btn primary", href: `#/practice/${wordsState.list === "All" ? "" : encodeURIComponent(wordsState.list)}//${wordsState.kind}` }, T(wordsState.kind === "sentences" ? T("Practise sentences") : T("Practise words")) + (dueNow ? ` (${dueNow})` : ""));
  const withLists = catalog.books.filter((c) => c.words);
  const exportBtn = h("button", { class: "btn" }, T("Export CSV"));
  exportBtn.addEventListener("click", () => {
    const items = filtered();
    if (!items.length) { toast(T("Nothing to export yet")); return; }
    // A leading = + - @ would run as a formula in Excel, so it gets an apostrophe.
    const q = (s) => `"${String(s || "").replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [[T("Word"), T("Base form"), T("Translation"), T("Sentence"), T("Sentence translation"), T("Book"), T("List"), T("Added")].map(q).join(",")];
    items.forEach((w) => rows.push([w.word, w.lemma, w.tr, w.sentence, w.sentenceTr, titles[w.bookId] || w.bookTitle, w.list, new Date(w.addedAt).toISOString().slice(0, 10)].map(q).join(",")));
    download(`leselupe-${wordsState.list === "All" ? "" : wordsState.list.replace(/\W+/g, "-") + "-"}${wordsState.kind}.csv`, "﻿" + rows.join("\n"), "text/csv;charset=utf-8");
  });
  const deleteList = wordsState.list !== "All" && wordsState.list !== "My words"
    ? h("button", { class: "btn ghost danger", onclick: async (e) => {
        const b = e.currentTarget;
        if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = T("Tap again: everything in it moves to My words"); return; }
        for (const w of saved.filter((x) => x.list === wordsState.list)) { w.list = "My words"; await db.put("words", w); }
        await db.del("lists", wordsState.list);
        wordsState.list = "All";
        route();
      } }, T("Delete list"))
    : null;

  const played = { id: wordsState.list === "All" ? "all" : "list:" + wordsState.list, cards: usable((await meaningsIn(saved.filter((w) => w.tr && !isSentence(w) && (wordsState.list === "All" || w.list === wordsState.list)), settings.target, classList)).filter(Boolean).map(fromSaved)) };
  // Without enough words of their own, students play with the first class list.
  const spareList = withLists.length && await classList(withLists[0].id);
  const spare = spareList ? { id: "class:" + withLists[0].id, name: withLists[0].title, cards: usable(spareList.words.map((x) => fromClass(x, spareList.lang, settings.target))) } : null;
  const learn = all.filter((w) => !isSentence(w) && (wordsState.list === "All" || w.list === wordsState.list));
  wrap.append(
    h("div", { class: "head-row" }, h("div", {}, h("h1", {}, T("Words")), h("p", { class: "lede" }, T("Everything you saved, with the sentence it came from."))),
      ),
    h("section", { class: "class-row" }, h("h2", { class: "shelf-title" }, T("Word games")),
      scoreCard(h, await score()), gameTiles(played, { words: learn, spare }),
      played.cards.length || spare ? h("p", {}, h("a", { href: "#/play/" + encodeURIComponent(played.cards.length ? played.id : spare.id) }, T("Choose other words"))) : null),
    withLists.length ? h("section", { class: "class-row" }, h("h2", { class: "shelf-title" }, T("Class word lists")), h("div", { class: "class-links" }, withLists.map((c) =>
      h("a", { class: "class-link card", href: "#/class/" + c.id }, cover(c, "tiny"), h("span", {}, h("strong", { lang: c.lang }, c.title), h("span", { class: "fine" }, shelves.find((s) => s.id === c.grade)?.name || "")))))) : null,
    h("h2", { class: "shelf-title" }, T("Your words and sentences")),
    kinds, chips, h("div", { class: "row-actions list-actions" }, practise, exportBtn, deleteList),
    h("div", { class: "filters" }, search, bookSel, countEl),
    listEl);
  view.append(wrap);
  draw();
}

// ---------------------------------------------------------------- class word lists
async function renderClass(id) {
  const c = schoolBook(id), list = await classList(id);
  if (!list) { view.append(h("div", { class: "wrap" }, h("p", { class: "error" }, T("This word list couldn't be loaded.")))); return; }
  const listName = `${c.title} (class)`, all = await db.getAll("words");
  const have = new Set(all.filter((w) => w.list === listName).map((w) => w.key));
  const make = (x) => ({ id: db.uid(), key: x.w.toLowerCase(), word: x.w, lemma: "", pos: x.pos, tr: settings.target === "tr" ? x.tr : x.en, def: "", sentence: "", sentenceTr: "", uncertain: false, bookId: "class-" + id, bookTitle: c.title, lang: list.lang, target: settings.target, list: listName, addedAt: Date.now() });
  const add = async (items) => { await db.put("lists", { name: listName, createdAt: Date.now() }); await db.putMany("words", items.map(make)); };
  const missing = () => list.words.filter((x) => !have.has(x.w.toLowerCase()));
  const addAll = h("button", { class: "btn" });
  const label = () => { const n = missing().length; addAll.textContent = n ? T("Add {0} words to my flashcards", n) : T("All added"); addAll.disabled = !n; };
  const rows = h("ul", { class: "classlist" });
  const draw = () => {
    label();
    rows.replaceChildren(...list.words.map((x) => {
      const on = have.has(x.w.toLowerCase());
      return h("li", {}, h("div", { class: "cw" }, h("b", { lang: list.lang }, x.w), h("span", { class: "pos" }, posLabel(x.pos))),
        h("div", { class: "ct" }, h("span", { lang: "en" }, x.en), h("span", { lang: "tr" }, x.tr)),
        h("button", { class: "icon-btn" + (on ? " on" : ""), disabled: on, "aria-label": on ? T("{0} is saved", x.w) : T("Save {0}", x.w), html: I.star, onclick: async () => { await add([x]); have.add(x.w.toLowerCase()); draw(); } }));
    }));
  };
  addAll.addEventListener("click", async () => { const m = missing(); await add(m); m.forEach((x) => have.add(x.w.toLowerCase())); toast(T("{0} words added. Practise them under Words.", m.length)); draw(); });
  view.append(h("div", { class: "wrap" },
    h("a", { class: "backlink", href: "#/words" }, icon("back"), T("Words")),
    h("div", { class: "head-row" }, h("div", {}, h("h1", { lang: c.lang }, c.title), h("p", { class: "lede" }, T("{0} words for this book. This is a first draft that no teacher has checked yet.", list.words.length))), h("div", { class: "row-actions" }, h("a", { class: "btn primary", href: "#/play/" + encodeURIComponent("class:" + id) }, T("Play games")), addAll)), rows));
  draw();
}

// ---------------------------------------------------------------- flashcards
// ---------------------------------------------------------------- texts by students
// Stored like books (source "text"), so the reader, words, stats and backups work the same way.
const bodyOf = (blocks) => blocks.map((b) => b.s).join("\n");
const toBlocks = (text) => text.split("\n").map((s) => ({ h: 0, s }));
const sharedOf = async (b) => ({ title: b.title, by: b.author, lang: b.lang, text: bodyOf((await db.get("content", b.id))?.blocks || []) });
async function saveText(t, own) {
  for (const b of await db.getAll("books")) if (b.source === "text" && b.title === t.title && (await sharedOf(b)).text === t.text) return b.id;
  return saveNewBook({ title: t.title, author: t.by, lang: t.lang, blocks: toBlocks(t.text) }, { source: "text", own });
}
const langSelect = (value, auto) => h("select", {}, auto ? h("option", { value: "" }, "Detect automatically") : null, TEXT_LANGS.map((l) => h("option", { value: l, selected: l === value }, LANG_NAMES[l])));

async function renderTexts() {
  const texts = (await db.getAll("books")).filter((b) => b.source === "text").sort((a, b) => b.addedAt - a.addedAt);
  const words = await db.getAll("words");
  const paste = h("input", { placeholder: "Paste a link from a classmate", "aria-label": "Link from a classmate", autocomplete: "off" });
  const open = () => {
    const code = findCode(paste.value);
    if (code) location.hash = "#/t/" + code; else { toast("That isn't a Leselupe text link.", "error"); paste.focus(); }
  };
  paste.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
  paste.addEventListener("paste", () => setTimeout(() => { if (findCode(paste.value)) open(); }));
  const row = (b) => {
    const mine = words.filter((w) => w.bookId === b.id), due = queue(mine).length, pct = Math.round(b.progress?.percent || 0);
    return h("li", {},
      h("a", { class: "text-main", href: "#/read/" + encodeURIComponent(b.id) }, cover(b, "tiny"),
        h("span", { class: "now-text" }, h("strong", { lang: b.lang }, b.title),
          h("span", { class: "fine" }, [b.author && `by ${b.author}`, T("{0} words", b.totalWords), pct >= 99 ? "finished" : pct ? T("{0}% read", pct) : "new"].filter(Boolean).join(", ")))),
      h("div", { class: "row-actions" },
        h("a", { class: "btn small", href: "#/textwords/" + encodeURIComponent(b.id) }, T("Words")),
        due ? h("a", { class: "btn small", href: "#/practice//" + encodeURIComponent(b.id) }, `Practise ${due}`) : null,
        h("button", { class: "btn small", onclick: () => shareText(b) }, "Share"),
        h("button", { class: "icon-btn", "aria-label": T("Options for {0}", b.title), html: I.more, onclick: () => textOptions(b) })));
  };
  view.append(h("div", { class: "wrap" },
    h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Texts"), h("p", { class: "lede" }, "Stories, essays and poems by students. Read them, tap the words, share your own.")),
      h("a", { class: "btn primary", href: "#/addtext" }, icon("plus"), "Add a text")),
    h("div", { class: "search-row" }, paste, h("button", { class: "btn", onclick: open }, "Open")),
    texts.length ? h("ul", { class: "textlist" }, texts.map(row))
      : h("div", { class: "empty" }, h("h2", {}, "No texts yet"), h("p", {}, "Add something you wrote and send the link to your class. When they open it, they can read it here and learn its words."))));
}

async function renderAddText(id) {
  const old = id ? await db.get("books", id) : null, now = old ? await sharedOf(old) : null;
  const title = h("input", { maxlength: 120, value: now?.title || "" });
  const by = h("input", { maxlength: 40, value: now ? now.by : settings.nick || "", placeholder: "Not your full name", autocomplete: "off" });
  const lang = langSelect(now?.lang, !now);
  const text = h("textarea", { rows: 12, spellcheck: true, value: now?.text || "", placeholder: "Write or paste the text here" });
  const count = h("p", { class: "fine num" });
  const recount = () => { const n = text.value.trim().length; count.textContent = `${n.toLocaleString("en")} of ${MAX_TEXT.toLocaleString("en")} characters`; count.classList.toggle("err", n > MAX_TEXT); };
  text.addEventListener("input", recount); recount();
  const file = h("input", { type: "file", accept: ".txt,.pdf,.epub,text/plain,application/pdf,application/epub+zip", hidden: true });
  file.addEventListener("change", async () => {
    const f = file.files[0]; file.value = "";
    if (!f) return;
    busy(T("Reading {0}…", f.name));
    try {
      const shared = /\.txt$/i.test(f.name) ? fromFile(await f.text()) : null;
      if (shared) { location.hash = "#/t/" + await encodeText(cleanText(shared)); return; }
      const b = await importFile(f, (m) => busy(m));
      text.value = bodyOf(b.blocks); if (!title.value) title.value = b.title;
      if (TEXT_LANGS.includes(b.lang)) lang.value = b.lang;
      recount();
    } catch (e) { toast(e.message, "error"); } finally { busy(null); }
  });
  const spelling = h("div", { class: "spelling", "aria-live": "polite" });
  const checkBtn = h("button", { class: "btn" }, "Check spelling");
  checkBtn.addEventListener("click", async () => {
    if (!text.value.trim()) { text.focus(); return; }
    checkBtn.disabled = true; spelling.replaceChildren(h("p", { class: "loading" }, "Checking the spelling"));
    try {
      const l = lang.value || await detectLanguage(text.value);
      const { fixes } = await correct(text.value.slice(0, MAX_TEXT), l), groups = new Map();
      for (const f of fixes) if (f.kind !== "slang" && !groups.has(f.from)) groups.set(f.from, f);
      const apply = (from, to) => { text.value = text.value.replace(new RegExp(`(?<![\\p{L}\\p{M}])${from.replace(/[-’']/g, "\\$&").replace(/\\(?=['’])/g, "")}(?![\\p{L}\\p{M}])`, "gu"), () => to); recount(); };
      const draw = () => {
        spelling.replaceChildren(groups.size ? h("p", {}, `${groups.size} possible ${groups.size === 1 ? "mistake" : "mistakes"} in ${LANG_NAMES[l]}. Tap the right word to replace it.`) : h("p", {}, `No mistakes found in ${LANG_NAMES[l]}. This only checks single words, not grammar.`),
          h("ul", {}, [...groups].map(([from, f]) => h("li", {}, h("s", { lang: l }, from), f.options.map((w) => h("button", { class: "btn small", lang: l, onclick: () => { apply(from, w); groups.delete(from); draw(); } }, w)), h("button", { class: "btn small ghost", onclick: () => { groups.delete(from); draw(); } }, "Ignore")))));
      };
      draw();
    } catch (e) { console.error(e); spelling.replaceChildren(h("p", { class: "err" }, "The dictionary isn't on this device yet. Connect to the internet and try again.")); }
    checkBtn.disabled = false;
  });
  const save = async () => {
    let t;
    try { t = cleanText({ title: title.value, by: by.value, lang: lang.value || await detectLanguage(text.value), text: text.value }); } catch (e) { toast(e.message, "error"); text.focus(); return; }
    settings.nick = t.by; saveSettings();
    if (old) {
      const blocks = toBlocks(t.text), changed = t.text !== now.text;
      Object.assign(old, { title: t.title, author: t.by, lang: t.lang });
      if (changed) {
        Object.assign(old, { sections: buildSections(blocks), blockCount: blocks.length, totalWords: blocks.reduce((n, b) => n + countWords(b.s), 0), progress: { ...old.progress, block: 0, percent: 0, finishedAt: null } });
        await db.put("content", { id, blocks });
      }
      await db.put("books", old);
    } else await saveText(t, true);
    toast(old ? T("Saved") : "Added to your texts");
    location.hash = "#/texts";
  };
  view.append(h("div", { class: "wrap narrow" },
    h("a", { class: "backlink", href: "#/texts" }, icon("back"), "Texts"),
    h("h1", {}, old ? "Edit text" : "Add a text"),
    h("div", { class: "fields" },
      h("label", { class: "field" }, h("span", {}, T("Title")), title),
      h("div", { class: "two" }, h("label", { class: "field" }, h("span", {}, "Nickname (optional)"), by), h("label", { class: "field" }, h("span", {}, T("Language of the text")), lang)),
      h("label", { class: "field" }, h("span", {}, T("Text")), text), count, h("div", { class: "row-actions" }, checkBtn), spelling,
      h("p", { class: "fine" }, "Only add texts you wrote yourself, or that the writer said you can share. The text stays on this device until you share it.")),
    h("div", { class: "row-actions" }, h("button", { class: "btn primary", onclick: save }, old ? T("Save") : "Add text"), old ? null : h("button", { class: "btn", onclick: () => file.click() }, "Fill in from a file"), file)));
}

// A text opened from a link: shown first, saved only when the reader wants it.
async function renderShared(code) {
  let t;
  try { t = await decodeText(code); }
  catch (e) { view.append(h("div", { class: "wrap narrow" }, h("h1", {}, "This text can't be opened"), h("p", {}, e.message), h("a", { class: "btn", href: "#/texts" }, "Go to Texts"))); return; }
  const lines = t.text.split("\n"), start = t.text.length > 700 ? t.text.slice(0, 700).replace(/\s+\S*$/, "") + " …" : t.text;
  view.append(h("div", { class: "wrap narrow" },
    h("p", { class: "fine" }, "A classmate shared this text with you"),
    h("h1", { lang: t.lang }, t.title),
    h("p", { class: "lede" }, [t.by && `by ${t.by}`, LANG_NAMES[t.lang], T("{0} words", lines.reduce((n, s) => n + countWords(s), 0))].filter(Boolean).join(", ")),
    h("div", { class: "row-actions" }, h("button", { class: "btn primary", onclick: async () => { const id = await saveText(t, false); location.replace("#/read/" + encodeURIComponent(id)); } }, "Add to my texts and read"), h("a", { class: "btn", href: "#/texts" }, "Not now")),
    h("div", { class: "excerpt", lang: t.lang }, start.split("\n").map((s) => h("p", {}, s))),
    h("p", { class: "fine" }, "Do you use Leselupe from your Home Screen? Copy the link you got, open Leselupe there and paste it under Texts. Safari and the Home Screen app keep separate libraries."),
    h("p", { class: "fine" }, "Texts come straight from other students. Nobody at Leselupe checks them.")));
}

async function shareText(b) {
  const t = await sharedOf(b), code = await encodeText(t);
  const url = location.href.split("#")[0] + "#/t/" + code, short = code.length <= MAX_LINK;
  const name = (t.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "text").slice(0, 50) + ".txt";
  const canFile = (() => { try { return !!navigator.canShare?.({ files: [new File(["x"], "x.txt", { type: "text/plain" })] }); } catch (e) { return false; } })();
  // Safari only allows sharing and copying directly inside the tap, so each button does its own work.
  const attempt = (job) => async () => {
    try { await job(); } catch (e) {
      if (e.name === "AbortError") return; // closed the share sheet
      if (short) await dialog("Copy this link", h("textarea", { rows: 5, readOnly: true, value: url, onclick: (ev) => ev.target.select() }), [{ label: "Done", class: "primary" }]);
      else download(name, toFile(t), "text/plain;charset=utf-8");
    }
  };
  const sendFile = attempt(async () => { if (canFile) await navigator.share({ files: [new File([toFile(t)], name, { type: "text/plain" })] }); else download(name, toFile(t), "text/plain;charset=utf-8"); });
  const copy = attempt(async () => { await navigator.clipboard.writeText(url); toast("Link copied. Send it to your classmates."); });
  const actions = [{ label: T("Cancel") }, { label: "Send as file", run: sendFile, class: short ? "" : "primary" }];
  if (short) actions.push({ label: "Copy link", run: copy, class: navigator.share ? "" : "primary" });
  if (short && navigator.share) actions.push({ label: "Send link", run: attempt(() => navigator.share({ title: t.title, url })), class: "primary" });
  await dialog(`Share “${t.title}”`, h("div", { class: "fields" },
    h("p", {}, short ? "The link contains the whole text. Anyone who has it can read the text and pass it on, and you can't take it back." : "This text is too long for a link, so it's sent as a file. Your classmate opens Texts, then Add a text, then Fill in from a file."),
    t.by ? h("p", { class: "fine" }, `It shows the name “${t.by}”.`) : null), actions);
}
async function textOptions(b) {
  const r = await dialog(b.title, h("p", { class: "fine" }, b.own ? "You added this text." : "This text came from a classmate."), [{ label: T("Delete"), value: "delete", class: "ghost danger" }, { label: T("Cancel") }, b.own ? { label: "Edit", value: "edit", class: "primary" } : null].filter(Boolean));
  if (r === "edit") location.hash = "#/addtext/" + encodeURIComponent(b.id);
  if (r !== "delete") return;
  if (await dialog("Delete this text?", h("p", {}, `“${b.title}” will be removed from this device. Saved words stay.`), [{ label: T("Cancel") }, { label: "Delete text", value: "yes", class: "primary danger-fill" }]) !== "yes") return;
  await db.del("books", b.id); await db.del("content", b.id);
  toast(T("Deleted “{0}”.", b.title)); route();
}

// Every word of a text that's in the dictionary, to pick the ones worth learning.
async function renderTextWords(id) {
  const b = await db.get("books", id), content = b && await db.get("content", id), here = location.hash;
  if (!content) { location.hash = "#/texts"; return; }
  const saved = new Set((await db.getAll("words")).filter((w) => w.bookId === id).map((w) => w.key));
  const status = h("p", { class: "loading" }, "Looking up the words");
  const rows = h("ul", { class: "classlist" });
  const practise = h("a", { class: "btn primary", href: "#/practice//" + encodeURIComponent(id), hidden: !saved.size }, "Practise saved words");
  view.append(h("div", { class: "wrap" },
    h("a", { class: "backlink", href: "#/texts" }, icon("back"), "Texts"),
    h("div", { class: "head-row" }, h("div", {}, h("h1", { lang: b.lang }, b.title), h("p", { class: "lede" }, "Tap the star next to every word you want to learn.")),
      h("div", { class: "row-actions" }, h("a", { class: "btn", href: "#/read/" + encodeURIComponent(id) }, "Read the text"), practise)), status, rows));
  if (b.lang === "en" && settings.target === "en") { status.className = ""; status.textContent = "This text is already in English. Choose Türkçe in Settings to see its words with a translation."; return; }
  let list;
  try { list = await textWords(content.blocks, b.lang, settings.target, (p) => { status.textContent = `Looking up the words, ${Math.round(p * 100)}%`; }); }
  catch (e) { console.error(e); status.className = "err"; status.textContent = "The dictionary isn't on this device yet. Connect to the internet and try again."; return; }
  if (location.hash !== here) return;
  status.className = "fine"; status.textContent = list.length ? `${list.length} words, in the order they appear` : "No dictionary words were found in this text.";
  rows.append(...list.map((x) => {
    const key = x.typed.toLowerCase(), star = h("button", { class: "icon-btn", html: I.star });
    const draw = () => { const on = saved.has(key); star.classList.toggle("on", on); star.disabled = on; star.setAttribute("aria-label", on ? T("{0} is saved", x.lemma) : T("Save {0}", x.lemma)); };
    star.addEventListener("click", async () => {
      if (saved.has(key)) return;
      saved.add(key); draw(); practise.hidden = false;
      await db.put("words", { id: db.uid(), key, word: x.word, lemma: x.lemma === x.word ? "" : x.lemma, pos: x.pos, tr: x.tr, def: x.def, sentence: x.sentence, sentenceTr: "", uncertain: x.unsure, bookId: id, bookTitle: b.title, lang: b.lang, target: settings.target, list: "My words", addedAt: Date.now() });
    });
    draw();
    return h("li", {}, h("div", { class: "cw" }, h("b", { lang: b.lang }, x.lemma), h("span", { class: "pos" }, x.fixed ? [x.pos, " written as ", h("s", { lang: b.lang }, x.fixed)] : x.pos)),
      h("div", { class: "ct" }, h("span", {}, x.tr), h("span", { class: "fine" }, [x.inEnglish ? "English only" : "", x.unsure ? "best guess" : ""].filter(Boolean).join(", "))), star);
  }));
}

// ---------------------------------------------------------------- word games
// A set is "all", "list:<name>", "book:<id>" or "class:<school book>"; class lists can be played without saving them first.
async function gameSets() {
  const saved = (await db.getAll("words")).filter((w) => w.tr && !isSentence(w)), words = (await meaningsIn(saved, settings.target, classList)).filter(Boolean), books = await db.getAll("books"), out = [];
  const add = (id, name, group, cards, extra = {}) => { const u = usable(cards); if (u.length) out.push({ id, name, group, cards: u, ...extra }); };
  add("all", T("All my words"), "Your words", words.map(fromSaved));
  for (const n of await listNames()) add("list:" + n, listLabel(n), "Your lists", words.filter((w) => w.list === n).map(fromSaved), { list: n });
  for (const b of books) add("book:" + b.id, b.title, "Words from a book", words.filter((w) => w.bookId === b.id).map(fromSaved));
  for (const c of catalog.books.filter((c) => c.words)) {
    const l = await classList(c.id);
    if (l) add("class:" + c.id, c.title, "Class word lists", l.words.map((x) => fromClass(x, l.lang, settings.target)));
  }
  out.leftOut = saved.length - words.length;
  return out;
}
// Quiz and Match need four words that share a language, for the wrong answers.
const groupsOfFour = (cards) => { const n = {}; for (const c of cards) n[c.lang + c.target] = (n[c.lang + c.target] || 0) + 1; return cards.filter((c) => n[c.lang + c.target] >= 4); };
const gameCards = (game, set) => (game.min > 1 ? groupsOfFour(set.cards) : set.cards);
/** The big buttons. `words` are the saved words for the flashcards, `spare` is played when there are too few words. */
function gameTiles(set, { words = null, spare = null } = {}) {
  const tile = (id, href, name, text, badge) => h(href ? "a" : "div", { class: `game-card g-${id}` + (href ? "" : " off"), href },
    h("span", { class: "game-art", html: ART[id] }), h("strong", {}, name), h("span", { class: "game-text" }, text), badge ? h("span", { class: "game-badge num" }, badge) : null);
  const due = words ? queue(words).length : 0, list = set.id.startsWith("list:") ? encodeURIComponent(set.id.slice(5)) : "";
  return h("div", { class: "games" },
    words ? tile("practice", words.length ? `#/practice/${list}//words` : null, T("Practise words"), !words.length ? T("Save words while you read, then practise them here.") : due ? T("Flashcards with your own words.") : T("All done for today!"), due ? String(due) : "") : null,
    GAMES.map((g) => {
      const own = gameCards(g, set).length >= g.min, from = own ? set : spare && gameCards(g, spare).length >= g.min ? spare : null;
      return tile(g.id, from ? `#/play/${encodeURIComponent(from.id)}/${g.id}` : null, T(g.name), !from ? T("Needs at least {0} words.", g.min) : own ? T(g.text) : T("With words from {0}", from.name));
    }));
}
async function renderPlay(setId, gameId) {
  const sets = await gameSets(), set = sets.find((s) => s.id === setId) || sets[0], game = GAMES.find((g) => g.id === gameId);
  if (!set) { view.append(h("div", { class: "wrap" }, h("h1", {}, T("Word games")), h("p", { class: "error" }, T("The words couldn't be loaded. Connect to the internet and try again.")))); return; }
  if (game && set.id === setId && gameCards(game, set).length >= game.min) {
    play(game.id, gameCards(game, set), set, { h, icon, speak, view, closeIcon: I.close, speakIcon: I.speak, langNames: LANG_NAMES, loud: () => !!settings.gameSound, setLoud: (on) => { settings.gameSound = on; saveSettings(); }, setCleanup: (f) => { cleanup = f; } });
    return;
  }
  const mine = set.id === "all" || set.list ? (await db.getAll("words")).filter((w) => !isSentence(w) && (!set.list || w.list === set.list)) : null;
  const groups = [...new Set(sets.map((s) => s.group))];
  const pick = h("select", { "aria-label": T("Words to play with"), onchange: (e) => { location.replace("#/play/" + encodeURIComponent(e.target.value)); } },
    groups.map((g) => h("optgroup", { label: T(g) }, sets.filter((s) => s.group === g).map((s) => h("option", { value: s.id, selected: s === set }, `${s.name} (${s.cards.length})`)))));
  view.append(h("div", { class: "wrap" },
    h("a", { class: "backlink", href: "#/words" }, icon("back"), T("Words")),
    h("h1", {}, T("Word games")), scoreCard(h, await score()),
    h("label", { class: "field game-set" }, h("span", {}, T("Play with")), pick),
    gameTiles(set, { words: mine }),
    set.group !== "Class word lists" && sets.leftOut ? h("p", { class: "fine" }, T(sets.leftOut === 1 ? T("{0} saved word is left out, because it has no meaning in {1}.") : T("{0} saved words are left out, because they have no meaning in {1}."), sets.leftOut, LANG_NAMES[settings.target])) : null,
    set.group !== "Class word lists" ? h("p", { class: "fine" }, T("Writing a word correctly in Type also counts for its flashcard.")) : null));
}
async function renderPractice(listName, bookId = "", kind = "") {
  const all = await db.getAll("words");
  const pool = all.filter((w) => (!listName || w.list === listName) && (!bookId || w.bookId === bookId) && (!kind || isSentence(w) === (kind === "sentences")));
  const back = bookId ? "#/texts" : "#/words";
  const cards = queue(pool), shown = new Map((await meaningsIn(cards.filter((w) => !isSentence(w)), settings.target, classList)).filter(Boolean).map((w) => [w.id, w]));
  const total = cards.length;
  let done = 0, again = 0;
  const wrap = h("div", { class: "wrap practice game g-practice" });
  view.append(wrap);
  const finish = async () => {
    const now = total ? await score() : null;
    wrap.textContent = "";
    const next = pool.filter((w) => w.srs && w.tr && w.srs.due > Date.now()).sort((a, b) => a.srs.due - b.srs.due)[0];
    const more = queue(pool).length;
    const when = next ? daysUntil(next.srs.due) : 0;
    wrap.append(h("div", { class: "empty" },
      total ? resultPanel(h, { title: T("Done for now"), gained: done * 5, now, loud: !!settings.gameSound }) : h("h1", {}, pool.length ? T("Nothing to practise today") : T("No flashcards yet")),
      h("p", { class: "lede" }, total ? T(again ? T("You went through {0} cards and repeated {1}.") : total === 1 ? T("You went through {0} card.") : T("You went through {0} cards."), total, again) : pool.length ? T(kind === "sentences" ? T("Your sentences are all up to date.") : T("Your words are all up to date.")) : kind === "sentences" ? T("Save sentences while you read.") : T("Save words while you read, or add a class list.")),
      next ? h("p", { class: "fine" }, T("Next cards {0}.", when <= 1 ? T("tomorrow") : T("in {0} days", when))) : null,
      h("div", { class: "row-actions" }, more ? h("button", { class: "btn primary", onclick: route }, T("Practise {0} more", more)) : null, h("a", { class: "btn" + (more ? "" : " primary"), href: back }, bookId ? "Back to texts" : T("Back to words")))));
  };
  const step = () => {
    const w = cards[0];
    if (!w) { finish(); return; }
    wrap.textContent = "";
    const m = shown.get(w.id) || w; // the meaning in the language that is on now
    const answer = h("div", { class: "fc-back", hidden: true },
      h("p", { class: "fc-tr", lang: m.target }, m.tr),
      m.lemma ? h("p", { class: "fine" }, T("Base form: "), h("b", { lang: w.lang }, m.lemma)) : null,
      w.uncertain ? h("p", { class: "unsure" }, T("Saved as a best guess")) : null,
      w.sentenceTr && w.sentenceTr !== w.tr && w.target === m.target ? h("p", { class: "fine", lang: w.target }, w.sentenceTr) : null);
    const show = h("button", { class: "btn primary big", onclick: () => reveal() }, T("Show answer"));
    const grade = async (g) => {
      w.srs = schedule(w.srs, g);
      await db.put("words", w);
      cards.shift();
      if (g === "again") { again++; cards.splice(Math.min(3, cards.length), 0, w); } else { done++; award(5); }
      step();
    };
    const preview = (g) => { const n = schedule(w.srs, g).ivl; return n === 1 ? T("tomorrow") : T("in {0} days", n); };
    const g = (v, label, sub) => h("button", { class: "btn grade " + v, onclick: () => grade(v) }, h("span", {}, label), h("small", {}, sub));
    const grades = h("div", { class: "grades-row", hidden: true }, g("again", T("Again"), T("soon")), g("good", T("Knew it"), preview("good")), g("easy", T("Easy"), preview("easy")));
    const reveal = () => { answer.hidden = false; show.hidden = true; grades.hidden = false; grades.children[1].focus({ preventScroll: true }); };
    wrap.append(
      h("div", { class: "fc-top" }, h("a", { class: "icon-btn", href: back, "aria-label": T("Stop practising"), html: I.close }), h("div", { class: "bar", role: "progressbar", "aria-label": T("Cards done"), "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": done }, h("span", { style: { width: (done / total) * 100 + "%" } })), h("span", { class: "num fine" }, T("{0} of {1}", done, total))),
      h("div", { class: "flashcard card" },
        h("div", { class: "fc-front" }, h("p", { class: "fc-word" + (w.word.length > 40 ? " long" : ""), lang: w.lang }, w.word), h("button", { class: "icon-btn", "aria-label": T("Read aloud"), html: I.speak, onclick: () => speak(w.word, w.lang) })),
        h("div", { class: "fc-lines" }, w.sentence && w.sentence !== w.word ? h("p", { class: "fc-sent", lang: w.lang }, w.sentence) : null, answer)),
      show, grades);
    show.focus({ preventScroll: true });
  };
  step();
}

// ---------------------------------------------------------------- stats
async function renderStats() {
  const days = await db.getAll("days");
  const books = await db.getAll("books");
  const words = await db.getAll("words");
  const byDay = Object.fromEntries(days.map((d) => [d.date, d.seconds]));
  const totalSec = books.reduce((n, b) => n + (b.progress?.seconds || 0), 0);
  const todaySec = byDay[today()] || 0;
  let streak = 0;
  const d = new Date();
  if ((byDay[dayKey(d)] || 0) < 60) d.setDate(d.getDate() - 1);
  while ((byDay[dayKey(d)] || 0) >= 60) { streak++; d.setDate(d.getDate() - 1); }
  const finished = books.filter((b) => (b.progress?.percent || 0) >= 99).length;
  const wordsRead = books.reduce((n, b) => n + Math.round(((b.progress?.percent || 0) / 100) * (b.totalWords || 0)), 0);

  const wrap = h("div", { class: "wrap" });
  wrap.append(h("div", { class: "head-row" }, h("div", {}, h("h1", {}, T("Reading stats")), h("p", { class: "lede" }, T("Time counts only while a book is open and you're active.")))));
  const tile = (label, value, sub) => h("div", { class: "tile card" }, h("p", { class: "tile-label" }, label), h("p", { class: "tile-value" }, value), sub ? h("p", { class: "fine" }, sub) : null);
  wrap.append(h("div", { class: "tiles" },
    tile(T("Today"), fmtDuration(todaySec)),
    tile(T("Streak"), T(streak === 1 ? T("{0} day") : T("{0} days"), streak), T("Days with at least 1 minute")),
    tile(T("Total time"), fmtDuration(totalSec)),
    tile(T("Words saved"), String(words.length)),
    tile(T("Words read"), wordsRead.toLocaleString(locale())),
    tile(T("Books finished"), T("{0} of {1}", finished, books.length))));

  // last 14 days
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const x = new Date();
    x.setDate(x.getDate() - i);
    series.push({ k: dayKey(x), label: x.toLocaleDateString(locale(), { weekday: "short" }).slice(0, 2), day: x.getDate(), min: Math.round((byDay[dayKey(x)] || 0) / 60) });
  }
  const maxMin = Math.max(10, ...series.map((s) => s.min));
  const chart = h("div", { class: "chart", role: "img", "aria-label": T("Minutes read per day over the last 14 days: ") + series.map((s) => `${s.k} ${s.min} ${T("min")}`).join(", ") },
    series.map((s) => h("div", { class: "col" + (s.k === today() ? " now" : "") },
      h("span", { class: "val" }, s.min ? String(s.min) : ""),
      h("div", { class: "bar-v", style: { height: Math.max(s.min ? 4 : 1, (s.min / maxMin) * 100) + "%" } }),
      h("span", { class: "day" }, String(s.day)))));
  wrap.append(h("section", { class: "card pad" }, h("h2", {}, T("Minutes read, last 14 days")), chart));

  if (books.length) {
    const wc = {};
    words.forEach((w) => { wc[w.bookId] = (wc[w.bookId] || 0) + 1; });
    const rows = books.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0)).map((b) => {
      const pct = Math.round(b.progress?.percent || 0);
      return h("tr", {},
        h("td", {}, h("a", { href: "#/read/" + encodeURIComponent(b.id) }, b.title)),
        h("td", { class: "num" }, h("div", { class: "bar mini" }, h("span", { style: { width: pct + "%" } })), `${pct}%`),
        h("td", { class: "num" }, fmtDuration(b.progress?.seconds)),
        h("td", { class: "num" }, String(wc[b.id] || 0)));
    });
    wrap.append(h("section", { class: "card pad" }, h("h2", {}, T("Books")),
      h("div", { class: "table-wrap" }, h("table", { class: "stats" },
        h("thead", {}, h("tr", {}, h("th", {}, T("Book")), h("th", { class: "num" }, T("Read")), h("th", { class: "num" }, T("Time")), h("th", { class: "num" }, T("Words")))),
        h("tbody", {}, rows)))));
  }
  view.append(wrap);
}

// ---------------------------------------------------------------- discover (Project Gutenberg)
const discoverState = { q: "", lang: "de" };

async function renderDiscover() {
  const mine = new Map((await db.getAll("books")).filter((b) => b.gutenbergId).map((b) => [b.gutenbergId, b.id]));
  const q = h("input", { type: "search", placeholder: T("Author or title, e.g. Kafka"), "aria-label": T("Search Project Gutenberg"), value: discoverState.q, enterkeyhint: "search" });
  const lang = h("select", { "aria-label": T("Book language") }, ["de", "en"].map((k) => h("option", { value: k, selected: k === discoverState.lang }, LANG_NAMES[k])));
  const head = h("h2", { class: "shelf-title" }), results = h("div", { class: "results" });
  const names = { de: ["Kafka", "Goethe", "Schiller", "Fontane", "Storm", "Grimm", "Heine", "Hoffmann"], en: ["Shakespeare", "Jane Austen", "Dickens", "Oscar Wilde", "Poe", "Sherlock Holmes", "Mark Twain"] };
  const chips = h("div", { class: "chips" });
  let wait = 0, turn = 0;
  const form = h("form", { class: "search-row", onsubmit: (e) => { e.preventDefault(); q.blur(); run(); } }, q, lang);
  q.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(run, 150); });
  lang.addEventListener("change", () => run());
  view.append(h("div", { class: "wrap" },
    h("div", { class: "head-row" }, h("div", {}, h("h1", {}, T("Free books")), h("p", { class: "lede" }, T("Public-domain classics from Project Gutenberg. They go into the Other tab, or to a grade if they're on a school list.")))),
    form, chips, head, results,
    h("p", { class: "fine" }, T("Project Gutenberg books are free and public domain in the USA. Check the rules in your country before downloading."))));

  async function read(it) {
    const here = location.hash;
    if (mine.has(it.id)) { location.hash = "#/read/" + encodeURIComponent(mine.get(it.id)); return; }
    busy(T("Opening the book…"));
    try {
      const raw = await fetchClassic(it);
      const id = await saveNewBook(finalizeBook({ ...raw, title: it.title, author: it.author, lang: it.lang }), { source: "gutenberg", gutenbergId: it.id, catalogId: undefined });
      mine.set(it.id, id);
      if (location.hash === here) location.hash = "#/read/" + encodeURIComponent(id);
    } catch (e) { console.error(e); toast(e.name === "QuotaExceededError" ? T("There isn't enough free storage on this device.") : e.message, "error"); } finally { busy(null); }
  }
  const row = (it) => h("article", { class: "result card" }, cover(it, "tiny"),
    h("div", { class: "result-body" }, h("h3", { lang: it.lang }, it.title), it.author ? h("p", { class: "book-author" }, it.author) : null),
    h("button", { class: "btn small" + (mine.has(it.id) ? "" : " primary"), "aria-label": T("Read {0} by {1}", it.title, it.author), onclick: () => read(it) }, mine.has(it.id) ? T("Continue") : T("Read it")));
  async function run() {
    const me = ++turn, query = q.value.trim(), language = lang.value;
    Object.assign(discoverState, { q: query, lang: language });
    chips.replaceChildren(h("span", { class: "fine" }, T("Try:")), ...names[language].map((s) => h("button", { class: "chip-btn", type: "button", onclick: () => { q.value = s; run(); } }, s)));
    const slow = setTimeout(() => { if (me === turn) results.replaceChildren(h("p", { class: "loading" }, T("Searching…"))); }, 250);
    let list = null;
    try { list = await loadList(language); } catch (e) { /* shown below */ }
    clearTimeout(slow);
    if (me !== turn) return;
    if (!list) { head.textContent = ""; results.replaceChildren(h("p", { class: "error" }, T("The list of books couldn't be loaded. Check your connection.")), h("button", { class: "btn", onclick: run }, T("Try again"))); return; }
    const items = query ? search(list, query) : PICKS[language].map((id) => list.find((b) => b.id === id)).filter(Boolean);
    head.textContent = query ? T(items.length === 1 ? T("{0} book") : T("{0} books"), items.length.toLocaleString(locale())) : T("Popular at school");
    results.textContent = "";
    if (!items.length) { results.append(h("p", {}, T("No books found. Try another spelling or language."))); return; }
    const more = (from) => {
      results.append(...items.slice(from, from + 30).map(row));
      if (items.length > from + 30) { const b = h("button", { class: "btn", onclick: () => { b.remove(); more(from + 30); } }, T("Show more")); results.append(b); }
    };
    more(0);
  }
  await run();
}

// ---------------------------------------------------------------- settings
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; });

async function renderSettings() {
  const wrap = h("div", { class: "wrap narrow" });
  const radio = (name, value, label, current, onchange) =>
    h("label", { class: "radio" }, h("input", { type: "radio", name, value, checked: current === value, onchange }), h("span", {}, label));
  const check = (label, on, onchange) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, onchange: (e) => onchange(e.target.checked) }), h("span", {}, label));

  const uiGroup = h("fieldset", { class: "card pad" }, h("legend", {}, T("Language of the site")),
    h("div", { class: "radios" },
      radio("ui", "tr", "Türkçe", settings.ui, () => { settings.ui = "tr"; saveSettings(); route(); }),
      radio("ui", "en", "English", settings.ui, () => { settings.ui = "en"; saveSettings(); route(); })));
  const targetGroup = h("fieldset", { class: "card pad" }, h("legend", {}, T("Translate into")),
    h("div", { class: "radios" },
      radio("target", "tr", "Türkçe", settings.target, () => { chooseTarget("tr"); route(); }),
      radio("target", "en", "English", settings.target, () => { chooseTarget("en"); route(); })),
    check(T("Translate the whole sentence when I tap a word"), !!settings.sentenceToo, (v) => { settings.sentenceToo = v; saveSettings(); }));

  // ---- offline downloads
  const dl = (title, about, have, run, busyNow = false) => {
    const state = h("span", { class: "chip" }), btn = h("button", { class: "btn small" }, T("Download"));
    const set = (ok) => { state.textContent = ok ? T("On this device") : T("Not downloaded"); state.classList.toggle("ok", ok); btn.hidden = ok; };
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try { await run((t) => { state.textContent = t; }); requestPersist(); set(true); } catch (e) { console.error(e); set(false); toast(T("The download stopped. Check your connection and try again."), "error"); }
      btn.disabled = false;
    });
    if (busyNow) { state.textContent = T("Downloading…"); btn.click(); } else have().then(set).catch(() => set(false));
    return h("div", { class: "dl" }, h("div", {}, h("b", {}, title), h("p", { class: "fine" }, about)), h("div", { class: "dl-side" }, state, btn));
  };
  const pairs = settings.target === "tr" ? [["de", "tr", T("German to Turkish sentences"), 40], ["en", "tr", T("English to Turkish sentences"), 15]] : [["de", "en", T("German to English sentences"), 25], ["tr", "en", T("Turkish to English sentences"), 15]];
  const offline = h("fieldset", { class: "card pad" }, h("legend", {}, T("Offline")),
    h("p", { class: "fine" }, T("Once downloaded, these work on your device without internet, and nothing you look up with them is sent anywhere.")),
    dl(T("Dictionary"), T("Word meanings for German, Turkish and English. About 11 MB. It downloads by itself the first time you open Leselupe."), async () => (await storedShare()) >= 1, (say) => downloadAll((n, t) => say(`${Math.round((n / t) * 100)}%`)), downloading()),
    pairs.map(([a, b, name, mb]) => dl(name, T("About {0} MB to download.", mb), async () => (await engine.missingMB(a, b)) === 0, async (say) => { say(T("Downloading…")); await engine.prepare(a, b); })));

  const used = await onlineCharsToday();
  const limit = settings.email ? 50000 : 5000;
  const email = h("input", { type: "email", placeholder: "you@example.com", value: settings.email, autocomplete: "email" });
  email.addEventListener("change", () => { settings.email = email.value.trim(); saveSettings(); toast(settings.email ? T("Email saved on this device") : T("Email removed")); });
  const online = h("fieldset", { class: "card pad" }, h("legend", {}, T("Online translation")),
    check(T("Better translations by AI"), !!settings.cloud, (v) => { settings.cloud = v; saveSettings(); }),
    h("p", {}, T("Heads up: the AI can mess up, especially with old German books")),
    h("p", { class: "fine" }, T("Sentences you translate and words the dictionary doesn't know (or whose meaning you ask about) are sent to Leselupe's server at Cloudflare and saved there for everyone, without your name. To count the daily limit, your device sends a random number. Your books are never sent. When this is off or you're offline, the dictionary and the translator on your device are used, which are less exact.")),
    check(T("Use MyMemory when on-device translation isn't available"), !!settings.online, (v) => { settings.online = v; saveSettings(); }),
    h("p", { class: "fine" }, T("This sends the word or sentence to MyMemory, a free service with a daily limit. It's off unless you turn it on.")),
    h("p", { class: "kv fine" }, h("span", {}, T("Used today")), h("span", { class: "num" }, T("{0} of about {1} characters", used.toLocaleString(locale()), limit.toLocaleString(locale())))),
    h("details", { open: !!settings.email }, h("summary", {}, T("Raise the daily limit")),
      h("label", { class: "field" }, h("span", {}, T("Email for MyMemory (optional)")), email),
      h("p", { class: "fine" }, T("Your email is saved only in this browser and sent to "), h("a", { href: "https://mymemory.translated.net", target: "_blank", rel: "noopener" }, "MyMemory"), T(" with each online translation. Leselupe has no connection to them, and their privacy policy applies."))));

  const lookGroup = h("fieldset", { class: "card pad" }, h("legend", {}, T("Look")), themePicker(), sizeSlider());

  const backupIn = h("input", { type: "file", accept: "application/json,.json", hidden: true });
  const STORES = ["books", "content", "words", "lists", "days"];
  backupIn.addEventListener("change", async () => {
    const f = backupIn.files[0];
    backupIn.value = "";
    if (!f) return;
    try {
      let data;
      try { data = JSON.parse(await f.text()); } catch (e) { throw new Error(T("This file can't be read as a backup.")); }
      if (data?.app !== "leselupe") throw new Error(T("This isn't a Leselupe backup file."));
      const key = { lists: "name", days: "date" };
      for (const s of STORES) if (data[s] !== undefined && !(Array.isArray(data[s]) && data[s].every((x) => x && typeof x[key[s] || "id"] === "string"))) throw new Error(T("This backup is damaged, so nothing was changed."));
      const n = (s) => (data[s] || []).length;
      if (await dialog(T("Restore this backup?"), h("p", {}, T("It has {0} books and {1} saved words. Anything on this device with the same entry is replaced; the rest stays.", n("books"), n("words"))), [{ label: T("Cancel") }, { label: T("Restore"), value: "yes", class: "primary" }]) !== "yes") return;
      for (const c of data.content || []) if (typeof c.pdf === "string") c.pdf = await (await fetch("data:application/pdf;base64," + c.pdf)).arrayBuffer();
      for (const s of STORES) if (data[s]) await db.putMany(s, data[s]);
      if (data.settings && typeof data.settings === "object") { const { email: _, online: __, aiOk: ___, cloud: ____, ...rest } = data.settings; settings = { ...settings, ...rest }; saveSettings(); }
      toast(T("Backup restored"));
      route();
    } catch (e) { toast(e.message, "error"); }
  });
  const dataGroup = h("fieldset", { class: "card pad" }, h("legend", {}, T("Your data")),
    h("p", { class: "fine" }, T("Books, progress and words are stored only in this browser. Safari can clear them if you don't open the site for a while, so add Leselupe to your Home Screen and download a backup now and then.")),
    h("div", { class: "row-actions" },
      h("button", { class: "btn", onclick: async () => {
        const { email: _, ...safe } = settings;
        const data = { app: "leselupe", version: 2, exportedAt: new Date().toISOString(), settings: safe };
        for (const s of STORES) if (s !== "content") data[s] = await db.getAll(s);
        // Pages of books from the school are loaded again after restoring; own PDFs go into the backup.
        const online = new Set(data.books.filter((b) => b.source === "online" && (b.pages || b.pageTotal)).map((b) => b.id));
        data.content = [];
        for (const b of data.books) { const c = !online.has(b.id) && await db.get("content", b.id); if (c) data.content.push(c.pdf ? { ...c, pdf: await toBase64(c.pdf) } : c); }
        download(`leselupe-backup-${today()}.json`, JSON.stringify(data), "application/json");
      } }, T("Download backup")),
      backupIn, h("button", { class: "btn", onclick: () => backupIn.click() }, T("Restore backup"))));

  const installGroup = h("fieldset", { class: "card pad" }, h("legend", {}, T("Add to Home Screen")),
    installEvent ? h("button", { class: "btn primary", onclick: async () => { const e = installEvent; installEvent = null; e.prompt(); await e.userChoice.catch(() => {}); route(); } }, T("Install Leselupe")) : null,
    h("p", {}, h("b", {}, T("iPad and iPhone: ")), T("open this page in Safari, tap Share, then Add to Home Screen.")),
    h("p", {}, h("b", {}, T("Android: ")), T("open the browser menu, then Install app.")));

  const link = (href, t) => h("a", { href, target: "_blank", rel: "noopener" }, t);
  const about = h("section", { class: "card pad about" }, h("h2", {}, T("About")),
    credit(), BOOKS_URL ? h("p", {}, h("a", { href: "#/admin" }, T("Admin"))) : null,
    h("p", {}, T("Leselupe is an unofficial student project. It's free, with no ads and no tracking.")),
    h("p", { class: "fine" }, T("Version {0}", APP.replace(/\D/g, ""))),
    h("p", { class: "fine" }, T("Dictionary: "), link("https://en.wiktionary.org", "Wiktionary"), T(" via "), link("https://kaikki.org", "kaikki.org"), " (CC BY-SA), ", link("https://freedict.org", "FreeDict"), T(" (GPL). Sentence translation: "), link("https://github.com/mozilla/translations", "Mozilla"), T(" (MPL 2.0). Free books: "), link("https://www.gutenberg.org", "Project Gutenberg"), "."));

  wrap.append(h("h1", {}, T("Settings")), uiGroup, targetGroup, offline, lookGroup, dataGroup, installGroup, online, about);
  view.append(wrap);
}
function themePicker() {
  return h("div", { class: "themes", role: "radiogroup", "aria-label": T("Theme") }, [["system", T("Auto")], ["light", T("Light")], ["sepia", T("Sepia")], ["dark", T("Dark")]].map(([t, label]) =>
    h("label", { class: "theme " + t }, h("input", { type: "radio", name: "theme" + Math.random().toString(36).slice(2, 5), checked: settings.theme === t, onchange: (e) => {
      e.target.closest(".themes").querySelectorAll("input").forEach((i) => { i.checked = i === e.target; });
      settings.theme = t; saveSettings();
    } }), h("span", { class: "swatch", "aria-hidden": "true" }, "Aa"), h("span", {}, label))));
}
function sizeSlider() {
  return h("label", { class: "field" }, h("span", {}, T("Text size in books")),
    h("input", { type: "range", min: 10, max: 32, step: 1, value: String(textSize()), oninput: (e) => { settings.fontSize = +e.target.value; saveSettings(); } }));
}

// ---------------------------------------------------------------- start
window.addEventListener("hashchange", route);
(async function start() {
  refreshBooks().catch(() => {}); // early, so the shelf is complete as soon as possible
  await Promise.all([loadSettings(), loadCatalog()]);
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    const sw = navigator.serviceWorker;
    sw.register("./sw.js").catch(() => {});
    // An app on the Home Screen can stay open for days, so it looks for a new version whenever it is opened again.
    let outdated = false;
    const refresh = async () => {
      if (!outdated || !["", "library", "read", "settings"].includes(location.hash.replace(/^#\/?/, "").split("/")[0])) return;
      if (!sheet.hidden || !$("#busy").hidden || document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
      outdated = false;
      await flushProgress();
      location.reload();
    };
    sw.addEventListener("controllerchange", async () => { const num = (k) => +(/^leselupe-v(\d+)$/.exec(k)?.[1] || 0); outdated = Math.max(0, ...(await caches.keys()).map(num)) > num(APP); refresh(); }); // the old files can still be there
    window.addEventListener("hashchange", () => setTimeout(refresh, 300));
    document.addEventListener("visibilitychange", async () => { if (!document.hidden) { (await sw.getRegistration())?.update().catch(() => {}); refresh(); } });
  }
  route();
  // After the first screen is up, so it doesn't slow the app down. Tries again when the connection is back.
  const getDictionary = async () => {
    try {
      const had = await storedShare() >= 1;
      if (!await autoDownload()) return;
      window.removeEventListener("online", getDictionary);
      if (!had && location.hash === "#/settings") route(); // show the new state
    } catch (e) { /* tried again when the connection is back or the app is reopened */ }
  };
  window.addEventListener("online", getDictionary);
  setTimeout(getDictionary, 1500);
})();
