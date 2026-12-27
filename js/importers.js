// Turn EPUB, PDF and TXT files into a list of blocks: [{h: 0|1, s: "text"}].
import { T } from "./i18n.js";
import { guessLanguage, normalizeSpace } from "./text.js";

const HEADING_ALT = /^(?:[\p{L}\d]+\.?\s+)?(?:kapitel|chapter|teil|part|buch|book|abschnitt|bölüm|chapitre|capítulo|capitolo|hoofdstuk)(?:\s+[\p{L}\d]+\.?)?$/iu;
function looksLikeHeading(s) {
  return s.length < 70 && (HEADING_WORD.test(s) && !/[.!?,;:]$/.test(s.replace(/^\S+\s+[\dIVXLC]+\.$/, "x")) || HEADING_ALT.test(s));
}
const HEADING_WORD = /^(kapitel|chapter|teil|part|buch|book|abschnitt|section|capítulo|capitulo|chapitre|capitolo|hoofdstuk|bölüm|rozdział|kapitlet|prolog|prologue|epilog|epilogue|vorwort|nachwort|einleitung|preface|introduction)\b/i;

/** PDFs that only have real pages: Turkish ones (nothing to translate at this school) and scans (nothing to tap). The others can also be read as text. */
export const onlyPages = (book, lang) => !!book.pdf && (lang === "tr" || !book.blocks.length);
/** With {pages: true} a PDF also comes back as `pdf` and `pageCount`, and a scan has no blocks instead of failing. */
export async function importFile(file, onProgress = () => {}, { pages = false } = {}) {
  const name = file.name || T("Untitled");
  const ext = (name.split(".").pop() || "").toLowerCase();
  let book;
  const buf = await file.arrayBuffer();
  const magic = String.fromCharCode(...new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)));
  if (magic.includes("%PDF-")) {
    book = await parsePdf(pages ? buf.slice(0) : buf, onProgress, pages); // pdf.js empties what it is given
    if (pages) book.pdf = buf;
  } else if (ext === "epub" || (magic.startsWith("PK") && magic.includes("epub"))) {
    book = await parseEpub(buf, onProgress);
  } else if (ext === "txt" || ext === "text" || file.type.startsWith("text/")) {
    book = parseTxt(decodeText(buf));
  } else {
    throw new Error(T("This file type isn't supported. Use an EPUB, PDF or TXT file."));
  }
  if (/\.(html?|docx?|indd|pdf|qxd|rtf|odt)$|^(microsoft word|untitled|unbenannt|adsız)\b/i.test(book.title)) book.title = ""; // the PDF only knows a file name
  if (!book.title) book.title = name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");
  return finalizeBook(book);
}

// UTF-8 first; older German and Turkish files are usually Windows-1254.
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { return new TextDecoder("windows-1254").decode(b); }
}
// "Hin- und Rückweg" keeps its hyphen; "Geschichts-" + "buch" loses it.
const JOINS = /^(?!(?:und|oder|bis|sowie|and|or|ve|veya)\s)\p{Ll}/u;

export function finalizeBook(book) {
  let blocks = book.blocks.filter((b) => b.s && b.s.trim());
  blocks = stripGutenbergBoilerplate(blocks);
  if (!blocks.length && !book.pdf) throw new Error(T("No readable text was found in this file."));
  const sample = blocks.slice(0, 300).map((b) => b.s).join(" ") || book.title || "";
  const lang = normalizeLang(book.lang) || guessLanguage(sample);
  return { title: (book.title || T("Untitled")).trim(), author: (book.author || "").trim(), lang, blocks, ...(book.pdf ? { pdf: book.pdf, pageCount: book.pageCount } : {}) };
}

function normalizeLang(code) {
  if (!code) return null;
  const c = String(code).toLowerCase().slice(0, 2);
  return /^[a-z]{2}$/.test(c) ? c : null;
}

export function stripGutenbergBoilerplate(blocks) {
  const startIdx = blocks.findIndex((b) => /\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG/i.test(b.s));
  if (startIdx >= 0) blocks = blocks.slice(startIdx + 1);
  const endIdx = blocks.findIndex((b) => /\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i.test(b.s));
  if (endIdx >= 0) blocks = blocks.slice(0, endIdx);
  return blocks;
}

// ---------- TXT ----------
export function parseTxt(raw) {
  let text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  let title = "", author = "", lang = "";
  const head = text.slice(0, 3000);
  const t = head.match(/^Title:\s*(.+)$/m);
  const a = head.match(/^Author:\s*(.+)$/m);
  const l = head.match(/^Language:\s*(.+)$/m);
  if (t) title = t[1].trim();
  if (a) author = a[1].trim();
  if (l) lang = { german: "de", english: "en", french: "fr", spanish: "es", italian: "it", dutch: "nl", turkish: "tr", portuguese: "pt" }[l[1].trim().toLowerCase()] || "";
  const startMatch = text.match(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  if (startMatch) text = text.slice(startMatch.index + startMatch[0].length);
  const endMatch = text.match(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (endMatch) text = text.slice(0, endMatch.index);

  const paras = text.split(/\n\s*\n+/);
  const blocks = [];
  for (const p of paras) {
    const lines = p.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lines.length) continue;
    const joined = lines.reduce((acc, line) => {
      if (!acc) return line;
      if (/[\p{L}]-$/u.test(acc) && JOINS.test(line)) return acc.slice(0, -1) + line;
      return acc + " " + line;
    }, "");
    const s = normalizeSpace(joined);
    blocks.push({ h: isHeading(s, lines.length) ? 1 : 0, s });
  }
  if (!title && blocks.length && blocks[0].h) title = blocks[0].s;
  return { title, author, lang, blocks };
}

function isHeading(s, lineCount) {
  if (lineCount > 2 || s.length > 70) return false;
  if (HEADING_WORD.test(s) || HEADING_ALT.test(s)) return true;
  if (/^[IVXLC]+\.?$/.test(s) || /^\d{1,3}\.?$/.test(s)) return true;
  if (/[.!?,;:]$/.test(s)) return false;
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}

// ---------- EPUB ----------
export async function parseEpub(buf, onProgress = () => {}) {
  if (!globalThis.JSZip) throw new Error(T("The EPUB reader didn't load. Check your connection and reload."));
  const zip = await JSZip.loadAsync(buf).catch(() => { throw new Error(T("This EPUB is damaged and can't be read.")); });
  const locks = parseXml(await readZipText(zip, "META-INF/encryption.xml"));
  if ([...locks.getElementsByTagNameNS("*", "CipherReference")].some((r) => /\.x?html?$/i.test(r.getAttribute("URI") || ""))) {
    throw new Error(T("This EPUB is copy-protected (DRM), so it only opens in the shop's own app."));
  }
  const containerXml = await readZipText(zip, "META-INF/container.xml");
  if (!containerXml) throw new Error(T("This EPUB is missing its table of contents file."));
  const container = parseXml(containerXml);
  const rootPath = container.querySelector("rootfile")?.getAttribute("full-path");
  if (!rootPath) throw new Error(T("This EPUB is damaged (no rootfile)."));
  const opf = parseXml(await readZipText(zip, rootPath));
  const base = rootPath.includes("/") ? rootPath.slice(0, rootPath.lastIndexOf("/") + 1) : "";
  const meta = (tag) => {
    const el = opf.getElementsByTagNameNS("*", tag)[0];
    return el ? el.textContent.trim() : "";
  };
  const title = meta("title"), author = meta("creator"), lang = meta("language");
  const manifest = {};
  for (const item of opf.getElementsByTagNameNS("*", "item")) {
    manifest[item.getAttribute("id")] = { href: item.getAttribute("href"), type: item.getAttribute("media-type") || "" };
  }
  const spine = [...opf.getElementsByTagNameNS("*", "itemref")]
    .filter((r) => r.getAttribute("linear") !== "no")
    .map((r) => manifest[r.getAttribute("idref")])
    .filter((m) => m && (/html|xml/.test(m.type) || (!m.type && /\.x?html?$/i.test(m.href))));
  const { toc, styles } = await epubExtras(zip, opf, base);
  const blocks = [];
  for (let i = 0; i < spine.length; i++) {
    onProgress(T("Reading chapter {0} of {1}", i + 1, spine.length));
    const path = resolvePath(base, spine[i].href);
    const html = await readZipText(zip, path);
    if (!html) continue;
    let doc = new DOMParser().parseFromString(html, "application/xhtml+xml");
    if (doc.querySelector("parsererror")) doc = new DOMParser().parseFromString(html, "text/html");
    const body = doc.body || doc.getElementsByTagName("body")[0];
    if (!body) continue;
    const got = [];
    collectBlocks(body, got);
    if (isContents(got)) continue;
    markFromToc(got, toc.get(unescaped(path)) || [], doc);
    got.forEach((b, n) => { b.at = n; });
    blocks.push(...got);
  }
  markFromLook(blocks, styles);
  if (blocks.filter((b) => b.g).length > blocks.length * 0.12) for (const b of blocks) b.g = 0; // empty lines everywhere are only spacing
  return { title, author, lang, blocks: blocks.map((b, i) => ({ h: b.h, s: b.s, ...(b.g && !b.h && i && !blocks[i - 1].h ? { g: 1 } : {}) })) };
}

const unescaped = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
/** The table of contents (file -> its titles) and the few styles that show what a title is. */
async function epubExtras(zip, opf, base) {
  const toc = new Map(), styles = new Map();
  const add = (from, href, label) => {
    const s = normalizeSpace(label || "");
    if (!href || !s || s.length > 120) return;
    const file = unescaped(resolvePath(from, href)); // "!" in one place can be "%21" in the other
    if (!toc.has(file)) toc.set(file, []);
    toc.get(file).push({ id: unescaped(href.split("#")[1] || ""), s });
  };
  for (const item of opf.getElementsByTagNameNS("*", "item")) {
    const type = item.getAttribute("media-type") || "", nav = /\bnav\b/.test(item.getAttribute("properties") || "");
    if (!nav && !/dtbncx|text\/css/.test(type)) continue;
    const path = resolvePath(base, item.getAttribute("href")), text = await readZipText(zip, path), from = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
    if (!text) continue;
    if (type === "text/css") readStyles(text, styles);
    else if (toc.size) continue; // a book can carry its contents twice, old style and new
    else if (nav) {
      const doc = parseXml(text), navs = [...doc.getElementsByTagNameNS("*", "nav")];
      const main = navs.find((n) => /\btoc\b/.test(n.getAttribute("epub:type") || n.getAttributeNS("http://www.idpf.org/2007/ops", "type") || "")) || navs[0];
      for (const a of main?.getElementsByTagNameNS("*", "a") || []) add(from, a.getAttribute("href"), a.textContent);
    } else for (const p of parseXml(text).getElementsByTagNameNS("*", "navPoint")) add(from, p.getElementsByTagNameNS("*", "content")[0]?.getAttribute("src"), p.getElementsByTagNameNS("*", "text")[0]?.textContent);
  }
  return { toc, styles };
}
function readStyles(css, styles) {
  for (const [, names, body] of css.replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const got = styleOf(body);
    for (const m of names.matchAll(/(?:^|,)\s*[a-z0-9]*\.([\w-]+)\s*(?=,|$)/gi)) styles.set(m[1], { ...styles.get(m[1]), ...got });
  }
}
function styleOf(css) {
  const out = {}, size = css.match(/font-size:\s*([\d.]+)(em|rem|%|px|pt)/i);
  if (size) out.size = size[1] / { em: 1, rem: 1, "%": 100, px: 16, pt: 12 }[size[2].toLowerCase()];
  if (/font-weight:\s*(bold|[6-9]00)/i.test(css)) out.bold = true;
  if (/text-align:\s*center/i.test(css)) out.center = true;
  return out;
}
const plainKey = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** The printed list of chapters: nearly every line is a link into the book. The app has its own list. */
function isContents(got) {
  const links = got.filter((b) => b.el && [...b.el.querySelectorAll("a[href]")].filter((a) => !/^\w+:/.test(a.getAttribute("href"))).reduce((n, a) => n + a.textContent.trim().length, 0) >= b.s.length * 0.8);
  return links.length >= 5 && links.length >= got.length * 0.7;
}
// Names that e-book programs give to pages without a title of their own.
const NO_TITLE = /^(start|cover|kapak|iç kapak|başla|titel(ei|seite)?|haupttitel|umschlag|title ?page|copyright.*|impressum.*|künye|context|contents|inhalt.*|içindekiler|\[.*\])$/i;
/** Many e-books store a title like any other line; the table of contents says which lines are titles. */
function markFromToc(got, entries, doc) {
  for (const { id, s } of entries) {
    const key = plainKey(s), spot = id && (doc.getElementById(id) || doc.querySelector(`[name="${CSS.escape(id)}"]`));
    let at = spot ? got.findIndex((b) => b.el && (b.el === spot || b.el.contains(spot) || spot.compareDocumentPosition(b.el) & 4)) : 0;
    if (at < 0 || !key) continue;
    // The title itself, maybe spread over two or three lines ("1" and "Mango").
    let hit = null;
    for (let a = at; a < Math.min(got.length, at + 4) && !hit; a++) for (let n = 1, k = ""; n <= 3 && a + n <= got.length; n++) { k += plainKey(got[a + n - 1].s); if (k === key) { hit = [a, n]; break; } }
    if (hit) for (let i = hit[0]; i < hit[0] + hit[1]; i++) got[i].h = 1;
    else if (got.length && !got.slice(at, at + 2).some((b) => b.h) && !NO_TITLE.test(s)) got.splice(at, 0, { h: 1, s });
  }
}
/** Titles that only look like titles: at the top of a file, or bigger or bolder than the text around them. */
function markFromLook(blocks, styles) {
  for (const b of blocks) {
    let el = b.el, size = 1, bold = false, center = false;
    while (el) {
      const own = Object.assign({}, ...[...el.classList].map((c) => styles.get(c)), styleOf(el.getAttribute("style") || ""));
      size *= own.size || 1; bold ||= !!own.bold || /^(b|strong)$/.test(el.localName); center ||= !!own.center;
      const kids = [...el.children].filter((c) => c.textContent.trim());
      el = kids.length === 1 && kids[0].textContent.trim() === el.textContent.trim() ? kids[0] : null;
    }
    Object.assign(b, { size, bold, center });
  }
  const count = new Map();
  for (const b of blocks) count.set(b.size, (count.get(b.size) || 0) + b.s.length);
  const body = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || 1, rare = (test) => blocks.filter(test).length < blocks.length * 0.1;
  const some = { bold: rare((b) => b.bold), center: rare((b) => b.center) };
  for (const b of blocks) {
    if (b.h || !b.el || b.s.length > 80 || !/[\p{L}\p{N}]/u.test(b.s) || /[,;:!?…»«"”“]$/.test(b.s) || (/\.$/.test(b.s) && !isHeading(b.s, 1))) continue;
    if (/^\d{3,}$/.test(b.s)) continue; // a page number
    if (b.at < 2 && isHeading(b.s, 1)) b.h = 1;
    else if (b.size >= body * 1.15 && ((b.bold && some.bold) || (b.center && some.center) || b.at < 2)) b.h = 1;
    else if (b.bold && some.bold && b.center && some.center) b.h = 1;
  }
}

async function readZipText(zip, path) {
  const f = zip.file(path) || zip.file(decodeURIComponent(path));
  return f ? f.async("string") : null;
}
function parseXml(s) {
  return new DOMParser().parseFromString(s || "", "application/xml");
}
function resolvePath(base, href) {
  const clean = href.split("#")[0];
  const parts = (base + clean).split("/");
  const out = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== ".") out.push(p);
  }
  return out.join("/");
}

const LEAF = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "pre", "dt", "dd", "figcaption", "td", "th"]);
const SKIP = new Set(["script", "style", "nav", "head", "svg", "math", "img", "audio", "video"]);
const BLOCKY = new Set(["div", "section", "article", "blockquote", "main", "aside", "header", "footer", "body", "ul", "ol", "dl", "table", "tbody", "thead", "tr", "figure", "center"]);

function collectBlocks(el, out) {
  let loose = ""; // text and inline elements that sit directly between blocks
  const flush = () => { const s = normalizeSpace(loose); if (s.length > 1) push({ h: 0, s, el }); loose = ""; };
  const push = (b) => { if (out.gap) b.g = 1; out.gap = false; out.push(b); };
  for (const child of el.childNodes) {
    if (child.nodeType === 3 || child.nodeType === 4) { loose += child.data; continue; }
    if (child.nodeType !== 1) continue;
    const tag = child.localName.toLowerCase();
    if (tag === "hr") { flush(); out.gap = true; }
    if (SKIP.has(tag)) continue;
    if (/pagenum|page-?number/i.test(child.getAttribute("class") || "")) continue;
    if (LEAF.has(tag)) {
      flush();
      const s = normalizeSpace(textOf(child));
      if (s) push({ h: /^h[1-4]$/.test(tag) ? 1 : 0, s, el: child });
      else out.gap = true; // an empty line, for example between two scenes
    } else if (BLOCKY.has(tag) || child.querySelector("p, div, h1, h2, h3, li")) {
      flush();
      collectBlocks(child, out);
    } else loose += tag === "br" ? " " : textOf(child);
  }
  flush();
}
// Like textContent, but a line break separates words and page numbers are left out.
function textOf(el) {
  let t = "";
  for (const n of el.childNodes) {
    if (n.nodeType === 3 || n.nodeType === 4) t += n.data;
    else if (n.nodeType === 1) {
      const tag = n.localName.toLowerCase();
      if (tag === "br") t += " ";
      else if (!SKIP.has(tag) && !/pagenum|page-?number/i.test(n.getAttribute("class") || "")) t += textOf(n);
    }
  }
  return t;
}

// ---------- PDF ----------
const SCAN = "This PDF is a scan: its pages are pictures, so there is no text to read or translate. Try a PDF with selectable text, or an EPUB.";
const BULLET = /^[•●▪■◦‣∙]\s*\S/;
// Joined letters, bullets from symbol fonts, and accents that some PDFs store as separate characters (¨u, ˘g, s¸).
const LIGATURES = { "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "ﬆ": "st" };
export const cleanGlyphs = (s) => s.replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c]).replace(/[\uF0B7\uF0A7\uF0D8\uF0FC\uF076]/g, "•")
  .replace(/¨\s?([aouAOU])/g, "$1\u0308").replace(/˘\s?([gG])/g, "$1\u0306").replace(/([csCS])¸/g, "$1\u0327").replace(/¸([csCS])/g, "$1\u0327").replace(/˙I/g, "İ").normalize("NFC");
/** Table cells that the PDF stores a little later than the rest of their row go back into that row. */
export function joinRows(lines) {
  const out = [];
  for (const l of lines) {
    let row = null;
    for (let i = out.length - 1; i >= Math.max(0, out.length - 6); i--) if (out[i].page === l.page && Math.abs(out[i].y - l.y) < l.h * 0.3 && out[i].r <= l.x + 1) { row = out[i]; break; }
    if (row) { row.cells ||= l.x - row.r > l.h * 2; row.s += " " + l.s; row.r = Math.max(row.r, l.r); } else out.push({ ...l });
  }
  return out;
}
/** Sets `stop` on lines that end on purpose: the next word would still have fitted (lists, poems, tables, addresses). */
export function markBreaks(lines) {
  const pages = new Map();
  for (const l of lines) { if (!pages.has(l.page)) pages.set(l.page, []); pages.get(l.page).push(l); }
  const edgeOf = (group) => { const rs = group.map((l) => l.r).sort((a, b) => a - b); return rs[Math.floor((rs.length - 1) * 0.92)]; };
  const wide = edgeOf(lines) || 0;
  for (const group of pages.values()) for (const l of group) {
    const peers = group.filter((o) => Math.abs(o.x - l.x) < 40); // the same column
    l.edge = peers.length >= 6 ? edgeOf(peers) : Math.max(edgeOf(group), group.length < 6 ? wide : 0);
  }
  const free = (l, next) => {
    if (!next || /[\p{L}]-$/u.test(l.s.trim())) return false;
    const s = next.s.trim(), char = (next.r - next.x) / Math.max(1, s.length) || 5;
    return l.edge - l.r > char * (s.split(/\s/)[0].length + 1) * 1.15 + char * 2;
  };
  lines.forEach((l, i) => { l.free = free(l, lines[i + 1]); });
  const ends = (s) => /[.!?…:»«“”"’)]$/.test(s.trim());
  for (const group of pages.values()) {
    const widest = Math.max(...group.map((l) => l.r - l.x)), open = group.filter((l) => !ends(l.s)); // lines of a poem are uneven and often end without punctuation
    const verse = group.length >= 6 && (open.filter((l) => l.free).length > group.length * 0.5 || open.filter((l) => l.r - l.x < widest * 0.75).length > group.length * 0.4);
    group.forEach((l) => { l.verse = verse; });
  }
  lines.forEach((l, i) => {
    const next = lines[i + 1], width = l.edge - l.x;
    l.stop = !!(l.cells && next?.cells && next.page === l.page) || !!(l.verse && next && !/-$/.test(l.s.trim())) || l.free && (ends(l.s) || !/^\p{Ll}/u.test(next.s.trim()) || l.r - l.x < width * 0.45);
  });
}

export async function parsePdf(buf, onProgress = () => {}, scanOk = false) {
  const pdfjs = await import("../vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise.catch((e) => {
    throw new Error(e.name === "PasswordException" ? T("This PDF is password-protected, so it can't be opened.") : T("This PDF is damaged and can't be read."));
  });
  let title = "", author = "";
  try {
    const meta = await doc.getMetadata();
    title = meta?.info?.Title || "";
    author = meta?.info?.Author || "";
  } catch (e) { /* metadata is optional */ }

  // The bookmarks of a PDF name its chapters.
  const marks = new Set();
  try {
    const walk = async (items) => {
      for (const o of items || []) {
        const dest = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest, key = plainKey(o.title || "");
        if (key && dest?.[0] != null) marks.add((typeof dest[0] === "number" ? dest[0] : await doc.getPageIndex(dest[0])) + 1 + "|" + key);
        await walk(o.items);
      }
    };
    await walk(await doc.getOutline());
  } catch (e) { /* bookmarks are optional */ }

  let lines = []; // {s, y, h, page, x, r}: r is where the line ends
  let totalChars = 0;
  const pageCount = doc.numPages;
  const noText = (why) => { if (!scanOk) throw new Error(why); return { title, author, lang: "", blocks: [], pageCount }; };
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress(T("Reading page {0} of {1}", p, doc.numPages));
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let cur = null;
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || it.height || 10;
      if (!cur || Math.abs(cur.y - y) > h * 0.5) {
        if (cur && cur.s.trim()) lines.push(cur);
        cur = { s: "", y, x, h, page: p, r: x };
      }
      if (it.str.trim()) {
        if (cur.s.trim() && x - cur.r > h * 2) cur.cells = true; // a wide gap: a row of a table
        cur.r = Math.max(cur.r, x + (it.width || 0));
      }
      cur.s += it.str.replace(/\u00ad\s*$/, it.hasEOL ? "-" : "");
      if (it.hasEOL) {
        if (cur.s.trim()) lines.push(cur);
        cur = null;
      }
    }
    if (cur && cur.s.trim()) lines.push(cur);
    totalChars += tc.items.reduce((n, it) => n + (it.str ? it.str.length : 0), 0);
    page.cleanup();
  }
  if (totalChars < 25 * doc.numPages) {
    return noText(T(SCAN));
  }
  // Very little text: photos or handwriting with a few typed words are scans too.
  if (totalChars < 120 * doc.numPages) {
    let pictures = 0;
    const some = Math.min(doc.numPages, 4);
    for (let p = 1; p <= some; p++) {
      const ops = await (await doc.getPage(p)).getOperatorList(), O = pdfjs.OPS;
      // Handwriting is stored as pictures or as very many drawn lines.
      if (ops.fnArray.some((f) => f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) || ops.fnArray.filter((f) => f === O.constructPath).length > 150) pictures++;
    }
    if (pictures >= some / 2) return noText(T(SCAN));
  }
  for (const l of lines) l.s = cleanGlyphs(l.s);
  const all = lines.map((l) => l.s).join(""), odd = (all.match(/[\uE000-\uF8FF\uFFFD\u0000-\u0008]/g) || []).length;
  if (odd > all.length * 0.1) return noText(T("The letters in this PDF are stored in a way that can't be read as text. Try another PDF or an EPUB of the book."));
  lines = joinRows(lines);

  // Page numbers and running headers sit at the top or bottom edge of a page, at the same height on many pages.
  const byPage = new Map();
  lines.forEach((l, i) => { if (!byPage.has(l.page)) byPage.set(l.page, []); byPage.get(l.page).push(i); });
  const edge = new Set();
  for (const idxs of byPage.values()) {
    const sorted = [...idxs].sort((a, b) => lines[b].y - lines[a].y);
    sorted.slice(0, 2).forEach((i) => edge.add(i));
    sorted.slice(-2).forEach((i) => edge.add(i));
  }
  const edgeKey = (l) => l.s.trim().replace(/\d+/g, "#") + "@" + Math.round(l.y / 6);
  const freq = new Map();
  lines.forEach((l, i) => { if (edge.has(i)) freq.set(edgeKey(l), (freq.get(edgeKey(l)) || 0) + 1); });
  const pages = doc.numPages;
  const clean = lines.filter((l, i) => {
    if (!edge.has(i)) return true;
    const s = l.s.trim();
    if (/^[-–—\s]*(\d{1,4}|[ivxlc]{1,7})[-–—\s]*$/i.test(s)) return false;
    return !(pages >= 3 && s.length < 160 && freq.get(edgeKey(l)) >= Math.max(3, pages * 0.3));
  });

  // typical line spacing, length and font size
  const gaps = [];
  for (let i = 1; i < clean.length; i++) {
    if (clean[i].page === clean[i - 1].page) {
      const g = clean[i - 1].y - clean[i].y;
      if (g > 0 && g < 60) gaps.push(g);
    }
  }
  gaps.sort((a, b) => a - b);
  const lineGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 14;
  const lens = clean.map((l) => l.s.trim().length).sort((a, b) => a - b);
  const typicalLen = lens.length ? lens[Math.floor(lens.length * 0.7)] : 60;
  const xs = clean.map((l) => l.x).sort((a, b) => a - b);
  const leftX = xs.length ? xs[Math.floor(xs.length * 0.2)] : 0;
  // The size most letters have, not most lines, so that short lines in tables don't count too much.
  const bySize = new Map();
  for (const l of clean) { const k = Math.round(l.h * 2) / 2; bySize.set(k, (bySize.get(k) || 0) + l.s.length); }
  const bodySize = [...bySize].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  markBreaks(clean);
  // Several big lines in a row that make a long text are a paragraph, not a heading.
  const longBig = new Set();
  for (let i = 0; i < clean.length;) {
    let j = i, n = 0;
    while (j < clean.length && clean[j].h >= bodySize * 1.12 && clean[j].page === clean[i].page && Math.abs(clean[j].h - clean[i].h) < 0.6 && (j === i || (!clean[j - 1].stop && clean[j - 1].y - clean[j].y < clean[j].h * 2))) { n += clean[j].s.length; j++; }
    if (n > 130) for (let k = i; k < j; k++) longBig.add(clean[k]);
    i = Math.max(j, i + 1);
  }
  const isHead = (l) => {
    const s = l.s.trim();
    if (marks.has(l.page + "|" + plainKey(s))) return true;
    if (s.length > 90 || /[,;]$/.test(s) || longBig.has(l) || BULLET.test(s)) return false;
    if (l.h >= bodySize * 1.12 && /\p{L}/u.test(s) && !/[.:]$/.test(s.replace(/\b[\dIVXLC]+\.$/, ""))) return true;
    return looksLikeHeading(s) && s.length < typicalLen * 0.8;
  };

  const blocks = [];
  let para = "";
  let lastHead = null;
  const flush = () => {
    const s = normalizeSpace(para);
    if (s) blocks.push({ h: 0, s });
    para = "";
  };
  for (let i = 0; i < clean.length; i++) {
    const l = clean[i], s = l.s.trim();
    const prev = clean[i - 1];
    if (isHead(l)) {
      flush();
      // a heading that wraps onto a second line belongs to the same heading
      if (lastHead && prev === lastHead.line && prev.page === l.page && prev.y - l.y < l.h * 2) {
        lastHead.block.s = normalizeSpace(lastHead.block.s + " " + s);
      } else {
        const block = { h: 1, s: normalizeSpace(s) };
        blocks.push(block);
        lastHead = { block, line: l };
      }
      lastHead.line = l;
      continue;
    }
    let newPara = false;
    if (prev && !(lastHead && prev === lastHead.line)) {
      const samePage = prev.page === l.page;
      const gap = samePage ? prev.y - l.y : lineGap;
      const prevS = prev.s.trim();
      const prevShort = prevS.length < typicalLen * 0.7 && /[.!?:»«“”"’)]$/.test(prevS);
      const indented = l.x > leftX + 8;
      if (BULLET.test(s) || prev.stop) newPara = true;
      else if (samePage && gap > lineGap * (/[.!?…:»«“”"’)]$/.test(prevS) ? 1.15 : 1.45)) newPara = true;
      else if (prevShort) newPara = true;
      else if (indented && /[.!?:»«“”"’)]$/.test(prevS)) newPara = true;
    }
    if (newPara) flush();
    if (!para) para = s;
    else if (/[\p{L}]-$/u.test(para) && JOINS.test(s)) para = para.slice(0, -1) + s;
    else para += " " + s;
  }
  flush();
  return { title, author, lang: "", blocks, pageCount };
}

// ---------- book structure ----------
/** The chapters of a book. A chapter starts at a title; a very long one is cut into parts of about the same length. */
export function buildSections(blocks) {
  const LONG = 45000, MANY = 600;
  const secs = [];
  blocks.forEach((b, i) => { if (b.h || !i) secs.push({ title: b.h ? b.s : T("Beginning"), start: i, end: blocks.length, h: !!b.h }); if (secs.length > 1 && secs.at(-1).start === i) secs.at(-2).end = i; });
  const size = (from, to) => { let n = 0; for (let i = from; i < to; i++) n += blocks[i].s.length; return n; };
  // Title pages and titles right above another title go with the chapter that follows; a short chapter stays on its own.
  const merged = [];
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i], next = secs[i + 1];
    if (next && s.end - s.start < 3 && size(s.start + (s.h ? 1 : 0), s.end) < 200) {
      if (s.h && s.end - s.start === 1 && s.title.length + next.title.length < 70) next.title = `${s.title} – ${next.title}`;
      next.start = s.start;
    } else merged.push(s);
  }
  return merged.flatMap(({ title, start, end }) => {
    const all = size(start, end), parts = Math.min(end - start, Math.max(Math.ceil(all / LONG), Math.ceil((end - start) / MANY))) || 1, out = [];
    let from = start;
    for (let n = 1; n <= parts; n++) {
      let to = end;
      if (n < parts) { to = from + 1; let sum = blocks[from].s.length; while (to < end - (parts - n) && sum < all / parts) sum += blocks[to++].s.length; }
      out.push({ title: shorten(n > 1 ? `${title} (${n})` : title, 80), start: from, end: to });
      from = to;
    }
    return out;
  });
}
function shorten(s, n) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
