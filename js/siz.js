// "you" is one word in English, so the way German -> English -> Turkish loses whether it was "du" (sen) or "Sie"/"ihr" (siz).
// This puts it back: it reads the German sentence and changes the Turkish endings. Turkish endings are regular, so few words need a list.

const W = "(?<!\\p{L})", E = "(?!\\p{L})"; // word start and end that also work next to ı, ş, ğ
const low = (s) => s.toLocaleLowerCase("tr");
/** The vowel that follows `s` in an ending: ı, i, u or ü. */
const harmony = (s) => { const v = low(s).match(/[aeıioöuü](?=[^aeıioöuü]*$)/)?.[0] || "i"; return { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[v]; };

// Commands to one person. The form for "siz" is made from it: gel -> gelin, bekle -> bekleyin.
const IRREGULAR = { git: "gidin", et: "edin", affet: "affedin", hisset: "hissedin", kaybet: "kaybedin", reddet: "reddedin", ye: "yiyin", de: "deyin", ilet: "iletin" };
const VERBS = `gel git bekle otur kal bak dinle söyle ver al aç kapat kapa dur sus ol et yap yaz oku sor cevapla yardımla affet hisset kaybet reddet ye iç de gör göster getir götür bırak at tut koş yürü
 kaç saklan uyu uyan kalk yat gir çık in bin düşün unut hatırla inan güven başla bitir çalış dene öğren anla anlat açıkla konuş fısılda bağır seslen çağır ara bul seç kes kır yık temizle yıka giy çıkar
 tak koy yerleştir taşı it çek bas vur öldür kurtar koru sakla izle seyret dikkatle kullan çal oyna gül ağla sev öp sarıl teşekkürle hazırla pişir ilet gönder yolla imzala öde say ölç çiz boya dön çevir
 dokun sıkıl rahatla sakinleş eğlen katıl karış ayrıl terket geç kontrolle doldur boşalt ekle karıştır uzan uzat kaldır indir ateşle ısır tüket savaş dövüş saldır yaklaş uzaklaş defol devril davran`.split(/\s+/);
const plural = new Map(VERBS.map((v) => [v, IRREGULAR[v] || v + (/[aeıioöuü]$/.test(v) ? "y" : "") + harmony(v) + "n"])), single = new Map([...plural].filter(([a]) => a !== "iç").map(([a, b]) => [b, a])); // "için" is nearly always "for"
const CLAUSE_END = "(?=\\s*(?:[.!?,;:…\"”“’)]|$)|\\s+(?:ve|ama|yoksa|artık|lütfen|hemen|şimdi|orada|burada|çocuklar|beyler|bayanlar|arkadaşlar|\\p{L}{2,}s[ıiuü]n)(?!\\p{L}))";
const swapVerb = (t, table) => t.replace(new RegExp(`${W}(\\p{L}+)${CLAUSE_END}`, "gu"), (w) => { const to = table.get(low(w)); return !to ? w : w[0] === low(w[0]) ? to : to[0].toLocaleUpperCase("tr") + to.slice(1); });

const PRONOUNS = { sen: "siz", seni: "sizi", sana: "size", sende: "sizde", senden: "sizden", senin: "sizin", seninle: "sizinle", seninki: "sizinki", sensiz: "sizsiz", sence: "sizce" };
const BACK = Object.fromEntries(Object.entries(PRONOUNS).map(([a, b]) => [b, a]));
const swapPronoun = (t, table) => t.replace(/(?<!\p{L})\p{L}{3,8}(?!\p{L})/gu, (w) => { const to = Object.hasOwn(table, low(w)) && table[low(w)]; return !to ? w : w[0] === low(w[0]) ? to : to[0].toLocaleUpperCase("tr") + to.slice(1); });

// Things people have: English word -> start of the Turkish word. "your name" + "Adın" -> "Adınız".
const OWN = { name: "ad|isim|ism", mother: "anne", mom: "anne", father: "baba", dad: "baba", brother: "kardeş|ağabey|abi", sister: "kardeş|abla", son: "oğl", daughter: "kız", child: "çocuk|çocuğ", children: "çocuklar", kids: "çocuklar",
  wife: "karı|eş", husband: "koca|eş", friend: "arkadaş|dost", friends: "arkadaşlar|dostlar", parents: "ebeveyn|aile", family: "aile", house: "ev", home: "ev", room: "oda", car: "araba", door: "kapı", hand: "el", hands: "eller", eyes: "gözler", face: "yüz",
  head: "baş|kafa", heart: "kalb|yüreğ", life: "hayat|yaşam", money: "para", work: "iş|çalışma", job: "iş", teacher: "öğretmen", help: "yardım", opinion: "fikr|görüş", question: "soru", answer: "cevab", letter: "mektub", book: "kitab", books: "kitaplar", homework: "ödev",
  phone: "telefon", bag: "çanta", coat: "palto|ceket", hat: "şapka", dog: "köpeğ", cat: "kedi", age: "yaş", health: "sağlık|sağlığ", fault: "hata|suç", place: "yer", turn: "sıra", business: "iş", problem: "sorun", plan: "plan", story: "hikaye|hikâye", attention: "dikkat", trust: "güven" };
const CASE = "(|[ıiuü]|[ae]|[dt][ae]|[dt][ae]n|[ıiuü]n|l[ae])";

// Words that end in n themselves: "trenin" is "your train", but "annenin" is "of your mother".
const IN_N = /^(tren|öğretmen|kadın|insan|gün|zaman|neden|düşman|son|yön|orman|telefon|plan|roman|din|can|kan|ün|hayvan|patron|vatan|yalan|alan|liman|altın|burun|beden|sorun|güven|kitab|saat)[ıiuü]n$/;
/** "evin" -> "eviniz", "evinde" -> "evinizde" */
const yours = (w) => {
  const own = IN_N.test(low(w)) ? [w, w.slice(0, -1), ""] : new RegExp(`^(\\p{L}+?[aeıioöuü])n${CASE}$`, "u").exec(w);
  return own ? `${own[1]}n${harmony(own[1])}z${own[2]}` : w;
};
/** Turkish for one person -> Turkish for "Sie" and "ihr". `english` is the sentence the Turkish was made from. */
export function toSiz(text, english = "") {
  let t = text;
  // "senin evin" -> "sizin eviniz", but not "senin için", "senin gibi"
  t = t.replace(new RegExp(`${W}([Ss])enin (?!(?:için|ile|gibi|kadar|yüzünden|hakkında|yanında|adına|kim|ne)${E})((?:\\p{L}*[^n\\s] )?)(\\p{L}+)`, "gu"), (m, s, mid, w) => `${s}izin ${mid}${yours(w)}`);
  for (const [, word] of english.matchAll(/\byour (?:own |dear |little |old )?([a-z]+)/gi)) if (Object.hasOwn(OWN, word.toLowerCase()) && !/\b(his|her|its|their)\b/i.test(english))
    t = t.replace(new RegExp(`${W}((?:${OWN[word.toLowerCase()]})[ıiuü]?)n${CASE}${E}`, "iu"), (m, stem, end) => `${stem}n${harmony(stem)}z${end}`);
  if (/\byourself\b/i.test(english)) t = t.replace(new RegExp(`${W}([Kk])endin(|[ie]|den|de)${E}`, "gu"), "$1endiniz$2");
  t = swapPronoun(t, PRONOUNS);
  // yapıyorsun, gelecek misin, bilirsin, hazırsın ... but not "gelsin" (let him come)
  const LET = /\b(let|may|have) (him|her|it|them|the|every)/i.test(english);
  t = t.replace(new RegExp(`${W}(\\p{L}*(?:yor|[ae]c[ae]k|m[ae]l[ıi]|[ae]bilir|m[ıiuü]ş|değil|zorunda|m[ae]z|(?<!\\p{L})m[ıiuü]|l[ıiuü])s[ıiuü]n)${E}`, "gu"), (w) => w + harmony(w) + "z");
  if (!LET) t = t.replace(new RegExp(`${W}(\\p{L}{2,}[aeıiuü]rs[ıiuü]n)${E}`, "gu"), (w) => (/^(ver|dur|otur|vur|kur|gir|var|getir|bitir|götür|öldür|sür|durdur|çevir|kaldır|indir|ver|çağır|bağır|ısır)s/.test(low(w)) ? w : w + harmony(w) + "z"));
  if (/\byou['’]?(?:re| are)\b|\bare you\b/i.test(english) && !LET) t = t.replace(new RegExp(`${W}(\\p{L}{2,}s[ıiuü]n)(?=\\s*[.!?,;:…"”“’]|$| m[ıiuü]${E})`, "gu"), (w) => w + harmony(w) + "z"); // insansın, kimsin
  t = t.replace(new RegExp(`${W}(\\p{L}+(?:r|z|yor|[ae]c[ae]k|[dt][ıiuü]y|m[ıiuü]ş|v[ae]r|yok)s[ae]n)${E}`, "gu"), (w) => w + harmony(w) + "z");
  // yaptın, geldin, neredeydin: only where a sentence or question can end, because "kadın" and "hayatın" end the same way
  t = t.replace(new RegExp(`${W}(\\p{L}+[dt][ıiuü]n)(?=\\s*[.!?,;:…"”“’]|$| m[ıiuü]${E}| (?:ve|ama|çünkü|ki|siz|sen)${E})`, "gu"), (w) => (single.has(low(w)) || /^(ad|kad|alt|büt|üst|od|ayd|sat|hayat|kat|devlet|kağıd|saat)[ıiuü]n$/.test(low(w)) ? w : w + harmony(w) + "z"));
  // gelmeni istiyorum, beklemen gerek
  t = t.replace(new RegExp(`${W}(?!öğretm|erkekm)(\\p{L}{2,}m[ae]n)([ıi]) (?=ist|söyle|bekl|tercih|rica|iste)`, "gu"), (m, a, b) => `${a}${b}z${b} `);
  t = t.replace(new RegExp(`${W}(?!öğretmen)(\\p{L}{2,}m([ae])n) (?=gerek|lazım|iyi|mümkün|yasak)`, "gu"), (m, a, v) => `${a}${v === "a" ? "ız" : "iz"} `);
  return t;
}
/** Commands for "Sie" and "ihr": "İçeri gel!" -> "İçeri gelin!" */
export function commandSiz(t, english = "") {
  t = swapVerb(t, plural);
  return /\b(don['’]t|do not|never)\b/i.test(english) ? t.replace(new RegExp(`${W}(\\p{L}{2,}(?:ma|me))${CLAUSE_END}`, "gu"), (w) => (/^(ama|yeme|elma|deme|tırma|arama|sinema)$/.test(low(w)) && !/^(yeme|deme|arama)$/.test(low(w)) ? w : `${w}y${/a$/.test(w) ? "ı" : "i"}n`)) : t;
}
/** Turkish for "siz" -> for one friend: "Pencereyi açın!" -> "Pencereyi aç!" */
export function toSen(t, command) {
  if (command) t = swapVerb(t, single).replace(new RegExp(`${W}(\\p{L}{2,}(?:may[ıi]n|mey[ıi]n))${CLAUSE_END}`, "gu"), (w) => w.slice(0, -3));
  // "Cüzdanınıza" -> "Cüzdanına", "gördünüz" -> "gördün", but "deniz" and "henüz" are whole words
  return swapPronoun(t, BACK).replace(/(?<!\p{L})((?:deniz|geniz|beniz|henüz|yalnız)?)(\p{L}*)/giu, (m, word, rest) => word + rest.replace(/([aeıioöuü]n|^n)[ıiuü]z(?=\p{L}{0,4}$)/iu, "$1"));
}

const DU = /(?<!\p{L})(du|dich|dir|dein\p{Ll}{0,2}|dir['’]s|du['’]s)(?!\p{L})/iu;
const SIE = /(?<!\p{L})(Sie|Ihnen|Ihr\p{Ll}{0,2}|[Ee]uch|[Ee]uer|[Ee]ure\p{Ll}?|ihr)(?!\p{L})/u;
const QUOTE = "[»«„“”\"‚‘›‹'(–—-]*\\s*";
// German commands. To several people: always (lest, nehmt) or only with "!" (kommt can also be "he comes").
const ALL = /^(lest|nehmt|seht|sprecht|verge(?:ss|ß)t|gebt|e(?:ss|ß)t|helft|la(?:ss|ß)t|haltet|lauft|schlagt|beantwortet|ergänzt|markiert|unterstreicht|vergleicht)$/i;
const ALL_LOUD = /^(kommt|geht|schaut|hört|schreibt|macht|sagt|trinkt|wartet|passt|paßt|holt|bringt|stellt|setzt|legt|denkt|bleibt|rennt|räumt|öffnet|schließt|erklärt|beschreibt|bildet|ordnet|findet|sucht|fragt|antwortet|redet|ruft|zeigt|tut|steht|sitzt|fangt|lernt|übt|spielt|beeilt|verschwindet|haut|rettet|tötet|schweigt|singt|tanzt|feiert|erzählt|glaubt|verzeiht)$/i;
// To one friend.
const ONE = new RegExp("^(" + `sei iss iß lies gib nimm sieh hilf sprich vergiss vergiß triff wirf stirb miss versprich tritt halt lass laß benimm komm geh sag mach schreib schau guck hör wart bleib lauf fahr trink zeig hol bring stell setz leg öffne schließ denk ruf frag antwort red erzähl erklär
 spiel kämpf such find wähl klick drück zieh steh sitz schlaf wach pass paß fang hau verschwind hab tu glaub versuch probier nenn beschreib ergänz bild ordne unterstreich streich markier lern üb kauf koch wasch putz räum pack trag heb spring renn tanz sing lach wein schrei flüster küss umarm heirat rett töt
 schieß schlag beiß grab bau mal zeichn rechn zähl teil beweg dreh kehr folg führ fühl riech acht beeil besuch begleit bitt dank entschuldig erinner freu kümmer merk nutz ruh schäm schick schnapp trau verlass verlaß verrat vertrau verzeih wünsch verhaft reich bereit ergreif greif flieh`.split(/\s+/).join("|") + ")e?$", "i");
const START = new RegExp(`^${QUOTE}(?:(?:please|now|and|then|so|well|just|oh|hey|no|yes|but|ok|okay|come on)[,!.]? )*(?:do not|don['’]t|never|always|let me|(?!\\w*[^s\\W]s\\b)(?!(?:i|you|he|she|it|we|they|there|this|that|the|a|an|my|your|his|her|our|their|what|who|where|when|why|how|which|is|are|was|were|do|does|did|can|could|will|would|shall|should|may|might|must|has|had|not|if|as|in|on|at|to|for|with|of|from|by|one|two|all|some|every|nobody|nothing|everything|something|someone|everyone|maybe|perhaps|good|thank|thanks|sorry|unfortunately)\\b)[a-z]+)\\b`, "i");
/** Does the sentence tell somebody to do something? Judged by its English. */
export const isCommand = (english) => START.test(english) && !/\?\s*["”“»«]*\s*$/.test(english);
/** Who is meant by "you" in the German sentence: "sen", "siz" or "" (nobody, or impossible to say). */
export function address(german, english) {
  if (DU.test(german)) return "sen";
  const first = new RegExp(`^${QUOTE}(?:(?:bitte|na|oh|ach|also|dann|nun|jetzt|und|aber|so|los|nein|ja|he|hey|gut),? )*(\\p{L}+)`, "iu").exec(german)?.[1] || "";
  if (SIE.test(german) && !/(?<!\p{L})man(?!\p{L})/u.test(german) && (/\byou/i.test(english) || (/(?<!\p{L})\p{L}+n (Sie|Ihnen)(?!\p{L})/u.test(german) && isCommand(english)))) return "siz";
  if (!isCommand(english)) return "";
  return ALL.test(first) || (ALL_LOUD.test(first) && /!/.test(german)) ? "siz" : ONE.test(first) && !SIE.test(german) ? "sen" : "";
}
/** The Turkish sentence with the right "you". */
export function rightYou(turkish, german, english) {
  const who = address(german, english);
  if (who === "siz") { const t = toSiz(turkish, english); return isCommand(english) ? commandSiz(t, english) : t; }
  return who === "sen" ? toSen(turkish, isCommand(english)) : turkish;
}
/** English books: only a clear "sir", "you guys" or "Mr. Lutz," says that it is not one friend. */
export const politeEnglish = (english) => /\b(you guys|you two|both of you)\b|, (sir|ma['’]am|madam|gentlemen|ladies|doctor|officer|professor|Mr\.? \p{Lu}|Mrs\.? \p{Lu}|Ms\.? \p{Lu})|^["“]?(sir|ma['’]am|madam|gentlemen|ladies and gentlemen),/iu.test(english) && /\byou/i.test(english);
