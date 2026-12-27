// node tools/test-siz.mjs: "du" stays "sen", "Sie" and "ihr" become "siz"
import assert from "node:assert/strict"; import { rightYou, address, politeEnglish, toSiz, toSen, isCommand } from "../js/siz.js";
// German | English of the first step | Turkish of the second step | what it should be
const CASES = `
Können Sie mir helfen?|Can you help me?|Bana yardım eder misin?|Bana yardım eder misiniz?
Was wollen Sie?|What do you want?|Ne istiyorsun?|Ne istiyorsunuz?
Wo waren Sie gestern Abend?|Where were you last night?|Dün gece neredeydin?|Dün gece neredeydiniz?
Ich verstehe Sie nicht.|I don't understand you.|Seni anlamıyorum.|Sizi anlamıyorum.
Haben Sie meinen Bruder gesehen?|Have you seen my brother?|Kardeşimi gördün mü?|Kardeşimi gördünüz mü?
Sie sind ein guter Mensch.|You're a good person.|Sen iyi bir insansın.|Siz iyi bir insansınız.
Sie haben recht, Herr Lehrer.|You're right, Teacher.|Haklısın, öğretmen.|Haklısınız, öğretmen.
Ist das Ihr Haus?|Is this your house?|Burası senin evin mi?|Burası sizin eviniz mi?
Wie heißen Sie?|What's your name?|Adın ne?|Adınız ne?
Sie müssen sofort nach Hause gehen.|You have to go home right now.|Şu anda eve gitmelisin.|Şu anda eve gitmelisiniz.
Haben Sie keine Angst?|Aren't you afraid?|Korkmuyor musun?|Korkmuyor musunuz?
Kommen Sie herein!|Come in!|İçeri gel!|İçeri gelin!
Warten Sie einen Augenblick.|Wait a moment.|Bir dakika bekle.|Bir dakika bekleyin.
Gehen Sie nach Hause!|Go home!|Eve git!|Eve gidin!
Sagen Sie mir die Wahrheit.|Tell me the truth.|Bana doğruyu söyle.|Bana doğruyu söyleyin.
Ihr seid zu laut!|You're too loud!|Çok gürültülüsün!|Çok gürültülüsünüz!
Wo ist euer Lehrer?|Where is your teacher?|Öğretmenin nerede?|Öğretmeniniz nerede?
Geht nach Hause, Kinder!|Go home, kids!|Eve git çocuklar!|Eve gidin çocuklar!
Ihr habt mich belogen.|You lied to me.|Bana yalan söyledin.|Bana yalan söylediniz.
Wenn Sie wollen, können Sie bleiben.|If you want, you can stay.|Eğer istersen, kalabilirsin.|Eğer isterseniz, kalabilirsiniz.
Mach das Fenster auf!|Open the window!|Pencereyi açın!|Pencereyi aç!
Gib mir deine Hand.|Give me your hand.|Bana elini ver.|Bana elini ver.
Haben Sie keine Angst!|Don't be afraid!|Korkma!|Korkmayın!
Ich möchte, dass Sie bleiben.|I want you to stay.|Kalmanı istiyorum.|Kalmanızı istiyorum.
Sie sah die Frau an.|She looked at the woman.|Kadına baktı.|Kadına baktı.
Passen Sie auf Ihre Tasche auf.|Watch your bag.|Çantana dikkat et.|Çantanıza dikkat edin.
»Kommen Sie mit«, sagte der Polizist.|"Come with me," said the policeman.|"Benimle gel," dedi polis.|"Benimle gelin," dedi polis.
»Wer sind Sie?«, fragte er.|“Who are you?” he asked.|“Sen kimsin?” diye sordu.|“Siz kimsiniz?” diye sordu.
Kannst du mir bitte das Salz geben?|Can you give me the salt, please?|Bana tuzu verebilir misiniz, lütfen?|Bana tuzu verebilir misin, lütfen?
Warte mal!|Hold on!|Bekleyin!|Bekle!
Das geht dich nichts an.|That doesn't concern you.|Bu seni ilgilendirmez.|Bu seni ilgilendirmez.
Er ging ans Meer.|He went to the sea.|Denize gitti.|Denize gitti.
Lassen Sie ihn gehen!|Let him go!|Bırak gitsin!|Bırakın gitsin!
Du hast das Meer gesehen.|You saw the sea.|Denizi gördünüz.|Denizi gördün.
Sind Sie verletzt?|Are you hurt?|Yaralandın mı?|Yaralandınız mı?
Sie kommen mir bekannt vor.|You look familiar to me.|Bana tanıdık geliyorsun.|Bana tanıdık geliyorsunuz.
Komm, ich zeig's dir.|Come, I'll show you.|Gel, sana göstereyim.|Gel, sana göstereyim.
Er sagte, sie solle warten.|He told her to wait.|Ona beklemesini söyledi.|Ona beklemesini söyledi.
Herr Lutz, Sie werden sterben.|Mr. Lutz, you're going to die.|Bay Lutz, öleceksin.|Bay Lutz, öleceksiniz.
Was habt ihr gemacht?|What'd you do?|Ne yaptın siz?|Ne yaptınız siz?
Mario sagt, dass du noch nicht da bist.|Mario says you're not there yet.|Mario henüz orada olmadığını söylüyor.|Mario henüz orada olmadığını söylüyor.
Du hast ein Geschenk für mich.|You have a present for me.|Benim için bir hediyen var.|Benim için bir hediyen var.
Ihr Zug!|Your train!|Senin trenin!|Sizin treniniz!
Ihre schwere Stunde ist gekommen.|Your hard hour has come.|Senin zor saatin geldi.|Sizin zor saatiniz geldi.
Kümmern Sie sich um Ihre Seele.|Take care of your soul.|Ruhunuza dikkat edin.|Ruhunuza dikkat edin.
Beantwortet die Fragen.|Answer the questions.|Soruları cevapla.|Soruları cevaplayın.
Oh, pardon.|Oh, pardon.|Oh, affedin.|Oh, affedin.
Kommt von seiner Ruine.|Come from his ruin.|Onun yüzünden gel.|Onun yüzünden gel.
Bitte komm schnell!|Please come quickly!|Lütfen çabuk gelin!|Lütfen çabuk gel!
Wähle eine Waffe.|Choose a weapon.|Bir silah seçin.|Bir silah seç.
Seht euch das an!|Look at this!|Şuna bak!|Şuna bakın!
Robert kam herein.|Robert came in.|Robert içeri girdi.|Robert içeri girdi.
Kann ich Ihnen helfen, Frau Ill?|Can I help you, Ms. Bill?|Sana yardım edebilir miyim, Bayan Ill?|Size yardım edebilir miyim, Bayan Ill?
Die Mutter Ihres Vaters lebt noch?|Is your father's mother still alive?|Senin annenin annesi hala hayatta mı?|Sizin annenizin annesi hala hayatta mı?`.trim().split("\n").map((l) => l.split("|"));
let bad = 0;
for (const [de, en, tr, want] of CASES) { const got = rightYou(tr, de, en); if (got !== want) { bad++; console.log("✗", de, `(${address(de, en) || "?"}, command: ${isCommand(en)})\n   got `, got, "\n   want", want); } }
assert.equal(bad, 0);
assert.equal(politeEnglish("What do you want, sir?"), true); assert.equal(politeEnglish("I'll tell you all about it, Dana."), false); assert.equal(politeEnglish("Are you all right?"), false);
assert.equal(toSiz("Bırak gelsin, versin, otursun.", "Let him come."), "Bırak gelsin, versin, otursun.");
assert.equal(toSen("Denize gittiniz, henüz yalnızsınız."), "Denize gittin, henüz yalnızsın.");
assert.equal(isCommand("Nobody came."), false); assert.equal(isCommand("Writes in installments."), false); assert.equal(isCommand("Come with me!"), true);
console.log("siz: all passed", CASES.length);
