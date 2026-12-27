// node tools/test-lemma.mjs
import { readFile } from "node:fs/promises";
import { setLoader, lookup, toTurkish, isPlain } from "../js/lemma.js";
setLoader(async (d, i) => JSON.parse(await readFile(new URL(`../data/dict/${d}/${i}.json`, import.meta.url))));
const T = [
  // [lang, word, sentence, wanted base form]
  ["de", "rufe", "Ich rufe dich morgen nach der Schule an.", "anrufen"], ["de", "an", "Ich rufe dich morgen nach der Schule an.", "anrufen"],
  ["de", "steht", "Er steht jeden Morgen früh auf.", "aufstehen"], ["de", "ging", "Die Sonne ging langsam unter.", "untergehen"],
  ["de", "schlägt", "Indem er noch eine aufschlägt und liest.", null], ["de", "aufschlägt", "Indem er noch eine aufschlägt.", "aufschlagen"],
  ["de", "ging", "Er ging nach Hause.", "gehen"], ["de", "geschickt", "Nach dem Marchese ist geschickt.", null],
  ["de", "Bittschriften", "Nichts als Bittschriften!", "Bittschrift"], ["de", "Häuser", "Die Häuser sind alt.", "Haus"], ["de", "angerufen", "Er hat angerufen.", "anrufen"],
  ["de", "Laßt", "Laßt ihn rufen.", "lassen"], ["de", "muß", "Es muß sein.", "müssen"], ["de", "gefodert", "Viel gefodert, sehr viel.", "fordern"], ["de", "lieset", "Er lieset.", "lesen"], ["de", "daß", "Ich weiß, daß du kommst.", "dass"],
  ["de", "Geschichtsbuch", "Das Geschichtsbuch liegt da.", null], ["de", "Uhrmacherwerkstatt", "Seine Uhrmacherwerkstatt war klein.", "Uhrmacherwerkstatt"], ["de", "arme", "Eine arme Frau.", "arm"], ["de", "Arme", "Er hob beide Arme.", "Arm"],
  ["de", "daran", "Er denkt daran.", "daran"], ["de", "ab", "Der Kammerdiener geht ab.", "abgehen"], ["de", "Ist", "Ist er da?", "sein"], ["de", "schlug", "Er schlug das Buch auf und las.", "aufschlagen"], ["de", "constructor", "", undefined],
  ["de", "Freundin", "Sie ist meine Freundin.", "Freundin"], ["de", "Lehrerinnen", "Die Lehrerinnen kommen.", "Lehrerin"], ["de", "Schülerin", "Eine Schülerin.", "Schülerin"], ["de", "Lehrer", "Der Lehrer kommt.", "Lehrer"], ["de", "Lehrern", "Mit den Lehrern.", "Lehrer"], ["de", "Lehrers", "Das Buch des Lehrers.", "Lehrer"], ["de", "Lehrerin", "Die Lehrerin kommt.", "Lehrerin"], ["de", "Schülern", "Mit den Schülern.", "Schüler"], ["de", "Freunde", "Meine Freunde.", "Freunde"], ["de", "Köchin", "Die Köchin.", "Köchin"], ["de", "Gewinn", "Der Gewinn.", "Gewinn"], ["de", "Rosinen", "Mit Rosinen.", "Rosine"], ["de", "Berlin", "Er wohnt in Berlin.", "Berlin"], ["de", "Termin", "Der Termin ist morgen.", "Termin"],
  ["de", "einen", "Er hat einen Hund.", "ein"], ["de", "Eine", "Eine Frau kam.", "ein"], ["de", "hast", "Du hast Zeit.", "haben"], ["de", "will", "Ich will nicht.", "wollen"], ["de", "mir", "Gib mir das Buch.", "ich"], ["de", "meinen", "Ich sehe meinen alten Bruder.", "mein"], ["de", "meinen", "Was wir meinen, ist klar.", "meinen"], ["de", "meine", "Ich meine Peter.", "meinen"],
  ["de", "sein", "Das ist sein Vater.", "sein"], ["de", "sein", "Es muß wahr sein.", "sein"], ["de", "einigen", "Sie einigen sich.", "einigen"], ["de", "weiß", "Ich weiß es nicht.", "wissen"], ["de", "weiß", "Der Schnee ist weiß.", "weiß"], ["de", "Sie", "Kommen Sie mit?", "Sie"], ["de", "ihr", "Er gab ihr das Buch.", "ihr"], ["de", "Ihre", "Ist das Ihre Tasche?", "Ihr"],
  ["de", "Laß", "Laß mich!", "lassen"], ["de", "führt", "Er führt sie.", "führen"], ["de", "Die", "(wirft es beiseite.) Die Trauung ist still.", "der"], ["de", "Haus", "", "Haus"], ["de", "Haus", "Haus und Hof sind weg.", "Haus"], ["de", "Himmel", "Himmel und Hölle!", "Himmel"], ["de", "Krieg", "Krieg ist schlimm.", "Krieg"], ["de", "Gift", "Gift.", "Gift"], ["de", "Licht", "Licht, Schreiber", "Licht"], ["de", "Frau", "Frau Marthe kommt.", "Frau"],
  ["de", "Macht", "Macht ihm Platz.", "machen"], ["de", "Macht", "Macht und Geld.", "Macht"], ["de", "Rede", "Rede, meine Tochter!", "reden"], ["de", "Soll", "Soll ich ihn rufen?", "sollen"], ["de", "Fasse", "Fasse dich!", "fassen"], ["de", "Bitter", "Bitter war es.", "bitter"],
  ["tr", "gelmeden", "", "gelmek"], ["tr", "insanların", "", "insan"], ["tr", "annesine", "", "anne"], ["tr", "ağacın", "", "ağaç"], ["tr", "yapabileceğini", "", "yapmak"], ["tr", "kapıyı", "", "kapı"], ["tr", "evdeki", "", "ev"], ["tr", "bilmiyordum", "", "bilmek"],
  ["tr", "kitaplarımızdan", "", "kitap"], ["tr", "evlerinde", "", "ev"], ["tr", "gidiyorum", "", "gitmek"], ["tr", "okuduğumuz", "", "okumak"], ["tr", "gözlerini", "", "göz"], ["tr", "çocuğun", "", "çocuk"], ["tr", "bakacaklardı", "", "bakmak"], ["tr", "Ankara'da", "", "Ankara"], ["tr", "istemiyordu", "", "istemek"], ["tr", "yüzünü", "", "yüz"], ["tr", "kapattı", "", "kapatmak"], ["tr", "pencereden", "", "pencere"], ["tr", "baktı", "", "bakmak"], ["tr", "söylemişti", "", "söylemek"], ["tr", "güzeldi", "", "güzel"], ["tr", "İstanbul'un", "", "İstanbul"],
];
let bad = 0;
// Easy words skip the AI; words with several meanings, verbs and sentence starts that only look like a noun don't.
for (const [w, s, tgt, want] of [["Fenster", "Das Fenster ist offen.", "tr", true], ["Küche", "Elif rannte in die Küche.", "tr", true], ["die", "Das ist die Frau.", "tr", true], ["Angelo", "Marinelli kommt mit Angelo.", "tr", true], ["Bibliothek", "Vor der Bibliothek.", "en", true], ["Bank", "Er saß auf einer Bank.", "tr", false], ["Schloss", "Das Schloss ist alt.", "en", false], ["Gericht", "Das Gericht sprach ihn frei.", "tr", false], ["Decke", "Die Decke ist hoch.", "tr", false], ["ging", "Er ging nach Hause.", "tr", false], ["Aber", "Aber er kam nicht.", "en", false], ["Als", "Als er kam, regnete es.", "en", false]]) {
  const r = await lookup(w, "de", s, s.indexOf(w));
  if (await isPlain(w, r, r?.tr || await toTurkish(r?.lemma || w, "de"), tgt) !== want) { bad++; console.log("FAIL easy word", w, tgt); }
}
for (const [lang, w, s, want] of T) {
  const r = await lookup(w, lang, s);
  const ok = want === undefined ? !r : want === null ? !!r : r?.lemma === want;
  if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", w, "->", r ? `${r.lemma} [${r.kind}${r.uncertain ? "?" : ""}] ${r.entries[0].defs[0].slice(0, 50)}${r.parts ? " parts " + JSON.stringify(r.parts.map((p) => p.lemma || p)) : ""}${r.others.length ? " | also " + r.others.map((o) => o.lemma) : ""}` : r, ok ? "" : `(want ${want})`);
}
for (const [w, l] of [["Haus", "de"], ["anrufen", "de"], ["windows", "en"], ["thought", "en"], ["looking", "en"]]) { const r = await toTurkish(w, l); if (!r.length) bad++; console.log(w, "=>", r.slice(0, 3).join(", ")); }
console.log(bad ? bad + " failed" : "all passed"); process.exit(bad ? 1 : 0);
