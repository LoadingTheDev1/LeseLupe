// Matches an imported file to a book on the school list.
export function norm(s) {
  return (s || '').replace(/ß/g, 'ss').replace(/[ıİ]/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
const has = (text, phrase) => ` ${text} `.includes(` ${phrase} `);
const surname = b => b.key || norm(b.author).split(' ').pop();
/** meta: file name and embedded title/author; front: the first pages. Returns a catalog book or null. */
export function recognize(catalog, { fileName = '', title = '', author = '', front = '' }) {
  const digits = front.replace(/[-\u2010-\u2015\s]/g, '');
  const byIsbn = catalog.filter(b => b.isbn?.some(i => digits.includes(i)));
  if (byIsbn.length === 1) return byIsbn[0];
  const name = norm(fileName.replace(/\.[^.]+$/, '')), meta = `${name} ${norm(title)} ${norm(author)}`, text = norm(front);
  let best = null, bestScore = 0, tie = false;
  for (const b of catalog) {
    const titles = [b.title, ...(b.alt || [])].map(norm);
    const long = titles.some(t => t.includes(' ') && has(meta, t));
    const inMeta = titles.some(t => has(meta, t)), inText = titles.some(t => has(text, t));
    const who = has(meta, surname(b)) || has(text, surname(b));
    // One-word titles such as "Dönüşüm" or "1984" need the author, or a file named exactly that.
    const exact = titles.some(t => t === name || t === norm(title));
    let score = 0;
    if (inMeta && who) score = 5; else if (exact) score = 4; else if (long) score = 3; else if (inText && who) score = 2;
    if (score > bestScore) { best = b; bestScore = score; tie = false; } else if (score && score === bestScore) tie = true;
  }
  return tie ? null : best;
}
const COMMON = {
  de: 'der die und das ist nicht ich sie er mit ein zu den auf es dem war sich wie auch'.split(' '),
  en: 'the and of to was he she that it in you his her with had for not but is as'.split(' '),
  tr: 'bir ve bu da de için ne gibi o çok daha ama ben sonra kadar diye değil var her ki'.split(' ')
};
export function detectLang(text) {
  const words = text.toLocaleLowerCase('tr').match(/\p{L}+/gu) || [];
  const sets = Object.entries(COMMON).map(([k, v]) => [k, new Set(v)]);
  const count = { de: 0, en: 0, tr: 0 };
  for (const w of words.slice(0, 6000)) for (const [k, s] of sets) if (s.has(w) || (k !== 'tr' && s.has(w.replace(/ı/g, 'i')))) count[k]++;
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
}
