// node tools/test-fix.mjs: typos, slang and everyday meanings
import { readFile } from "node:fs/promises";
import { setLoader, toTurkish, lookup } from "../js/lemma.js";
import { setSpellLoader } from "../js/spell.js";
import { correct, fixWord, detectLanguage } from "../js/fix.js";
import { WORD_RE } from "../js/text.js";
import { textWords } from "../js/textwords.js";
const json = async (p) => JSON.parse(await readFile(new URL("../data/" + p, import.meta.url)));
setLoader((d, i) => json(`dict/${d}/${i}.json`)); setSpellLoader((l) => json(`spell/${l}.json`));
WORD_RE.lastIndex = 9; // as the reader leaves it after a tap
let bad = 0; const eq = (a, b, what) => { if (a !== b) { bad++; console.log(`FAIL ${what}\n  got  ${a}\n  want ${b}`); } };
for (const [lang, a, b] of [
  ["en", "hi hello whatsup ths is a test", "hi hello what's up this is a test"],
  ["en", "I recieve teh book tomorow becuase my freind is realy nice", "I receive the book tomorrow because my friend is really nice"],
  ["en", "hello i leik eating poop", "hello i like eating poop"], ["en", "I konw taht hte dog is jsut hungry", "I know that the dog is just hungry"],
  ["de", "Hallo ich binn Deniz und ich gee in die schule", "Hallo ich bin Deniz und ich gehe in die Schule"],
  ["de", "Ich habe gestern ein buch geleßen. Vileicht komme ich am mitwoch.", "Ich habe gestern ein Buch gelesen. Vielleicht komme ich am Mittwoch."],
  ["tr", "merhaba bugun okula gitim cok guzel", "merhaba bugün okula gittim çok güzel"],
  ["de", "Ich gehe zur shule und spile mit meinen Freunden Fusball.", "Ich gehe zur Schule und spile mit meinen Freunden Fußball."],
  // Correct sentences stay as they are.
  ["de", "Meine Schwester Defne küsste die alte Klassenlehrerin und lief schnell nach Hause.", null], ["de", "An der Küste fühlte sich Emre schon viel wohler.", null], ["de", "Der Donaudampfer fuhr langsam an den Weinbergen vorbei.", null],
  ["de", "Der kleine Junge trug eine rote Mütze und lachte laut über den alten Witz.", null], ["de", "Wir haben arme Leute gesehen und ihnen etwas zu essen gegeben.", null], ["en", "She was hoping that the teachers would cancel their boring lessons.", null], ["en", "Yesterday Emre and Defne walked home and found a tiny kitten under the bench.", null], ["tr", "Dün arkadaşlarımla sinemaya gittik ve çok eğlendik.", null], ["tr", "Kardeşimin kitaplarını okulda unutmuşuz.", null],
]) { eq((await correct(a, lang)).text, b ?? a, lang); eq(await detectLanguage(a), lang, "language of: " + a); }
// Unclear ones are offered, not changed.
for (const [w, want] of [["spile", "Spiele"], ["shön", "schön"]]) { const f = await fixWord(w, "de"); eq(`${f?.sure} ${f?.options.includes(want)}`, "false true", w); }
for (const [l, w, t] of [["en", "hello", "merhaba"], ["en", "test", "sınav"], ["en", "found", "bulmak"], ["de", "überall", "her yerde"]]) eq((await toTurkish(w, l))[0], t, w);
const em = (await json("../books/emilia-galotti.json")).chapters.flatMap((c) => c.paras).join("\n").slice(0, 12000);
const c = await correct(em, "de"); console.log(`old German, ${em.split(/\s+/).length} words: ${c.fixes.filter((f) => f.sure).length} changed`, c.fixes.filter((f) => f.sure).slice(0, 25).map((f) => f.from + ">" + f.to).join(" "));
console.log((await textWords([{ s: "hi hello whatsup ths is a test" }], "en", "tr")).map((x) => `${x.lemma} = ${x.tr}${x.fixed ? ` (written as ${x.fixed})` : ""}`).join(" | "));
console.log((await textWords([{ s: "Hallo ich binn Deniz und ich gee in die schule, hab ein buch geleßen" }], "de", "tr")).map((x) => `${x.lemma} = ${x.tr}`).join(" | "));
console.log(bad ? bad + " failed" : "fix: all passed"); process.exitCode = bad ? 1 : 0;
