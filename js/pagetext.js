// Finds the word under a tap on a real PDF page. All positions are fractions of the page (0…1), so they fit every size.
import { wordAt, sentenceAt } from "./text.js";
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
    line.r = Math.max(line.r, x + width);
  }
  const kept = lines.filter((l) => l.chars.some((c) => c.c.trim()));
  const gaps = kept.slice(1).map((l, i) => l.y - kept[i].y).filter((g) => g > 0).sort((a, b) => a - b), gap = gaps[Math.floor(gaps.length / 2)] || 14;
  let text = "";
  const pos = []; // per letter of `text`: {l, a, b}, or null
  kept.forEach((l, i) => {
    const prev = kept[i - 1], str = l.chars.map((c) => c.c).join("");
    if (prev) {
      const down = l.y - prev.y;
      if (down <= 0 || down > gap * 1.4 || Math.abs(l.size - prev.size) > 1 || /^\s*\d{1,4}\s*$/.test(str)) { text += "\n"; pos.push(null); }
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
  /** The paragraph around letter i. */
  const around = (i) => { const start = text.lastIndexOf("\n", i - 1) + 1, end = text.indexOf("\n", i); return { start, end: end < 0 ? text.length : end }; };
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
    const p = around(best), par = text.slice(p.start, p.end), s = sentenceAt(par, best - p.start), w = wordAt(par, best - p.start);
    const from = p.start + s.start, lead = par.slice(s.start, s.end).length - par.slice(s.start, s.end).trimStart().length;
    return {
      word: w && best - p.start < w.end ? w.word : "", at: w ? w.start - s.start - lead : 0, wordBoxes: w ? boxes(p.start + w.start, p.start + w.end) : [],
      sentence: s.text, sentenceBoxes: boxes(from, p.start + s.end),
      first: s.start === 0 && !text.slice(0, p.start).replace(/[\d\s]/g, ""), last: s.end >= par.trimEnd().length && !text.slice(p.end).replace(/[\d\s]/g, ""),
    };
  }
  /** Boxes of all words that `wanted(word)` picks. */
  function find(wanted) {
    const out = [];
    for (const m of text.matchAll(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu)) if (wanted(m[0])) out.push(...boxes(m.index, m.index + m[0].length));
    return out;
  }
  const body = text.replace(/^\s*\d{1,4}\s*\n/, "").replace(/\n\s*\d{1,4}\s*$/, "").trim(); // without the page number
  return { text, boxes, hit, find, body };
}

const ENDS = /[.!?…:»“"”)]\s*$/;
/** A sentence that runs over the edge of a page is put together from both pages. */
export function joinPages(hit, before, after) {
  let { sentence, at } = hit;
  if (hit.first && before && !ENDS.test(before)) {
    const par = before.slice(before.lastIndexOf("\n") + 1), start = sentenceAt(par, par.length).text, glue = /\p{L}-$/u.test(start) && /^\p{Ll}/u.test(sentence);
    const front = glue ? start.slice(0, -1) : start + " ";
    if (front.length < 400) { sentence = front + sentence; at += front.length; }
  }
  if (hit.last && after && !ENDS.test(sentence)) {
    const next = sentenceAt(after.split("\n")[0], 0).text;
    if (next.length < 400 && !/^\p{Lu}[^.]*$/u.test(next)) sentence = /\p{L}-$/u.test(sentence) && /^\p{Ll}/u.test(next) ? sentence.slice(0, -1) + next : sentence + " " + next;
  }
  return { sentence, at };
}
