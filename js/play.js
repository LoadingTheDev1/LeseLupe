// Plays set like in print: bold names, italic stage directions, and scenes that follow each other on the page.
const SCENE = /\b(?:Auftritt|Szene|Scene|Sahne)\b/i;
const actOf = (title) => title.match(/^(.*\b(?:Aufzug|Akt|Act|Perde)\b)/i)?.[1] || "";

/** Is this book a play? Then most of its chapters are scenes. */
export const isPlay = (sections) => sections.length > 3 && sections.filter((s) => SCENE.test(s.title)).length > sections.length * 0.6;

/** The scenes of one act become one piece of text. `size(from, to)` is its length; very long pieces would turn slowly. */
export function joinScenes(sections, size, max = 40000) {
  if (!isPlay(sections)) return sections;
  const out = [];
  for (const s of sections) {
    const last = out.at(-1);
    if (last && SCENE.test(s.title) && SCENE.test(last.title) && actOf(s.title) === actOf(last.title) && size(last.start, s.end) <= max) last.end = s.end;
    else out.push({ ...s });
  }
  return out;
}

// "Der Prinz (steht auf). Nein." -> "Der Prinz"
const WHO = /^((?:(?:Der|Die|Das|Ein|Eine|Frau|Herr|The) )?\p{Lu}[\p{L}’'-]*(?: (?:und )?\p{Lu}[\p{L}’'-]*){0,2})(?= ?\([^()]*\)[.:]|[.:](?:\s|$))/u;
/** The people who speak in a play: names that start several paragraphs. */
export function speakers(blocks) {
  const n = new Map();
  for (const b of blocks) { const w = !b.h && b.s.match(WHO)?.[1]; if (w) n.set(w, (n.get(w) || 0) + 1); }
  return new Set([...n].filter(([, c]) => c > 1).map(([w]) => w));
}
/** Cuts a paragraph into [text, kind] with kind "who", "stage" or "". Together the pieces are exactly the paragraph. */
export function pieces(s, names) {
  const who = s.match(WHO)?.[1], out = [];
  let at = 0;
  if (who && names.has(who)) { at = who.length + (/[.:]/.test(s[who.length]) ? 1 : 0); out.push([s.slice(0, at), "who"]); }
  for (const m of s.matchAll(/\([^()]*\)/g)) {
    if (m.index < at) continue;
    if (m.index > at) out.push([s.slice(at, m.index), ""]);
    out.push([m[0], "stage"]); at = m.index + m[0].length;
  }
  if (at < s.length) out.push([s.slice(at), ""]);
  return out;
}
