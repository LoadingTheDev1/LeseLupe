// Text laid out like a book: one page, or two side by side when the screen is wide.
// The browser flows the text into columns as wide as a page. A "view" is what is open: one or two pages.
// Paragraphs carry their number in data-i.

// A paragraph can hold several pieces of text (a bold name in a play). Places in it are counted in characters from its start.
/** The piece of text and the place in it for character `off`. With `end`, the end of a piece counts as part of it. */
export function spot(el, off, end = false) {
  const walk = document.createTreeWalker(el, 4);
  let node = null, n;
  while ((n = walk.nextNode())) { node = n; if (off < n.data.length || (end && off === n.data.length)) return [n, off]; off -= n.data.length; }
  return node ? [node, node.data.length] : null;
}
/** The other way round: how many characters into the paragraph this is. */
export function offsetIn(el, node, off) {
  const walk = document.createTreeWalker(el, 4);
  let n;
  while ((n = walk.nextNode())) { if (n === node) return off; off += n.data.length; }
  return -1;
}
/** Characters `from` to `to` of a paragraph. */
export function rangeIn(el, from, to) {
  const r = document.createRange(), a = spot(el, from), b = spot(el, to, true);
  r.setStart(...a); r.setEnd(...b);
  return r;
}

/** How big a page is on this screen, and whether two fit side by side. */
export function bookSize(width, height) {
  if (height < 380) return { per: 1, page: width, height, margin: Math.max(18, Math.round(width * 0.08)) }; // a phone on its side
  const two = Math.min(Math.floor(width / 2), Math.round(height * 0.74));
  const per = width > height * 1.15 && two >= 370 ? 2 : 1;
  const page = per === 2 ? two : Math.min(width, Math.round(height * 0.74));
  return { per, page, height: Math.min(height, Math.round(page * (page < 480 ? 1.72 : 1.6))), margin: Math.max(18, Math.min(72, Math.round(page * (page < 480 ? 0.085 : 0.11)))) };
}

/** Can this browser split words of a language at the end of a line? */
export function splitsWords(lang) {
  const word = { de: "Geschwindigkeitsbegrenzung", tr: "karşılaştırılabilirlik", en: "characteristically" }[lang];
  if (!word) return false;
  const box = document.createElement("div");
  box.lang = lang; box.textContent = word;
  box.style.cssText = "position:absolute;visibility:hidden;width:6em;font-size:20px;line-height:20px;hyphens:auto;-webkit-hyphens:auto";
  document.body.append(box);
  const split = box.offsetHeight > 30;
  box.remove();
  return split;
}

/** Which pages of a PDF are open at page `i`: like in a book, the cover lies alone and then 2-3, 4-5 and so on. null is an empty half. */
export function openAt(i, count, per) {
  if (per === 1) return [i];
  if (i === 0) return [null, 0];
  const left = i % 2 ? i : i - 1;
  return [left, left + 1 < count ? left + 1 : null];
}
/** How big a PDF page is drawn. `zoom` is "page" (everything fits) or a part of the full width. */
export function pdfSize(width, height, ratio, zoom) {
  const full = Math.min(900, width), half = Math.min(width / 2, height * ratio), two = ratio < 1.05 && width > height * 1.15 && half >= 300;
  if (zoom === "page") { const page = Math.floor(two ? half : Math.min(width, height * ratio)); return { per: two ? 2 : 1, page, height: Math.round(page / ratio), scale: page / full }; }
  const page = Math.round(full * zoom);
  return { per: two && page * 2 <= width ? 2 : 1, page, height: Math.round(page / ratio), scale: zoom };
}

export function makePages(flow) {
  let step = 1, count = 1, sheets = 1, per = 1, at = 0, starts = [], wide = 0;

  const show = () => { flow.scrollLeft = at * step; };
  const viewOf = (rect, left) => Math.max(0, Math.min(count - 1, Math.floor((rect.left - left + flow.scrollLeft + 2) / step)));

  /** View with one character of a paragraph. */
  function viewOfChar(el, offset, left) {
    const rect = rangeIn(el, offset, Math.min(offset + 1, el.textContent.length)).getClientRects()[0];
    return rect ? viewOf(rect, left) : null;
  }

  /** Lays the text out in columns of whole pixels, so that page 100 is not a little off. */
  function layout(pages = per, width = 300, gap = 48) {
    per = pages;
    flow.querySelector(".blank")?.remove();
    flow.style.width = width * per + gap * (per - 1) + "px";
    flow.style.columnWidth = width + "px";
    flow.style.columnGap = gap + "px";
    step = per * (width + gap);
    const left = flow.getBoundingClientRect().left, end = flow.lastElementChild ? [...flow.lastElementChild.getClientRects()].at(-1) : null;
    sheets = end ? Math.max(1, Math.floor((end.left - left + flow.scrollLeft + 2) / (width + gap)) + 1) : 1;
    // With an odd number of pages the last one lies next to an empty page.
    if (sheets % per) { const b = document.createElement("div"); b.className = "blank"; flow.append(b); }
    wide = flow.scrollWidth;
    count = Math.ceil(sheets / per);
    at = Math.min(at, count - 1);
    show();
    starts = [...flow.children].filter((el) => el.dataset.i).map((el) => { const r = el.getClientRects()[0]; return { el, i: +el.dataset.i, view: r ? viewOf(r, left) : 0 }; });
  }

  /** The view where a place is: a paragraph and how many characters into it. */
  function viewOfPlace(i, off = 0) {
    const s = starts.find((x) => x.i === i);
    if (!s) return 0;
    if (!off || off >= s.el.textContent.length) return s.view;
    return viewOfChar(s.el, off, flow.getBoundingClientRect().left) ?? s.view;
  }

  /** The place at the top of what is open, as { i, off }. */
  function place() {
    const here = starts.find((s) => s.view === at);
    const last = starts.findLast((s) => s.view < at);
    if (!last) return { i: (here || starts[0])?.i ?? 0, off: 0 };
    // A long paragraph can go on from the page before: find its first character on this page.
    const left = flow.getBoundingClientRect().left;
    if (last.el.textContent && [...last.el.getClientRects()].some((r) => viewOf(r, left) >= at)) {
      let lo = 0, hi = last.el.textContent.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if ((viewOfChar(last.el, mid, left) ?? 0) >= at) hi = mid; else lo = mid + 1; }
      return { i: last.i, off: lo };
    }
    return { i: (here || last).i, off: 0 };
  }

  function go(n) { at = Math.max(0, Math.min(count - 1, n)); show(); }

  // Searching in the page or dragging a selection can move the text: settle on a whole page again.
  // Returns true if another page is open now.
  function settle() {
    if (flow.scrollWidth !== wide) return false; // the text size or the screen changed: layout() comes next and keeps the place
    if (Math.abs(flow.scrollLeft - at * step) < 2) return false;
    const n = Math.max(0, Math.min(count - 1, Math.round(flow.scrollLeft / step))), moved = n !== at;
    at = n; show();
    return moved;
  }

  return { layout, go, place, settle, viewOfPlace, get at() { return at; }, get count() { return count; }, get sheets() { return sheets; }, get per() { return per; } };
}

let stopTurn = null;
/** Ends a turn that is still running, before a jump or a new layout. */
export const endTurn = () => stopTurn?.();
/** Turns a page of the book around the spine while `change` puts the new text in place. */
export function turnPage(book, paper, d, change) {
  stopTurn?.();
  const plain = !paper.animate || matchMedia("(prefers-reduced-motion: reduce)").matches || paper.textContent.length > 60000; // very long chapters would start turning late
  if (plain) return change();
  const two = paper.classList.contains("spread"), layers = [];
  const copy = (side) => {
    const c = paper.cloneNode(true);
    c.removeAttribute("id"); c.setAttribute("aria-hidden", "true"); c.classList.add("turning");
    if (two) c.style.clipPath = side === "left" ? "inset(0 50% 0 0)" : "inset(0 0 0 50%)";
    book.append(c); layers.push(c);
    const flow = c.querySelector(".flow");
    if (flow) flow.scrollLeft = paper.querySelector(".flow").scrollLeft;
    // A copied canvas is empty, so its picture is copied too, no sharper than the screen.
    const from = paper.querySelectorAll("canvas");
    c.querySelectorAll("canvas").forEach((to, i) => {
      const w = Math.min(from[i].width, Math.round(from[i].clientWidth * Math.min(2, devicePixelRatio || 1)));
      if (!w) return;
      to.width = w; to.height = Math.round(w * from[i].height / from[i].width);
      to.getContext("2d").drawImage(from[i], 0, 0, to.width, to.height);
    });
    return c;
  };
  const timing = { duration: two ? 520 : 400, easing: "cubic-bezier(.35,.1,.3,1)", fill: "both" };
  const turn = (el, from, to) => el.animate([{ transform: `rotateY(${from}deg)`, filter: "brightness(1)" }, { filter: "brightness(.86)" }, { transform: `rotateY(${to}deg)`, filter: "brightness(1)" }], timing);
  if (two) {
    // The other half of the old pages stays until the turning page covers it.
    copy(d > 0 ? "left" : "right");
    const front = copy(d > 0 ? "right" : "left");
    change();
    const back = copy(d > 0 ? "left" : "right");
    turn(front, 0, -180 * d); turn(back, 180 * d, 0);
  } else if (d > 0) {
    const old = copy();
    change();
    old.style.transformOrigin = "left center"; turn(old, 0, -100);
  } else {
    copy();
    change();
    const now = copy();
    now.style.transformOrigin = "left center"; turn(now, -100, 0);
  }
  const timer = setTimeout(() => stopTurn?.(), timing.duration);
  stopTurn = () => { clearTimeout(timer); layers.forEach((l) => { l.querySelectorAll("canvas").forEach((c) => { c.width = c.height = 0; }); l.remove(); }); stopTurn = null; };
}

/** Swipes left and right on `el`. `ignore` can say no, for example while text is selected. */
function onSwipe(el, turn, ignore = () => false) {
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

/** Swipes, the mouse wheel and the arrow keys turn pages. Returns a function that stops it. */
export function pageControls(stage, turn, { onAct = () => {}, swipe = () => true, wheel = () => true } = {}) {
  onSwipe(stage, turn, () => !swipe() || (window.visualViewport?.scale || 1) > 1.05);
  let last = 0;
  stage.addEventListener("wheel", (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.ctrlKey || Math.abs(d) < 8) return;
    onAct();
    if (wheel() && Date.now() - last > 350) { last = Date.now(); turn(d > 0 ? 1 : -1); }
  }, { passive: true });
  const onKey = (e) => {
    onAct();
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.("input, select, textarea, #sheet")) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") turn(1);
    else if (e.key === "ArrowLeft" || e.key === "PageUp") turn(-1);
    else return;
    e.preventDefault();
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
