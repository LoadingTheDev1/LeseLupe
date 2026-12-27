// Books saved or put online before version 32 can miss their chapter titles, because many e-books store a title like any other line.
// data/titles.json knows where the titles of some books belong. It finds a book by a fingerprint of its text and holds no text of its own except titles:
//   h: paragraphs that are titles, g: paragraphs after an empty line, x: [from, to) to leave out (a printed list of chapters), t: [before, title] to add.
export function fingerprint(blocks) {
  let a = 2166136261;
  for (const b of blocks) { for (let i = 0; i < b.s.length; i++) a = Math.imul(a ^ b.s.charCodeAt(i), 16777619); a = Math.imul(a ^ 10, 16777619); }
  return blocks.length + "-" + (a >>> 0).toString(36);
}
/** The repaired paragraphs and where each old place went, or null if there is nothing to repair. */
export function applyTitles(blocks, fix) {
  if (!fix) return null;
  const h = new Set(fix.h), g = new Set(fix.g), add = new Map(), gone = new Set(), out = [], to = [];
  for (const [i, s] of fix.t || []) add.set(i, [...(add.get(i) || []), s]);
  for (const [a, b] of fix.x || []) for (let i = a; i < b; i++) gone.add(i);
  blocks.forEach((b, i) => {
    for (const s of add.get(i) || []) out.push({ h: 1, s });
    to.push(out.length);
    if (!gone.has(i)) out.push({ h: h.has(i) ? 1 : 0, s: b.s, ...(g.has(i) ? { g: 1 } : {}) });
  });
  if (out.length === blocks.length && out.every((b, i) => b.h === (blocks[i].h ? 1 : 0) && !b.g === !blocks[i].g)) return null;
  return { blocks: out, place: (i) => Math.min(to[i] ?? 0, out.length - 1) };
}
let list = null;
export async function repair(blocks) {
  list ||= fetch("data/titles.json").then((r) => (r.ok ? r.json() : {})).catch(() => { list = null; return {}; });
  return applyTitles(blocks, (await list)[fingerprint(blocks)]);
}
