// Finds the dictionary entry behind a word in a text: inflected forms, German separable verbs and
// compounds, old spelling, Turkish suffixes. `load(dict, shard)` returns one parsed dictionary file.
import { EN_TR, DE_TR, NAMES } from "./everyday.js";
import { small } from "./small.js";
import { SHARDS, shardOf, lower } from "./dictkey.js";

let load = null;
const memo = new Map();
export function setLoader(fn) { load = fn; memo.clear(); }
async function raw(dict, key) {
  const id = dict + "/" + shardOf(key, SHARDS[dict]);
  if (!memo.has(id)) {
    const p = load(dict, shardOf(key, SHARDS[dict]));
    memo.set(id, p);
    p.catch(() => memo.delete(id));
    if (memo.size > 40) memo.delete(memo.keys().next().value);
  }
  const shard = await memo.get(id);
  return Object.hasOwn(shard, key) ? shard[key] : null;
}
const toEntry = ([word, pos, gender, defs]) => ({ word, pos, gender, defs });

// Entries for exactly this word, plus the words it is a form of.
async function exact(word, lang) {
  const rows = await raw(lang, lower(word, lang));
  if (!rows) return null;
  const entries = rows.filter(Array.isArray).map(toEntry), of = rows.filter((x) => typeof x === "string");
  return { entries, of };
}
async function entriesOf(lemma, lang) {
  return ((await exact(lemma, lang))?.entries || []).filter((e) => e.word === lemma);
}

// Entries such as "daß: formerly standard spelling of dass" lead on to the word they stand for.
const POINTER = /\b(?:spelling|form|variant|misspelling|contraction) of ([\p{L}'’-]+)/u;
async function follow(found, lang) {
  let f = found, moved = false;
  for (let i = 0; i < 4; i++) {
    const real = f.entries.filter((e) => !POINTER.test(e.defs[0]));
    if (real.length) { f = { ...f, entries: real }; break; }
    const target = f.entries[0].defs[0].match(POINTER)[1];
    let entries = await entriesOf(target, lang), lemma = target;
    if (!entries.length) {
      const l = ((await exact(target, lang))?.of || [])[0];
      if (l) { lemma = l; entries = await entriesOf(l, lang); }
    }
    if (!entries.length || lemma === f.lemma) break;
    f = { lemma, entries }; moved = true;
  }
  if (!moved || lang !== "de") return { ...f, old: moved };
  // "lasst" is still a form: go on to "lassen".
  const x = await exact(f.lemma, lang), only = f.entries.every((e) => /^(inflection|.*(singular|plural|participle|preterite)\b.* of )/.test(e.defs[0]));
  if (only && x?.of.length) { const e = await entriesOf(x.of[0], lang); if (e.length) return { lemma: x.of[0], entries: e, old: true }; }
  return { ...f, old: true };
}

const upper = (s) => /^\p{Lu}/u.test(s);
const PREFIXES = "ab an auf aus auseinander aneinander aufeinander durcheinander bei dar durch ein empor entgegen entlang fest fort frei gegenüber heim her herab heran herauf heraus herbei herein herum herunter hervor hin hinab hinauf hinaus hinein hinunter hinweg hinzu los mit nach nieder statt teil um unter vor voran voraus vorbei vorüber weg weiter wieder zu zurück zusammen zurecht über".split(" ");
const PREFIX_SET = new Set(PREFIXES);

function oldSpelling(w) {
  const out = [];
  if (w.includes("ß")) out.push(w.replace(/ß/g, "ss"));
  if (/ss/.test(w)) out.push(w.replace(/ss/, "ß"));
  if (/th/i.test(w)) out.push(w.replace(/th/g, "t").replace(/^Th/, "T"));
  if (/ey/.test(w)) out.push(w.replace(/ey/g, "ei"));
  if (/ir(en|t|te|ten)$/.test(w)) out.push(w.replace(/ir(en|t|te|ten)$/, "ier$1"));
  if (/[^eaiou]et$/.test(w)) out.push(w.replace(/et$/, "t")); // "lieset", "gehet"
  if (/fodert|foder/.test(w)) out.push(w.replace("foder", "forder"));
  if (/ömmt$/.test(w)) out.push(w.replace(/ömmt$/, "ommt"));
  if (/['’]s$/.test(w)) out.push(w.slice(0, -2)); // "ist's"
  if (/[^e]$/.test(w) && w.length > 3) out.push(w + "e"); // "hätt", "möcht"
  if (/e[nrsm]?$/.test(w) && w.length > 6) out.push(w.replace(/e[nrsm]?$/, "")); // "geschehenen"
  if (/['’]$/.test(w)) out.push(w.slice(0, -1) + "e", w.slice(0, -1));
  return out;
}

/** The clause around the tapped word: tokens up to the next comma, dash, semicolon or full stop. */
function clauseAfter(sentence, end) {
  const rest = sentence.slice(end), stop = rest.search(/[,;:.!?…–—(]|\s-\s|\s(?:und|oder|aber|denn|sondern)\s/);
  return (stop < 0 ? rest : rest.slice(0, stop)).match(/[\p{L}\p{M}'’]+/gu) || [];
}
function clauseBefore(sentence, start) {
  const head = sentence.slice(0, start), cut = Math.max(...[",", ";", ":", ".", "!", "?", "…", "–", "—"].map((c) => head.lastIndexOf(c)));
  return [...head.slice(cut + 1).matchAll(/[\p{L}\p{M}'’]+/gu)].map((m) => m[0]);
}
async function verbLemmas(word, lang) {
  if (/^führ(e|t|en|st)$/i.test(word)) return ["führen"]; // hardly ever a form of "fahren"
  const x = await exact(word, lang);
  if (!x) return [];
  const out = new Set(x.entries.filter((e) => e.pos === "verb" && !upper(e.word)).map((e) => e.word));
  for (const l of x.of) if (!upper(l) && (await entriesOf(l, lang)).some((e) => e.pos === "verb")) out.add(l);
  return [...out];
}
const STAY = { stehen: ["durmak", "to stop, to stand still"], sitzen: ["oturup kalmak", "to stay seated"], liegen: ["yatıp kalmak", "to stay lying"], hängen: ["takılıp kalmak", "to get caught, to stick"], stecken: ["saplanıp kalmak", "to get stuck"] };
const STAYS = /^(ge)?bl(ei|ie)b(e|st|t|en)?$/i;
// They look like a form of "malen", "langen", "gleichen" … but in front of a prefix they never are: "Er ruft noch mal an", "Sie sieht ihn lange an".
const NOT_SPLIT = /^(mal|langer?|gleich|bitte|bleich|sein(e[nmrs]?)?|\p{L}+end)$/iu;
// "rufe ... an" -> anrufen. Works when the verb or its prefix is tapped.
async function separable(word, sentence, at) {
  const start = at ?? sentence.indexOf(word);
  if (start < 0 || NAMES.has(word)) return null; // "Nick steigt ein" is no "einnicken"
  const tail = clauseAfter(sentence, start + word.length), w = word.toLowerCase();
  // "Er bleibt vor dem Haus stehen", tapped on either word.
  const stay = Object.hasOwn(STAY, w) ? w : STAYS.test(w) ? tail.find((x) => Object.hasOwn(STAY, x)) : "";
  const other = stay === w ? (STAYS.test(tail[0] || "") ? tail[0] : !tail.length && clauseBefore(sentence, start).find((x) => STAYS.test(x))) : stay;
  if (stay && other) return { lemma: stay + " bleiben", entries: [{ word: stay + " bleiben", pos: "verb", gender: "", defs: [STAY[stay][1]] }], tr: [STAY[stay][0]], parts: stay === w && tail.length ? [word, other] : stay === w ? [other, word] : [word, other] };
  if (NOT_SPLIT.test(w)) return null;
  const join = async (verb, prefix) => {
    for (const v of await verbLemmas(verb, "de")) {
      const e = (await entriesOf(prefix + v, "de")).filter((x) => x.pos === "verb");
      if (e.length) return { lemma: prefix + v, entries: e, parts: [verb, prefix] };
    }
    return null;
  };
  if (!upper(word) || start === 0) {
    const last = tail.at(-1)?.toLowerCase();
    if (last && PREFIX_SET.has(last)) { const r = await join(w, last); if (r) return r; }
  }
  if (PREFIX_SET.has(w) && !tail.length) {
    // "Er steigt aus und ruft sie an": the part after "und" comes first, the rest only if there is no verb in it ("Er stand schnell und leise auf").
    const before = clauseBefore(sentence, start), cut = before.findLastIndex((x) => /^(und|oder|aber|denn|sondern)$/i.test(x)) + 1;
    for (const part of cut ? [before.slice(cut), before.slice(0, cut - 1)] : [before]) for (let i = 0; i < part.length; i++) {
      if ((upper(part[i]) && part[i] !== before[0]) || NAMES.has(part[i]) || NOT_SPLIT.test(part[i])) continue;
      const r = await join(part[i].toLowerCase(), w);
      if (r) return r;
    }
  }
  return null;
}

const LINK = ["", "s", "es", "n", "en", "er", "e", "ens"];
/** Some jobs are only listed for women. "Besitzer" is the man, not "Besitzerin" and not a form of "besitzen". */
const MEN = { Besitzer: "owner", Erzieher: "nursery teacher, educator", Hersteller: "manufacturer", Ausbilder: "instructor" };
async function man(word) {
  if (!upper(word) || !/er$/.test(word)) return null;
  const her = (await entriesOf(word + "in", "de")).filter((x) => x.pos === "noun").flatMap((x) => x.defs).filter((d) => !/ of \p{Lu}/u.test(d));
  const defs = MEN[word] ? [MEN[word]] : her.map((d) => d.replace(/\b(a )?(sexless or )?female /i, "").replace(/ \((female|woman)[^)]*\)/i, ""));
  return defs.length ? { lemma: word, entries: [{ word, pos: "noun", gender: "m", defs }] } : null;
}
async function nounHead(s) {
  const cap = s[0].toUpperCase() + s.slice(1), x = await exact(cap, "de");
  if (!x) return null;
  const own = x.entries.filter((e) => e.pos === "noun" && e.word === cap);
  if (own.length) return { lemma: cap, entries: own };
  const m = await man(cap);
  if (m) return m;
  const both = (await person(cap));
  if (both && x.of.every((l) => l.includes(":"))) return { lemma: both.lemma, entries: both.entries };
  for (const l of x.of) { const e = (await entriesOf(l, "de")).filter((y) => y.pos === "noun"); if (e.length) return { lemma: l, entries: e }; }
  return null;
}
async function compound(word) {
  if (!upper(word) || word.length < 7) return null;
  const w = word.toLowerCase();
  for (let i = 3; i <= w.length - 3; i++) { // longest second part first: its meaning carries the word
    const head = await nounHead(w.slice(i));
    if (!head) continue;
    const first = w.slice(0, i);
    for (const l of LINK) {
      if (!first.endsWith(l) || first.length - l.length < 3) continue;
      const stem = first.slice(0, first.length - l.length);
      const n = await nounHead(stem);
      if (n && n.entries.some((e) => e.word.toLowerCase() === stem)) return { head, whole: word.slice(0, i) + head.lemma.toLowerCase(), parts: [n, head] };
      const verb = l === "" ? (await entriesOf(stem + "en", "de")).filter((e) => e.pos === "verb") : [];
      if (verb.length) return { head, whole: word.slice(0, i) + head.lemma.toLowerCase(), parts: [{ lemma: stem + "en", entries: verb }, head] };
      const adj = l === "" ? (await entriesOf(stem, "de")).filter((e) => e.pos === "adjective") : [];
      if (adj.length) return { head, whole: word.slice(0, i) + head.lemma.toLowerCase(), parts: [{ lemma: stem, entries: adj }, head] };
    }
  }
  return null;
}

// ---- Turkish: peel suffixes from the end and check every remaining stem against the dictionary.
const A = "[ae]", I4 = "[ıiuü]";
const NOUN_SUFFIX = [
  `l${A}r`, `(?:[ns]?${I4}|y?${I4})`, `n?${I4}n`, `[yn]?${A}`, `n?[dt]${A}`, `n?[dt]${A}n`, `y?l${A}`, `${I4}?m`, `${I4}?n`, `${I4}?m${I4}z`, `${I4}?n${I4}z`,
  `l${A}r${I4}`, `[dt]${A}ki`, `n?${I4}nki`, `y?${I4}m`, `s${I4}n`, `y?${I4}z`, `[dt]${I4}r`, `y?[dt]${I4}`, `y?m${I4}ş`, `y?s${A}`, `[cç]${A}`, `l${I4}`, `s${I4}z`, `l${I4}[kğ]`, `y?ken`, `ki`,
].map((s) => new RegExp(`(?:${s})$`, "u"));
const VERB_SUFFIX = [
  `m`, `k`, `n`, `n${I4}z`, `l${A}r`, `[dt]${I4}`, `m${I4}ş`, `${I4}?yor`, `y?${A}c${A}[kğ]`, `${I4}r`, `${A}r`, `r`, `m${A}z`, `m${A}`, `m`, `s${A}`, `y?${A}`, `y?${I4}p`, `y?${A}r${A}k`, `y?${I4}nc${A}`, `y?${A}n`,
  `[dt]${I4}[kğ]`, `${I4}m`, `s${I4}n`, `s${I4}n${I4}z`, `y?${I4}z`, `${I4}n`, `y?[dt]${I4}`, `y?m${I4}ş`, `y?s${A}`, `m${A}l${I4}`, `y?${A}bil`, `${I4}l`, `[dt]${I4}r`, `m${A}[kğ]`, `ken`, `ki`,
].map((s) => new RegExp(`(?:${s})$`, "u"));
// Case endings follow a verb only when it has been turned into a noun ("okuduğum-u", "gelme-den").
const VERB_CASE = [`n?[dt]${A}n?`, `[yn]?${A}`, `[yn]?${I4}`, `n?${I4}n`].map((s) => new RegExp(`(?:${s})$`, "u"));
const VERBAL_NOUN = new RegExp(`(?:[dt]${I4}[kğ]|${A}c${A}[kğ]|m${A}[kğ]?|y${A}n)(?:l${A}r)?(?:${I4}(?:m|n|m${I4}z|n${I4}z)?)?$`, "u");
const SOFT = { b: "p", c: "ç", d: "t", ğ: "k", g: "k" };
function stems(s) {
  const out = [s], last = s.at(-1);
  if (SOFT[last]) out.push(s.slice(0, -1) + SOFT[last]);
  return out;
}
async function turkish(word) {
  const start = lower(word.replace(/['’].*$/u, ""), "tr"); // Ankara'da -> Ankara
  const best = [];
  const walk = async (kind, rules, max) => {
    let layer = new Set([start]); const seen = new Set(layer);
    for (let depth = 0; depth <= max && layer.size; depth++) {
      for (const s of layer) for (const st of stems(s)) {
        const tries = kind === "verb" ? ["mak", "mek"].map((x) => st + x) : [st];
        if (kind === "verb" && !depth) continue;
        for (const t of tries) {
          const list = await raw("tr", t);
          const hit = (list || []).filter(Array.isArray).map(toEntry).filter((e) => lower(e.word, "tr") === t && (kind === "verb" ? e.pos === "verb" : !["verb", "suffix"].includes(e.pos)) && !/possessive of|^(initialism|abbreviation|acronym) of|\bof \p{L}+$/u.test(e.defs[0]));
          if (kind === "noun") hit.sort((a, b) => (b.pos === "noun") - (a.pos === "noun"));
          if (hit.length) best.push({ lemma: hit[0].word, entries: hit, stem: st.length, depth, kind });
        }
      }
      const next = new Set();
      for (const s of layer) for (const re of kind === "verb" ? [...rules, ...VERB_CASE] : rules) {
        const m = s.match(re);
        if (!m || !m[0]) continue;
        const t = s.slice(0, m.index);
        if (kind === "verb" && VERB_CASE.includes(re) && !VERBAL_NOUN.test(t)) continue;
        if (t.length >= 2 && /[aeıioöuü]/.test(t) && !seen.has(t)) { seen.add(t); next.add(t); }
      }
      layer = next;
    }
  };
  await walk("noun", NOUN_SUFFIX, 5);
  await walk("verb", VERB_SUFFIX, 6);
  // The longest stem explains the word with the fewest guesses.
  best.sort((a, b) => b.stem - a.stem || a.depth - b.depth);
  // "gelmeden" is better explained by "gelmek" than by the verbal noun "gelme".
  for (const v of best.filter((x) => x.kind === "verb")) { const i = best.findIndex((x) => x.depth > 0 && x.lemma + "k" === v.lemma), j = best.indexOf(v); if (i >= 0 && i < j) { best.splice(j, 1); best.splice(i, 0, v); } }
  const seen = new Set();
  return best.filter((x) => !seen.has(x.lemma) && seen.add(x.lemma)).slice(0, 3);
}

export const EN_IRREGULAR = Object.fromEntries("was:be were:be been:be am:be is:be are:be had:have has:have did:do done:do does:do went:go gone:go said:say made:make took:take taken:take came:come saw:see seen:see knew:know known:know got:get gotten:get gave:give given:give found:find thought:think told:tell became:become left:leave felt:feel brought:bring began:begin begun:begin kept:keep held:hold wrote:write written:write stood:stand heard:hear let:let meant:mean met:meet ran:run paid:pay sat:sit spoke:speak spoken:speak lay:lie lain:lie led:lead grew:grow grown:grow lost:lose fell:fall fallen:fall sent:send built:build understood:understand drew:draw drawn:draw broke:break broken:break spent:spend cut:cut rose:rise risen:rise drove:drive driven:drive bought:buy wore:wear worn:wear chose:choose chosen:choose slept:sleep woke:wake woken:wake caught:catch taught:teach fought:fight sought:seek threw:throw thrown:throw flew:fly flown:fly shook:shake shaken:shake hid:hide hidden:hide struck:strike sang:sing sung:sing swam:swim swum:swim ate:eat eaten:eat drank:drink drunk:drink forgot:forget forgotten:forget froze:freeze frozen:freeze stole:steal stolen:steal swore:swear sworn:swear tore:tear torn:tear bit:bite bitten:bite bled:bleed fed:feed fled:flee hung:hang shot:shoot stuck:stick swept:sweep wept:weep crept:creep bent:bend lent:lend dealt:deal dug:dig won:win sold:sell slid:slide spun:spin children:child men:man women:woman feet:foot teeth:tooth mice:mouse geese:goose people:person lives:life wives:wife knives:knife leaves:leaf selves:self thieves:thief wolves:wolf better:good best:good worse:bad worst:bad".split(" ").map((x) => x.split(":")));
export function englishStems(word) {
  const w = word.toLowerCase().replace(/['’]s?$/, ""), out = [w];
  if (Object.hasOwn(EN_IRREGULAR, w)) out.unshift(EN_IRREGULAR[w]); // "found" is nearly always "find"
  const add = (re, ...subs) => { if (re.test(w)) for (const s of subs) out.push(w.replace(re, s)); };
  add(/ies$/, "y", "ie"); add(/(s|x|z|ch|sh|o)es$/, "$1", "$1e"); add(/s$/, "");
  add(/ied$/, "y", "ie"); add(/([b-df-hj-np-tv-z])\1(ed|ing|er|est)$/, "$1", "$1$1"); add(/ed$/, "", "e"); add(/ing$/, "", "e");
  add(/ier$/, "y"); add(/iest$/, "y"); add(/er$/, "", "e"); add(/est$/, "", "e"); add(/ily$/, "y"); add(/ly$/, "");
  // "hoped" is "hope": "hop" would double its last letter ("hopped").
  const short = w.match(/^(.*[^aeiou][aeiouy][^aeiouwxy])(ing|ed|er|est)$/)?.[1], cut = out.indexOf(short), long = out.indexOf(short + "e");
  if (short && cut > 0 && long > cut) { out.splice(long, 1); out.splice(cut, 0, short + "e"); }
  return [...new Set(out)].filter((x) => x === w || x.length > 2 || /^(go|do|be)$/.test(x)); // not "ths" to "th"
}

/** Turkish equivalents of a base form, from FreeDict. */
export async function toTurkish(word, lang) {
  if (/^\p{L}$/u.test(word) && !(lang === "en" && /^[aio]$/i.test(word))) return ["harf"]; // the old dictionary has "n" as "to practise"
  // "Als", "Wenn" and "ABER" are the little words, only at the start of a sentence or in a heading. For words in -n the capital counts: "das Essen".
  const small = lang === "de" && !DE_TR.has(word) && upper(word) && !/n$/.test(word) ? DE_TR.get(lower(word, "de")) : null;
  if (small) return small;
  if (lang === "de") {
    const own = DE_TR.get(word) || tidyGerman(word, await raw("de-tr", lower(word, "de")));
    if (own.length || word.length < 6) return own;
    // A word without an entry, with an ending: "des Kommissärs", "verschmierter".
    for (const bare of [word.replace(/s$/, ""), word.replace(/e[nmrs]?$/, ""), word.replace(/n$/, "")]) if (bare !== word && DE_TR.has(bare)) return DE_TR.get(bare);
    return own;
  }
  return lang === "en" ? (await englishTurkish(word)).list : [];
}
// FreeDict has scraps in the German list ("e deniz", "ve -so weiter vesaire") and keeps "der Regen" and "regen" in one entry.
const VERBAL = /(?<!^(?:ye|ek|çak|par|basa|ır|da|başpar|kay|il|ya|e|tok|merci|to|ka|ça|bas)|\s(?:ye|ek|par))m[ea]k$/;
function tidyGerman(word, list) {
  let out = [...new Set((list || []).map((x) => x.replace(/^(?:[aeis]|de|kd|sp|ma|fz\.?|[rs]:)\s+(?=\p{L}{2})/u, "").replace(/^['}\s]+(?!.*')/, "").trim()))].filter((x) => x && !/[{}£$§�]|zum vorschein/.test(x));
  const whole = out.filter((x) => x[0] === "-" || !/\S\s-\p{L}/u.test(x));
  out = whole.length ? whole : out.map((x) => x.replace(/ -(?=\p{L})/gu, " "));
  if (!/n$/.test(word)) return out;
  const verbs = out.filter((x) => VERBAL.test(x)), rest = out.filter((x) => !VERBAL.test(x));
  if (!upper(word)) return verbs.length && /(e|er|el)n$/.test(word) ? out.filter((x) => VERBAL.test(x) || x[0] === "-") : out;
  return rest.length ? rest : verbs.map((x) => x.replace(/k$/, "")); // "das Lachen" = gülme
}
// FreeDict mixes labels such as "(k.dili)" and run-on entries into the meanings.
const tidy = (list) => [...new Set((list || []).map((x) => x.split(/\.\s+(?=\p{L})/u)[0].replace(/\([^()]*\)/g, " ").replace(/\s+/g, " ").replace(/[\s.;:]+$/, "").trim()).filter((x) => x && !/[()]|-led\b|^(can|ride|will|shall|who|show|grind|his|their|theirs|foreign|forestry|Oregon|staffs)$|\b(the|of|His|Her|United States|World|and)\b/.test(x)))];
// The base form that is in the dictionary, with its Turkish meanings ("carried" gives "carry").
export async function englishTurkish(word) {
  const w = word.toLowerCase().replace(/[’‘]/g, "'"), stems = englishStems(word); // books print "don’t" with a curly mark
  if (EN_TR.has(w)) return { base: w, list: EN_TR.get(w) };
  // "finger" and "family" are words of their own, not forms of "fing" and "fami"; "bigger" has no entry and goes on to "big".
  if (/(er|est|ly)$/.test(w) && !Object.hasOwn(EN_IRREGULAR, w)) { const own = tidy(await raw("en-tr", w)); if (own.length) return { base: w, list: own }; }
  for (const s of stems) if (EN_TR.has(s)) return { base: s, list: EN_TR.get(s) };
  for (const s of stems) { const list = tidy(await raw("en-tr", s)); if (list.length) return { base: s, list }; }
  return { base: word, list: [] };
}
// People and places in the school's books. Without this list "Bärlachs" would be "bear" and "salmon".
function bookName(word) {
  if (!upper(word)) return null;
  const plain = word.length > 2 && word === word.toUpperCase() ? word[0] + word.slice(1).toLowerCase() : word;
  for (const w of [plain, plain.replace(/['’]?s$/, "")]) if (NAMES.has(w)) return { lemma: w, entries: [{ word: w, pos: "name", gender: "", defs: [NAMES.get(w) === "yer adı" ? "name of a place" : "name of a person"] }], tr: [NAMES.get(w)], kind: w === word ? "exact" : "form", uncertain: false, others: [] };
  return null;
}
// Some people are listed only as "Lehrer:in". Give the ordinary words, "der Lehrer" and "die Lehrerin", instead.
async function person(word) {
  const m = word.match(/^(\p{Lu}\p{L}{2,}?)(in|innen)?$/u);
  if (!m) return null;
  for (const base of m[2] ? [m[1]] : [word, word.replace(/(?:en|es|n|s|e)$/, "")]) {
    const neutral = (await entriesOf(base + ":in", "de"))[0]?.defs[0].match(/equivalent of [^“]*“([^”]+)”/)?.[1];
    const plain = (await entriesOf(base, "de")).find((e) => e.pos === "noun" && e.gender === "m")?.defs[0];
    const def = plain || neutral;
    if (!def || (!m[2] && !neutral)) continue;
    const lemma = m[2] ? base + "in" : base;
    return { lemma, entries: [{ word: lemma, pos: "noun", gender: m[2] ? "f" : "m", defs: [m[2] ? "female " + def : def] }], kind: lemma === word ? "exact" : "form", uncertain: false, others: [] };
  }
  return null;
}

// At the start of a sentence the capital letter says nothing: "Himmel!" is the noun and no form of "himmeln", but "Macht auf!" is a verb.
const VERB_FIRST = new Set("rede tritt macht soll tu tue pack fass fasse halt denke stand sage frage bitte danke glaube hoffe liebe suche lache wache ruf".split(" "));
const VERB_NEXT = new Set("ich du er sie es wir ihr man mich dich sich uns euch mir dir ihm ihn ihnen ihrs ihr's er's sie's das den dem die einen ein eine mein meine meinen dein deine deinen sein seine seinen nicht nun nur doch mal jetzt wieder schnell sofort bitte".split(" "));
const NOUN_NEXT = new Set("und oder ist war sind des der eines einer".split(" "));
const NOUN_WINS = new Set("frau licht zeit angst schuld feind freund schmuck kraft pest rat ruhe sturm raum verbrechen".split(" ")); // the lower-case word is rare
const NOUN_IF_NEXT = new Set("leben recht weg regen dank not wissen essen vertrauen schweigen".split(" ")); // "Leben ist …", but "Leben Sie wohl"
const PLURAL_WINS = new Set("daten orte stoffe türme schritte schlangen trolle gestalten bände russen boten".split(" ")); // "Schritte kommen näher"
// Rare adjectives that look like the past of a common verb: "brach" (fallow), "galt" (giving no milk).
const OLD_PAST = new Set(["brach", "galt", "wusch", "gestanden"]);
const HAVE = /^(habe?|hast|hat|habt|haben|hatte|hattest|hatten|hattet|hätte|hättest|hätten|hättet)$/i;
/** A participle at the end of its clause with "haben" in the same clause: "weil er sie verletzt hat". */
function withHave(sentence, start, word) {
  if (!sentence || start < 0) return false;
  const words = (s) => s.match(/[\p{L}\p{M}]+/gu) || [], before = words(sentence.slice(0, start).split(/[,;:.!?…–—»«“”"()]/).at(-1)), after = words(sentence.slice(start + word.length).split(/[,;:.!?…–—»«“”"()]/)[0]);
  return after.length ? HAVE.test(after[0]) : before.some((w) => HAVE.test(w));
}
/** `low` is the lower-case reading that would win otherwise. */
function nounFirst(word, sentence, start, low) {
  if (!sentence) return true; // a saved word: here the capital letter does count
  const w = word.toLowerCase(), after = start < 0 ? undefined : sentence.slice(start + word.length).match(/^\s+([\p{L}\p{M}'’]+)/u)?.[1];
  const next = after?.toLowerCase().replace("’", "'");
  if (NOUN_WINS.has(w) || (w === "schweigen" && !after)) return true; // the stage direction "Schweigen."
  if (low.own) return NOUN_IF_NEXT.has(w) && NOUN_NEXT.has(next);
  if (/^(gut|best|lieb|arm)e?[rsn]?$/.test(w)) return false;
  if (!low.entries.some((e) => e.pos === "verb")) return !after || !upper(after); // "Stille Nacht"
  return VERB_FIRST.has(w) ? NOUN_NEXT.has(next) : !VERB_NEXT.has(next);
}

/**
 * Look up a word. Returns null or { lemma, entries, kind, uncertain, others, parts }.
 * German little words also bring `tr`, their Turkish meanings.
 * kind: exact | form | separable | old | compound | suffix
 */
export async function lookup(word, lang, sentence = "", at = null) {
  if (lang === "tr") {
    const x = await exact(word, "tr"), low = lower(word, "tr");
    const own = (x?.entries || []).filter((e) => lower(e.word, "tr") === low);
    const common = own.filter((e) => e.pos !== "name");
    if (common.length || (own.length && upper(word))) return { lemma: (common[0] || own[0]).word, entries: common.length ? common : own, kind: "exact", uncertain: false, others: [] };
    const direct = [];
    for (const l of x?.of || []) { const e = await entriesOf(l, "tr"); if (e.length) direct.push({ lemma: l, entries: e }); }
    if (direct.length) return { ...direct[0], kind: "form", uncertain: direct.length > 1, others: direct.slice(1, 3) };
    const guess = await turkish(word);
    return guess.length ? { lemma: guess[0].lemma, entries: guess[0].entries, kind: "suffix", uncertain: true, others: guess.slice(1) } : null;
  }
  if (lang !== "de") return null;

  // Plays print their speakers in capitals: "BAHNHOFSVORSTAND" is "Bahnhofsvorstand", but "NATO" is a word of its own.
  if (/^\p{Lu}{4,}$/u.test(word) && !(await exact(word, "de"))?.entries.some((e) => e.word === word)) {
    const plain = await lookup(word[0] + word.slice(1).toLowerCase(), lang, sentence, at ?? Math.max(0, sentence.indexOf(word)));
    if (plain) return { ...plain, kind: plain.kind === "exact" ? "form" : plain.kind };
  }
  const sep = sentence ? await separable(word, sentence, at) : null;
  if (sep) return { ...sep, kind: "separable", uncertain: !sep.tr, others: [] };

  const start = at ?? sentence.indexOf(word), first = !sentence || start <= 0 || /[.!?…:„“"»«()–—]\s*$/.test(sentence.slice(0, start));
  const little = small(word, sentence, start, first || /\n\s*$/.test(sentence.slice(0, start)));
  if (little) return little;
  const name = bookName(word);
  if (name) return name;
  // "Friedrich Dürrenmatt, Der Richter …": a title in the middle of a sentence. "das Sein" is a noun of its own.
  if (upper(word) && !first) {
    const title = small(word, sentence, start, true);
    if (title && /^(article|determiner|pronoun|preposition|conjunction)$/.test(title.entries[0].pos) && !(await exact(word, "de"))?.entries.some((e) => e.word === word && e.pos !== "name")) return title;
  }
  const direct = async (w) => {
    const x = await exact(w, "de");
    if (!x) return null;
    const found = [];
    // German capitalises nouns, so case tells "Arm" from "arm", except at the start of a sentence.
    const fits = (l) => first || upper(l) === upper(w);
    const own = x.entries.filter((e) => fits(e.word) && e.word.toLowerCase() === w.toLowerCase());
    for (const name of [...new Set(own.map((e) => e.word))]) found.push({ lemma: name, entries: own.filter((e) => e.word === name), own: true });
    const he = own.some((e) => e.pos === "noun") ? null : await man(w);
    if (he) return [{ ...he, own: true }];
    for (const l of x.of) if (fits(l) && !found.some((f) => f.lemma === l)) { const e = await entriesOf(l, "de"); if (e.length) found.push({ lemma: l, entries: e }); }
    if (!found.length) for (const l of [...new Set([...x.entries.map((e) => e.word), ...x.of])]) { const e = await entriesOf(l, "de"); if (e.length) found.push({ lemma: l, entries: e }); }
    if (!found.length) return null;
    // Prefer everyday readings over names; at a sentence start prefer the lower-case word.
    // Between two verbs the everyday one: "getroffen" is "treffen", not "triefen".
    const isVerb = (f) => f.entries.some((e) => e.pos === "verb"), usual = found.some((f) => isVerb(f) && DE_TR.has(f.lemma));
    const rank = (f) => (f.entries.every((e) => e.pos === "name") ? 4 : 0) + (first && upper(f.lemma) ? 1 : 0) + (f.own ? 0 : .5) + (isVerb(f) && !DE_TR.has(f.lemma) && usual ? .1 : 0);
    found.sort((a, b) => rank(a) - rank(b));
    const front = (f) => { if (f) found.unshift(...found.splice(found.indexOf(f), 1)); };
    if (/^Tagen?$/.test(w)) found.unshift({ lemma: "Tag", entries: await entriesOf("Tag", "de") });
    else if (found[0].own) {
      const pos = new Set(found[0].entries.map((e) => e.pos)), next = start < 0 ? "" : sentence.slice(start + word.length).match(/^\s+(\p{L}+)/u)?.[1] || "";
      if (pos.size === 1 && pos.has("interjection") && /^ge/.test(w)) front(found.find((f) => !f.own && f.entries.some((e) => e.pos === "verb"))); // "geschenkt" is "schenken"
      else if (pos.size === 1 && pos.has("verb") && !upper(w) && upper(next) && !/^(Sie|Ihr|Ihnen|Ihre[nmrs]?)$/.test(next)) front(found.find((f) => !f.own && f.entries.some((e) => e.pos === "adjective"))); // "die grünen Läden"
    } else if (upper(w) && /[^aeiou]n$|en$/.test(w) && start > 0 && /(^|\P{L})(das|dieses|jedes|ein|kein|mein|dein|sein)\s+$/iu.test(sentence.slice(0, start))) {
      const verb = (await entriesOf(w.toLowerCase(), "de")).filter((e) => e.pos === "verb"); // "das Lachen" is "lachen", not "die Lache"
      if (verb.length) found.unshift({ lemma: w.toLowerCase(), entries: verb });
    } else if (upper(w) && /en$/.test(w)) front(found.find((f) => f.lemma === w.slice(0, -1) && /^[mf]/.test(f.entries[0].gender || "") && found[0].lemma === w.slice(0, -2))); // "Reisen" is "Reise", not "Reis"
    // "meine liebe Mutter", but "ich liebe Musik"
    if (!upper(w) && !found[0].own && isVerb(found[0]) && /(^|\P{L})(der|die|das|de[nmrs]|ein|eine[nmrs]?|(mein|dein|sein|ihr|unser|eur)e?[nmrs]?|liebe)\s+$/iu.test(sentence.slice(0, Math.max(0, start))) && /^\s+\p{Lu}/u.test(sentence.slice(start + word.length))) front(found.find((f) => f.entries.some((e) => e.pos === "adjective")));
    // "geöffnet" and "passiert" have an entry of their own, but no Turkish one: the verb explains them better.
    // "Er hat sie verletzt" is the verb, "Er ist verletzt" the adjective.
    if (!upper(w) && found[0].own && found[0].lemma === w && found[0].entries.every((e) => e.pos !== "verb") && (OLD_PAST.has(w) || (/^(ge|ver|be|er|ent|zer|über|unter)\p{L}+(t|en)$/u.test(w) && w !== "bereit" && withHave(sentence, start, word)))) front(found.find((f) => f !== found[0] && f.entries.some((e) => e.pos === "verb")));
    if (!upper(w) && /t$|en$/.test(found[0].lemma) && found[0].entries.some((e) => e.pos === "adjective") && !(await toTurkish(found[0].lemma, "de")).length) {
      let verb = found.find((f) => f !== found[0] && f.entries.some((e) => e.pos === "verb"));
      if (!verb && found[0].lemma !== w) for (const l of (await exact(found[0].lemma, "de"))?.of || []) { const e = (await entriesOf(l, "de")).filter((x) => x.pos === "verb"); if (e.length) { verb = { lemma: l, entries: e }; found.push(verb); break; } }
      front(verb);
    }
    if (first && upper(w) && !upper(found[0].lemma)) {
      const noun = found.find((f) => f.own && f.lemma === w && f.entries.some((e) => e.pos === "noun"));
      if (noun && nounFirst(word, sentence, start, found[0])) found.unshift(...found.splice(found.indexOf(noun), 1));
      else if (PLURAL_WINS.has(w.toLowerCase()) && !VERB_NEXT.has((sentence.slice(Math.max(0, start) + word.length).match(/^\s+(\p{L}+)/u)?.[1] || "").toLowerCase())) front(found.find((f) => upper(f.lemma) && f.entries.some((e) => e.pos === "noun")));
    }
    return found;
  };
  let found = await direct(word), kind = "";
  if (!found) for (const v of oldSpelling(word)) { found = await direct(v); if (found) { kind = "old"; break; } }
  if (found?.some((f) => !f.lemma.includes(":"))) found = found.filter((f) => !f.lemma.includes(":"));
  if (!found?.some((f) => f.own)) { const p = await person(word); if (p) return p; }
  if (found) {
    const seen = new Set(), list = [];
    for (const f of found.slice(0, 5)) {
      const g = await follow(f, "de");
      if (!seen.has(g.lemma)) { seen.add(g.lemma); list.push({ ...g, own: f.own }); }
    }
    const f = list[0], others = list.slice(1, 3).map(({ lemma, entries }) => ({ lemma, entries }));
    return { lemma: f.lemma, entries: f.entries, kind: kind || (f.old ? "old" : f.own ? "exact" : "form"), uncertain: !f.own && others.length > 0, others };
  }
  const men = /er[ns]$/.test(word) ? await man(word.slice(0, -1)) : null; // "den Spielern"
  if (men) return { ...men, kind: "form", uncertain: false, others: [] };
  for (const p of PREFIXES) if (word.toLowerCase().startsWith(p) && word.length > p.length + 3) { // "hereintritt"
    for (const v of await verbLemmas(word.toLowerCase().slice(p.length), "de")) {
      const e = (await entriesOf(p + v, "de")).filter((x) => x.pos === "verb");
      if (e.length) return { lemma: p + v, entries: e, kind: "form", uncertain: true, others: [] };
    }
  }
  const way = await directed(word, first);
  if (way) return way;
  if (/^\p{Lu}\p{Ll}{4,}[^s\W]s$/u.test(word)) { // "des Kommissärs"
    const bare = await exact(word.replace(/e?s$/, ""), "de") || await exact(word.slice(0, -1), "de"), nouns = bare?.entries.filter((e) => e.pos === "noun" && upper(e.word)) || [];
    if (nouns.length) return { lemma: nouns[0].word, entries: nouns, kind: "form", uncertain: true, others: [] };
  }
  const c = await compound(word);
  if (c) {
    const tr = []; // "istasyon + şef" helps when nothing better is known
    for (const p of c.parts) tr.push((await toTurkish(p.lemma, "de"))[0]);
    return { lemma: c.whole, entries: c.head.entries, kind: "compound", uncertain: !DE_TR.has(c.whole), others: [], parts: c.parts, partsTr: tr.every(Boolean) ? tr.join(" + ") : "" };
  }
  return null;
}

// Verbs with a direction in front are made up freely and rarely in a dictionary: "hinunterrollen", "herabgefallene", "zurückzufliegen".
const WAYS = Object.entries({ hinunter: ["aşağı", "down"], herunter: ["aşağı", "down"], runter: ["aşağı", "down"], hinab: ["aşağı", "down"], herab: ["aşağı", "down"], hinauf: ["yukarı", "up"], herauf: ["yukarı", "up"], rauf: ["yukarı", "up"],
  hinaus: ["dışarı", "out"], heraus: ["dışarı", "out"], raus: ["dışarı", "out"], hinein: ["içeri", "in"], herein: ["içeri", "in"], rein: ["içeri", "in"], hinüber: ["karşıya", "across"], herüber: ["bu tarafa", "over here"], rüber: ["karşıya", "across"],
  zurück: ["geri", "back"], herum: ["etrafta", "around"], umher: ["etrafta", "around"], rum: ["etrafta", "around"], hinterher: ["arkasından", "after"], vorbei: ["yanından", "past"], vorüber: ["yanından", "past"], davon: ["uzağa", "away"], entgegen: ["karşısına", "towards"], zusammen: ["birlikte", "together"], weiter: ["", "to continue"] });
async function directed(word, first) {
  if (upper(word) && !first) return null;
  const w = word.toLowerCase();
  for (const [p, [tr, en]] of WAYS) {
    if (!w.startsWith(p) || w.length < p.length + 4) continue;
    const rest = w.slice(p.length), forms = [rest, rest.replace(/^zu(?=\p{L}{4,}n$)/u, ""), rest.replace(/e[nmrs]?$/, ""), rest.replace(/(?<=nd)e[nmrs]?$|d(e[nmrs]?)?$/, "")];
    const verbs = new Set();
    for (const f of new Set(forms)) for (const v of await verbLemmas(f, "de")) verbs.add(v);
    const late = (v) => rest.startsWith("ge") && v.startsWith("ge"); // "herabgefallen" comes from "fallen", not from "gefallen"
    for (const v of [...verbs].sort((x, y) => late(x) - late(y))) {
      const e = (await entriesOf(v, "de")).filter((x) => x.pos === "verb"), base = v === "fahren" ? "gitmek" : (await toTurkish(v, "de")).find((x) => /m[ae]k$/.test(x));
      const own = DE_TR.get(p + v);
      if (!e.length || !(own || base)) continue;
      return { lemma: p + v, entries: [{ word: p + v, pos: "verb", gender: "", defs: [en + ": " + e[0].defs[0]] }], kind: "form", uncertain: !own, others: [], tr: own || [tr ? tr + " " + base : base.replace(/ek$/, "eye").replace(/ak$/, "aya") + " devam etmek"] };
    }
  }
  return null;
}

/** English writes only names with a capital in the middle of a sentence. For words that have no meaning anywhere. */
export const looksLikeName = (word, sentence = "", at = -1) => /^\p{Lu}\p{Ll}/u.test(word) && at > 0 && !/(^|[.!?…:“”"‘«»–—\n]\s*)$/.test(sentence.slice(0, at));
/** True when the dictionary only knows the word as a name, so the AI needn't be asked. */
export const isName = (found) => !!found?.entries.length && found.entries.every((e) => e.pos === "name");
