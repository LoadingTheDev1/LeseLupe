// The little German words (articles, pronouns, "haben", "wollen" …), written by hand. They are the most common words of all, and the
// dictionary is weakest there: it has "einen" as a rare verb (to unite) and "hast" as "to hurry". First drafts, no teacher has checked them.
// One line: base form | kind | English | Turkish | forms. "!" before a form: only if a noun follows ("meinen Bruder", but "wir meinen").
const LINES = `
ein|article|a, an; one|bir|ein eine einen einem einer eines
kein|determiner|no, not a, not any|hiçbir, hiç|kein keine keinen keinem keiner keines
der|article|the; who, which|belirli artikel (der, die, das), ki o|der die das den dem des
der|pronoun|whose; of them|onun, onların, ki onun|dessen deren
der|pronoun|whom, which; to them|onlara, ki onlara|denen
mein|determiner|my|benim|!meine !meinen mein meinem meiner meines
dein|determiner|your|senin|dein deine deinen deinem deiner deines
sein|determiner|his, its|onun|!sein seine seinen seinem seiner seines
ihr|determiner|her; their|onun, onların|!ihr ihre ihren ihrem ihrer ihres
unser|determiner|our|bizim|unser unsere unseren unserem unserer unseres unsre unsren unsrem unsrer unsern unserm
euer|determiner|your (several people)|sizin|euer eure euren eurem eurer eures
ich|pronoun|I|ben|ich
ich|pronoun|me|beni|mich
ich|pronoun|me, to me|bana, beni|mir
du|pronoun|you|sen|du
du|pronoun|you|seni|dich
du|pronoun|you, to you|sana, seni|dir
er|pronoun|he, it|o|er
er|pronoun|him, it|onu|ihn
er|pronoun|him, to him; to it|ona|ihm
sie|pronoun|she, it; they|o, onlar|sie
es|pronoun|it|o, onu|es
wir|pronoun|we|biz|wir
wir|pronoun|us, to us|bizi, bize|uns
ihr|pronoun|you (several people); to her|siz, ona|ihr
ihr|pronoun|you, to you (several people)|sizi, size|euch
sie|pronoun|them, to them|onlara|ihnen
sich|pronoun|himself, herself, itself, themselves|kendini, kendine|sich
wer|pronoun|who|kim|wer
wer|pronoun|whom|kimi|wen
wer|pronoun|to whom|kime|wem
wer|pronoun|whose|kimin|wessen
welcher|determiner|which|hangi|welche welchen welchem welcher welches
dieser|determiner|this, these|bu|dieser diese diesen diesem dieses dies
jener|determiner|that, those|şu, o|jener jene jenen jenem jenes
jeder|determiner|every, each|her, herkes|jeder jede jeden jedem jedes
alle|determiner|all, everyone|bütün, hepsi|alle allen aller
alles|pronoun|everything, all|her şey|alles allem
einige|determiner|some, a few|bazı, birkaç|!einigen einige einiger einigem einiges
manche|determiner|some|bazı|manche manchen manchem mancher manches
andere|adjective|other, different|başka, diğer|andere anderen anderem anderer anderes andern andre andren andrer andres
mehr|adverb|more|daha, daha çok|mehr
meist|adjective|most|çoğu|meisten
jung|adjective|young|genç|junge jungen jungem junger junges
lang|adjective|long|uzun|langen langem langer langes
haben|verb|to have|sahip olmak|haben habe hast hat habt hatte hattest hatten hattet hätte hättest hätten hättet gehabt
sein|verb|to be|olmak|sein bin bist ist sind seid sei seien war warst waren wart wäre wärst wären wäret gewesen
werden|verb|to become; will|olmak, -ecek|werden werde wirst wird werdet wurde wurdest wurden wurdet würde würdest würden würdet worden geworden ward
wollen|verb|to want|istemek|wollen will willst wollt wollte wolltest wollten wolltet gewollt
meinen|verb|to think, to mean|düşünmek, demek istemek|meine meinen
geben|verb|to give|vermek|gegeben
finden|verb|to find|bulmak|gefunden
bringen|verb|to bring|getirmek|gebracht brachte brachten brachtest
lassen|verb|to let; to leave|bırakmak, izin vermek|lass laß lasse lasst laßt
führen|verb|to lead|götürmek, yönetmek|führe führt führst
scheinen|verb|to seem; to shine|görünmek, parlamak|schienen
geben|verb|to give|vermek|gäbe gäb
gut|adjective|better|daha iyi|besser
lieber|adverb|rather, preferably; dear|tercihen, sevgili|lieber
beides|pronoun|both|ikisi de|beides
woher|adverb|from where|nereden|woher`;
const map = new Map();
for (const line of LINES.trim().split("\n")) {
  const [lemma, pos, en, tr, forms] = line.split("|"), item = { lemma, pos, defs: en.split("; "), tr: tr.replace(/\([^)]*\)/g, (x) => x.replace(/,/g, "\0")).split(",").map((x) => x.replace(/\0/g, ",").trim()) };
  for (const f of forms.split(" ")) { const k = f.replace("!", ""); map.set(k, [...(map.get(k) || []), { ...item, noun: f[0] === "!" }]); }
}
const POLITE = { Sie: ["you (polite)", "siz, sizi"], Ihnen: ["to you, you (polite)", "size"] };
const upper = (s) => /^\p{Lu}/u.test(s);
const words = (s) => s.match(/[\p{L}\p{M}'’]+/gu) || [];

const NOT_OWNED = /^(und|oder|ist|war|wäre|wird|würde|werden|im|am|an|auf|mit|von|vom|zu|zum|zur|für|bei|beim|aus|nach|um|als|wie|sollt?e?n?|muss|muß|müssen|kann|können|könnte|will|wollen|mag|darf|lassen)$/;
/** The entry for a little word, or null. `first`: the word starts a sentence, so its capital letter says nothing. */
export function small(word, sentence = "", start = -1, first = true) {
  if (upper(word) && !first) {
    const p = Object.hasOwn(POLITE, word) && POLITE[word];
    if (p) return result({ lemma: "Sie", pos: "pronoun", defs: [p[0]], tr: p[1].split(", ") }, word);
    if (/^Ihre?[nmrs]?$/.test(word)) return result({ lemma: "Ihr", pos: "determiner", defs: ["your (polite)"], tr: ["sizin"] }, word);
    return null; // "das Sein"
  }
  const w = word.toLowerCase(), list = map.get(w);
  const before = start < 0 ? [] : words(sentence.slice(0, start)), after = start < 0 ? [] : words(sentence.slice(start + word.length).split(/[,;:.!?…–—(]/)[0]);
  if (w === "weiß") { // white, or "ich weiß"
    const who = /^(ich|er|man|wer|niemand|keiner|jeder|gott)$/i;
    return who.test(before.at(-1) || "") || who.test(after[0] || "") ? result({ lemma: "wissen", pos: "verb", defs: ["to know"], tr: ["bilmek"] }, word) : null;
  }
  if ((w === "n" || w === "s") && start > 0 && /['’]/.test(sentence[start - 1])) return result(map.get(w === "n" ? "ein" : "es")[0], word); // "'n tapferer Mann"
  if (w === "wiederholt") // "»Nein«, wiederholt Adrian" and "die Partie wiederholt", but "er hat wiederholt gesagt" is "again and again"
    return !after.length || upper(after[0]) || /^(sich|der|die|das|den|er|sie|es|man|eine?n?|ihre?n?|seine?n?|diesen?|dieses)$/.test(after[0]) ? result({ lemma: "wiederholen", pos: "verb", defs: ["to repeat"], tr: ["tekrarlamak"] }, word) : null;
  if (!list) return null;
  if (w === "sein" && (/^zu$/i.test(before.at(-1) || "") || NOT_OWNED.test(after[0] || ""))) return result(list.find((x) => x.pos === "verb"), word); // "um frei zu sein im Leben"
  const noun = after.slice(0, 3).some(upper) && !(/^(ich|wir)$/i.test(before.at(-1) || "") && /^mein/.test(w)) && !/^(ich|wir)$/i.test(after[0] || "");
  const hit = list.find((x) => x.noun && (noun || (start < 0 && !/^(sein|ihr)$/.test(w)))) || list.find((x) => !x.noun);
  return hit ? result(hit, word) : null;
}
const result = ({ lemma, pos, defs, tr }, word) => ({ lemma, entries: [{ word: lemma, pos, gender: "", defs }], tr, kind: lemma === word ? "exact" : "form", uncertain: false, others: [] });
