// Text laid out in pages that flip. The browser flows the text into columns as wide as the page,
// and only one column is visible at a time. Paragraphs carry their number in data-i.
const GAP = 48;

export function makePages(flow) {
  let step = 1, count = 1, at = 0, starts = [], wide = 0;

  const show = () => { flow.scrollLeft = at * step; };
  const leafOf = (rect, left) => Math.max(0, Math.min(count - 1, Math.floor((rect.left - left + flow.scrollLeft + 2) / step)));

  /** Page of one character in a paragraph. */
  function leafOfChar(node, offset, left) {
    const r = document.createRange();
    r.setStart(node, offset); r.setEnd(node, Math.min(offset + 1, node.data.length));
    const rect = r.getClientRects()[0];
    return rect ? leafOf(rect, left) : null;
  }

  /** Lays the text out for the current size of the page. */
  function layout() {
    flow.style.width = flow.style.columnWidth = "";
    const w = Math.max(80, Math.floor(flow.getBoundingClientRect().width));
    flow.style.width = flow.style.columnWidth = w + "px"; // whole pixels, so that page 100 is not a little off
    flow.style.columnGap = GAP + "px";
    step = w + GAP;
    wide = flow.scrollWidth;
    count = Math.max(1, Math.round((wide + GAP) / step));
    at = Math.min(at, count - 1);
    show();
    const left = flow.getBoundingClientRect().left;
    starts = [...flow.children].filter((el) => el.dataset.i).map((el) => { const r = el.getClientRects()[0]; return { el, i: +el.dataset.i, leaf: r ? leafOf(r, left) : 0 }; });
  }

  /** The page where a place is: a paragraph and how many characters into it. */
  function leafOfPlace(i, off = 0) {
    const s = starts.find((x) => x.i === i), node = s?.el.firstChild;
    if (!s) return 0;
    if (!off || node?.nodeType !== 3 || off >= node.data.length) return s.leaf;
    return leafOfChar(node, off, flow.getBoundingClientRect().left) ?? s.leaf;
  }

  /** The place at the top of the open page, as { i, off }. */
  function place() {
    const here = starts.find((s) => s.leaf === at);
    const last = starts.findLast((s) => s.leaf < at);
    if (!last) return { i: (here || starts[0])?.i ?? 0, off: 0 };
    // A long paragraph can go on from the page before: find its first character on this page.
    const node = last.el.firstChild, left = flow.getBoundingClientRect().left;
    if (node?.nodeType === 3 && [...last.el.getClientRects()].some((r) => leafOf(r, left) >= at)) {
      let lo = 0, hi = node.data.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if ((leafOfChar(node, mid, left) ?? 0) >= at) hi = mid; else lo = mid + 1; }
      return { i: last.i, off: lo };
    }
    return { i: (here || last).i, off: 0 };
  }

  function go(n, direction = 0) {
    at = Math.max(0, Math.min(count - 1, n));
    show();
    if (direction && flow.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      flow.getAnimations().forEach((a) => a.cancel());
      flow.animate([{ transform: `translateX(${direction * 36}px)`, opacity: 0.15 }, { transform: "none", opacity: 1 }], { duration: 170, easing: "ease-out" });
    }
  }

  // Searching in the page or dragging a selection can move the text: settle on a whole page again.
  // Returns true if another page is open now.
  function settle() {
    if (flow.scrollWidth !== wide) return false; // the text size or the screen changed: layout() comes next and keeps the place
    if (Math.abs(flow.scrollLeft - at * step) < 2) return false;
    const n = Math.max(0, Math.min(count - 1, Math.round(flow.scrollLeft / step))), moved = n !== at;
    at = n; show();
    return moved;
  }

  return { layout, go, place, settle, leafOfPlace, get at() { return at; }, get count() { return count; } };
}

/** Swipes left and right on `el`. `ignore` can say no, for example while text is selected. */
export function onSwipe(el, turn, ignore = () => false) {
  let from = null;
  el.addEventListener("touchstart", (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
  el.addEventListener("touchcancel", () => { from = null; });
  el.addEventListener("touchend", (e) => {
    const s = from, p = e.changedTouches[0];
    from = null;
    if (!s || !p || e.touches.length || ignore()) return;
    const dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t < 900) turn(dx < 0 ? 1 : -1);
  }, { passive: true });
}
