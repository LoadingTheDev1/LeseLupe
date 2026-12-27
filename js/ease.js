import { rightYou, toSiz, commandSiz, isCommand, politeEnglish } from "./siz.js";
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
Viel Vergnügen=Have fun=İyi eğlenceler!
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
Ich kann es kaum erwarten=I can't wait=Sabırsızlanıyorum.
Raus hier=Get out of here=Çık buradan!
Was hast du vor?=What are you up to?=Ne yapmayı planlıyorsun?
Was haben Sie vor?=What are you up to?=Ne yapmayı planlıyorsunuz?
Wie heißt du?=What's your name?=Adın ne?
Wie heißen Sie?=What's your name?=Adınız ne?
Wie geht es dir?=How are you?=Nasılsın?
Wie geht's?=How are you?=Nasılsın?
Wie geht's dir?=How are you?=Nasılsın?
Wie geht es Ihnen?=How are you?=Nasılsınız?
Mir geht es gut=I'm fine=İyiyim.
Mir geht's gut=I'm fine=İyiyim.
Gut, danke=Fine, thanks=İyiyim, teşekkürler.
Und dir?=And you?=Ya sen?
Und du?=And you?=Ya sen?
Und Ihnen?=And you?=Ya siz?
Und Sie?=And you?=Ya siz?
Wie alt bist du?=How old are you?=Kaç yaşındasın?
Wie alt sind Sie?=How old are you?=Kaç yaşındasınız?
Wo wohnst du?=Where do you live?=Nerede oturuyorsun?
Wo wohnen Sie?=Where do you live?=Nerede oturuyorsunuz?
Es ist schade=It's a pity=Yazık.
Das ist schade=That's a pity=Yazık.
Wie schade=What a shame=Ne yazık!
-=It's a shame=Yazık.
Das geht dich nichts an=That's none of your business=Bu seni ilgilendirmez.
Das geht Sie nichts an=That's none of your business=Bu sizi ilgilendirmez.
Das geht euch nichts an=That's none of your business=Bu sizi ilgilendirmez.
-=It's none of your business=Bu seni ilgilendirmez.
-=Mind your own business=Sen kendi işine bak.
Keine Panik=Don't panic=Paniğe gerek yok.
Nur keine Panik=Don't panic=Paniğe gerek yok.
Es kommt darauf an=It depends=Duruma göre değişir.
Das kommt darauf an=It depends=Duruma göre değişir.
Kommt drauf an=It depends=Duruma göre değişir.
Es ist mir peinlich=I'm embarrassed=Utanıyorum.
Das ist mir peinlich=I'm embarrassed=Utanıyorum.
Es hat keinen Zweck=It's no use=Boşuna.
Es hat keinen Sinn=There's no point=Hiçbir anlamı yok.
Es lohnt sich nicht=It's not worth it=Değmez.
Das lohnt sich nicht=It's not worth it=Değmez.
Es klopfte=There was a knock at the door=Kapı çalındı.
Es klopft=There's a knock at the door=Kapı çalıyor.
-=There was a knock on the door=Kapı çalındı.
Es klingelte=The bell rang=Zil çaldı.
Es klingelte an der Tür=The doorbell rang=Kapı zili çaldı.
Sie zog sich an=She got dressed=Giyindi.
Er zog sich an=He got dressed=Giyindi.
Sie zog sich um=She got changed=Üstünü değiştirdi.
Er zog sich um=He got changed=Üstünü değiştirdi.
Er bekam eine Gänsehaut=He got goosebumps=Tüyleri diken diken oldu.
Sie bekam eine Gänsehaut=She got goosebumps=Tüyleri diken diken oldu.
Ich bekam eine Gänsehaut=I got goosebumps=Tüylerim diken diken oldu.
Er schämte sich=He felt ashamed=Utandı.
Sie schämte sich=She felt ashamed=Utandı.
-=He was ashamed=Utanıyordu.
-=She was ashamed=Utanıyordu.
Komm doch mit=Come along=Sen de gel!
Wir kommen nicht weiter=We're getting nowhere=İlerleyemiyoruz.
Ich komme nicht weiter=I'm stuck=Takıldım kaldım.
Wer weiß=Who knows=Kim bilir.
Wer weiß?=Who knows?=Kim bilir?
Warum nicht?=Why not?=Neden olmasın?
Na los=Come on=Hadi!
Beeil dich=Hurry up=Acele et!
Beeilt euch=Hurry up=Acele edin!
Beeilen Sie sich=Hurry up=Acele edin!
Ich auch=Me too=Ben de.
Ich auch nicht=Me neither=Ben de.
Moment mal=Wait a minute=Bir dakika!
Einen Moment=One moment=Bir dakika.
Einen Moment, bitte=One moment, please=Bir dakika, lütfen.
Einen Augenblick=One moment=Bir dakika.
Einen Augenblick, bitte=One moment, please=Bir dakika, lütfen.
Keine Sorge=Don't worry=Merak etme.
Mach dir keine Sorgen=Don't worry=Merak etme.
Machen Sie sich keine Sorgen=Don't worry=Merak etmeyin.
Das ist nicht dein Ernst=You can't be serious=Ciddi olamazsın!
Das ist doch nicht dein Ernst=You can't be serious=Ciddi olamazsın!
Das kann nicht dein Ernst sein=You can't be serious=Ciddi olamazsın!
Das gibt's doch nicht=I can't believe it=İnanamıyorum!
Das gibt es doch nicht=I can't believe it=İnanamıyorum!
Das darf doch nicht wahr sein=This can't be true=Bu gerçek olamaz!
Das darf nicht wahr sein=This can't be true=Bu gerçek olamaz!
Donnerwetter=Wow=Vay canına!
Endlich=Finally=Nihayet!
Na endlich=Finally=Nihayet!
Um Himmels willen=For heaven's sake=Tanrı aşkına!
Mein Gott=My God=Tanrım!
O Gott=Oh God=Tanrım!
Oh Gott=Oh God=Tanrım!
Oh mein Gott=Oh my God=Aman Tanrım!
Ruhe=Quiet=Sessizlik!
Hilfe=Help=İmdat!
Vorsicht=Watch out=Dikkat!
Achtung=Attention=Dikkat!
Pass auf=Watch out=Dikkat et!
Passen Sie auf=Watch out=Dikkat edin!
Nichts wie weg=Let's get out of here=Hemen gidelim buradan!
So ein Quatsch=What nonsense=Ne saçmalık!
So ein Unsinn=What nonsense=Ne saçmalık!
Ganz und gar nicht=Not at all=Hiç de değil.
Überhaupt nicht=Not at all=Hiç de değil.
Im Gegenteil=On the contrary=Tam tersine.
Selbstverständlich=Of course=Elbette.
Natürlich=Of course=Tabii ki.
Natürlich nicht=Of course not=Tabii ki hayır.
Gern=Gladly=Memnuniyetle.
Gerne=Gladly=Memnuniyetle.
Nichts=Nothing=Hiçbir şey.
Niemals=Never=Asla.
Nie=Never=Asla.
Vielleicht=Maybe=Belki.
Guten Morgen=Good morning=Günaydın.
Guten Tag=Hello=İyi günler.
Guten Abend=Good evening=İyi akşamlar.
Gute Nacht=Good night=İyi geceler.
Hallo=Hello=Merhaba.
Auf Wiedersehen=Goodbye=Hoşça kalın.
Tschüss=Bye=Görüşürüz!
Bis morgen=See you tomorrow=Yarın görüşürüz!
Leb wohl=Farewell=Elveda!
Leben Sie wohl=Farewell=Elveda!
Willkommen=Welcome=Hoş geldiniz!
Herzlich willkommen=Welcome=Hoş geldiniz!
Freut mich=Nice to meet you=Memnun oldum.
Das stimmt=That's true=Bu doğru.
Das stimmt nicht=That's not true=Bu doğru değil.
Du spinnst=You're crazy=Sen delirmişsin!
Spinnst du?=Are you crazy?=Delirdin mi?
Bist du verrückt?=Are you crazy?=Delirdin mi?
Es reicht=That's enough=Yeter!
Jetzt reicht's=That's enough=Yeter artık!
Genug=Enough=Yeter!
Ich habe es satt=I'm sick of it=Bıktım artık!
Ich habe die Nase voll=I'm fed up=Bıktım artık!
Vergiss es=Forget it=Boş ver.
Lass es=Leave it=Bırak.
Dann lass es=Then don't do it=O zaman yapma!
Viel Glück=Good luck=İyi şanslar!
Nicht schlecht=Not bad=Fena değil.
Wie schön=How nice=Ne güzel!
So ist das Leben=That's life=Hayat böyle.
Das ist alles=That's all=Hepsi bu.
Das war's=That's it=Hepsi bu kadar.
Was noch?=What else?=Başka ne var?
Sonst noch was?=Anything else?=Başka bir şey var mı?
Noch nicht=Not yet=Henüz değil.
Schon wieder=Again=Yine mi!
Schon wieder?=Again?=Yine mi?
Na warte=Just you wait=Görürsün sen!
Frohe Weihnachten=Merry Christmas=Mutlu Noeller!
Alles Gute zum Geburtstag=Happy birthday=Doğum günün kutlu olsun!
Frohes neues Jahr=Happy New Year=Mutlu yıllar!
Ich weiß nicht=I don't know=Bilmiyorum.
Ich weiß es nicht=I don't know=Bilmiyorum.
Ich weiß=I know=Biliyorum.
Verstanden=Understood=Anlaşıldı.
Verstanden?=Understood?=Anlaşıldı mı?
Verstehst du?=Do you understand?=Anlıyor musun?
Verstehen Sie?=Do you understand?=Anlıyor musunuz?
Lass ihn los=Let him go=Bırak onu!
Lass mich los=Let go of me=Bırak beni!
Lass uns gehen=Let's go=Hadi gidelim.
Gehen wir=Let's go=Hadi gidelim.
Wie meinst du das?=What do you mean?=Ne demek istiyorsun?
Wie meinen Sie das?=What do you mean?=Ne demek istiyorsunuz?
Was meinst du?=What do you think?=Ne düşünüyorsun?
Was meinen Sie?=What do you think?=Ne düşünüyorsunuz?
Was bedeutet das?=What does that mean?=Bu ne demek?
Was heißt das?=What does that mean?=Bu ne demek?
Worum geht es?=What's it about?=Konu ne?
Ich glaube schon=I think so=Sanırım öyle.
Ich denke schon=I think so=Sanırım öyle.
Ich glaube nicht=I don't think so=Sanmıyorum.
Hoffentlich=Hopefully=Umarım.
Kein Problem=No problem=Sorun değil.
Es wurde still=It became quiet=Ortalık sessizleşti.
Es war still=It was quiet=Ortalık sessizdi.
Er schwieg=He was silent=Sustu.
Sie schwieg=She was silent=Sustu.
Sie schwiegen=They were silent=Sustular.
Er räusperte sich=He cleared his throat=Boğazını temizledi.
Er kam zu sich=He came to=Kendine geldi.
Sie kam zu sich=She came to=Kendine geldi.
Er nahm Platz=He took a seat=Yerine oturdu.
Er gab sich Mühe=He tried hard=Çok uğraştı.
Er hatte genug davon=He was fed up with it=Bundan bıkmıştı.
Sie hatte genug davon=She was fed up with it=Bundan bıkmıştı.
Mir ist langweilig=I'm bored=Canım sıkılıyor.
Ihm war langweilig=He was bored=Canı sıkılıyordu.
Er langweilte sich=He was bored=Canı sıkılıyordu.
Sie langweilte sich=She was bored=Canı sıkılıyordu.
Das ist mir Wurst=I don't care=Umurumda değil.
Er wunderte sich=He was surprised=Şaşırdı.
Sie wunderte sich=She was surprised=Şaşırdı.
Er grinste=He grinned=Sırıttı.
Sie grinste=She grinned=Sırıttı.
Er runzelte die Stirn=He frowned=Kaşlarını çattı.
Sie runzelte die Stirn=She frowned=Kaşlarını çattı.
Sie rollte mit den Augen=She rolled her eyes=Gözlerini devirdi.
Er rollte mit den Augen=He rolled his eyes=Gözlerini devirdi.
Er verdrehte die Augen=He rolled his eyes=Gözlerini devirdi.
Sie verdrehte die Augen=She rolled her eyes=Gözlerini devirdi.
Hals- und Beinbruch=Break a leg=Bol şans!
Du gehst mir auf die Nerven=You're getting on my nerves=Sinirimi bozuyorsun.
Was ist passiert?=What happened?=Ne oldu?
Was ist geschehen?=What happened?=Ne oldu?
Bist du sicher?=Are you sure?=Emin misin?
Bist du dir sicher?=Are you sure?=Emin misin?
Sind Sie sicher?=Are you sure?=Emin misiniz?
Ich bin sicher=I'm sure=Eminim.
Ich bin mir sicher=I'm sure=Eminim.
Geht es dir gut?=Are you okay?=İyi misin?
Geht es Ihnen gut?=Are you okay?=İyi misiniz?
Alles in Ordnung?=Is everything all right?=Her şey yolunda mı?
-=Are you all right?=İyi misin?
-=What's going on?=Neler oluyor?
-=What's up?=Ne haber?
-=How dare you=Ne cüretle!
-=Serves you right=Oh olsun!
-=It serves you right=Oh olsun!
-=It's up to you=Sana kalmış.
-=Take your time=Acele etme.
-=Make yourself at home=Kendi evin gibi rahat ol.
-=Help yourself=Buyur, al.
-=No kidding=Şaka değil.
-=I mean it=Ciddiyim.
-=I told you so=Sana söylemiştim.
-=You can say that again=Kesinlikle öyle.
-=Knock it off=Kes şunu!
-=Cut it out=Kes şunu!
-=Give me a break=Hadi ama!
-=I'm on my way=Yoldayım.
-=I'm broke=Beş param yok.
-=It's raining cats and dogs=Bardaktan boşanırcasına yağmur yağıyor.
-=Long time no see=Uzun zamandır görüşemedik.
-=What about you?=Ya sen?
-=How about you?=Ya sen?
-=It got late=Geç oldu.
-=It was getting late=Geç oluyordu.
-=Good for you=Aferin sana!
-=My bad=Benim hatam.
-=Look out=Dikkat et!
-=Here you go=Buyur.
-=He showed off=Hava attı.
-=She showed off=Hava attı.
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
const MAKE = { komme: "mache", kommst: "machst", kommt: "macht", kommen: "machen", kam: "machte", kamen: "machten" };
// Set phrases, old words and times inside a longer sentence: said in plainer German, the translator gets them right.
const DE_EASY = [
  [/(war|waren|ist|sind)(?: schon| längst| bereits| wohl)* über alle Berge/gu, "$1 längst geflohen"],
  [/soll es ((?:\p{L}+ )?)(regnen|schneien)/gu, "wird es wahrscheinlich $1$2"],
  [/^(Er|Sie|Es) soll ((?:sehr |ganz |ziemlich |unglaublich )?(?:reich|arm|berühmt|krank|tot|klug|schön|gefährlich|alt|verrückt)) sein(?=[.!]|$)/u, (m, a, b) => `Man sagt, dass ${a.toLowerCase()} ${b} ist`],
  [/(komme|kommst|kommt|kommen|kam|kamen) ((?:hier |so |da |damit )*)nicht weiter(?=\s*[.!?,;:»”"]|$)/gu, (m, a, b) => `${MAKE[a]} ${b}keine Fortschritte`],
  [/außer (?:sich|mir|dir|uns) vor (?:Wut|Zorn)/gu, "sehr wütend"], [/außer (?:sich|mir|dir|uns) vor (?:Freude|Glück)/gu, "überglücklich"], [/außer (?:sich|mir|dir|uns) vor Angst/gu, "voller Angst"], [/außer (?:sich|mir|dir|uns) vor Sorge/gu, "sehr besorgt"],
  [/(nimmt|nahm|nehme|nahmen) kein Blatt vor den Mund/gu, (m, a) => ({ nimmt: "sagt", nahm: "sagte", nehme: "sage", nahmen: "sagten" }[a] + " offen die Wahrheit")],
  [/fiel(en)? aus allen Wolken/gu, "war$1 sehr überrascht"],
  [/([Dd])rück(e|t|en|te|ten) (\p{L}+) (?:ganz fest )?die Daumen/gu, (m, d, end, who) => `${d === "D" ? "W" : "w"}ünsch${end} ${who} viel Glück`],
  [/Lass den Kopf nicht hängen/gu, "Sei nicht traurig"], [/Lassen Sie den Kopf nicht hängen/gu, "Seien Sie nicht traurig"],
  [new RegExp(`(?<!\\p{L})${"(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)"} Uhr (fünf|zehn|fünfzehn|zwanzig|fünfundzwanzig|dreißig|fünfunddreißig|vierzig|fünfundvierzig|fünfzig|fünfundfünfzig)(?!\\p{L})`, "gu"), (m, h, n) => `${HOURS[h]}:${{ fünf: "05", zehn: 10, fünfzehn: 15, zwanzig: 20, fünfundzwanzig: 25, dreißig: 30, fünfunddreißig: 35, vierzig: 40, fünfundvierzig: 45, fünfzig: 50, fünfundfünfzig: 55 }[n]} Uhr`],
  [/Stück(?= (?:hat|besteht aus) (?:\p{L}+ )?Akten?(?!\p{L}))/gu, "Drama"], [/(Theaters|S)tück(?=.{0,30}(?<!\p{L})Akten(?!\p{L}))/gu, "Drama"],
  [/(wird|werden) (?:wohl|schon) ([^,.!?;]{2,40}?) sein(?=[.!?,;]|$)/gu, (m, a, b) => `${a === "wird" ? "ist" : "sind"} wahrscheinlich ${b}`],
  [/(?:Das|Es) ist mir (?:völlig |total |doch |ganz )?(?:[Ww]urst|[Ww]urscht|schnuppe|piepegal)/gu, "Das ist mir egal"], [/nicht (mein|dein|sein|ihr) Bier/gu, "nicht $1 Problem"],
  [/Du hast (?:ja |wohl |doch )*(?:einen|['’]?nen) Vogel/gu, "Du bist verrückt"], [/Hast du (?:einen|['’]?nen) Vogel/gu, "Bist du verrückt"],
  [/auf den (?:Keks|Geist|Wecker)(?= (?:ge|zu ge)|[.!?,]|$)/gu, "auf die Nerven"],
  [/[Vv]ersteh(e|st|t|en) nur Bahnhof/gu, (m, a) => `${m[0]}ersteh${a} gar nichts`], [/verstand(en)? nur Bahnhof/gu, "verstand$1 gar nichts"], [/(?:stehe|steht|stand) auf dem Schlauch/gu, (m) => (m[3] === "n" ? "verstand" : m.startsWith("stehe") ? "verstehe" : "versteht") + " gar nichts"],
  [/gab (ihm|ihr|mir) einen Korb/gu, (m, a) => `wies ${{ ihm: "ihn", ihr: "sie", mir: "mich" }[a]} ab`], [/unter vier Augen/gu, "allein"], [/frei von der Leber weg/gu, "ganz offen"], [/auf eigene Faust/gu, "allein"],
  [/^(\P{L}*)(Öffnet|Beantwortet|Schreibt|Ergänzt|Markiert|Unterstreicht|Vergleicht|Erklärt|Beschreibt|Bildet|Ordnet|Findet|Sucht) (?=(?:bitte |nun |jetzt )?(?:die|den|das|eure|euren|euer|alle)(?!\p{L}))(?=.{1,60}$)(?!.*\?)/u, (m, q, v) => `${q}${/[td]et$/.test(v) || v === "Öffnet" || v === "Ordnet" ? v.slice(0, -1) : v.slice(0, -1) + "e"} `], // the translator takes "Öffnet!" for "he opens"
  [/([Ss])chl(?:ag|agt|agen Sie) (.{3,30}?) auf (Seite .{1,20}?) auf(?=[.!]|$)/u, (m, a, b, c) => `${a === "S" ? "Ö" : "ö"}ffne ${b} auf ${c}`],
  [/(?:in der Schule sitzen geblieben|sitzengeblieben)/gu, "in der Schule durchgefallen"], [/Klassenarbeit(en)?(?!\p{L})/gu, "Prüfung$1"], [/(?<!\p{L})(?:kreidebleich|leichenblass|kreideweiß|totenbleich|leichenblaß)(?!\p{L})/gu, "sehr blass"],
  [/(fiel|fällt|fielen|fallen) (ihm|ihr|mir|dir|uns|ihnen) um den Hals/gu, (m, a, b) => `${{ fiel: "umarmte", fällt: "umarmt", fielen: "umarmten", fallen: "umarmen" }[a]} ${{ ihm: "ihn", ihr: "sie", mir: "mich", dir: "dich", uns: "uns", ihnen: "sie" }[b]}`],
  [/(nahm|nimmt|nahmen|nehmen) (ihn|sie|mich|dich|uns) (?:fest )?in (?:den Arm|die Arme)/gu, (m, a, b) => `${{ nahm: "umarmte", nimmt: "umarmt", nahmen: "umarmten", nehmen: "umarmen" }[a]} ${b}`],
  [/(zuckt|zuckte|zuckten) (?:kurz |leicht |plötzlich |erschrocken )?zusammen(?!\p{L})/gu, (m, a) => ({ zuckt: "erschrickt", zuckte: "erschrak", zuckten: "erschraken" })[a]],
  [/(kann|kannst|können|konnte|konnten) (ihn|sie|es|mich|dich|das|ihm) nicht (?:leiden|ausstehen)/gu, (m, a, b) => `${{ kann: "mag", kannst: "magst", können: "mögen", konnte: "mochte", konnten: "mochten" }[a]} ${b} überhaupt nicht`],
  [/stürzte(n)? sich auf (ihn|sie|mich|uns|dich|den \p{L}+|die \p{L}+)(?=[.!,]|$| und)/gu, (m, n, who) => `griff${n ? "en" : ""} ${who} an`],
  [/([Ss])age? (mir|uns) (?:bitte |doch )?Bescheid/gu, "$1ag es $2"], [/Schwein gehabt/gu, "Glück gehabt"], [/Hals über Kopf/gu, "ganz schnell"], [/auf der Stelle(?!\p{L}|,? (?:treten|wo|an der))/gu, "sofort"], [/(?:im Handumdrehen|im Nu)(?!\p{L})/gu, "ganz schnell"],
  [/nach wie vor/gu, "immer noch"], [/(?<!\p{L})(?:ab und zu|hin und wieder|dann und wann)(?!\p{L})/gu, "manchmal"], [/(?<!\p{L})(?:Ab und zu|Hin und wieder)(?!\p{L})/gu, "Manchmal"], [/aus heiterem Himmel/gu, "ganz plötzlich"], [/unter Umständen/gu, "vielleicht"], [/auf Anhieb/gu, "sofort"], [/nicht im [Gg]eringsten/gu, "überhaupt nicht"],
  // Lessing, Kleist and other old books
  [/(?<!\p{L})itzt(?!\p{L})/gu, "jetzt"], [/(?<!\p{L})Itzt(?!\p{L})/gu, "Jetzt"], [/(?<!\p{L})ward(?!\p{L})/gu, "wurde"], [/(?<!\p{L})(?:sogleich|alsbald)(?!\p{L})/gu, "sofort"], [/(?<!\p{L})alsdann(?!\p{L})/gu, "dann"], [/(?<!\p{L})Alsdann(?!\p{L})/gu, "Dann"], [/(?<!\p{L})hernach(?!\p{L})/gu, "danach"], [/(?<!\p{L})allhier(?!\p{L})/gu, "hier"], [/(?<!\p{L})wider (?=(?:den|die|das|dich|mich|ihn|sie|meinen|seinen|deinen|alle)(?!\p{L}))/gu, "gegen "],
  [/(?<!\p{L})Antlitz(?!\p{L})/gu, "Gesicht"], [/(?<!\p{L})Frauenzimmer(?!\p{L})/gu, "Frau"], [/(?<!\p{L})Oheims?(?!\p{L})/gu, "Onkel"], [/(?<!\p{L})fürwahr(?!\p{L})/gu, "wirklich"], [/(?<!\p{L})seyn(?!\p{L})/gu, "sein"], [/(?<!\p{L})bey(?!\p{L})/gu, "bei"],
];
const MIN = { fünf: 5, zehn: 10, zwanzig: 20, five: 5, ten: 10, twenty: 20 };
const clock = (h, m) => { const t = ((h * 60 + m - 60 + 720) % 720) + 60; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
/** German made easier for the English step: "halb acht" is 7:30, not half past eight. */
export function easeGerman(text) {
  // "DER POLIZIST kommt herein": here the capitals belong to the sentence.
  const low = text.replace(/^\s*((?:\p{Lu}+ ){1,3})(?=\p{Ll})/u, (m, w) => (SPEAKERS.has(w.trim()) ? w.replace(/\p{L}+/gu, (x) => (/^[IVX]+$/.test(x) ? x : x[0] + x.slice(1).toLowerCase())) : m));
  return DE_EASY.reduce((t, [a, b]) => t.replace(a, b), isIll(text) ? low.replace(ILL, "$1Bill") : low)
    .replace(new RegExp(`((?:^|\\P{L})(?:[Uu]m|[Gg]egen|[Bb]is|[Aa]b|ist|ist es|war|war es|jetzt|schon) )(fünf|zehn|zwanzig) (nach|vor) (halb )?${DE_HOUR}(?!\\p{L})(?! (?!Uhr)\\p{Lu})(?: Uhr)?`, "gu"), (m, a, n, w, halb, h) => `${a}${clock(hour(h), (halb ? -30 : 0) + (w === "vor" ? -MIN[n] : MIN[n]))} Uhr`)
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
const ONE = "(?:He|She|I|They|We|he|she|I|they|we)";
const THINGS = "house|car|book|building|church|castle|city|town|village|clock|door|bridge|tree|table|chair|school|road|street|wall|ship|boat|train|city|hut|farm|hotel|theater|theatre|factory|bed|letter|picture|clothes|shoes|coat";
const SAYS = "asked|said|replied|answered|shouted|cried|yelled|whispered|called|murmured|muttered|explained|added|continued|thought|screamed|repeated|laughed|sighed";
// Set phrases inside a sentence, said in plainer English. Found by comparing the Turkish of both ways (December 2026).
const EN_EASY = [
  [/\b(Mr|Mrs|Ms|Dr)\. (?=\p{Lu})/gu, "$1 "], // the dot looks like the end of a sentence
  [/\b([Yy])ou guys(?:['’]re| are)\b/g, "$1ou are"], [/\b(are|do|did|have|can|will|were) you guys\b/gi, "$1 you"], [/\b([Yy])ou guys\b/g, "$1ou"],
  [/\bthat (?:you|one) couldn['’]t see (?:a thing|anything)\b/g, "that nothing could be seen"],
  [/\bwithout turning (?:around|round|back)\b/g, "without looking back"],
  [/^Did you do (your|the) homework\b/, "Have you done $1 homework"], [/\b(have|has|had) (?:still )?to shop\b/g, "$1 to go shopping"],
  [/\bheart (?:was quickly beating|beat quickly|was beating quickly|beated quickly|was pounding quickly|was knocking fast|knocked quickly|beat fast)\b/g, "heart was beating fast"],
  [/\b(shaking|trembling|shivering) (?:in|from) (?:the )?cold\b/g, "$1 with cold"], [/\bwas shivering(?=[.,])/g, "was shivering with cold"],
  [new RegExp(`\\b((?:${THINGS})s?\\b [^,.;]+? (?:was|is|were|are|looked|seemed)) ((?:very |so |quite |really |too )?)old\\b(?! (?:man|woman|lady|people|enough))(?!-)`, "g"), "$1 $2ancient"],
  [/^(He|She) was (?:being )?laughed at by (everyone|everybody|all|the \w+)\b/, (m, a, b) => `${b === "all" ? "Everyone" : b[0].toUpperCase() + b.slice(1)} laughed at ${a === "He" ? "him" : "her"}`],
  [/\b(?:didn['’]t|couldn['’]t|did not|could not) (?:bring|get) (?:out )?(?:a|any|a single|one) words?(?: out)?\b/g, "couldn't say a word"],
  [/\b(couldn['’]t|could not|can['’]t) think of (his|her|the|your|my|their) (name|word)\b/g, "$1 remember $2 $3"],
  [/\b(slammed|closed|shut|locked|slams|closes|shuts) the door behind (?:him|her|them|me|us|you|himself|herself)\b/g, "$1 the door"],
  [/\b(?:set|put|lit) (?:himself|herself|myself|themselves)(?: on fire)?(?: to| with)? (a|an|another|the|one|his|her) (cigar|cigarette|pipe)\b/g, "lit $1 $2"], [/\b(?:set|sets|setting) fire to (a|an|another|the|one|his|her) (cigar|cigarette|pipe|candle|lamp)\b/g, "lit $1 $2"], [/\bput (a|another) (cigar|cigarette) on (?:himself|herself|myself)\b/g, "lit $1 $2"],
  [/\bheard (a|two|three) shots?\b/g, (m, a) => `heard ${a === "a" ? "a gunshot" : a + " gunshots"}`], [/\b([Aa]) shot (?:rang out|fell|was fired|went off)\b/g, "$1 gunshot was heard"], [/\brevolver(s?)\b/g, "gun$1"], [/\b([Tt])he shot (hit|struck|killed)\b/g, "$1he bullet $2"],
  [/\b(at|until|till|since|before) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=\s*[.,;!?"”]|$)/g, "$1 $2 o'clock"],
  [/\b(takes?|took) after (his|her|my|their) (mother|father|grandfather|grandmother|parents|uncle|aunt)\b/g, (m, a, b, c) => `look${a === "takes" ? "s" : a === "took" ? "ed" : ""} like ${b} ${c}`],
  [/\b(?:let|had) the (doctor|police|priest) come\b/g, "called a $1"], [/\bIt rang the doorbell\b/g, "The doorbell rang"], [/\bIt (?:knocked|was knocking)(?: on the door| at the door)?(?=[.,])/g, "Someone knocked on the door"], [/\b(?:there was|there came) a knock (?:on|at) the door\b/gi, "someone knocked on the door"],
  [/^It['’]s a (?:shame|pity) (?:that )?/, "Unfortunately, "], [/^(["“]?)I['’]m afraid (?:that )?(?=(?:I|we) (?:can['’]t|cannot|don['’]t|have to|must|didn['’]t|couldn['’]t|won['’]t)\b)/, "$1Unfortunately, "],
  [/\b(was|were) just here\b/g, "$1 here a moment ago"], [/\b(?:went|paced|walked|ran|was walking|was pacing) (?:up and down|to and fro)\b/g, "walked back and forth"], [/^(He|She|I) came up with an idea(?=\.)/, (m, a) => `An idea came to ${{ He: "his", She: "her", I: "my" }[a]} mind`], [/\bmade an effort\b/g, "tried hard"], [/\bI(?:['’]ve| have) had enough of\b/g, "I am fed up with"], [/\b([Hh]e|[Ss]he)(?:['’]s| has) had enough of\b/g, "$1 is fed up with"], [/\b(I|[Hh]e|[Ss]he) had enough of\b/g, "$1 was fed up with"],
  [/\b([Ww]ho|[Ww]hat|[Ww]here|[Ww]hy|[Hh]ow) (?:on earth|in the world|the hell|the heck|the devil|in God['’]s name) /g, "$1 "], [/(\b(?:was|is|be)|['’]s) a piece of cake(?=[.,!?])/g, "$1 very easy"], [/\bfreezing(?=[.,!])/g, "very cold"], [/\bfreezing cold\b/g, "very cold"], [/\bwas at a loss for words\b/g, "didn't know what to say"], [/\bscared to death\b/g, "very scared"],
  [/\blooked at (him|her|me|them|us)(?:,)? (?:surprised|in surprise|with surprise|in astonishment|astonished|in amazement|amazed)\b/g, "looked at $1 in amazement"], [/\bwas ashamed(?=[.,])/g, "was very embarrassed"],
  [/\bturned red(?=[.,]| and| with)/g, (m, i, all) => (/\b(leaves|sky|water|light|traffic|sun|eyes|snow|screen|river)\b/.test(all) ? m : "blushed")], [/\b(gave a sigh|sighed)(?=,? (?:and|then))/g, "took a deep breath"], [/\bheaved a sigh\b/g, "took a deep breath"],
  [/\b(He|She|I|he|she) felt dizzy\b/g, (m, a, i) => `${{ He: "His", She: "Her", I: i ? "my" : "My", he: "his", she: "her" }[a]} head was spinning`], [/\b(made|makes|make) (him|her|me|them|us|you) (apologi[sz]e|confess|swear|admit|leave|pay|tell|go|stay|clean|write|read)\b/g, (m, a, b, c) => `${{ made: "forced", makes: "forces", make: "force" }[a]} ${b} to ${c}`], [/\bcrawled to (?=the|his|her|a)/g, "crawled towards "],
  [/\b([Ww])atch (your|his|her|my) (wallet|bag|money|step|head|purse|phone|back)\b/g, (m, a, b, c) => `${a === "W" ? "Be" : "be"} careful with ${b} ${c}`],
  [/\blights? burns\b/g, "light is on"], [/\blights? (is|was) burning\b/g, "light $1 on"], [/\blight burned\b/g, "light was on"],
  [/^(.{3,40}?) (?:has |had )?(?:made|got) (him|her) addicted(?=[.,]| to it)(?: to it)?/, (m, a, b) => `${b === "him" ? "He" : "She"} became addicted to ${/^(The|His|Her|This|That|My) /.test(a) ? a[0].toLowerCase() + a.slice(1) : a}`],
  [/^Don['’]t (?:leave|let|hang) your head (?:hanging|hang|down)\b/, "Don't be sad"], [/\bbeside (?:himself|herself|myself|themselves) with (?:rage|anger|fury)\b/g, "very angry"], [/\bbeside (?:himself|herself|myself|themselves) with (?:joy|happiness)\b/g, "overjoyed"], [/\bbeside (?:himself|herself|myself|themselves) with (?:fear|worry|grief)\b/g, "terrified"],
  [/\bburst into the (room|house|office|kitchen|hall)\b/g, "rushed into the $1"], [/\bburst out laughing\b/g, "started to laugh"], [/\b(hit|struck) (him|her|me) in the (left |right )?(temple|head|face|arm|leg|back|chest|neck|stomach|heart|shoulder|knee|eye)\b/g, (m, a, b, c, d) => `${a} ${{ him: "his", her: "her", me: "my" }[b]} ${c || ""}${d}`], [/\bnodded in agreement\b/g, "nodded"], [/\bmumbled something\b/g, "muttered something"],
  [/(?:\b(?:are|is|am)|['’](?:re|s|m)) not (?:making|getting) (?:any )?(?:progress|further|anywhere)\b/g, " can't go any further"],
  [/^(.{3,40}?) (?:has |had )?hooked (him|her)(?=\.)/, (m, a, b) => `${b === "him" ? "He" : "She"} became addicted to ${/^(The|His|Her|This|That|My) /.test(a) ? a[0].toLowerCase() + a.slice(1) : a}`],
  [/^It (?:was|ran|went|got) (?:ice[- ]?)?cold down (his|her|my) (?:back|spine)\b/, (m, a) => `${{ his: "He", her: "She", my: "I" }[a]} got very scared`], [/\bkept (his|her|my|their) ears (?:shut|closed|covered)\b/g, "put $1 hands over $1 ears"], [/\bflinched\b/g, "was startled"], [/\bgetting on (my|his|her|our) nerves\b/g, (m, a) => `annoying ${{ my: "me", his: "him", her: "her", our: "us" }[a]}`],
  [/\b(He|She|I|he|she) (?:has |had |have )?lost the thread\b/g, (m, a) => `${a} forgot what ${a === "I" ? a : a.toLowerCase()} wanted to say`], [/\b(He|She|he|she)(?:['’]s| is) into (him|her|you|me)\b/g, "$1 likes $2"], [/\bturned pale\b/g, "got very pale"], [/\bgave (him|her|me|them|us) a dirty look\b/g, "looked at $1 angrily"],
  [/\bwas at (?:his|her|my) wit['’]?s['’]? end\b/g, "was desperate"], [/\bwas lost for words\b/g, "didn't know what to say"], [/\bshowed up late\b/g, "came late"],
  [/(^|, |\b(?:to|and|you|they|we|I|must|should|will) )bow(?=[.!,]|$)/g, "$1bow down"], [/\bset (?:himself|herself|themselves) on the way\b/g, "set out"], [/\b(It|it) is said that\b/g, "They say"],
  [new RegExp(`([?!,.]["”]) ((?:Mr\\.? |Mrs\\.? |Ms\\.? |Dr\\.? )?\\p{Lu}\\p{Ll}+|[Tt]he \\p{Ll}+) (${SAYS})(?=\\.$)`, "u"), (m, q, who, says) => (/^(He|She|They|We|It|I)$/.test(who) ? m : `${q} ${says} ${who}`)],
];
/** English (from the first step or from the book) made easier for the Turkish step: {text, quoted}. `source` is the German sentence, if there is one. */
export function easeEnglish(text, source = "") {
  if (source) {
    if (/^Sie \p{L}+n(?!\p{L})[^»«„“"?!]*\.$/u.test(source)) text = text.replace(/^You (?=(?:were|had|went|came|both|\w+ed)\b)/, "They "); // "Sie waren ein Paar."
    if (/(?<!\p{L})(sah|sahen|sieht|sehen|blickt|blickten?|schaut|schauten?|starrt|starrten?) (ihm|ihr|ihnen|mir|uns)(?: lange| noch| traurig| schweigend)* nach(?!\p{L})/u.test(source)) text = text.replace(/\b(?:looked|stared|gazed) (?:after|at) (him|her|them|me|us)\b/, "watched $1 leave").replace(/\b(?:looks|stares|gazes) (?:after|at) (him|her|them|me|us)\b/, "watches $1 leave").replace(/(?:\bis|['’]s) (?:looking|staring|gazing) (?:after|at) (him|her|them|me|us)\b/, " watches $1 leave");
    if (/(?<!\p{L})zog(en)? sich (?:\p{L}+ )*um(?!\p{L})/u.test(source)) text = text.replace(/\b(He|She|They|I|he|she|they) changed(?! \p{L}*(?:clothes|into))/u, (m, a) => `${m} ${{ he: "his", she: "her", they: "their", i: "my" }[a.toLowerCase()]} clothes`);
    if (/(?<!\p{L})während(?!\p{L})/u.test(source)) text = text.replace(/^((?:The|He|She|They|We|I|It|His|Her|My|Our|Their) [^,.;"“]{5,60}?),? while ([^,.;"“]{6,60})\.$/, (m, a, b) => `While ${b}, ${a.startsWith("I ") ? a : a[0].toLowerCase() + a.slice(1)}.`);
    if (/(?<!\p{L})nett/u.test(source)) text = text.replace(/\b(is|was|are|were|very|so) nice\b/g, "$1 kind");
  }
  const inner = QUOTED.exec(text);
  const easy = EN_EASY.reduce((t, [a, b]) => t.replace(a, b), (inner ? inner[1] : text).trim())
    .replace(/\b([Gg])o on(?=\s*[?.!,"”]|\s*$)/g, (m, g) => (g === "G" ? "Continue" : "continue"))
    .replace(/^You want to ([^?.!]*\?)/, "Do you want to $1")
    .replace(new RegExp(`\\bhalf past ${EN_HOUR}\\b`, "gi"), (m, h) => `${hour(h)}:30`)
    .replace(new RegExp(`\\b(five|ten|twenty) (past|after|to) ${EN_HOUR}\\b(?! \\p{L}+s\\b)`, "giu"), (m, n, w, h) => clock(hour(h), /to/i.test(w) ? -MIN[n.toLowerCase()] : MIN[n.toLowerCase()]))
    .replace(new RegExp(`\\b(?:a )?quarter (past|after|to) ${EN_HOUR}\\b`, "gi"), (m, w, h) => (/to/i.test(w) ? `${before(hour(h))}:45` : `${hour(h)}:15`))
    .replace(/\b([Oo])verseer(s?)\b/g, (m, o, s) => (o === "O" ? "Supervisor" : "supervisor") + s);
  return { text: easy, quoted: !!inner };
}
// Words the Turkish step takes in the wrong sense: [only if the English has this, this Turkish, becomes this].
const cased = (word) => (m, ...a) => (m[0] === m[0].toLocaleLowerCase("tr") ? word : word[0].toLocaleUpperCase("tr") + word.slice(1)).replace(/\$(\d)/g, (x, n) => a[n - 1] ?? "");
const TR_FIX = [
  [/\b(Mr|Mrs|Ms|Miss)\b/, /(?<!\p{L})(Bay|Bayan)\. (?:[-–] )?(?=\p{Lu})/gu, "$1 "],
  [/\b(his|her|my|the|your) (left |right )?temples?\b/, /(?<!\p{L})tapına(k|ğ)(?=\p{L}*)/giu, cased("şaka$1")], // Schläfe, not a building
  [/\bbench\b/, /(?<!\p{L})yedek kulübesin(de|den|in)(?!\p{L})/giu, (m, a) => cased({ de: "bankta", den: "banktan", in: "bankın" }[a])(m)], [/\bbench\b/, /(?<!\p{L})yedek kulübesine(?!\p{L})/giu, cased("banka")], [/\bbench\b/, /(?<!\p{L})yedek kulübesi(?!\p{L})/giu, cased("bank")],
  [/\bamaze|\bsurpris/, /(?<!\p{L})sürpriz(?:le| bir şekilde| içinde)(?!\p{L})/giu, cased("şaşkınlıkla")],
  [/\broll(s|ed|ing)? (his|her|my|their) eyes\b/, /yuvarl(adı|adım|adılar|amıştı|ıyor|ıyordu|ar)(?!\p{L})/gu, (m, a) => "devir" + { adı: "di", adım: "dim", adılar: "diler", amıştı: "mişti", ıyor: "iyor", ıyordu: "iyordu", ar: "ir" }[a]],
  [/\bskip(s|ped|ping)? (?:the )?(school|class|classes)\b/, /(okul|ders)(\p{L}*) (sık sık )?atl(ar|adı|ıyor|adılar|ıyordu|ıyorlar)(?!\p{L})/giu, (m, a, b, c, d) => `${a}${b} ${c || ""}as${{ ar: "ar", adı: "tı", ıyor: "ıyor", adılar: "tılar", ıyordu: "ıyordu", ıyorlar: "ıyorlar" }[d]}`],
  [/\bbraking\b/, /(?<!\p{L})frenleme olmadan(?!\p{L})/giu, cased("fren yapmadan")], [/\bstartled\b/, /(?<!\p{L})ürkmüştü(?!\p{L})/giu, cased("irkildi")],
  [/\bglared at\b/, /göz dikti/gu, "öfkeyle baktı"], [/\bface (?:turned|went|was) red\b/, /kırmızıya döndü|kırmızı oldu/gu, "kızardı"], [/\bsat down at the (?:kitchen )?table\b/, /masa(?:nın (?:üstüne|üzerine)|da) oturdu/gu, "masaya oturdu"],
  [/\bsigh/, /(?<!\p{L})(?:içti|İçti)(?!\p{L})/gu, (m) => (m[0] === "i" ? "iç çekti" : "İç çekti")], [/\bguilty conscience\b/, /suçlu bir vicdanı vardı/giu, cased("vicdan azabı çekiyordu")],
  [/^["“]?Did you (?!yourself)/, /(?<!\p{L})sen mi (\p{L}+[dt][ıiuü])n\?/giu, (m, a) => `${a}n m${/[ıi]$/.test(a) ? a.at(-1) : a.at(-1)}?`],
  [/\bold\b/, /(?<!\p{L})(ev|araba|kitap|bina|kilise|kale|şehir|kasaba|köy|köprü|kapı|ağaç|masa|okul|gemi|otel|kulübe|çiftlik)(\p{L}{0,3}) (çok |oldukça |biraz )?yaşlı(?!\p{L})/giu, (m, a, b, c) => `${a}${b} ${c || ""}eski`],
];
/** The Turkish without the dialogue dash the model likes to add, and with the quotation marks back. `english` is the sentence it was made from. */
export function finishTurkish(text, quoted, source = "", english = "") {
  let t = /^\s*[-–—]/.test(source) ? text.trim() : text.trim().replace(/^[-–]\s+/, "");
  if (/\b(scared|afraid|frightened)\?/i.test(english)) t = t.replace(/\b[Kk]or(?:kt|ktun)? (?:korkuyor )?m[uı](?:sun)?\?/u, (m) => (m[0] === "K" ? "Korkuyor musun?" : "korkuyor musun?"));
  if (/\bshook (his|her|my|their) heads?\b/i.test(english) && !/iki yana/.test(t)) t = t.replace(/(^|\P{L})(başı(?:nı|mı)|kafası(?:nı|mı)) salla/iu, "$1$2 iki yana salla");
  t = t.replace(/((?:ceket|palto|mont|gömle|pantolon|ayakkabı|elbise|kaza|çora|pijama)\p{L}*) tak(tı|tım|tılar|ıyor)(?!\p{L})/iu, (m, a, e) => `${a} giy${{ tı: "di", tım: "dim", tılar: "diler", ıyor: "iyor" }[e]}`);
  for (const [en, find, put] of TR_FIX) if (en.test(english)) t = t.replace(find, put);
  // "O köpekten korkuyor" could be "that dog": Turkish leaves the "he" away. Not in "O bir öğretmen", "O da", "O zaman".
  if (/^["“”'‘]?(he|she)\b/i.test(english) && !/\bth(at|en)\b/i.test(english)) t = t.replace(/^(["“]?)O,? (?!(?:bir|da|de|zaman|kadar|an|anda|gün|gece|yüzden|halde|sırada|ise|değil|mu|muydu)(?!\p{L}))(\p{L})/u, (m, q, c) => q + c.toLocaleUpperCase("tr"));
  if (/^["“”'‘]?(he|she)\b/i.test(english) && !/\b(it was|himself|herself|that)\b/i.test(english)) t = t.replace(/^(["“]?\p{Lu}[^,]*[ıiuü]) o (\p{L}+[.!])$/u, "$1 $2"); // "Silahını o çekti." would mean that nobody else did
  t = t.replace(/(?<!\p{L})(\p{L}{2,}[aeıioöuü][^aeıioöuü\s\P{L}][ıiuü]) \1(?!\p{L})/giu, "$1"); // "okulu okulu bıraktı", but not "hızlı hızlı"
  return quoted && t ? `“${t}”` : t;
}
/** Names keep their dots: the first step writes "Müller" as "Mueller". */
export function dots(text, source) {
  for (const [name] of source.matchAll(/\p{Lu}\p{Ll}*[äöüß]\p{Ll}*/gu)) {
    const flat = name.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
    if (flat !== name) text = text.replace(new RegExp(`(?<!\\p{L})${flat}`, "gu"), name);
  }
  return text;
}

// »Keine Ahnung«, sagte er: the part between the marks is a set phrase. The rest is translated with a simple word in its place.
const TAGGED = /^\s*([»„“"«])([^»«„“”"]{2,60})([«“”"»])(,? ?)(\p{Ll}[^»«„“”":]{3,80}[.!])\s*$/u;
const STAND_IN = { de: { ".": "Nein", "?": "Warum?", "!": "Nein!" }, en: { ".": "No", "?": "Why?", "!": "No!" } }, FOUND = { tr: { ".": /Hayır/, "?": /Neden\s*\?/, "!": /Hayır\s*!/ }, en: { ".": /No(?=[,.])/, "?": /Why\?/, "!": /No!/ } };

/** The whole way from one language to another. `step(pair, text)` asks the translator, e.g. step("de-en", "Hallo"). Used by js/engine.js and the tests. */
export async function easeTranslate(text, from, to, route, step) {
  if (from === "de") { const who = speaker(text, to); if (who) return `${who.label} ${await easeTranslate(who.rest, from, to, route, step)}`; }
  const german = from === "de" ? easeGerman(text) : "";
  const set = phrase(text, from, to) || (german && phrase(german, from, to));
  if (set) return set;
  const tag = from !== "tr" && TAGGED.exec(text), hit = tag && phrase(from === "de" ? easeGerman(tag[2]) : tag[2].replace(/,$/, ""), from, to);
  if (hit) {
    const mark = /[?!]$/.exec(hit)?.[0] || ".", stand = STAND_IN[from][mark];
    const out = await easeTranslate(`${tag[1]}${stand}${from === "en" && mark === "." ? "," : ""}${tag[3]}${from === "en" ? " " : ", "}${tag[5]}`, from, to, route, step);
    if (FOUND[to][mark].test(out)) return out.replace(FOUND[to][mark], () => hit.replace(/\.$/, ""));
  }
  let out = text, english = "";
  for (const pair of route) {
    if (pair === "en-tr") {
      const e = easeEnglish(out, from === "de" ? text : ""); english = e.text;
      out = finishTurkish(undouble(await step(pair, e.text), text), e.quoted, text, e.text);
    } else if (pair === "de-en") out = noAm(undouble(await step(pair, german), text), text);
    else out = undouble(await step(pair, out), text);
  }
  if (to === "tr") {
    if (from === "de") out = rightYou(out, text, english);
    else if (politeEnglish(text)) out = isCommand(english) ? commandSiz(toSiz(out, english), english) : toSiz(out, english);
  }
  return from === "de" ? dots(nameBack(out, text), text) : out;
}
