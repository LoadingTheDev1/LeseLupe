// The real pages of a PDF. Only the open pages and their neighbours are drawn, so long books don't fill the memory.
import { T } from "./i18n.js";
export async function openPdf(bytes) {
  const pdfjs = await import("../vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
  return pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
}

/** Draws one page `width` CSS pixels wide. Returns {task, canvas}; await task.promise. */
function draw(page, width) {
  const base = page.getViewport({ scale: 1 });
  const sharp = Math.min(3, (globalThis.devicePixelRatio || 1) * 1.4); // a little sharper than the screen, for pinching
  const pixels = Math.min(width * sharp, 4000, Math.sqrt(12e6 * base.width / base.height)) /* Safari allows about 16 million pixels */;
  const viewport = page.getViewport({ scale: pixels / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  return { canvas, task: page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport }) };
}
const free = (canvas) => { canvas.width = canvas.height = 0; canvas.remove(); }; // Safari only gives the memory back this way

/** A few small pages, for the admin's check before a book goes online. */
export async function previews(bytes, numbers, width = 220) {
  const doc = await openPdf(bytes);
  try {
    const out = [];
    for (const n of new Set(numbers.map((x) => Math.min(doc.numPages, Math.max(1, x))))) { const { canvas, task } = draw(await doc.getPage(n), width); await task.promise; out.push(canvas); }
    return out;
  } finally { doc.destroy(); }
}

/** `onDrawn(i)` runs each time page i is drawn, `onShape()` when an open page turns out to have another shape than the first one. */
export async function loadPages(bytes, { onDrawn = () => {}, onShape = () => {} } = {}) {
  const doc = await openPdf(bytes), first = (await doc.getPage(1)).getViewport({ scale: 1 }), slots = [];
  let closed = false, width = 0, turn = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const el = document.createElement("div");
    el.className = "pdf-page"; el.dataset.i = String(n - 1);
    el.setAttribute("role", "img"); el.setAttribute("aria-label", T("Page {0} of {1}", n, doc.numPages));
    slots.push({ el, n, ratio: first.width / first.height, want: false, task: null, canvas: null, drawn: 0, failed: false });
  }
  const drop = (s) => { s.want = false; s.task?.cancel(); if (s.canvas) { free(s.canvas); s.canvas = null; s.drawn = 0; } };
  async function paint(s, open) {
    if (closed || !s.want || s.failed || (s.canvas && Math.abs(s.drawn - width) <= width * 0.04)) return;
    const w = width;
    try {
      const page = await doc.getPage(s.n), v = page.getViewport({ scale: 1 }), ratio = v.width / v.height;
      if (closed || !s.want) return;
      if (Math.abs(ratio - s.ratio) > 0.005) { s.ratio = ratio; if (open) onShape(); }
      s.task?.cancel();
      const { canvas, task } = draw(page, w);
      s.task = task;
      try { await task.promise; } catch (e) { free(canvas); throw e; } finally { if (s.task === task) s.task = null; }
      if (closed || !s.want) { free(canvas); return; }
      if (s.canvas) free(s.canvas);
      s.canvas = canvas; s.drawn = w; s.el.prepend(canvas); onDrawn(s.n - 1);
    } catch (e) {
      if (e?.name !== "RenderingCancelledException" && !closed) { console.error(e); s.failed = true; s.el.textContent = T("This page can't be shown."); }
    }
  }
  return {
    count: doc.numPages, slots,
    /** Draws the pages in `open` first and then those in `near`, `w` CSS pixels wide. The memory of all others is given back. */
    async show(open, near, w) {
      const mine = ++turn, wanted = new Set([...open, ...near]);
      width = w;
      for (const [i, s] of slots.entries()) if (wanted.has(i)) s.want = true; else if (s.want) drop(s);
      await Promise.all(open.map((i) => paint(slots[i], true)));
      for (const i of near) { if (mine !== turn || closed) return; await paint(slots[i], false); }
    },
    /** The words on page i and where they are; read once per page. */
    words(i) {
      const s = slots[i];
      if (!s) return Promise.resolve(null);
      return (s.words ??= (async () => { const [pdfjs, { readPage }] = await Promise.all([import("../vendor/pdf.min.mjs"), import("./pagetext.js")]); return readPage(await doc.getPage(i + 1), pdfjs); })());
    },
    close() { closed = true; slots.forEach(drop); doc.destroy(); },
  };
}
