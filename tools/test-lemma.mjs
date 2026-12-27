// node tools/test-lemma.mjs
import { readFile } from "node:fs/promises";
import { setLoader, lookup, toTurkish, isName } from "../js/lemma.js";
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
// Only words without a meaning in the chosen language go to the AI, and names never do.
for (const [w, s, base, tr, name] of [["Untätigkeit", "Seine Untätigkeit war schlimm.", "Untätigkeit", false, false], ["auseinandergesetzt", "Er hat sich damit auseinandergesetzt.", "auseinandersetzen", true, false], ["Haltestelle", "An der Haltestelle.", "Haltestelle", true, false], ["steigt", "Er steigt an der Haltestelle aus.", "aussteigen", true, false], ["Claudia", "Claudia kommt.", "Claudia", false, true]]) {
  const r = await lookup(w, "de", s, s.indexOf(w)), t = r?.tr || await toTurkish(r?.lemma || w, "de");
  if (r?.lemma !== base || !!t.length !== tr || isName(r) !== name) { bad++; console.log("FAIL who answers", w, r?.lemma, t, isName(r)); }
}
// Mistakes found in December 2026: the first Turkish meaning (and the base form) of words that used to be wrong.
for (const [w, s, base, tr] of [["Regen", "Sie stand im Regen.", "Regen", "yağmur"], ["Laden", "Der Laden war zu.", "Laden", "dükkân"], ["geschenkt", "Er hat sie mir geschenkt.", "schenken", "hediye etmek"], ["grünen", "Ein Haus mit grünen Türen.", "grün", "yeşil"], ["Reisen", "Seine Reisen waren lang.", "Reise", "yolculuk"], ["Tagen", "In drei Tagen kommt er.", "Tag", "gün"], ["heißen", "Und wie heißen Sie?", "heißen", "adı olmak"],
  ["heißen", "Er trank heißen Tee.", "heiß", "sıcak"], ["an", "Deniz steigt aus und ruft seine Lehrerin an.", "anrufen", null], ["steigt", "Deniz steigt aus und ruft seine Lehrerin an.", "aussteigen", "inmek"], ["auf", "Er stand schnell und leise auf.", "aufstehen", "kalkmak"], ["und", "Du und ich.", "und", "ve"], ["Lachen", "Das Lachen war laut.", "lachen", "gülmek"], ["Tage", "Drei Tage lang.", "Tag", "gün"], ["Zeugen", "Zwei Zeugen kamen.", "Zeuge", "tanık"], ["müssen", "Wir müssen gehen.", "müssen", null]]) {
  const r = await lookup(w, "de", s, s.indexOf(w)), t = r?.tr || await toTurkish(r?.lemma || w, "de");
  if (r?.lemma !== base || (tr && t[0] !== tr)) { bad++; console.log("FAIL fixed word", w, r?.lemma, t); }
}
for (const [w, tr] of [["letter", "mektup"], ["or", "ya da"], ["forty", "kırk"], ["building", "bina"], ["could", "-ebilirdi"], ["I", "ben"], ["after", "-den sonra"], ["better", "daha iyi"], ["looked", "bakmak"], ["bigger", "büyük"]]) { const t = await toTurkish(w, "en"); if (t[0] !== tr) { bad++; console.log("FAIL English word", w, t.slice(0, 3)); } }
for (const [lang, w, s, want] of T) {
  const r = await lookup(w, lang, s);
  const ok = want === undefined ? !r : want === null ? !!r : r?.lemma === want;
  if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", w, "->", r ? `${r.lemma} [${r.kind}${r.uncertain ? "?" : ""}] ${r.entries[0].defs[0].slice(0, 50)}${r.parts ? " parts " + JSON.stringify(r.parts.map((p) => p.lemma || p)) : ""}${r.others.length ? " | also " + r.others.map((o) => o.lemma) : ""}` : r, ok ? "" : `(want ${want})`);
}
for (const [w, l] of [["Haus", "de"], ["anrufen", "de"], ["windows", "en"], ["thought", "en"], ["looking", "en"]]) { const r = await toTurkish(w, l); if (!r.length) bad++; console.log(w, "=>", r.slice(0, 3).join(", ")); }
console.log(bad ? bad + " failed" : "all passed"); process.exit(bad ? 1 : 0);
