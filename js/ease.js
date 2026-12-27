// Helps the small translator on the device. It is good at plain sentences and weak at set phrases, clock times and quotation marks.
// Everything here is a first draft by hand, checked with tools/test-engine.mjs.

// The translator may only use a short list of words: the 50 most common ones and 50 guesses per word of the text. For one short sentence that
// is too few, and it glues words together that don't exist ("Yorga olduğu için"). The first number stands in the head of the list.
const MAGIC = 0xF11A48D5013417F5n, WORDS = 30000n;
/** The word list (lex file) with room for nearly every word of the language. Changes the buffer itself and returns it. */
export function moreWords(buffer) {
  const v = new DataView(buffer);
  if (v.byteLength > 48 && v.getBigUint64(0, true) === MAGIC && v.getBigUint64(16, true) < WORDS && v.getBigUint64(32, true) > WORDS) v.setBigUint64(16, WORDS, true);
  return buffer;
}

// Whole sentences that can't be translated word for word: German = English = Turkish. "-" where a language isn't needed.
const PHRASES = `
Gern geschehen=You're welcome=Rica ederim.
Bitte schön=Here you are=Buyurun.
Bitte sehr=Here you are=Buyurun.
Danke schön=Thank you very much=Çok teşekkür ederim.
Vielen Dank=Thank you very much=Çok teşekkür ederim.
Keine Ursache=Don't mention it=Bir şey değil.
Nichts zu danken=Don't mention it=Bir şey değil.
Guten Appetit=Enjoy your meal=Afiyet olsun!
Mahlzeit=Enjoy your meal=Afiyet olsun!
Prost=Cheers=Şerefe!
Zum Wohl=Cheers=Şerefe!
Gesundheit=Bless you=Çok yaşa!
Gute Besserung=Get well soon=Geçmiş olsun!
Mein Beileid=My condolences=Başınız sağ olsun.
Herzliches Beileid=I'm sorry for your loss=Başınız sağ olsun.
Herzlichen Glückwunsch=Congratulations=Tebrikler!
Alles Gute=All the best=Her şey gönlünce olsun!
Viel Erfolg=Good luck=Başarılar!
Viel Spaß=Have fun=İyi eğlenceler!
Gute Reise=Have a good trip=İyi yolculuklar!
Schlaf gut=Sleep well=İyi uykular!
Bis später=See you later=Sonra görüşürüz!
Bis gleich=See you soon=Birazdan görüşürüz!
Bis bald=See you soon=Yakında görüşürüz!
Mach's gut=Take care=Kendine iyi bak!
Pass auf dich auf=Take care of yourself=Kendine dikkat et.
Herein=Come in=Girin!
Na klar=Of course=Tabii ki!
Klar=Sure=Tabii.
Na und?=So what?=Ne olmuş yani?
Na ja=Well=Eh işte.
Na gut=All right then=Peki, tamam.
Also gut=All right then=Peki, tamam.
Von mir aus=Fine by me=Benim için fark etmez.
Meinetwegen=Fine by me=Benim için fark etmez.
Keine Ahnung=No idea=Hiçbir fikrim yok.
Ich habe keine Ahnung=I have no idea=Hiçbir fikrim yok.
Egal=Never mind=Fark etmez.
Das ist mir egal=I don't care=Umurumda değil.
Mir egal=I don't care=Umurumda değil.
Was soll das?=What's that supposed to mean?=Bu da ne demek oluyor?
Was soll's=Who cares=Neyse, boş ver.
Was ist los?=What's the matter?=Ne oldu?
Was ist denn los?=What's the matter?=Ne oldu ki?
Was ist mit dir los?=What's wrong with you?=Neyin var?
Was ist denn mit dir los?=What's wrong with you?=Neyin var senin?
Was hast du?=What's the matter with you?=Neyin var?
Wie bitte?=Pardon?=Efendim?
Wirklich?=Really?=Gerçekten mi?
Im Ernst?=Seriously?=Ciddi misin?
Ach so=Oh, I see=Ha, anladım.
Doch=Yes, it is=Hayır, öyle!
Genau=Exactly=Aynen.
Eben=Exactly=Aynen öyle.
Stimmt=That's right=Doğru.
Stimmt's?=Right?=Öyle değil mi?
Nicht wahr?=Isn't it?=Değil mi?
Oder?=Right?=Değil mi?
Halt die Klappe=Shut up=Kapa çeneni!
Halt=Stop=Dur!
Los=Go=Hadi!
Los geht's=Here we go=Hadi başlıyoruz!
Komm schon=Come on=Hadi ama!
Lass das=Stop that=Yapma şunu!
Hör auf=Stop it=Kes şunu!
Hör auf damit=Stop that=Kes şunu!
Lass mich in Ruhe=Leave me alone=Beni rahat bırak!
Hau ab=Get lost=Defol!
Verschwinde=Get lost=Kaybol buradan!
Raus=Get out=Dışarı!
Setz dich=Sit down=Otur.
Setzen Sie sich=Please sit down=Oturun.
Steh auf=Get up=Kalk!
Komm her=Come here=Buraya gel!
Hast du Angst?=Are you scared?=Korkuyor musun?
-=Are you afraid?=Korkuyor musun?
Haben Sie Angst?=Are you afraid?=Korkuyor musunuz?
Wie spät ist es?=What time is it?=Saat kaç?
Wie viel Uhr ist es?=What time is it?=Saat kaç?
Was darf es sein?=What would you like?=Ne alırsınız?
Es tut mir leid=I'm sorry=Özür dilerim.
Tut mir leid=I'm sorry=Özür dilerim.
Entschuldigung=Excuse me=Affedersiniz.
Verzeihung=Excuse me=Affedersiniz.
Das macht nichts=It doesn't matter=Önemli değil.
Macht nichts=Never mind=Önemli değil.
Schon gut=It's all right=Tamam, önemli değil.
Alles klar=All right=Tamam.
Alles klar?=Everything okay?=Her şey yolunda mı?
In Ordnung=All right=Tamam.
Mir ist schlecht=I feel sick=Midem bulanıyor.
Mir ist übel=I feel sick=Midem bulanıyor.
Mir ist kalt=I'm cold=Üşüyorum.
Mir ist warm=I'm warm=Sıcakladım.
Mir ist heiß=I'm hot=Çok sıcakladım.
Mir ist schwindlig=I feel dizzy=Başım dönüyor.
Ich habe Hunger=I'm hungry=Acıktım.
Ich habe Durst=I'm thirsty=Susadım.
Ich mag dich=I like you=Senden hoşlanıyorum.
Ich hab dich lieb=I love you=Seni seviyorum.
Du hast recht=You're right=Haklısın.
Sie haben recht=You're right=Haklısınız.
Mir fällt nichts ein=I can't think of anything=Aklıma hiçbir şey gelmiyor.
Gott sei Dank=Thank God=Tanrı'ya şükür!
Um Gottes willen=For God's sake=Tanrı aşkına!
Zum Teufel=Damn it=Kahretsin!
Verdammt=Damn it=Kahretsin!
Mist=Darn=Kahretsin!
Schade=What a pity=Yazık.
Auf keinen Fall=No way=Asla!
Auf jeden Fall=Definitely=Kesinlikle.
Von wegen=No way=Hiç de değil!
Quatsch=Nonsense=Saçmalık!
Unsinn=Nonsense=Saçmalık!
Mir wurde schlecht=I felt sick=Midem bulandı.
Mir wurde übel=I felt sick=Midem bulandı.
Ihm wurde schlecht=He felt sick=Midesi bulandı.
Ihm wurde übel=He felt sick=Midesi bulandı.
Ihr wurde schlecht=She felt sick=Midesi bulandı.
Ihr wurde übel=She felt sick=Midesi bulandı.
Er wurde wütend=He got angry=Öfkelendi.
Sie wurde wütend=She got angry=Öfkelendi.
Er wurde blass=He turned pale=Yüzü soldu.
Sie wurde blass=She turned pale=Yüzü soldu.
-=Never mind=Boş ver.
-=You're kidding=Şaka yapıyorsun.
-=You've got to be kidding=Şaka yapıyor olmalısın.
-=You've got to be kidding me=Şaka yapıyor olmalısın.
-=Make up your mind=Kararını ver artık.
-=I feel dizzy=Başım dönüyor.
-=I'm dizzy=Başım dönüyor.
-=I was dizzy=Başım dönüyordu.
-=She nodded=Başını salladı.
-=He nodded=Başını salladı.
-=I nodded=Başımı salladım.
-=She sighed=İç çekti.
-=He sighed=İç çekti.
-=I sighed=İç çektim.
-=He shrugged=Omuz silkti.
-=She shrugged=Omuz silkti.
-=I shrugged=Omuz silktim.
-=She shook her head=Başını iki yana salladı.
-=He shook his head=Başını iki yana salladı.
-=I shook my head=Başımı iki yana salladım.
-=He frowned=Kaşlarını çattı.
-=She frowned=Kaşlarını çattı.
-=I frowned=Kaşlarımı çattım.
Er nickte=He nodded=Başını salladı.
Sie nickte=She nodded=Başını salladı.
Er seufzte=He sighed=İç çekti.
Sie seufzte=She sighed=İç çekti.
Er zuckte mit den Schultern=He shrugged=Omuz silkti.
Sie zuckte mit den Schultern=She shrugged=Omuz silkti.
Er schüttelte den Kopf=He shook his head=Başını iki yana salladı.
Sie schüttelte den Kopf=She shook her head=Başını iki yana salladı.
Er wurde rot=He blushed=Kızardı.
Sie wurde rot=She blushed=Kızardı.`;
const plain = (s) => s.toLowerCase().replace(/[’‘´`]/g, "'").replace(/[.!…]+$/, "").replace(/\s+/g, " ").trim();
const table = { de: new Map(), en: new Map() };
for (const line of PHRASES.trim().split("\n")) {
  const [de, en, tr] = line.split("=");
  if (de !== "-" && !table.de.has(plain(de))) table.de.set(plain(de), { en: en + (/[?]$/.test(en) ? "" : /!$/.test(tr) ? "!" : "."), tr });
  if (!table.en.has(plain(en))) table.en.set(plain(en), { tr });
}
const QUOTED = /^\s*[“”"„»«‘‚›]([^“”"„»«]+)[”“"«»’‹]\s*$/u;
/** A set phrase in `to`, or null. `text` must be the phrase and nothing else (quotation marks and "!" don't matter). */
export function phrase(text, from, to) {
  const inner = QUOTED.exec(text), hit = Object.hasOwn(table, from) && table[from].get(plain(inner ? inner[1] : text))?.[to];
  return hit ? (inner ? `“${hit}”` : hit) : null;
}

// The people of "Der Besuch der alten Dame" stand in capitals before their lines, and the translator takes them for part of the sentence.
const SPEAKERS = new Map(`ILL=ILL=ILL
FRAU ILL=MRS ILL=BAYAN ILL
CLAIRE ZACHANASSIAN=CLAIRE ZACHANASSIAN=CLAIRE ZACHANASSIAN
DER BÜRGERMEISTER=THE MAYOR=BELEDİYE BAŞKANI
DER LEHRER=THE TEACHER=ÖĞRETMEN
DER ERSTE=THE FIRST=BİRİNCİ
DER ZWEITE=THE SECOND=İKİNCİ
DER DRITTE=THE THIRD=ÜÇÜNCÜ
DER VIERTE=THE FOURTH=DÖRDÜNCÜ
DER POLIZIST=THE POLICEMAN=POLİS
DER PFARRER=THE PRIEST=PAPAZ
ALLE=ALL=HEPSİ
DIE BEIDEN=THE TWO=İKİSİ
DIE BEIDEN BLINDEN=THE TWO BLIND MEN=İKİ KÖR
DER BUTLER=THE BUTLER=UŞAK
DER SOHN=THE SON=OĞUL
DIE TOCHTER=THE DAUGHTER=KIZ
DER ARZT=THE DOCTOR=DOKTOR
DER MALER=THE PAINTER=RESSAM
PRESSEMANN I=REPORTER I=GAZETECİ I
PRESSEMANN II=REPORTER II=GAZETECİ II
GATTE VII=HUSBAND VII=KOCA VII
GATTE VIII=HUSBAND VIII=KOCA VIII
GATTE IX=HUSBAND IX=KOCA IX
DIE GEMEINDE=THE TOWNSPEOPLE=HALK
DER ZUGFÜHRER=THE CHIEF CONDUCTOR=TREN ŞEFİ
DER KONDUKTEUR=THE CONDUCTOR=KONDÜKTÖR
DIE ERSTE FRAU=THE FIRST WOMAN=BİRİNCİ KADIN
DIE ZWEITE FRAU=THE SECOND WOMAN=İKİNCİ KADIN
DIE FRAUEN=THE WOMEN=KADINLAR
DIE MÄNNER=THE MEN=ERKEKLER
DER KAMERAMANN=THE CAMERAMAN=KAMERAMAN
DER BAHNHOFSVORSTAND=THE STATIONMASTER=İSTASYON ŞEFİ
DER PFÄNDUNGSBEAMTE=THE BAILIFF=HACİZ MEMURU
DER RADIOREPORTER=THE RADIO REPORTER=RADYO MUHABİRİ
DER RADIOSPRECHER=THE RADIO ANNOUNCER=RADYO SPİKERİ
CHOR I=CHORUS I=KORO I
CHOR II=CHORUS II=KORO II`.split("\n").map((l) => l.split("=")).map(([de, en, tr]) => [de, { en, tr }]));
/** "ILL Ich fürchte mich." → {label, rest}, or null. */
export function speaker(text, to) {
  const m = /^\s*((?:\p{Lu}+ ){1,3})(?=[»„“"(]?\p{Lu}(?:\p{Ll}|\s\p{Ll}))/u.exec(text), who = m && SPEAKERS.get(m[1].trim());
  return who ? { label: who[to] || m[1].trim(), rest: text.slice(m[0].length) } : null;
}
// "Ill" is a person in that play, not "ill". The translator knows "Bill" as a name, and the Turkish endings are the same.
const BILL = /(^|\P{L})Bill(?=\P{L}|s\P{L}|$)/gu, ILL = /(^|\P{L})I(?:ll|LL)(?=\P{L}|s\P{L}|$)/gu;
const isIll = (source) => /(^|\P{L})I(ll|LL)s?(\P{L}|$)/u.test(source) && !/Bill/.test(source);
/** After the last step: "Bill" is "Ill" again. */
export const nameBack = (text, source) => (isIll(source) ? text.replace(BILL, "$1Ill") : text);

const HOURS = { eins: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const DE_HOUR = "(eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)", EN_HOUR = "(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const before = (h) => (h === 1 ? 12 : h - 1), hour = (w) => HOURS[w.toLowerCase()];
/** German made easier for the English step: "halb acht" is 7:30, not half past eight. */
export function easeGerman(text) {
  // "DER POLIZIST kommt herein": here the capitals belong to the sentence.
  const low = text.replace(/^\s*((?:\p{Lu}+ ){1,3})(?=\p{Ll})/u, (m, w) => (SPEAKERS.has(w.trim()) ? w.replace(/\p{L}+/gu, (x) => (/^[IVX]+$/.test(x) ? x : x[0] + x.slice(1).toLowerCase())) : m));
  return (isIll(text) ? low.replace(ILL, "$1Bill") : low)
    .replace(/(^|\P{L})in Strömen(?!\p{L})/gu, "$1sehr stark")
    .replace(new RegExp(`(^|\\P{L})halb ${DE_HOUR}(?!\\p{L})(?: Uhr)?`, "giu"), (m, a, h) => `${a}${before(hour(h))}:30 Uhr`)
    .replace(new RegExp(`(^|\\P{L})(?:ein )?viertel nach ${DE_HOUR}(?!\\p{L})(?: Uhr)?`, "giu"), (m, a, h) => `${a}${hour(h)}:15 Uhr`)
    .replace(new RegExp(`(^|\\P{L})(?:(?:ein )?viertel vor|dreiviertel) ${DE_HOUR}(?!\\p{L})(?: Uhr)?`, "giu"), (m, a, h) => `${a}${before(hour(h))}:45 Uhr`);
}
/** The English step likes to add "a.m." to a time. */
export const noAm = (text, source) => (/\b[ap]\.?m\b|morgen|früh|abend|nacht/i.test(source) ? text : text.replace(/(\d:\d\d) ?[ap]\.?m(\.(?=[\s,]))?/g, "$1"));
/** "You're right. You're right." when the source says it only once: the translator likes to repeat short sentences. */
export function undouble(text, source) {
  const m = /^\s*(.{2,60}?[.!?])\s+(?:[-–]\s*)?\1\s*$/u.exec(text);
  return m && (source.match(/[.!?…]+(?=\s|$|[“”"«»])/g) || []).length < 2 ? m[1] : text;
}
/** English (from the first step or from the book) made easier for the Turkish step: {text, quoted}. */
export function easeEnglish(text) {
  const inner = QUOTED.exec(text);
  const easy = (inner ? inner[1] : text).trim()
    .replace(/\b([Gg])o on(?=\s*[?.!,"”]|\s*$)/g, (m, g) => (g === "G" ? "Continue" : "continue"))
    .replace(/^You want to ([^?.!]*\?)/, "Do you want to $1")
    .replace(new RegExp(`\\bhalf past ${EN_HOUR}\\b`, "gi"), (m, h) => `${hour(h)}:30`)
    .replace(new RegExp(`\\b(?:a )?quarter (past|after|to) ${EN_HOUR}\\b`, "gi"), (m, w, h) => (/to/i.test(w) ? `${before(hour(h))}:45` : `${hour(h)}:15`))
    .replace(/\b([Oo])verseer(s?)\b/g, (m, o, s) => (o === "O" ? "Supervisor" : "supervisor") + s);
  return { text: easy, quoted: !!inner };
}
/** The Turkish without the dialogue dash the model likes to add, and with the quotation marks back. `english` is the sentence it was made from. */
export function finishTurkish(text, quoted, source = "", english = "") {
  let t = /^\s*[-–—]/.test(source) ? text.trim() : text.trim().replace(/^[-–]\s+/, "");
  if (/\b(scared|afraid|frightened)\?/i.test(english)) t = t.replace(/\b[Kk]or(?:kt|ktun)? (?:korkuyor )?m[uı](?:sun)?\?/u, (m) => (m[0] === "K" ? "Korkuyor musun?" : "korkuyor musun?"));
  if (/\bshook (his|her|my|their) heads?\b/i.test(english) && !/iki yana/.test(t)) t = t.replace(/(^|\P{L})(başı(?:nı|mı)|kafası(?:nı|mı)) salla/iu, "$1$2 iki yana salla");
  t = t.replace(/((?:ceket|palto|mont|gömle|pantolon|ayakkabı|elbise|kaza|çora|pijama)\p{L}*) tak(tı|tım|tılar|ıyor)(?!\p{L})/iu, (m, a, e) => `${a} giy${{ tı: "di", tım: "dim", tılar: "diler", ıyor: "iyor" }[e]}`);
  // "O köpekten korkuyor" could be "that dog": Turkish leaves the "he" away. Not in "O bir öğretmen", "O da", "O zaman".
  if (/^["“”'‘]?(he|she)\b/i.test(english) && !/\bth(at|en)\b/i.test(english)) t = t.replace(/^(["“]?)O,? (?!(?:bir|da|de|zaman|kadar|an|anda|gün|gece|yüzden|halde|sırada|ise|değil|mu|muydu)(?!\p{L}))(\p{L})/u, (m, q, c) => q + c.toLocaleUpperCase("tr"));
  return quoted && t ? `“${t}”` : t;
}
