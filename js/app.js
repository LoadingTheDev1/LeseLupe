import * as db from "./db.js";
import { importFile, buildSections, finalizeBook } from "./importers.js";
import { WORD_RE, wordAt, sentenceAt, countWords } from "./text.js";
import { translate, lookupWord, LANG_NAMES, onlineCharsToday, QuotaError, NeedsDownload } from "./translate.js";
import * as engine from "./engine.js";
import { lookup, toTurkish, englishStems } from "./lemma.js";
import { storedShare, downloadAll } from "./dictionary.js";
import { recognize } from "./recognize.js";
import { isDue, schedule, queue, daysUntil } from "./srs.js";
import { searchGutenberg, fetchGutenbergBook } from "./gutenberg.js";
import { SAMPLE_BOOK } from "./sample.js";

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
  if (sec < 60) return sec > 0 ? "<1 min" : "0 min";
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const hh = Math.floor(m / 60), mm = m % 60;
  return mm ? `${hh} h ${mm} min` : `${hh} h`;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const LOCALES = { de: "de-DE", en: "en-GB", tr: "tr-TR", fr: "fr-FR", es: "es-ES", it: "it-IT", nl: "nl-NL", pt: "pt-PT", pl: "pl-PL", sv: "sv-SE" };

function speak(text, lang) {
  if (!("speechSynthesis" in window)) { toast("Your browser can't read text aloud."); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALES[lang] || lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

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
function hueFor(s) {
  let x = 0;
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return ["#17675f", "#8c3b2e", "#2f4f86", "#6a4480", "#7d5a12", "#3f6630", "#93385a", "#26596e"][x % 8];
}
async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* optional */ }
}

// ---------------------------------------------------------------- settings
let settings = {
  target: "en", // English by default; Turkish can be picked in Settings
  online: undefined, // MyMemory; decided in loadSettings, off by default
  shelf: "",
  theme: "system",
  fontSize: 19,
  lineHeight: 1.7,
  email: "",
  tapMode: "word",
  lastList: "My words",
  autoSentence: false, // sentence translation in the word popup is a button unless turned on
};
async function loadSettings() {
  const s = await db.kvGet("settings").catch(() => null);
  if (s) settings = { ...settings, ...s };
  // People who chose the online translator or gave an email before keep it.
  if (settings.online === undefined) settings.online = settings.engine === "online" || !!settings.email;
  delete settings.engine;
  applyLook();
}
function saveSettings() {
  db.kvSet("settings", settings).catch(() => {});
  applyLook();
}
function applyLook() {
  const root = document.documentElement;
  if (settings.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", settings.theme);
  root.style.setProperty("--read-size", settings.fontSize + "px");
  root.style.setProperty("--read-lh", String(settings.lineHeight));
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue("--bar").trim() || "#17675f";
}

// ---------------------------------------------------------------- router
let cleanup = null;
async function route() {
  if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
  closeSheet();
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const name = parts[0] || "library";
  document.body.classList.toggle("reading", name === "read");
  document.querySelectorAll(".tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.route === ({ class: "words", practice: "words" }[name] || name) ? "page" : "false"));
  view.textContent = "";
  window.scrollTo(0, 0);
  try {
    if (name === "read" && parts[1]) await renderReader(decodeURIComponent(parts[1]));
    else if (name === "discover") await renderDiscover();
    else if (name === "words") await renderWords();
    else if (name === "class" && parts[1]) await renderClass(parts[1]);
    else if (name === "practice") await renderPractice(parts[1] ? decodeURIComponent(parts[1]) : "");
    else if (name === "stats") await renderStats();
    else if (name === "settings") await renderSettings();
    else await renderLibrary();
  } catch (e) {
    console.error(e);
    view.append(h("div", { class: "wrap" }, h("p", { class: "error" }, "Something went wrong: " + e.message)));
  }
}

// ---------------------------------------------------------------- school catalog
let catalog = { grades: [], books: [] };
let shelves = [];
async function loadCatalog() {
  try { catalog = await (await fetch("data/catalog.json")).json(); } catch (e) { console.error(e); }
  shelves = [...catalog.grades, { id: "other", name: "Other" }];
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
      h("div", { class: "dialog-actions" }, actions.map((a) => h("button", { class: "btn " + (a.class || ""), onclick: () => d.close(a.value) }, a.label))));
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
  await db.put("content", { id, blocks: book.blocks });
  await db.put("books", {
    title: book.title, author: book.author, lang: book.lang, totalWords,
    blockCount: book.blocks.length, addedAt: Date.now(), lastOpenedAt: 0,
    progress: { block: 0, percent: 0, seconds: 0, finishedAt: null }, catalogId: null, ...extra, id, sections,
  });
  requestPersist();
  return id;
}
async function openBundled(c) {
  const id = "school-" + c.id;
  if (!(await db.get("books", id)) || !(await db.get("content", id))) {
    busy("Opening the book…");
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
    } catch (e) { toast("The book couldn't be loaded. Check your connection and try again.", "error"); return; } finally { busy(null); }
  }
  location.hash = "#/read/" + id;
}

async function handleFiles(files, wanted = null) {
  let last = null;
  for (const f of files) {
    busy(`Importing ${f.name}…`);
    try {
      const book = await importFile(f, (m) => busy(`${f.name}: ${m}`));
      const front = book.blocks.slice(0, 120).map((b) => b.s).join("\n").slice(0, 8000);
      const c = schoolBook(wanted) || recognize(catalog.books, { fileName: f.name, title: book.title, author: book.author, front });
      if (c) { book.title = c.title; book.author = c.author; }
      await saveNewBook(book, { source: "file", catalogId: c?.id || null });
      last = c ? c.grade : "other";
      const shelf = shelves.find((s) => s.id === last).name;
      toast(c ? `“${c.title}” is in ${shelf}.` : `“${book.title}” isn't on a school list, so it's in ${shelf}.`);
    } catch (e) {
      console.error(e);
      busy(null);
      await dialog("This file couldn't be added", h("div", {}, h("p", { class: "fine" }, f.name), h("p", {}, e.name === "QuotaExceededError" ? "There isn't enough free storage on this device." : e.message)), [{ label: "OK", class: "primary" }]);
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
const importButton = (label = "Import a book") => h("button", { class: "btn primary", onclick: () => pickFiles() }, icon("upload"), label);

async function renderLibrary() {
  const books = await db.getAll("books");
  await matchOldBooks(books);
  const words = await db.getAll("words");
  const wcount = {};
  words.forEach((w) => { wcount[w.bookId] = (wcount[w.bookId] || 0) + 1; });
  const recent = books.filter((b) => b.lastOpenedAt && (b.progress?.percent || 0) < 99).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
  if (!shelves.some((s) => s.id === settings.shelf)) settings.shelf = recent ? shelfOf(recent) : shelves[0].id;
  const due = words.filter((w) => isDue(w)).length;
  const wrap = h("div", { class: "wrap" },
    h("div", { class: "hero" },
      h("div", {}, h("h1", { class: "slogan", lang: "tr" }, "Alman Liseliler için, ", h("span", { class: "marker" }, "Alman Liselilerden.")),
        h("p", { class: "lede" }, "Read your school books and tap any word to see what it means.")),
      importButton()),
    recent || due ? h("div", { class: "now" },
      recent ? h("a", { class: "now-card card", href: "#/read/" + encodeURIComponent(recent.id) }, cover(recent, "tiny"),
        h("span", { class: "now-text" }, h("span", { class: "fine" }, "Continue reading"), h("strong", {}, recent.title),
          h("span", { class: "bar" }, h("span", { style: { width: Math.round(recent.progress.percent) + "%" } }))), h("span", { class: "num" }, Math.round(recent.progress.percent) + "%")) : null,
      due ? h("a", { class: "now-card card", href: "#/practice" }, h("span", { class: "due-count num" }, String(due)),
        h("span", { class: "now-text" }, h("span", { class: "fine" }, "Flashcards"), h("strong", {}, due === 1 ? "word to practise" : "words to practise")), icon("next")) : null) : null);

  const tabs = h("div", { class: "grades", role: "tablist", "aria-label": "Grade" });
  const panel = h("div", { id: "shelf", role: "tabpanel", class: "shelf" });
  const draw = (focus) => {
    tabs.replaceChildren(...shelves.map((s) => h("button", { role: "tab", id: "grade-" + s.id, "aria-controls": "shelf", "aria-selected": String(s.id === settings.shelf), tabindex: s.id === settings.shelf ? 0 : -1,
      onclick: () => { settings.shelf = s.id; saveSettings(); draw(true); } }, s.name)));
    panel.setAttribute("aria-labelledby", "grade-" + settings.shelf);
    if (focus) { const t = tabs.querySelector('[aria-selected="true"]'); t.focus({ preventScroll: true }); t.scrollIntoView({ block: "nearest", inline: "center" }); }
    panel.textContent = "";
    const here = books.filter((b) => shelfOf(b) === settings.shelf);
    const langs = ["de", "en", "tr", ...new Set(here.map((b) => b.lang).filter((l) => !["de", "en", "tr"].includes(l)))];
    for (const lang of langs) {
      const tiles = [];
      for (const c of catalog.books.filter((x) => x.grade === settings.shelf && x.lang === lang)) {
        const mine = here.filter((b) => b.catalogId === c.id);
        if (mine.length) tiles.push(...mine.map((b) => ownTile(b, wcount[b.id] || 0)));
        else tiles.push(schoolTile(c));
      }
      tiles.push(...here.filter((b) => !b.catalogId && b.lang === lang).sort((a, b) => b.addedAt - a.addedAt).map((b) => ownTile(b, wcount[b.id] || 0)));
      if (tiles.length) panel.append(h("section", {}, h("h2", { class: "shelf-title" }, LANG_NAMES[lang] || lang), h("div", { class: "covers" }, tiles)));
    }
    if (!panel.children.length) {
      panel.append(h("div", { class: "empty" }, h("h2", {}, "Your own books go here"), h("p", {}, "Anything you import that isn't on a school list shows up in this tab."),
        h("div", { class: "row-actions" }, h("button", { class: "btn", onclick: async () => { location.hash = "#/read/" + await saveNewBook(finalizeBook(structuredClone(SAMPLE_BOOK)), { source: "sample" }); } }, "Try a short German story"), h("a", { class: "btn", href: "#/discover" }, "Find free classics"))));
    } else if (settings.shelf !== "other") panel.append(h("p", { class: "fine" }, "Books with a dashed border need your own PDF, EPUB or TXT. Your file stays on this device."));
  };
  tabs.addEventListener("keydown", (e) => {
    const i = shelves.findIndex((s) => s.id === settings.shelf), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: shelves.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); settings.shelf = shelves[(n + shelves.length) % shelves.length].id; saveSettings(); draw(true);
  });
  wrap.append(tabs, panel, h("footer", { class: "site-foot" }, h("p", {}, "Unofficial student project"), h("p", {}, "Free, no ads, no tracking.")));
  view.append(wrap);
  draw();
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
    window.removeEventListener("dragover", onDrag);
    window.removeEventListener("dragleave", onLeave);
    window.removeEventListener("drop", onDrop);
  };
}

function cover(b, size = "", wanted = false) {
  return h("span", { class: `cover ${size}` + (wanted ? " wanted" : ""), style: wanted ? null : { "--cover": hueFor(b.title) }, "aria-hidden": "true" },
    size ? (b.title || "?").slice(0, 1) : [h("span", { class: "cover-title", lang: b.lang }, b.title), h("span", { class: "cover-author" }, b.author || "")]);
}
function schoolTile(c) {
  const ready = !!c.bundled;
  return h("div", { class: "tile-book" },
    h("button", { class: "tile-main", "aria-label": ready ? `Read ${c.title} by ${c.author}` : `Add your copy of ${c.title} by ${c.author}`, onclick: () => (ready ? openBundled(c) : pickFiles(c.id)) },
      cover(c, "", !ready), h("span", { class: "tile-state" }, ready ? "Ready to read" : h("span", { class: "add" }, icon("plus"), "Add your copy"))),
    c.words ? h("a", { class: "tile-link", href: "#/class/" + c.id }, "Class words") : null);
}
function ownTile(b, saved) {
  const pct = Math.round(b.progress?.percent || 0);
  const state = pct >= 99 ? "Finished" : b.lastOpenedAt ? `${pct}% read` : "Ready to read";
  return h("div", { class: "tile-book" },
    h("a", { class: "tile-main", href: "#/read/" + encodeURIComponent(b.id), "aria-label": `Read ${b.title}. ${state}` }, cover(b),
      h("span", { class: "bar" }, h("span", { style: { width: pct + "%" } })),
      h("span", { class: "tile-state" }, state + (saved ? `, ${saved} ${saved === 1 ? "word" : "words"}` : ""))),
    schoolBook(b.catalogId)?.words ? h("a", { class: "tile-link", href: "#/class/" + b.catalogId }, "Class words") : null,
    h("button", { class: "icon-btn tile-more", "aria-label": `Options for ${b.title}`, html: I.more, onclick: () => bookOptions(b) }));
}
async function bookOptions(b) {
  const which = h("select", {}, h("option", { value: "" }, "Not on a school list"),
    catalog.grades.map((g) => h("optgroup", { label: g.name }, catalog.books.filter((c) => c.grade === g.id).map((c) => h("option", { value: c.id, selected: c.id === b.catalogId }, c.title)))));
  const shelf = h("select", {}, shelves.map((s) => h("option", { value: s.id, selected: s.id === shelfOf(b) }, s.name)));
  const lang = h("select", {}, Object.entries(LANG_NAMES).map(([k, v]) => h("option", { value: k, selected: k === b.lang }, v)));
  const shelfField = h("label", { class: "field", hidden: !!b.catalogId }, h("span", {}, "Show in"), shelf);
  which.addEventListener("change", () => { shelfField.hidden = !!which.value; });
  const r = await dialog(b.title, h("div", { class: "fields" },
    h("label", { class: "field" }, h("span", {}, "School book"), which), shelfField,
    h("label", { class: "field" }, h("span", {}, "Language of the text"), lang)),
  [{ label: "Delete", value: "delete", class: "ghost danger" }, { label: "Cancel" }, { label: "Save", value: "save", class: "primary" }]);
  if (r === "save") {
    const c = schoolBook(which.value);
    if (c && c.id !== b.catalogId) { b.title = c.title; b.author = c.author; }
    b.catalogId = c?.id || null; b.shelf = c ? null : shelf.value; b.lang = lang.value;
    await db.put("books", b);
    settings.shelf = shelfOf(b); saveSettings();
    route();
  } else if (r === "delete") {
    const ok = await dialog("Delete this book?", h("p", {}, `“${b.title}” and your place in it will be removed from this device. Saved words stay.`), [{ label: "Cancel" }, { label: "Delete book", value: "yes", class: "primary danger-fill" }]);
    if (ok !== "yes") return;
    await db.del("books", b.id);
    await db.del("content", b.id);
    toast(`Deleted “${b.title}”.`);
    route();
  }
}

// ---------------------------------------------------------------- reader
let R = null;

async function renderReader(id) {
  const book = await db.get("books", id);
  const content = book && (await db.get("content", id));
  if (!book || !content) { toast("That book isn't in your library anymore."); location.hash = "#/library"; return; }
  book.lastOpenedAt = Date.now();
  db.put("books", book);
  const blocks = content.blocks;
  const before = new Array(blocks.length + 1);
  before[0] = 0;
  for (let i = 0; i < blocks.length; i++) before[i + 1] = before[i] + countWords(blocks[i].s);
  const sections = book.sections && book.sections.length ? book.sections : buildSections(blocks);

  R = { book, blocks, before, sections, sec: 0, pendingSecs: 0, lastActivity: Date.now() };

  const tocSel = h("select", { class: "toc", "aria-label": "Chapter" }, sections.map((s, i) => h("option", { value: String(i) }, s.title)));
  tocSel.addEventListener("change", () => showSection(+tocSel.value, null));
  const modeBtn = h("button", { class: "btn small mode", "aria-pressed": settings.tapMode === "sentence" ? "true" : "false", title: "Switch between tapping words and tapping sentences" }, settings.tapMode === "sentence" ? "Sentence" : "Word");
  modeBtn.addEventListener("click", () => {
    settings.tapMode = settings.tapMode === "sentence" ? "word" : "sentence";
    saveSettings();
    modeBtn.textContent = settings.tapMode === "sentence" ? "Sentence" : "Word";
    modeBtn.setAttribute("aria-pressed", settings.tapMode === "sentence" ? "true" : "false");
    toast(settings.tapMode === "sentence" ? "Tap a sentence to translate it" : "Tap a word to look it up");
  });
  const typeBtn = h("button", { class: "icon-btn", "aria-label": "Theme and text size", html: I.type });
  const typePanel = h("div", { class: "type-panel card", hidden: true }, themePicker(), sizeSlider(),
    h("label", { class: "field" }, h("span", {}, "Line spacing"),
      h("input", { type: "range", min: 1.4, max: 2.1, step: 0.05, value: String(settings.lineHeight), oninput: (e) => { settings.lineHeight = +e.target.value; saveSettings(); } })));
  typeBtn.addEventListener("click", () => { typePanel.hidden = !typePanel.hidden; });
  const targetBtn = h("button", { class: "btn small", title: "Switch the translation language" });
  const drawTarget = () => { targetBtn.textContent = "→ " + settings.target.toUpperCase(); targetBtn.setAttribute("aria-label", `Translate into ${LANG_NAMES[settings.target]}. Tap to switch.`); };
  targetBtn.addEventListener("click", () => { settings.target = settings.target === "tr" ? "en" : "tr"; saveSettings(); drawTarget(); closeSheet(); toast(`Translating into ${LANG_NAMES[settings.target]}`); });
  drawTarget();
  const wordsLink = schoolBook(book.catalogId)?.words ? h("a", { class: "icon-btn", href: "#/class/" + book.catalogId, "aria-label": "Class words for this book", html: I.toc }) : null;

  const pctEl = h("span", { class: "pct" }, "0%");
  const article = h("article", { class: "page", lang: book.lang, id: "page" });
  const barFill = h("span");
  const prevBtn = h("button", { class: "btn small", onclick: () => go(-1) }, icon("prev"), "Previous");
  const nextBtn = h("button", { class: "btn small", onclick: () => go(1) }, "Next", icon("next"));
  const selBtn = h("button", { class: "btn primary sel-btn", hidden: true }, "Translate selection");

  view.append(h("div", { class: "reader" },
    h("header", { class: "rbar" },
      h("a", { class: "icon-btn", href: "#/library", "aria-label": "Back to library", html: I.back }),
      h("div", { class: "rtitle" }, h("strong", {}, book.title), tocSel),
      targetBtn, modeBtn, wordsLink, typeBtn, pctEl),
    typePanel,
    article,
    h("nav", { class: "secnav", "aria-label": "Chapters" }, prevBtn, h("div", { class: "bar thin" }, barFill), nextBtn),
    selBtn));
  R.els = { tocSel, article, pctEl, barFill, prevBtn, nextBtn, selBtn };

  function go(d) {
    const n = R.sec + d;
    if (n >= 0 && n < sections.length) showSection(n, null);
  }

  // start where the reader left off
  const startBlock = book.progress?.block || 0;
  let startSec = sections.findIndex((s) => startBlock >= s.start && startBlock < s.end);
  if (startSec < 0) startSec = 0;
  showSection(startSec, startBlock);

  // interactions
  article.addEventListener("click", (e) => { typePanel.hidden = true; onTextClick(e); });
  const onScroll = () => { R.lastActivity = Date.now(); scheduleProgress(); };
  const onAct = () => { R.lastActivity = Date.now(); };
  const onSel = () => {
    const sel = getSelection();
    const ok = sel && !sel.isCollapsed && article.contains(sel.anchorNode) && sel.toString().trim().length > 1;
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
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointerdown", onAct);
  window.addEventListener("keydown", onAct);
  document.addEventListener("selectionchange", onSel);
  const timer = setInterval(tick, 5000);
  const onHide = () => { if (document.visibilityState === "hidden") flushProgress(); };
  document.addEventListener("visibilitychange", onHide);

  cleanup = () => {
    clearInterval(timer);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointerdown", onAct);
    window.removeEventListener("keydown", onAct);
    document.removeEventListener("selectionchange", onSel);
    document.removeEventListener("visibilitychange", onHide);
    flushProgress();
    if (HL) { CSS.highlights.delete("lu-active"); CSS.highlights.delete("lu-saved"); }
    R = null;
  };
}

function showSection(i, scrollToBlock) {
  const s = R.sections[i];
  R.sec = i;
  closeSheet();
  const { article, tocSel, prevBtn, nextBtn } = R.els;
  article.textContent = "";
  for (let k = s.start; k < s.end; k++) {
    const b = R.blocks[k];
    article.append(h(b.h ? "h2" : "p", { dataset: { i: String(k) } }, b.s));
  }
  if (i < R.sections.length - 1) {
    article.append(h("div", { class: "endnav" },
      h("button", { class: "btn primary", onclick: () => showSection(i + 1, null) }, `Next: ${R.sections[i + 1].title}`)));
  } else {
    article.append(h("div", { class: "endnav" }, h("p", { class: "fine" }, "End of the book.")));
  }
  tocSel.value = String(i);
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === R.sections.length - 1;
  paintSaved();
  requestAnimationFrame(() => {
    if (scrollToBlock != null && scrollToBlock > s.start) {
      const el = article.querySelector(`[data-i="${scrollToBlock}"]`);
      if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - topOffset() - 8);
    } else {
      window.scrollTo(0, 0);
    }
    updateProgress(true);
  });
}

function topOffset() {
  const bar = $(".rbar");
  return bar ? bar.getBoundingClientRect().bottom : 0;
}

let progressQueued = false;
function scheduleProgress() {
  if (progressQueued) return;
  progressQueued = true;
  requestAnimationFrame(() => { progressQueued = false; updateProgress(false); });
}
function updateProgress(force) {
  if (!R) return;
  const { article } = R.els;
  const top = topOffset() + 4;
  let idx = R.sections[R.sec].start;
  for (const el of article.children) {
    if (!el.dataset.i) continue;
    if (el.getBoundingClientRect().bottom > top) { idx = +el.dataset.i; break; }
  }
  const total = R.before[R.before.length - 1] || 1;
  let pct = (R.before[idx] / total) * 100;
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6;
  if (atEnd && R.sec === R.sections.length - 1) pct = 100;
  else if (atEnd) pct = (R.before[R.sections[R.sec].end] / total) * 100;
  const p = R.book.progress || (R.book.progress = { block: 0, percent: 0, seconds: 0 });
  const changed = p.block !== idx || Math.abs(p.percent - pct) > 0.05;
  p.block = idx;
  p.percent = pct;
  if (pct >= 99.5 && !p.finishedAt) p.finishedAt = Date.now();
  R.els.pctEl.textContent = Math.round(pct) + "%";
  R.els.barFill.style.width = pct + "%";
  if (changed || force) R.dirty = true;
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

async function paintSaved() {
  if (!HL || !R) return;
  const words = await db.getAll("words");
  const keys = new Set(words.filter((w) => w.lang === R.book.lang && !/\s/.test(w.key)).map((w) => w.key));
  const ranges = [];
  if (keys.size) {
    for (const el of R.els.article.querySelectorAll("[data-i]")) {
      const node = el.firstChild;
      if (!node || node.nodeType !== 3) continue;
      WORD_RE.lastIndex = 0;
      let m;
      while ((m = WORD_RE.exec(node.data))) {
        if (keys.has(m[0].toLowerCase())) {
          const r = document.createRange();
          r.setStart(node, m.index);
          r.setEnd(node, m.index + m[0].length);
          ranges.push(r);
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
  if (HL) CSS.highlights.set("lu-active", new Highlight(range));
  else {
    const m = h("mark", { class: "lu-active" });
    try { range.surroundContents(m); activeMark = m; } catch (e) { /* skip highlight */ }
  }
}
function clearHighlight() {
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
  const node = el.firstChild;
  if (!node || node.nodeType !== 3 || node !== hit.node) { closeSheet(); return; }
  const text = node.data;
  const sentence = sentenceAt(text, hit.offset);
  if (settings.tapMode === "sentence") {
    const r = document.createRange();
    r.setStart(node, sentence.start);
    r.setEnd(node, Math.min(sentence.end, text.length));
    if (!rangeContains(r, e.clientX, e.clientY)) { closeSheet(); return; }
    highlightRange(r);
    openSentence(sentence.text, r);
    return;
  }
  const w = wordAt(text, hit.offset);
  if (!w) { closeSheet(); return; }
  const r = document.createRange();
  r.setStart(node, w.start);
  r.setEnd(node, w.end);
  if (!rangeContains(r, e.clientX, e.clientY)) { closeSheet(); return; }
  const anchorRect = r.getBoundingClientRect();
  highlightRange(r);
  openWord(w.word, sentence.text, anchorRect, w.start - sentence.start);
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
function placeSheet(rect) {
  if (window.matchMedia("(max-width: 700px)").matches || !rect) {
    sheet.classList.add("bottom");
    sheet.style.left = sheet.style.top = "";
    return;
  }
  sheet.classList.remove("bottom");
  const w = sheet.offsetWidth, hgt = sheet.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const left = Math.min(Math.max(12, rect.left + rect.width / 2 - w / 2), vw - w - 12);
  const below = rect.bottom + 10, above = rect.top - hgt - 10;
  const top = below + hgt < vh - 8 || above < 70 ? below : above;
  sheet.style.left = left + "px";
  sheet.style.top = Math.max(8, top) + "px";
}
function errorText(e) {
  if (e instanceof QuotaError) return "Today's free online translations are used up. Download the on-device translator in Settings to keep going.";
  return e.message || "Couldn't translate this right now.";
}
function engineNote(engine) {
  return engine === "device" ? "Translated on your device" : engine === "online" ? "Translated online by MyMemory" : "";
}

function sheetFrame(titleNode, onSpeak) {
  sheet.textContent = "";
  const body = h("div", { class: "sheet-body" });
  sheet.append(
    h("div", { class: "sheet-head" }, titleNode,
      onSpeak ? h("button", { class: "icon-btn", "aria-label": "Read aloud", html: I.speak, onclick: onSpeak }) : null,
      h("button", { class: "icon-btn close", "aria-label": "Close", html: I.close, onclick: closeSheet })),
    body);
  sheet.hidden = false;
  return body;
}

async function listNames() {
  const lists = (await db.getAll("lists")).map((l) => l.name);
  if (!lists.includes("My words")) lists.unshift("My words");
  return lists;
}

async function saveControls(getEntry) {
  const lists = await listNames();
  if (!lists.includes(settings.lastList)) settings.lastList = "My words";
  const sel = h("select", { class: "list-sel", "aria-label": "Word list" }, lists.map((n) => h("option", { value: n, selected: n === settings.lastList }, n)));
  const btn = h("button", { class: "btn primary small save" }, icon("star"), "Save");
  let savedId = null;
  async function refresh() {
    const e = getEntry();
    const all = await db.getAll("words");
    const hit = all.find((w) => w.key === e.key && w.bookId === e.bookId && w.list === sel.value);
    savedId = hit ? hit.id : null;
    btn.classList.toggle("on", !!savedId);
    btn.lastChild.textContent = savedId ? "Saved" : "Save";
  }
  sel.addEventListener("change", () => { settings.lastList = sel.value; saveSettings(); refresh(); });
  btn.addEventListener("click", async () => {
    if (savedId) {
      await db.del("words", savedId);
      toast("Removed from " + sel.value);
    } else {
      const e = getEntry();
      await db.put("words", { ...e, id: db.uid(), list: sel.value, addedAt: Date.now() });
      toast("Saved to " + sel.value);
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
  if (r.kind === "separable") return `Separable verb: “${r.parts[0]} … ${r.parts[1]}” belongs together.`;
  if (r.kind === "compound") return `Put together from ${r.parts.map((p) => p.lemma).join(" + ")}.`;
  if (r.kind === "suffix") return "Base form worked out from the word's endings.";
  if (r.kind === "old") return "Older spelling or form.";
  return "";
}

async function openWord(word, sentence, rect, at = null) {
  const token = ++lookupToken;
  const src = R.book.lang, tgt = settings.target;
  const full = sentence;
  sentence = sentence.replace(/^[–—-]\s*/, "");
  const entry = {
    key: word.toLowerCase(), word, lemma: "", pos: "", tr: "", def: "", sentence, sentenceTr: "", uncertain: false,
    bookId: R.book.id, bookTitle: R.book.title, lang: src, target: tgt,
  };
  const posEl = h("span", { class: "pos" });
  const body = sheetFrame(h("div", { class: "sheet-title" }, h("span", { class: "w", lang: src }, word), posEl), () => speak(word, src));
  const mainEl = h("div", { class: "meaning" }, h("p", { class: "loading" }, "Looking up…"));
  const extraEl = h("div", { class: "extra" });
  const ctxTr = h("div", { class: "ctx-tr" });
  const note = h("p", { class: "source-note" });
  const notes = new Set();
  const addNote = (t) => { if (t) { notes.add(t); note.textContent = [...notes].join(". "); } };
  body.append(mainEl, extraEl, await saveControls(() => entry),
    h("div", { class: "ctx" }, h("p", { class: "ctx-src", lang: src }, sentence), src === tgt ? null : ctxTr), note);
  if (token !== lookupToken) return;
  placeSheet(rect);

  if (src !== tgt) {
    const show = () => translateInto(ctxTr, sentence, src, tgt, token, (r) => { entry.sentenceTr = r.text; addNote(engineNote(r.engine)); }, () => placeSheet(rect));
    if (settings.autoSentence) show();
    else ctxTr.append(h("button", { class: "btn small ctx-btn", onclick: show }, "Translate sentence"));
  }

  const offline = ["de", "en", "tr"].includes(src);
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
    try { turkish = await toTurkish(found?.lemma || word, src); } catch (e) { failed = e; }
  }
  if (token !== lookupToken) return;
  const inClass = await classHit(word, found?.lemma, ...(src === "en" ? englishStems(word) : []));
  if (token !== lookupToken) return;

  mainEl.textContent = "";
  let guessed = !!found?.uncertain;
  if (found) {
    const first = found.entries[0];
    posEl.textContent = found.kind === "compound" ? "noun" : first.pos;
    entry.pos = posEl.textContent;
    const article = src === "de" && first.pos === "noun" ? GENDER[first.gender] : "";
    if (found.lemma !== word || article) mainEl.append(h("p", { class: "lemma" }, "Base form: ", h("b", { lang: src }, (article ? article + " " : "") + found.lemma)));
    entry.lemma = (article ? article + " " : "") + found.lemma;
    if (entry.lemma === word) entry.lemma = "";
  }
  if (inClass) {
    const t = tgt === "tr" ? inClass.tr : inClass.en;
    mainEl.append(h("p", { class: "main-tr" }, t), h("p", { class: "tag-class" }, "On your class list"));
    entry.tr = t; guessed = false;
    if (!entry.pos) posEl.textContent = entry.pos = inClass.pos;
  }
  const defs = !found ? [] : found.kind === "compound"
    ? found.parts.map((p) => `${p.lemma}: ${p.entries[0].defs[0]}`)
    : found.entries.flatMap((e, i) => e.defs.slice(0, i ? 2 : 3)).slice(0, 5);
  if (defs.length) entry.def = defs.slice(0, 2).join("; ");
  if (!entry.tr && turkish.length) { entry.tr = turkish.slice(0, 3).join(", "); mainEl.append(h("p", { class: "main-tr", lang: "tr" }, entry.tr)); }
  if (defs.length && (tgt === "en" || src === tgt)) {
    if (!entry.tr) entry.tr = found.kind === "compound" ? defs.join(" + ") : defs[0];
    mainEl.append(h("ol", { class: "senses" }, defs.map((d) => h("li", {}, d))));
  }
  // No Turkish entry: translate the word itself when a translator is ready.
  if (!entry.tr && src !== tgt) {
    const base = found?.lemma || word;
    let r = null, err = null;
    try { r = await translate(base, src, tgt, settings); } catch (e) { err = e; }
    if (token !== lookupToken) return;
    if (r) { entry.tr = r.text; guessed = true; mainEl.append(h("p", { class: "main-tr", lang: tgt }, r.text)); addNote(engineNote(r.engine)); }
    else if (defs.length) entry.tr = defs[0];
    else if (failed && !navigator.onLine) mainEl.append(h("p", { class: "err" }, "This part of the dictionary isn't on your device yet. Connect once, or download everything in Settings."));
    else mainEl.append(h("p", {}, "Not in the dictionary. It may be a name."), err instanceof NeedsDownload ? h("p", { class: "fine" }, "Translating the whole sentence can help.") : null);
  } else if (!entry.tr && !defs.length) mainEl.append(h("p", {}, failed ? "The dictionary couldn't be reached." : "Not in the dictionary. It may be a name."));
  if (defs.length && tgt !== "en" && src !== tgt) extraEl.append(h("p", { class: "fine" }, h("b", {}, "English: "), entry.def));

  entry.uncertain = guessed;
  if (found && whyText(found)) extraEl.append(h("p", { class: "fine" }, whyText(found)));
  if (guessed) mainEl.prepend(h("p", { class: "unsure" }, "Best guess, check it against the sentence"));
  if (found?.others.length) {
    extraEl.append(h("div", { class: "others" }, h("span", { class: "fine" }, "Could also be"), found.others.map((o) => h("details", {}, h("summary", { lang: src }, o.lemma), h("p", {}, o.entries[0].defs.slice(0, 2).join("; "))))));
  }
  if (found) addNote("Dictionary: Wiktionary" + (turkish.length ? " and FreeDict" : ""));
  else if (turkish.length) addNote("Dictionary: FreeDict");
  if (!offline) addNote("Looked up online");
  placeSheet(rect);
}

/** Puts a translation into `box`, or offers the download that makes it possible. */
async function translateInto(box, text, src, tgt, token, onDone, onLayout, opts = {}) {
  box.textContent = "";
  box.append(h("p", { class: "loading" }, opts.download ? "Downloading the translator, then translating…" : "Translating…"));
  try {
    const r = await translate(text, src, tgt, settings, opts);
    if (token !== lookupToken) return;
    box.textContent = "";
    box.append(h("p", { lang: tgt }, r.text));
    if (r.uncertain) box.append(h("p", { class: "unsure" }, "Translated through English, so details can be wrong"));
    onDone(r);
  } catch (e) {
    if (token !== lookupToken) return;
    box.textContent = "";
    const again = (o) => () => translateInto(box, text, src, tgt, token, onDone, onLayout, o);
    const online = h("button", { class: "btn small ghost", onclick: again({ online: true }) }, "Translate online once");
    if (e instanceof NeedsDownload) {
      box.append(h("p", { class: "fine" }, `Sentences are translated on your device after one download of about ${e.mb} MB. Use Wi-Fi if you can.`),
        h("div", { class: "row-actions" }, h("button", { class: "btn small primary", onclick: again({ download: true }) }, "Download"), online),
        h("p", { class: "fine" }, "Online sends this sentence to MyMemory."));
    } else box.append(h("p", { class: "err" }, errorText(e)), opts.online || !navigator.onLine ? null : online);
  }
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
  const body = sheetFrame(h("div", { class: "sheet-title" }, h("span", { class: "label" }, label)), () => speak(text, src));
  const out = h("div", { class: "main-tr" });
  const note = h("p", { class: "source-note" });
  body.append(h("p", { class: "ctx-src big", lang: src }, text), src === tgt ? h("p", { class: "fine" }, `This book is already in ${LANG_NAMES[tgt]}. You can change the translation language in Settings.`) : out, await saveControls(() => entry), note);
  if (token !== lookupToken) return;
  placeSheet(rect);
  if (src === tgt) return;
  await translateInto(out, text, src, tgt, token, (r) => { entry.tr = entry.sentenceTr = r.text; entry.uncertain = !!r.uncertain; note.textContent = engineNote(r.engine); }, () => placeSheet(rect));
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
document.addEventListener("pointerdown", (e) => {
  if (sheet.hidden) return;
  if (sheet.contains(e.target) || (e.target.closest && e.target.closest("#page, .sel-btn"))) return;
  closeSheet();
});
window.addEventListener("resize", () => { if (!sheet.hidden) sheet.classList.toggle("bottom", window.matchMedia("(max-width: 700px)").matches); });

// ---------------------------------------------------------------- words
const wordsState = { list: "All", book: "", q: "" };

async function renderWords() {
  const lists = await listNames();
  const all = (await db.getAll("words")).sort((a, b) => b.addedAt - a.addedAt);
  const books = await db.getAll("books");
  const titles = Object.fromEntries(books.map((b) => [b.id, b.title]));
  if (wordsState.list !== "All" && !lists.includes(wordsState.list)) wordsState.list = "All";

  const wrap = h("div", { class: "wrap" });
  const filtered = () => all.filter((w) =>
    (wordsState.list === "All" || w.list === wordsState.list) &&
    (!wordsState.book || w.bookId === wordsState.book) &&
    (!wordsState.q || (w.word + " " + w.lemma + " " + w.tr).toLowerCase().includes(wordsState.q.toLowerCase())));

  const chips = h("div", { class: "chips", role: "tablist", "aria-label": "Lists" });
  const drawChips = () => {
    chips.textContent = "";
    ["All", ...lists].forEach((n) => {
      const count = n === "All" ? all.length : all.filter((w) => w.list === n).length;
      chips.append(h("button", { class: "chip-btn", role: "tab", "aria-selected": wordsState.list === n ? "true" : "false", onclick: () => { wordsState.list = n; route(); } }, n, h("span", { class: "count" }, String(count))));
    });
    const input = h("input", { class: "new-list", placeholder: "New list name", "aria-label": "New list name", maxlength: 40 });
    const add = h("button", { class: "chip-btn add" }, "+ New list");
    add.addEventListener("click", async () => {
      if (input.hidden) { input.hidden = false; input.focus(); return; }
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      await db.put("lists", { name, createdAt: Date.now() });
      wordsState.list = name;
      settings.lastList = name;
      saveSettings();
      route();
    });
    input.hidden = true;
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") add.click(); });
    chips.append(add, input);
  };
  drawChips();

  const search = h("input", { type: "search", placeholder: "Search words", "aria-label": "Search words", value: wordsState.q });
  const bookSel = h("select", { "aria-label": "Filter by book" }, h("option", { value: "" }, "All books"),
    books.map((b) => h("option", { value: b.id, selected: b.id === wordsState.book }, b.title)));
  const listEl = h("ul", { class: "wordlist" });
  const countEl = h("p", { class: "fine" });

  const draw = () => {
    const items = filtered();
    countEl.textContent = `${items.length} ${items.length === 1 ? "entry" : "entries"}`;
    listEl.textContent = "";
    if (!items.length) {
      listEl.append(h("li", { class: "empty-li" }, all.length ? "Nothing matches these filters." : "No saved words yet. While reading, tap a word and press Save."));
      return;
    }
    for (const w of items) {
      const move = h("select", { "aria-label": "Move to list" }, lists.map((n) => h("option", { value: n, selected: n === w.list }, n)));
      move.addEventListener("change", async () => { w.list = move.value; await db.put("words", w); toast("Moved to " + w.list); route(); });
      const del = h("button", { class: "icon-btn", "aria-label": "Delete " + w.word, html: I.close });
      del.addEventListener("click", async () => { await db.del("words", w.id); toast(`Deleted “${w.word}”`); route(); });
      listEl.append(h("li", { class: "wcard" },
        h("div", { class: "wtop" },
          h("span", { class: "w", lang: w.lang }, w.word),
          w.lemma ? h("span", { class: "lem", lang: w.lang }, w.lemma) : null,
          w.pos ? h("span", { class: "pos" }, w.pos.toLowerCase()) : null,
          h("span", { class: "spacer" }),
          h("button", { class: "icon-btn", "aria-label": "Read aloud", html: I.speak, onclick: () => speak(w.word, w.lang) }),
          del),
        w.tr ? h("p", { class: "tr", lang: w.target }, w.tr) : null,
        w.uncertain ? h("p", { class: "unsure" }, "Best guess") : null,
        w.sentence && w.sentence !== w.word ? h("p", { class: "sent", lang: w.lang }, w.sentence) : null,
        w.sentenceTr && w.sentenceTr !== w.tr ? h("p", { class: "sent-tr", lang: w.target }, w.sentenceTr) : null,
        h("div", { class: "wmeta" }, h("span", {}, titles[w.bookId] || w.bookTitle || ""), h("span", {}, new Date(w.addedAt).toLocaleDateString()), move)));
    }
  };
  search.addEventListener("input", () => { wordsState.q = search.value; draw(); });
  bookSel.addEventListener("change", () => { wordsState.book = bookSel.value; draw(); });

  const inList = all.filter((w) => wordsState.list === "All" || w.list === wordsState.list);
  const dueNow = queue(inList).length;
  const practise = h("a", { class: "btn primary", href: "#/practice" + (wordsState.list === "All" ? "" : "/" + encodeURIComponent(wordsState.list)) }, dueNow ? `Practise ${dueNow}` : "Practise");
  const withLists = catalog.books.filter((c) => c.words);
  const exportBtn = h("button", { class: "btn" }, "Export CSV");
  exportBtn.addEventListener("click", () => {
    const items = filtered();
    if (!items.length) { toast("Nothing to export yet"); return; }
    // A leading = + - @ would run as a formula in Excel, so it gets an apostrophe.
    const q = (s) => `"${String(s || "").replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [["Word", "Base form", "Translation", "Sentence", "Sentence translation", "Book", "List", "Added"].map(q).join(",")];
    items.forEach((w) => rows.push([w.word, w.lemma, w.tr, w.sentence, w.sentenceTr, titles[w.bookId] || w.bookTitle, w.list, new Date(w.addedAt).toISOString().slice(0, 10)].map(q).join(",")));
    download(`leselupe-${wordsState.list === "All" ? "words" : wordsState.list.replace(/\W+/g, "-")}.csv`, "﻿" + rows.join("\n"), "text/csv;charset=utf-8");
  });
  const deleteList = wordsState.list !== "All" && wordsState.list !== "My words"
    ? h("button", { class: "btn ghost danger", onclick: async (e) => {
        const b = e.currentTarget;
        if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Tap again: words move to My words"; return; }
        for (const w of all.filter((x) => x.list === wordsState.list)) { w.list = "My words"; await db.put("words", w); }
        await db.del("lists", wordsState.list);
        wordsState.list = "All";
        route();
      } }, "Delete list")
    : null;

  wrap.append(
    h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Words"), h("p", { class: "lede" }, "Everything you saved, with the sentence it came from.")),
      h("div", { class: "row-actions" }, practise, exportBtn, deleteList)),
    withLists.length ? h("section", { class: "class-row" }, h("h2", { class: "shelf-title" }, "Class word lists"), h("div", { class: "class-links" }, withLists.map((c) =>
      h("a", { class: "class-link card", href: "#/class/" + c.id }, cover(c, "tiny"), h("span", {}, h("strong", { lang: c.lang }, c.title), h("span", { class: "fine" }, shelves.find((s) => s.id === c.grade)?.name || "")))))) : null,
    h("h2", { class: "shelf-title" }, "Your words"),
    chips,
    h("div", { class: "filters" }, search, bookSel, countEl),
    listEl);
  view.append(wrap);
  draw();
}

// ---------------------------------------------------------------- class word lists
async function renderClass(id) {
  const c = schoolBook(id), list = await classList(id);
  if (!list) { view.append(h("div", { class: "wrap" }, h("p", { class: "error" }, "This word list couldn't be loaded."))); return; }
  const listName = `${c.title} (class)`, all = await db.getAll("words");
  const have = new Set(all.filter((w) => w.list === listName).map((w) => w.key));
  const make = (x) => ({ id: db.uid(), key: x.w.toLowerCase(), word: x.w, lemma: "", pos: x.pos, tr: settings.target === "tr" ? x.tr : x.en, def: "", sentence: "", sentenceTr: "", uncertain: false, bookId: "class-" + id, bookTitle: c.title, lang: list.lang, target: settings.target, list: listName, addedAt: Date.now() });
  const add = async (items) => { await db.put("lists", { name: listName, createdAt: Date.now() }); await db.putMany("words", items.map(make)); };
  const missing = () => list.words.filter((x) => !have.has(x.w.toLowerCase()));
  const addAll = h("button", { class: "btn primary" });
  const label = () => { const n = missing().length; addAll.textContent = n ? `Add ${n} words to my flashcards` : "All added"; addAll.disabled = !n; };
  const rows = h("ul", { class: "classlist" });
  const draw = () => {
    label();
    rows.replaceChildren(...list.words.map((x) => {
      const on = have.has(x.w.toLowerCase());
      return h("li", {}, h("div", { class: "cw" }, h("b", { lang: list.lang }, x.w), h("span", { class: "pos" }, x.pos)),
        h("div", { class: "ct" }, h("span", { lang: "en" }, x.en), h("span", { lang: "tr" }, x.tr)),
        h("button", { class: "icon-btn" + (on ? " on" : ""), disabled: on, "aria-label": on ? `${x.w} is saved` : `Save ${x.w}`, html: I.star, onclick: async () => { await add([x]); have.add(x.w.toLowerCase()); draw(); } }));
    }));
  };
  addAll.addEventListener("click", async () => { const m = missing(); await add(m); m.forEach((x) => have.add(x.w.toLowerCase())); toast(`${m.length} words added. Practise them under Words.`); draw(); });
  view.append(h("div", { class: "wrap" },
    h("a", { class: "backlink", href: "#/words" }, icon("back"), "Words"),
    h("div", { class: "head-row" }, h("div", {}, h("h1", { lang: c.lang }, c.title), h("p", { class: "lede" }, `${list.words.length} words for this book. This is a first draft that no teacher has checked yet.`)), addAll), rows));
  draw();
}

// ---------------------------------------------------------------- flashcards
async function renderPractice(listName) {
  const all = await db.getAll("words");
  const pool = all.filter((w) => !listName || w.list === listName);
  const cards = queue(pool);
  const total = cards.length;
  let done = 0, again = 0;
  const wrap = h("div", { class: "wrap practice" });
  view.append(wrap);
  const finish = () => {
    wrap.textContent = "";
    const next = pool.filter((w) => w.srs && w.tr && w.srs.due > Date.now()).sort((a, b) => a.srs.due - b.srs.due)[0];
    const more = queue(pool).length;
    const when = next ? daysUntil(next.srs.due) : 0;
    wrap.append(h("div", { class: "empty" },
      h("h1", {}, total ? "Done for now" : pool.length ? "Nothing to practise today" : "No flashcards yet"),
      h("p", { class: "lede" }, total ? `You went through ${total} ${total === 1 ? "card" : "cards"}${again ? ` and repeated ${again}` : ""}.` : pool.length ? "Your words are all up to date." : "Save words while you read, or add a class list."),
      next ? h("p", { class: "fine" }, `Next cards ${when <= 1 ? "tomorrow" : `in ${when} days`}.`) : null,
      h("div", { class: "row-actions" }, more ? h("button", { class: "btn primary", onclick: route }, `Practise ${more} more`) : null, h("a", { class: "btn" + (more ? "" : " primary"), href: "#/words" }, "Back to words"))));
  };
  const step = () => {
    const w = cards[0];
    if (!w) { finish(); return; }
    wrap.textContent = "";
    const back = h("div", { class: "fc-back", hidden: true },
      h("p", { class: "fc-tr", lang: w.target }, w.tr),
      w.lemma ? h("p", { class: "fine" }, "Base form: ", h("b", { lang: w.lang }, w.lemma)) : null,
      w.uncertain ? h("p", { class: "unsure" }, "Saved as a best guess") : null,
      w.sentenceTr && w.sentenceTr !== w.tr ? h("p", { class: "fine", lang: w.target }, w.sentenceTr) : null);
    const show = h("button", { class: "btn primary big", onclick: () => reveal() }, "Show answer");
    const grade = async (g) => {
      w.srs = schedule(w.srs, g);
      await db.put("words", w);
      cards.shift();
      if (g === "again") { again++; cards.splice(Math.min(3, cards.length), 0, w); } else done++;
      step();
    };
    const preview = (g) => { const n = schedule(w.srs, g).ivl; return n === 1 ? "tomorrow" : `in ${n} days`; };
    const g = (v, label, sub) => h("button", { class: "btn grade " + v, onclick: () => grade(v) }, h("span", {}, label), h("small", {}, sub));
    const grades = h("div", { class: "grades-row", hidden: true }, g("again", "Again", "soon"), g("good", "Knew it", preview("good")), g("easy", "Easy", preview("easy")));
    const reveal = () => { back.hidden = false; show.hidden = true; grades.hidden = false; grades.children[1].focus({ preventScroll: true }); };
    wrap.append(
      h("div", { class: "fc-top" }, h("a", { class: "icon-btn", href: "#/words", "aria-label": "Stop practising", html: I.close }), h("div", { class: "bar", role: "progressbar", "aria-label": "Cards done", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": done }, h("span", { style: { width: (done / total) * 100 + "%" } })), h("span", { class: "num fine" }, `${done} of ${total}`)),
      h("div", { class: "flashcard card" },
        h("div", { class: "fc-front" }, h("p", { class: "fc-word" + (w.word.length > 40 ? " long" : ""), lang: w.lang }, w.word), h("button", { class: "icon-btn", "aria-label": "Read aloud", html: I.speak, onclick: () => speak(w.word, w.lang) })),
        w.sentence && w.sentence !== w.word ? h("p", { class: "fc-sent", lang: w.lang }, w.sentence) : null, back),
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
  wrap.append(h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Reading stats"), h("p", { class: "lede" }, "Time counts only while a book is open and you're active."))));
  const tile = (label, value, sub) => h("div", { class: "tile card" }, h("p", { class: "tile-label" }, label), h("p", { class: "tile-value" }, value), sub ? h("p", { class: "fine" }, sub) : null);
  wrap.append(h("div", { class: "tiles" },
    tile("Today", fmtDuration(todaySec)),
    tile("Streak", `${streak} ${streak === 1 ? "day" : "days"}`, "Days with at least 1 minute"),
    tile("Total time", fmtDuration(totalSec)),
    tile("Words saved", String(words.length)),
    tile("Words read", wordsRead.toLocaleString()),
    tile("Books finished", `${finished} of ${books.length}`)));

  // last 14 days
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const x = new Date();
    x.setDate(x.getDate() - i);
    series.push({ k: dayKey(x), label: x.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2), day: x.getDate(), min: Math.round((byDay[dayKey(x)] || 0) / 60) });
  }
  const maxMin = Math.max(10, ...series.map((s) => s.min));
  const chart = h("div", { class: "chart", role: "img", "aria-label": "Minutes read per day over the last 14 days: " + series.map((s) => `${s.k} ${s.min} min`).join(", ") },
    series.map((s) => h("div", { class: "col" + (s.k === today() ? " now" : "") },
      h("span", { class: "val" }, s.min ? String(s.min) : ""),
      h("div", { class: "bar-v", style: { height: Math.max(s.min ? 4 : 1, (s.min / maxMin) * 100) + "%" } }),
      h("span", { class: "day" }, String(s.day)))));
  wrap.append(h("section", { class: "card pad" }, h("h2", {}, "Minutes read, last 14 days"), chart));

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
    wrap.append(h("section", { class: "card pad" }, h("h2", {}, "Books"),
      h("div", { class: "table-wrap" }, h("table", { class: "stats" },
        h("thead", {}, h("tr", {}, h("th", {}, "Book"), h("th", { class: "num" }, "Read"), h("th", { class: "num" }, "Time"), h("th", { class: "num" }, "Words"))),
        h("tbody", {}, rows)))));
  }
  view.append(wrap);
}

// ---------------------------------------------------------------- discover (Project Gutenberg)
const discoverState = { q: "", lang: "de", results: null, error: null, next: null };

async function renderDiscover() {
  const wrap = h("div", { class: "wrap" });
  const q = h("input", { type: "search", placeholder: "Author or title, e.g. Kafka", "aria-label": "Search Project Gutenberg", value: discoverState.q });
  const lang = h("select", { "aria-label": "Book language" }, Object.entries(LANG_NAMES).map(([k, v]) => h("option", { value: k, selected: k === discoverState.lang }, v)));
  const results = h("div", { class: "results" });
  const form = h("form", { class: "search-row", onsubmit: (e) => { e.preventDefault(); run(q.value.trim(), lang.value); } }, q, lang, h("button", { class: "btn primary", type: "submit" }, "Search"));
  const suggestions = ["Kafka", "Goethe", "Schiller", "Fontane", "Storm", "Grimm", "Heine", "Hoffmann"];
  const chipRow = h("div", { class: "chips" }, h("span", { class: "fine" }, "Try:"), suggestions.map((s) => h("button", { class: "chip-btn", type: "button", onclick: () => { q.value = s; lang.value = "de"; run(s, "de"); } }, s)));

  wrap.append(
    h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Free books"), h("p", { class: "lede" }, "Public-domain classics from Project Gutenberg. They go into the Other tab, or to a grade if they're on a school list."))),
    form, chipRow, results,
    h("p", { class: "fine" }, "Project Gutenberg books are free and public domain in the USA. Check the rules in your country before downloading."));
  view.append(wrap);

  async function run(query, language) {
    discoverState.q = query;
    discoverState.lang = language;
    results.textContent = "";
    results.append(h("p", { class: "loading" }, "Searching…"));
    try {
      const data = await searchGutenberg(query, language);
      discoverState.results = data.results || [];
      draw();
    } catch (e) {
      results.textContent = "";
      const url = `https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(query)}`;
      results.append(h("div", { class: "card pad" },
        h("p", {}, "Couldn't reach the Gutenberg catalog right now."),
        h("p", {}, "You can search on ", h("a", { href: url, target: "_blank", rel: "noopener" }, "gutenberg.org"), ", download the EPUB, then import it in your Library.")));
    }
  }
  function draw() {
    results.textContent = "";
    const items = discoverState.results || [];
    if (!items.length) { results.append(h("p", { class: "fine" }, "No books found. Try another spelling or language.")); return; }
    for (const it of items.slice(0, 32)) {
      const authors = (it.authors || []).map((a) => a.name).join("; ");
      const status = h("p", { class: "fine status" });
      const add = h("button", { class: "btn small primary" }, "Add to library");
      add.addEventListener("click", async () => {
        add.disabled = true;
        status.textContent = "Downloading…";
        try {
          const raw = await fetchGutenbergBook(it, (m) => { status.textContent = m; });
          raw.title = raw.title || it.title;
          raw.author = raw.author || authors;
          raw.lang = raw.lang || (it.languages || [])[0];
          const book = finalizeBook(raw);
          const id = await saveNewBook(book, { source: "gutenberg", gutenbergId: it.id, catalogId: undefined });
          status.textContent = "";
          status.append("Added. ", h("a", { href: "#/read/" + encodeURIComponent(id) }, "Start reading"));
          add.textContent = "Added";
        } catch (e) {
          add.disabled = false;
          status.textContent = "";
          if (e.fallback) {
            status.append("Your browser couldn't download it directly. ", h("a", { href: e.fallback, target: "_blank", rel: "noopener" }, "Get the EPUB on Gutenberg"), ", then import it in your Library.");
          } else status.textContent = e.message;
        }
      });
      results.append(h("article", { class: "result card" },
        h("div", { class: "spine sm", style: { background: hueFor(it.title || "") } }, h("span", {}, (it.title || "?").slice(0, 1))),
        h("div", { class: "result-body" },
          h("h3", {}, it.title),
          authors ? h("p", { class: "book-author" }, authors) : null,
          h("p", { class: "fine" }, `${(it.languages || []).map((l) => LANG_NAMES[l] || l).join(", ")} · ${Number(it.download_count || 0).toLocaleString()} downloads`),
          status),
        add));
    }
  }
  if (discoverState.results) draw();
}

// ---------------------------------------------------------------- settings
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; });

async function renderSettings() {
  const wrap = h("div", { class: "wrap narrow" });
  const radio = (name, value, label, current, onchange) =>
    h("label", { class: "radio" }, h("input", { type: "radio", name, value, checked: current === value, onchange }), h("span", {}, label));
  const check = (label, on, onchange) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, onchange: (e) => onchange(e.target.checked) }), h("span", {}, label));

  const targetGroup = h("fieldset", { class: "card pad" }, h("legend", {}, "Translate into"),
    h("div", { class: "radios" },
      radio("target", "en", "English", settings.target, () => { settings.target = "en"; saveSettings(); route(); }),
      radio("target", "tr", "Türkçe", settings.target, () => { settings.target = "tr"; saveSettings(); route(); })),
    check("Translate the whole sentence when I tap a word", !!settings.autoSentence, (v) => { settings.autoSentence = v; saveSettings(); }));

  // ---- offline downloads
  const dl = (title, about, have, run) => {
    const state = h("span", { class: "chip" }), btn = h("button", { class: "btn small" }, "Download");
    const set = (ok) => { state.textContent = ok ? "On this device" : "Not downloaded"; state.classList.toggle("ok", ok); btn.hidden = ok; };
    have().then(set).catch(() => set(false));
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try { await run((t) => { state.textContent = t; }); requestPersist(); set(true); } catch (e) { console.error(e); set(false); toast("The download stopped. Check your connection and try again.", "error"); }
      btn.disabled = false;
    });
    return h("div", { class: "dl" }, h("div", {}, h("b", {}, title), h("p", { class: "fine" }, about)), h("div", { class: "dl-side" }, state, btn));
  };
  const pairs = settings.target === "tr" ? [["de", "tr", "German to Turkish", 40], ["en", "tr", "English to Turkish", 15]] : [["de", "en", "German to English", 25], ["tr", "en", "Turkish to English", 15]];
  const offline = h("fieldset", { class: "card pad" }, h("legend", {}, "Offline"),
    h("p", { class: "fine" }, "Everything here runs on your device. Nothing you read is sent anywhere."),
    dl("Dictionary", "Word meanings for German, Turkish and English. About 11 MB to download.", async () => (await storedShare()) >= 1, (say) => downloadAll((n, t) => say(`${Math.round((n / t) * 100)}%`))),
    pairs.map(([a, b, name, mb]) => dl(`${name} sentences`, `About ${mb} MB to download.`, async () => (await engine.missingMB(a, b)) === 0, async (say) => { say("Downloading…"); await engine.prepare(a, b); })));

  const used = await onlineCharsToday();
  const limit = settings.email ? 50000 : 5000;
  const email = h("input", { type: "email", placeholder: "you@example.com", value: settings.email, autocomplete: "email" });
  email.addEventListener("change", () => { settings.email = email.value.trim(); saveSettings(); toast(settings.email ? "Email saved on this device" : "Email removed"); });
  const online = h("fieldset", { class: "card pad" }, h("legend", {}, "Online translation"),
    check("Use MyMemory when on-device translation isn't available", !!settings.online, (v) => { settings.online = v; saveSettings(); }),
    h("p", { class: "fine" }, "This sends the word or sentence to MyMemory, a free service with a daily limit. It's off unless you turn it on."),
    h("p", { class: "kv fine" }, h("span", {}, "Used today"), h("span", { class: "num" }, `${used.toLocaleString("en")} of about ${limit.toLocaleString("en")} characters`)),
    h("details", { open: !!settings.email }, h("summary", {}, "Raise the daily limit"),
      h("label", { class: "field" }, h("span", {}, "Email for MyMemory (optional)"), email),
      h("p", { class: "fine" }, "Your email is saved only in this browser and sent to ", h("a", { href: "https://mymemory.translated.net", target: "_blank", rel: "noopener" }, "MyMemory"), " with each online translation. Leselupe has no connection to them, and their privacy policy applies.")));

  const lookGroup = h("fieldset", { class: "card pad" }, h("legend", {}, "Look"), themePicker(), sizeSlider());

  const backupIn = h("input", { type: "file", accept: "application/json,.json", hidden: true });
  const STORES = ["books", "content", "words", "lists", "days"];
  backupIn.addEventListener("change", async () => {
    const f = backupIn.files[0];
    backupIn.value = "";
    if (!f) return;
    try {
      let data;
      try { data = JSON.parse(await f.text()); } catch (e) { throw new Error("This file can't be read as a backup."); }
      if (data?.app !== "leselupe") throw new Error("This isn't a Leselupe backup file.");
      const key = { lists: "name", days: "date" };
      for (const s of STORES) if (data[s] !== undefined && !(Array.isArray(data[s]) && data[s].every((x) => x && typeof x[key[s] || "id"] === "string"))) throw new Error("This backup is damaged, so nothing was changed.");
      const n = (s) => (data[s] || []).length;
      if (await dialog("Restore this backup?", h("p", {}, `It has ${n("books")} books and ${n("words")} saved words. Anything on this device with the same entry is replaced; the rest stays.`), [{ label: "Cancel" }, { label: "Restore", value: "yes", class: "primary" }]) !== "yes") return;
      for (const s of STORES) if (data[s]) await db.putMany(s, data[s]);
      if (data.settings && typeof data.settings === "object") { const { email: _, online: __, ...rest } = data.settings; settings = { ...settings, ...rest }; saveSettings(); }
      toast("Backup restored");
      route();
    } catch (e) { toast(e.message, "error"); }
  });
  const dataGroup = h("fieldset", { class: "card pad" }, h("legend", {}, "Your data"),
    h("p", { class: "fine" }, "Books, progress and words are stored only in this browser. Safari can clear them if you don't open the site for a while, so add Leselupe to your Home Screen and download a backup now and then."),
    h("div", { class: "row-actions" },
      h("button", { class: "btn", onclick: async () => {
        const { email: _, ...safe } = settings;
        const data = { app: "leselupe", version: 2, exportedAt: new Date().toISOString(), settings: safe };
        for (const s of STORES) data[s] = await db.getAll(s);
        download(`leselupe-backup-${today()}.json`, JSON.stringify(data), "application/json");
      } }, "Download backup"),
      backupIn, h("button", { class: "btn", onclick: () => backupIn.click() }, "Restore backup")));

  const installGroup = h("fieldset", { class: "card pad" }, h("legend", {}, "Add to Home Screen"),
    installEvent ? h("button", { class: "btn primary", onclick: async () => { const e = installEvent; installEvent = null; e.prompt(); await e.userChoice.catch(() => {}); route(); } }, "Install Leselupe") : null,
    h("p", {}, h("b", {}, "iPad and iPhone: "), "open this page in Safari, tap Share, then Add to Home Screen."),
    h("p", {}, h("b", {}, "Android: "), "open the browser menu, then Install app."));

  const link = (href, t) => h("a", { href, target: "_blank", rel: "noopener" }, t);
  const about = h("section", { class: "card pad about" }, h("h2", {}, "About"),
    h("p", {}, "Leselupe is an unofficial student project. It's free, with no ads and no tracking."),
    h("p", { class: "fine" }, "Dictionary: ", link("https://en.wiktionary.org", "Wiktionary"), " via ", link("https://kaikki.org", "kaikki.org"), " (CC BY-SA), ", link("https://freedict.org", "FreeDict"), " (GPL). Sentence translation: ", link("https://github.com/mozilla/translations", "Mozilla"), " (MPL 2.0). Free books: ", link("https://www.gutenberg.org", "Project Gutenberg"), "."));

  wrap.append(h("h1", {}, "Settings"), targetGroup, offline, lookGroup, dataGroup, installGroup, online, about);
  view.append(wrap);
}
function themePicker() {
  return h("div", { class: "themes", role: "radiogroup", "aria-label": "Theme" }, [["system", "Auto"], ["light", "Light"], ["sepia", "Sepia"], ["dark", "Dark"]].map(([t, label]) =>
    h("label", { class: "theme " + t }, h("input", { type: "radio", name: "theme" + Math.random().toString(36).slice(2, 5), checked: settings.theme === t, onchange: (e) => {
      e.target.closest(".themes").querySelectorAll("input").forEach((i) => { i.checked = i === e.target; });
      settings.theme = t; saveSettings();
    } }), h("span", { class: "swatch", "aria-hidden": "true" }, "Aa"), h("span", {}, label))));
}
function sizeSlider() {
  return h("label", { class: "field" }, h("span", {}, "Text size in books"),
    h("input", { type: "range", min: 15, max: 32, step: 1, value: String(settings.fontSize), oninput: (e) => { settings.fontSize = +e.target.value; saveSettings(); } }));
}

// ---------------------------------------------------------------- start
window.addEventListener("hashchange", route);
(async function start() {
  await Promise.all([loadSettings(), loadCatalog()]);
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  route();
})();
