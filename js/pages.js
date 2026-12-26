// Shows the real pages of a PDF, one under the other. Only the pages near the screen are drawn, so long books don't fill the memory.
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

/** `onDrawn(i)` runs each time page i appears. */
export async function showPages(box, bytes, { onError = () => {}, onDrawn = () => {} } = {}) {
  const doc = await openPdf(bytes), first = (await doc.getPage(1)).getViewport({ scale: 1 }), slots = [];
  let closed = false;
  for (let n = 1; n <= doc.numPages; n++) {
    const el = document.createElement("div");
    el.className = "pdf-page"; el.dataset.i = String(n - 1);
    el.setAttribute("role", "img"); el.setAttribute("aria-label", `Page ${n} of ${doc.numPages}`);
    el.style.aspectRatio = `${first.width} / ${first.height}`;
    slots.push({ el, n, want: false, busy: false, task: null, canvas: null });
    box.append(el);
  }
  async function paint(s) {
    if (s.busy) s.again = true; // the size changed while drawing
    if (s.busy || closed) return;
    s.busy = true; s.again = false;
    try {
      const page = await doc.getPage(s.n);
      if (!s.want || closed) return;
      const v = page.getViewport({ scale: 1 });
      s.el.style.aspectRatio = `${v.width} / ${v.height}`;
      const { canvas, task } = draw(page, s.el.clientWidth);
      s.task = task;
      await task.promise;
      if (!s.want || closed) { free(canvas); return; }
      if (s.canvas) free(s.canvas);
      s.canvas = canvas; s.el.prepend(canvas); onDrawn(s.n - 1);
      page.cleanup();
    } catch (e) {
      if (e?.name !== "RenderingCancelledException" && !closed) { console.error(e); s.el.textContent = "This page can't be shown."; onError(e); }
    } finally {
      s.task = null; s.busy = false;
      if (s.want && (s.again || !s.canvas && !s.el.textContent) && !closed) paint(s); // it left the screen and came back while drawing
    }
  }
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const s = slots[+e.target.dataset.i];
      s.want = e.isIntersecting;
      if (s.want) { if (!s.canvas) paint(s); } else { s.task?.cancel(); if (s.canvas) { free(s.canvas); s.canvas = null; } }
    }
  }, { rootMargin: "120% 0px" });
  slots.forEach((s) => seen.observe(s.el));
  // After turning the iPad the pages have another width, so they are drawn again.
  let width = box.clientWidth, timer = 0;
  const resized = new ResizeObserver(() => {
    if (Math.abs(box.clientWidth - width) < 40) return;
    width = box.clientWidth; clearTimeout(timer);
    timer = setTimeout(() => slots.forEach((s) => { if (s.want) paint(s); }), 250);
  });
  resized.observe(box);
  return {
    count: doc.numPages, slots,
    /** The words on page i and where they are; read once per page. */
    words(i) {
      const s = slots[i];
      if (!s) return Promise.resolve(null);
      return (s.words ??= (async () => { const [pdfjs, { readPage }] = await Promise.all([import("../vendor/pdf.min.mjs"), import("./pagetext.js")]); return readPage(await doc.getPage(i + 1), pdfjs); })());
    },
    close() { closed = true; clearTimeout(timer); seen.disconnect(); resized.disconnect(); for (const s of slots) { s.task?.cancel(); if (s.canvas) free(s.canvas); } doc.destroy(); },
  };
}
