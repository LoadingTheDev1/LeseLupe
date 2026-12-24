// Usage: node tools/build-emilia.mjs <gutenberg-9108.txt>  -> books/emilia-galotti.json
import { readFileSync, writeFileSync } from 'node:fs';
let t = readFileSync(process.argv[2], 'utf8').replace(/\r/g, '').replace(/^\uFEFF/, '');
const a = t.indexOf('\nPersonen:'), b = t.indexOf('Ende dieses Projekt Gutenberg');
if (a < 0 || b < 0) throw new Error('Unexpected source text');
// Act 1, scene 8 is glued to the last line of scene 7 in the source.
t = t.slice(a, b).replace('Vorsprecherin Achter\nAuftritt', 'Vorsprecherin--\n\nAchter Auftritt');
const names = ['Der Prinz','Der Kammerdiener','Conti','Marinelli','Camillo Rota','Claudia','Pirro','Odoardo','Angelo','Emilia','Appiani','Battista','Orsina'];
const act = /^(Erster|Zweiter|Dritter|Vierter|Fünfter) Aufzug$/, scene = /^(\S+ter) Auftritt$/;
// The source sometimes runs a new speaker into the previous speech ("haben-Der Prinz. Conti?").
const glued = new RegExp(`(?:--?)\\s?(?=(?:${names.join('|')})(?: \\([^)]*\\))?\\. )`, 'g');
const chapters = [{ title: 'Personen', paras: [] }]; let cur = chapters[0], aufzug = '';
for (const raw of t.split(/\n\s*\n/)) {
  const p = raw.replace(/\s+/g, ' ').trim();
  if (!p || p === 'Personen:') continue;
  if (act.test(p)) { aufzug = p; cur = null; continue; }
  if (scene.test(p)) { cur = { title: `${aufzug}, ${p}`, paras: cur?.pending ?? [] }; chapters.push(cur); continue; }
  if (!cur) { cur = { pending: [] }; }
  if (cur.pending) { cur.pending.push(p); continue; }
  if (cur === chapters[0]) { cur.paras.push(...raw.trim().split('\n').map(s => s.trim())); continue; }
  for (const part of p.replace(glued, '\n').split('\n')) {
    const s = part.replace(/\s*--\s*/g, ' – ').replace(/\s+/g, ' ').trim();
    if (s) cur.paras.push(s);
  }
}
if (process.argv.includes('--show')) for (const m of t.replace(/\s+/g, ' ').matchAll(glued)) console.log('split:', t.replace(/\s+/g, ' ').slice(m.index - 30, m.index + 40));
writeFileSync(new URL('../books/emilia-galotti.json', import.meta.url), JSON.stringify({ id: 'emilia-galotti', title: 'Emilia Galotti', author: 'Gotthold Ephraim Lessing', lang: 'de', chapters }));
console.log(chapters.length, 'chapters', chapters.reduce((n, c) => n + c.paras.length, 0), 'paragraphs');
console.log(chapters.map(c => `${c.title}: ${c.paras.length}`).join('\n'));
