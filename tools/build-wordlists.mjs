// Class word lists. Edit the text below, then run: node tools/build-wordlists.mjs
// One line per word: word | type | English | Turkish. Only single words, never sentences from the books.
import { readFileSync, writeFileSync } from "node:fs";
const LISTS = {
  "emilia-galotti": { lang: "de", text: `
Bittschrift | noun, f | petition, written request | dilekçe
Kabinett | noun, n | private study of a ruler | çalışma odası (hükümdarın)
Kammerdiener | noun, m | valet, personal servant | oda uşağı
Kammerherr | noun, m | chamberlain, court official | mabeyinci, saray görevlisi
Läufer | noun, m | here: messenger | burada: ulak, haberci
Gräfin | noun, f | countess | kontes
Graf | noun, m | count | kont
Marchese | noun, m | marquis (Italian title) | marki
Gnade | noun, f | grace, favour; mercy | lütuf; merhamet
Gemälde | noun, n | painting | tablo
Maler | noun, m | painter | ressam
Tugend | noun, f | virtue | erdem
Unschuld | noun, f | innocence | masumiyet
Verführung | noun, f | seduction | baştan çıkarma, ayartma
Gewalt | noun, f | violence, force; power | şiddet, zor; güç
Laster | noun, n | vice | ahlaksızlık, kötü alışkanlık
Begierde | noun, f | desire, craving | arzu, şehvet
Eifersucht | noun, f | jealousy | kıskançlık
Ehre | noun, f | honour | onur, namus
Schande | noun, f | disgrace, shame | utanç, rezalet
Rache | noun, f | revenge | intikam
Vermählung | noun, f | marriage, wedding | evlenme, nikâh
Trauung | noun, f | wedding ceremony | nikâh töreni
Braut | noun, f | bride | gelin
Bräutigam | noun, m | bridegroom | damat
Gemahlin | noun, f | wife (formal) | eş, zevce
Lustschloß | noun, n | country palace (today: Lustschloss) | yazlık saray
Messe | noun, f | mass (church service) | ayin
Andacht | noun, f | devotion, prayer | ibadet, huşu
Räuber | noun, m | robber | haydut, soyguncu
Mörder | noun, m | murderer | katil
Überfall | noun, m | attack, ambush | baskın, saldırı
Anschlag | noun, m | here: plan, plot | burada: plan, tertip
Vorwand | noun, m | pretext | bahane
Verdacht | noun, m | suspicion | şüphe
Zufall | noun, m | coincidence, chance | tesadüf
Unglück | noun, n | misfortune, accident | felaket, talihsizlik
Dolch | noun, m | dagger | hançer
Haarnadel | noun, f | hairpin | saç tokası, firkete
Rose | noun, f | rose | gül
Richter | noun, m | judge | yargıç
Todesurteil | noun, n | death sentence | ölüm fermanı, idam kararı
Teufel | noun, m | devil | şeytan
Entsetzen | noun, n | horror | dehşet
Verzweiflung | noun, f | despair | umutsuzluk, çaresizlik
gnädig | adjective | gracious, merciful | lütufkâr, merhametli
fromm | adjective | pious | dindar
wütend | adjective | furious | öfkeli
eifersüchtig | adjective | jealous | kıskanç
unterschreiben | verb | to sign | imzalamak
beneiden | verb | to envy | kıskanmak, imrenmek
schmeicheln | verb | to flatter | pohpohlamak
verführen | verb | to seduce | baştan çıkarmak
verachten | verb | to despise | hor görmek
retten | verb | to save, to rescue | kurtarmak
sich verstellen | verb | to pretend, to disguise oneself | rol yapmak, kendini başka göstermek` },
  "richter-und-sein-henker": { lang: "de", text: `
Kommissär | noun, m | police inspector (Swiss for Kommissar) | komiser
Richter | noun, m | judge | yargıç
Henker | noun, m | executioner, hangman | cellat
Mord | noun, m | murder | cinayet
Mörder | noun, m | murderer | katil
Mordfall | noun, m | murder case | cinayet vakası
Leiche | noun, f | corpse | ceset
Opfer | noun, n | victim | kurban
Täter | noun, m | culprit, offender | fail
Verbrechen | noun, n | crime | suç
Verbrecher | noun, m | criminal | suçlu
Verdacht | noun, m | suspicion | şüphe
Beweis | noun, m | proof, evidence | kanıt
Spur | noun, f | trace, lead | iz, ipucu
Kugel | noun, f | bullet | kurşun
Schuss | noun, m | shot | atış, el (silah)
Schläfe | noun, f | temple (side of the head) | şakak
Waffe | noun, f | weapon | silah
Untersuchung | noun, f | investigation | soruşturma
Ermittlung | noun, f | inquiry, investigation | soruşturma
Vorgesetzter | noun, m | superior, boss | amir, üst
Untersuchungsrichter | noun, m | examining magistrate | sorgu yargıcı
Polizist | noun, m | police officer | polis
Nationalrat | noun, m | member of the Swiss parliament | milletvekili (İsviçre)
Anwalt | noun, m | lawyer | avukat
Gerechtigkeit | noun, f | justice | adalet
Schuld | noun, f | guilt; debt | suç; borç
Wette | noun, f | bet | bahis, iddia
Zufall | noun, m | coincidence, chance | tesadüf
Gegner | noun, m | opponent | rakip, hasım
Ehrgeiz | noun, m | ambition | hırs
Neid | noun, m | envy | haset
Rache | noun, f | revenge | intikam
Magen | noun, m | stomach | mide
Magenschmerzen | noun, plural | stomach pain | mide ağrısı
Begräbnis | noun, n | funeral | cenaze töreni
Friedhof | noun, m | cemetery | mezarlık
Schlucht | noun, f | gorge, ravine | dar vadi, boğaz
Nebel | noun, m | fog | sis
Landstrasse | noun, f | country road (Swiss spelling) | şehirler arası yol
Mappe | noun, f | folder, briefcase | dosya, evrak çantası
Schriftsteller | noun, m | writer | yazar
Schachspieler | noun, m | chess player | satranç oyuncusu
ermorden | verb | to murder | öldürmek (cinayet işlemek)
erschießen | verb | to shoot dead | vurup öldürmek
verdächtigen | verb | to suspect | şüphelenmek
beobachten | verb | to observe, to watch | gözlemlemek
überführen | verb | to convict, to prove guilty | suçunu kanıtlamak
hinrichten | verb | to execute | idam etmek
verfolgen | verb | to pursue, to follow | takip etmek
schweigen | verb | to be silent | susmak
todkrank | adjective | terminally ill | ölümcül hasta
rätselhaft | adjective | mysterious | esrarengiz
gleichgültig | adjective | indifferent | kayıtsız, umursamaz
unerbittlich | adjective | merciless, relentless | acımasız, amansız` },
  kindred: { lang: "en", text: `
kindred | noun | family, relatives by blood | akraba, soy
ancestor | noun | a family member from long ago | ata, soydan gelen büyük
descendant | noun | someone who comes from an ancestor | torun, soyundan gelen
plantation | noun | a large farm worked by enslaved people | plantasyon, büyük çiftlik
slavery | noun | the system of owning people | kölelik
slave | noun | a person owned by another person | köle
slaveholder | noun | a person who owns slaves | köle sahibi
overseer | noun | the man who controls the workers in the fields | kâhya, gözcü
master | noun | here: owner of slaves | burada: efendi, sahip
mistress | noun | here: the female head of the house | burada: evin hanımı
quarters | noun, plural | the place where the slaves lived | kölelerin kaldığı yer, barakalar
cookhouse | noun | a separate kitchen building | mutfak binası
field hand | noun | a slave who works in the fields | tarla kölesi, tarla işçisi
patroller | noun | a man who hunts slaves without a pass | devriye
pass | noun | here: written permission to travel | burada: izin kâğıdı
runaway | noun | a slave who has escaped | kaçak köle
abolitionist | noun | a person fighting to end slavery | kölelik karşıtı
whip | noun, verb | a long strip of leather for beating; to beat with it | kırbaç; kırbaçlamak
lash | noun | a hit with a whip | kırbaç darbesi
wound | noun | an injury to the body | yara
scar | noun | the mark left by an old wound | yara izi
bruise | noun | a dark mark after a hit | morluk, çürük
fever | noun | a high body temperature | ateş (hastalık)
dizzy | adjective | feeling that everything is turning | başı dönen
nausea | noun | the feeling that you will vomit | mide bulantısı
faint | verb | to lose consciousness for a short time | bayılmak
drown | verb | to die under water | boğulmak (suda)
rescue | verb | to save from danger | kurtarmak
vanish | verb | to disappear suddenly | ortadan kaybolmak
escape | verb | to get away | kaçmak
threaten | verb | to say you will hurt someone | tehdit etmek
obey | verb | to do what you are told | itaat etmek
disobey | verb | to refuse to do what you are told | itaatsizlik etmek
endure | verb | to live through something hard | katlanmak, dayanmak
submit | verb | to give in | boyun eğmek
betray | verb | to be disloyal | ihanet etmek
despise | verb | to hate and look down on | hor görmek, nefret etmek
owe | verb | to have a debt | borçlu olmak
belong | verb | to be owned by; to fit in | ait olmak
auction | noun | a sale to the person who pays most | açık artırma, mezat
trader | noun | here: a man who buys and sells slaves | burada: köle taciri
property | noun | something that is owned | mülk
freedom | noun | the state of being free | özgürlük
obedience | noun | doing what you are told | itaat
cruelty | noun | behaviour that causes pain | zulüm, acımasızlık
humiliation | noun | being made to feel ashamed | aşağılanma
survival | noun | staying alive | hayatta kalma
heritage | noun | what is passed down from the past | miras
literate | adjective | able to read and write | okuryazar
antebellum | adjective | from the time before the US Civil War | Amerikan İç Savaşı öncesi
reluctant | adjective | not wanting to do something | isteksiz
wary | adjective | careful because of danger | temkinli, tetikte
bitter | adjective | angry and hurt | kırgın, öfkeli
helpless | adjective | unable to do anything | çaresiz` },
};
for (const [book, { lang, text }] of Object.entries(LISTS)) {
  const words = text.trim().split("\n").map((l) => { const [w, pos, en, tr] = l.split("|").map((s) => s.trim()); if (!tr) throw new Error("Bad line: " + l); return { w, pos, en, tr }; });
  if (new Set(words.map((x) => x.w)).size !== words.length) throw new Error("Duplicate word in " + book);
  writeFileSync(new URL(`../data/wordlists/${book}.json`, import.meta.url), JSON.stringify({ book, lang, words }, null, 1));
  console.log(book, words.length);
}
const text = JSON.parse(readFileSync(new URL("../books/emilia-galotti.json", import.meta.url))).chapters.flatMap((c) => c.paras).join(" ").toLowerCase();
const stem = (w) => w.replace(/^sich /, "").replace(/(en|n)$/, "").toLowerCase();
console.log("Not found in Emilia Galotti:", LISTS["emilia-galotti"].text.trim().split("\n").map((l) => l.split("|")[0].trim()).filter((w) => !text.includes(stem(w).slice(0, Math.max(4, stem(w).length - 1)))).join(", ") || "none");
