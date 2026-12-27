// Finds the word under a tap on a real PDF page. All positions are fractions of the page (0…1), so they fit every size.
import { wordAt, sentenceAt, goesOn, glue } from "./text.js";
import { cleanGlyphs } from "./importers.js";

/** The exact width of every letter in every font of the page: Map(font → Map(letter → width at size 1)). */
async function letterWidths(page, OPS) {
  const ops = await page.getOperatorList(), fonts = new Map();
  let now = null;
  const add = (glyphs) => { for (const g of glyphs) if (now && g && typeof g === "object" && g.unicode && g.width) now.set(g.unicode, g.width / 1000); };
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.setFont) { if (!fonts.has(a[0])) fonts.set(a[0], new Map()); now = fonts.get(a[0]); }
    else if (fn === OPS.showText) add(a[0]);
  });
  return fonts;
}

/** A page number: "12", "- 12 -", "Seite 2 von 9", "Page 2 of 12". */
const NUMBER = /^[\s–—|-]*(?:(?:page|seite|s\.)\s*)?\d{1,4}(?:\s*(?:of|von|\/)\s*\d{1,4})?[\s–—|-]*$/i;

/** Reads one page: `text` with "\n" between paragraphs, and for every letter its line and its left and right edge. */
export async function readPage(page, pdfjs) {
  const view = page.getViewport({ scale: 1 }), W = view.width, H = view.height;
  const [content, fonts] = await Promise.all([page.getTextContent(), letterWidths(page, pdfjs.OPS)]);
  const lines = [];
  let line = null;
  for (const it of content.items) {
    if (!it.str) continue;
    const m = pdfjs.Util.transform(view.transform, it.transform), size = Math.hypot(m[2], m[3]);
    if (!size || Math.abs(m[1]) > 0.02 * size || m[0] <= 0) continue; // turned text can't be tapped
    const x = m[4], y = m[5], width = it.width;
    if (line && size < line.size * 0.85 && /^\s*(\d{1,3}|\*{1,3})?\s*$/.test(it.str)) { // the space behind it can be raised too
      // A footnote number sits a little higher: "Nick starrt¹ auf die Tasche." It is no part of the sentence and must not end it.
      const up = line.y - y;
      if (up > -size * 0.2 && !/(^|[\s\d])[kcdm]?m\s*$/.test(line.chars.slice(-4).map((c) => c.c).join("")) && // but "20 m²"
         up < line.size * 0.8 && x > line.r - size && x < line.r + line.size) { if (it.str.trim()) line.r = Math.max(line.r, x + width); continue; }
      if (Number(it.str) % 5 === 0 && (x < line.x - size || x > line.r + size)) continue; // the line numbers 5, 10, 15 … in the margin
    }
    if (!line || Math.abs(line.y - y) > size * 0.35 || x < line.r - size * 2) { line = { y, size, x, r: x, chars: [] }; lines.push(line); }
    if (it.str.trim() && size > line.size) line.size = size;
    if (line.chars.length && x - line.r > size * 0.15 && line.chars.at(-1).c !== " " && it.str[0] !== " ") line.chars.push({ c: " ", a: line.r, b: x });
    const font = fonts.get(it.fontName), letters = [...it.str], known = letters.map((c) => font?.get(c));
    const usual = known.filter(Boolean), mean = usual.length ? usual.reduce((n, w) => n + w, 0) / usual.length : 0.5;
    const em = Math.hypot(m[0], m[1]), widths = known.map((w) => (w ?? mean) * em);
    // Justified lines have wider spaces; the rest is spread over all letters.
    const sum = widths.reduce((n, w) => n + w, 0), spaces = letters.filter((c) => c === " ").length, extra = width - sum;
    const inSpaces = spaces && extra > -0.15 * em * spaces, k = inSpaces || !sum ? 1 : width / sum;
    let at = x;
    letters.forEach((c, i) => {
      const w = widths[i] * k + (inSpaces && c === " " ? extra / spaces : 0);
      for (const one of cleanGlyphs(c) || c) line.chars.push({ c: one, a: at, b: at + w });
      at += w;
    });
    if (it.str.trim()) line.r = Math.max(line.r, x + width); // the width of a lone space can be far too big
  }
  const kept = lines.filter((l) => l.chars.some((c) => c.c.trim()));
  const gaps = kept.slice(1).map((l, i) => l.y - kept[i].y).filter((g) => g > 0).sort((a, b) => a - b), mid = [...kept].sort((a, b) => a.size - b.size)[kept.length >> 1]?.size || 10, gap = Math.min(gaps[Math.floor((gaps.length - 1) / 2)] || 14, mid * 1.9);
  let text = "";
  const pos = []; // per letter of `text`: {l, a, b}, or null
  kept.forEach((l, i) => {
    const prev = kept[i - 1], str = l.str = l.chars.map((c) => c.c).join("");
    if (prev) {
      const down = l.y - prev.y;
      if (down <= 0 || down > gap * 1.4 || Math.abs(l.size - prev.size) > 1 || NUMBER.test(str) || NUMBER.test(prev.str)) { text += "\n"; pos.push(null); }
      else if (/\p{L}[-\u00ad]$/u.test(text) && /^\s*(?!(?:und|oder|bis|sowie|and|or)\s)\p{Ll}/u.test(str)) { text = text.slice(0, -1); pos.pop(); } // a word split over two lines
      else if (!text.endsWith(" ")) { text += " "; pos.push(null); }
    }
    for (const c of l.chars) { if (c.c === "\u00ad" && c !== l.chars.at(-1)) continue; for (const u of c.c.split("")) { text += u; pos.push({ l, a: c.a, b: c.b }); } }
  });
  const box = (l) => ({ top: (l.y - l.size * 0.86) / H, bottom: (l.y + l.size * 0.28) / H });

  /** One box per line for the letters from start to end. */
  function boxes(start, end) {
    const out = [];
    for (let i = start; i < end; i++) {
      const p = pos[i];
      if (!p || !text[i].trim() && (!out.length || out.at(-1).l !== p.l)) continue;
      const last = out.at(-1);
      if (last?.l === p.l) last.right = Math.max(last.right, p.b / W);
      else out.push({ l: p.l, left: p.a / W, right: p.b / W, ...box(p.l) });
    }
    return out.map(({ l, ...b }) => b);
  }
  // Paragraphs, and which of them belong together: a sentence can go on in the next column, below a picture or after a page number.
  const paras = [];
  for (const m of text.matchAll(/[^\n]+/g)) {
    const own = [...new Set(pos.slice(m.index, m.index + m[0].length).filter(Boolean).map((p) => p.l))];
    if (own.length) paras.push({ start: m.index, end: m.index + m[0].length, text: m[0], head: own[0], tail: own.at(-1), lines: own.length });
  }
  const sizes = new Map();
  for (const l of kept) { const k = Math.round(l.size * 2) / 2; sizes.set(k, (sizes.get(k) || 0) + l.chars.length); }
  const usual = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  for (const l of kept) { // how far to the right a line goes, compared with its column
    const column = kept.filter((o) => Math.abs(o.x - l.x) < l.size * 4 && Math.abs(o.size - l.size) < 1), right = Math.max(...column.map((o) => o.r));
    l.full = l.str.trim().length > 24 && column.length > 2 ? (l.r - l.x) / (right - l.x) : 0;
  }
  // Page numbers, headers, footers and footnotes are not part of the running text.
  const aside = (p) => NUMBER.test(p.text) || p.head.size < usual - 0.6 || p.lines === 1 && p.tail.full < 0.75 && !/[.!?…]["“”»«'’)\]]*\s*$/.test(p.text) && (p.head.y < H * 0.1 || p.head.y > H * 0.9);
  const main = paras.filter((p) => !aside(p));
  main.forEach((p, i) => { const next = main[i + 1]; if (next && flows(p, next)) { p.next = next; next.prev = p; } });
  /** All paragraphs that belong to the one at letter i, as one text; `at` gives the place of every letter on the page. */
  function chain(i) {
    let p = paras.find((q) => i >= q.start && i < q.end), str = "";
    const at = [];
    while (p.prev) p = p.prev;
    const first = p;
    for (let last; p; last = p, p = p.next) {
      if (last) { const joined = glue(str, p.text); if (joined.length < str.length + 1 + p.text.length) at.pop(); else at.push(-1); str = joined; }
      else str = p.text;
      for (let k = p.start; k < p.end; k++) at.push(k);
      if (!p.next) return { str, at, first, last: p };
    }
  }
  /** Boxes for the letters from a to b of a chain. */
  function chainBoxes({ at }, a, b) {
    const out = [];
    for (let i = a; i < b; i++) {
      if (at[i] < 0) continue;
      let j = i; while (j + 1 < b && at[j + 1] === at[j] + 1) j++;
      out.push(...boxes(at[i], at[j] + 1)); i = j;
    }
    return out;
  }
  /** What is at this point (fractions of the page)? {word, wordBoxes, at, sentence, sentenceBoxes, first, last} or null. */
  function hit(fx, fy) {
    const x = fx * W, y = fy * H;
    let best = -1, far = Infinity;
    pos.forEach((p, i) => {
      if (!p || !/[\p{L}\p{M}]/u.test(text[i])) return; // a tap on "!" means the word next to it
      const b = box(p.l), dy = Math.max(b.top * H - y, 0, y - b.bottom * H), dx = Math.max(p.a - x, 0, x - p.b);
      if (dy > gap * 0.3 || dx > p.l.size * 0.6) return;
      const d = dx + dy * 2;
      if (d < far) { far = d; best = i; }
    });
    if (best < 0) return null;
    const c = chain(best), i = c.at.indexOf(best), s = sentenceAt(c.str, i), w = wordAt(c.str, i), raw = c.str.slice(s.start, s.end), lead = raw.length - raw.trimStart().length;
    return {
      word: w && i < w.end ? w.word : "", at: w ? w.start - s.start - lead : 0, wordBoxes: w ? chainBoxes(c, w.start, w.end) : [],
      sentence: s.text, sentenceBoxes: chainBoxes(c, s.start, s.end),
      first: c.first === main[0] && !c.str.slice(0, s.start).trim() && main[0], last: c.last === main.at(-1) && !c.str.slice(s.end).trim() && main.at(-1),
    };
  }
  /** Boxes of all words that `wanted(word)` picks. */
  function find(wanted) {
    const out = [];
    for (const m of text.matchAll(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu)) if (wanted(m[0])) out.push(...boxes(m.index, m.index + m[0].length));
    return out;
  }
  return { text, boxes, hit, find, head: main[0], tail: main.at(-1), headText: main[0] ? chain(main[0].start).str : "", tailText: main[0] ? chain(main.at(-1).start).str : "" };
}

/** Does the last sentence of paragraph a go on in paragraph b? */
function flows(a, b, newPage = false) {
  if (Math.abs(a.tail.size - b.head.size) > 0.6) return false; // a heading or a note
  const go = goesOn(a.text, b.text);
  if (go !== "maybe") return go === "yes";
  if (newPage && a.lines > 1 && /[.!?…]["“”»«'’)\]]*(\s|$)/.test(b.text)) return true; // the last line of a page can be short
  return a.tail.full > (/^\s*["“„»«]?\p{Ll}/u.test(b.text) ? 0.6 : 0.85) && (b.lines > 1 || /[.!?…]["“”»«'’)\]]*\s*$/.test(b.text));
}
/** A sentence that runs over the edge of a page is put together from both pages (from readPage, or null). */
export function joinPages(hit, before, after) {
  let { sentence, at } = hit;
  if (hit.first && before?.tail && flows(before.tail, hit.first, true)) {
    const joined = glue(sentenceAt(before.tailText, before.tailText.length).text, sentence);
    if (joined.length - sentence.length < 600) { at += joined.length - sentence.length; sentence = joined; }
  }
  if (hit.last && after?.head && flows(hit.last, after.head, true)) {
    const next = sentenceAt(after.headText, 0).text;
    if (next.length < 600) sentence = glue(sentence, next);
  }
  return { sentence, at };
}
