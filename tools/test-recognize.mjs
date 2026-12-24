// node tools/test-recognize.mjs
import { readFileSync } from 'node:fs'; import { recognize, detectLang } from '../js/recognize.js';
const { books } = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
let bad = 0; const eq = (name, got, want) => { if (got !== want) { bad++; console.log('FAIL', name, 'got', got, 'want', want); } };
for (const b of books) {
  eq('file ' + b.title, recognize(books, { fileName: `${b.author} - ${b.title}.pdf` })?.id, b.id);
  eq('front ' + b.title, recognize(books, { fileName: 'scan_0012.pdf', front: `${b.author.toUpperCase()}\n${b.title.toUpperCase()}\nRoman` })?.id, b.id);
  for (const i of b.isbn || []) eq('isbn ' + b.title, recognize(books, { fileName: 'x.pdf', front: 'ISBN ' + i.replace(/^(\d{3})(\d)(\d{5})/, '$1-$2-$3-') })?.id, b.id);
}
eq('snake', recognize(books, { fileName: 'der_richter_und_sein_henker.pdf' })?.id, 'richter-und-sein-henker');
eq('year only', recognize(books, { fileName: 'Physik 1984 Klausur.pdf' }), null);
eq('unrelated', recognize(books, { fileName: 'homework.pdf', front: 'Das ist ein Text über Heimsuchung und Kindred.' }), null);
eq('list of works', recognize(books, { fileName: 'a.pdf', front: 'Friedrich Dürrenmatt. Der Richter und sein Henker. Der Besuch der alten Dame.' }), null);
eq('de', detectLang('Ich bin in der Schule und es ist nicht kalt.'), 'de'); eq('en', detectLang('It was the best of times and it is in the book.'), 'en'); eq('tr', detectLang('Bu bir kitap ve çok güzel ama ben daha okumadım.'), 'tr');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
