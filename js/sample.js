// Short original texts, written for Leselupe, so the app can be tried without a book. A line starting with "# " is a chapter title.
const text = (id, lang, level, title, body) => ({ id: "sample-" + id, lang, level, title, author: "Leselupe, " + level, blocks: body.trim().split("\n").map((s) => (s.startsWith("# ") ? { h: 1, s: s.slice(2) } : { h: 0, s })) });

export const SAMPLES = [
  text("bus", "de", "A1", "Der falsche Bus", `
Heute ist Montag. Deniz steht um sieben Uhr auf und trinkt schnell einen Tee. Die Schule beginnt um acht Uhr.
An der Haltestelle kommt ein Bus. Deniz ist müde und liest die Nummer nicht. Er steigt ein und setzt sich ans Fenster.
Nach zehn Minuten sieht er das Meer. „Das ist komisch“, denkt er. „Meine Schule liegt nicht am Meer!“
Neben ihm sitzt eine alte Frau mit einem kleinen Hund. Deniz fragt sie: „Entschuldigung, fährt dieser Bus zur Schule?“
Die Frau lacht. „Nein, mein Junge. Dieser Bus fährt zum Hafen.“
Deniz steigt aus und ruft seine Lehrerin an. „Guten Morgen, Frau Berger. Ich bin im falschen Bus. Ich komme heute später.“
„Das ist schon gut“, sagt Frau Berger. „Aber bring mir bitte einen Simit mit!“`),
  text("suppe", "de", "A2", "Omas Suppe", `
Am Samstag war Elif allein zu Hause. Ihre Eltern arbeiteten, und ihr Bruder spielte Fußball. Sie hatte Hunger, aber der Kühlschrank war fast leer.
Da fiel ihr die Linsensuppe ihrer Großmutter ein. „Das kann nicht so schwer sein“, dachte sie und rief Oma an.
„Du brauchst Linsen, eine Zwiebel, eine Karotte und ein bisschen Salz“, erklärte Oma. „Und Geduld. Geduld ist das Wichtigste.“
Elif schnitt die Zwiebel und musste weinen. Dann kochte sie alles in einem großen Topf. Während die Suppe kochte, schaute sie kurz auf ihr Handy. Aus fünf Minuten wurden vierzig.
Plötzlich roch es seltsam. Elif rannte in die Küche. Die Suppe war so dick geworden, dass der Löffel darin stehen blieb.
Am Abend probierte die ganze Familie. Niemand sagte etwas. Schließlich lächelte ihr Vater und meinte: „Das ist die beste Suppe, die ich je mit einer Gabel gegessen habe.“`),
  text("schluessel", "de", "A2", "Der Schlüssel im Sand", `
In den Sommerferien fuhr Jonas mit seiner Familie an die Ostsee. Am dritten Tag fand er am Strand einen alten Schlüssel. Er war schwer, rostig und so lang wie seine Hand.
„Vielleicht gehört er zu einer Schatzkiste“, sagte seine kleine Schwester Mia.
Jonas glaubte nicht an Schätze, aber neugierig war er trotzdem. Sie fragten im Hotel, im Café und bei der Polizei. Niemand kannte den Schlüssel.
Am letzten Tag besuchten sie den Leuchtturm. Neben der Tür hing ein Schild: „Wegen verlorenem Schlüssel seit 1987 geschlossen.“
Jonas und Mia sahen sich an. Langsam steckte er den Schlüssel in das Schloss und drehte ihn um. Es knackte laut, und die Tür ging auf.
Von oben konnten sie die ganze Küste sehen. „Siehst du“, flüsterte Mia, „es war doch ein Schatz.“`),
  text("nachricht", "de", "B1", "Eine Nachricht um Mitternacht", `
Kurz vor Mitternacht leuchtete Leylas Handy auf. Die Nummer kannte sie nicht. „Ich habe deinen Rucksack“, stand da. „Morgen, 16 Uhr, vor der Bibliothek.“
Leyla setzte sich im Bett auf. Sie hatte ihren Rucksack am Nachmittag in der Straßenbahn vergessen. Darin waren nicht nur ihre Bücher, sondern auch das Heft, in das sie seit zwei Jahren Geschichten schrieb. Noch nie hatte sie jemandem davon erzählt.
Am nächsten Tag stand sie schon um halb vier vor der Bibliothek. Je länger sie wartete, desto nervöser wurde sie. Was, wenn jemand das Heft gelesen hatte?
Um Punkt vier kam ein Junge auf sie zu, den sie vom Sehen kannte. Er ging in die Parallelklasse und redete selten. Verlegen hielt er ihr den Rucksack hin.
„Deine Nummer stand vorne im Heft“, sagte er. „Ich wollte wirklich nur nachsehen, wem es gehört. Aber dann habe ich weitergelesen.“
Leyla spürte, wie sie rot wurde. „Und?“, fragte sie leise.
„Die Geschichte mit dem Uhrmacher hört mitten im Satz auf“, antwortete er. „Ich konnte die ganze Nacht nicht schlafen. Du musst mir sagen, wie sie ausgeht.“`),
  text("handy", "de", "B1", "Eine Woche ohne Handy", `
# Die Wette
„Das schaffst du nie“, sagte Can, als Lena in der Pause erklärte, sie werde eine Woche lang auf ihr Handy verzichten. Genau deshalb musste sie es versuchen.
Am ersten Tag griff sie ständig in die leere Hosentasche. An der Haltestelle wusste sie nicht, wohin mit ihren Händen. Alle anderen schauten auf ihre Bildschirme, und Lena schaute alle anderen an.
# Die Mitte
Am dritten Tag verpasste sie eine Verabredung, weil die Gruppe den Treffpunkt im Chat geändert hatte. Sie stand eine halbe Stunde im Regen und war kurz davor aufzugeben.
Stattdessen ging sie nach Hause und fand im Regal einen Roman, den sie zum Geburtstag bekommen hatte. Als sie zum ersten Mal wieder auf die Uhr sah, war es dunkel.
# Das Ende
Am Sonntagabend schaltete sie das Handy wieder ein. 412 Nachrichten warteten auf sie. Lena las die ersten zwanzig und stellte fest, dass keine davon wichtig gewesen war.
„Gewonnen“, schrieb sie Can. Dann legte sie das Handy in die Schublade, denn ihr fehlten noch dreißig Seiten.`),
  text("uhr", "de", "B1", "Die Uhr am See", `
# Erstes Kapitel
Am Ufer des Sees stand ein kleines Haus mit grünen Fensterläden. Dort wohnte seit vielen Jahren der Uhrmacher Anton Keller, ein stiller Mann, der lieber zuhörte als redete.
Jeden Morgen öffnete er um sieben Uhr seine Werkstatt. Er stellte den Kaffee auf den Tisch, legte seine Werkzeuge in eine gerade Reihe und wartete, bis die ersten Kunden kamen.
An einem nebligen Dienstag trat ein Mädchen ein, das er noch nie gesehen hatte. Sie trug einen nassen Mantel und hielt eine alte Taschenuhr in der Hand, als wäre sie aus Glas.
„Sie ist stehen geblieben“, sagte das Mädchen leise. „Mein Großvater hat sie mir geschenkt, kurz bevor er gestorben ist. Können Sie sie reparieren?“
Anton nahm die Uhr vorsichtig entgegen und öffnete den Deckel. Auf der Innenseite war ein Name eingraviert, den er kannte: es war sein eigener.
# Zweites Kapitel
Lange sagte er nichts. Draußen fuhr ein Boot über den See, und der Nebel löste sich langsam auf, als hätte jemand einen Vorhang zur Seite geschoben.
„Diese Uhr habe ich vor fünfzig Jahren gebaut“, erklärte er schließlich. „Es war meine erste Arbeit als Lehrling. Ich dachte, sie sei längst verloren.“
Das Mädchen sah ihn überrascht an. Dann erzählte sie, dass ihr Großvater oft von einem jungen Uhrmacher gesprochen habe, der ihm in einem harten Winter geholfen hatte.
Anton arbeitete den ganzen Tag an der Uhr. Er reinigte jedes Zahnrad, ersetzte die müde Feder und stellte die Zeiger auf die richtige Zeit.
Als die Sonne unterging, tickte die Uhr wieder. Das Mädchen wollte bezahlen, doch Anton schüttelte den Kopf. „Manche Dinge kommen zurück, damit man sich erinnert“, sagte er und lächelte zum ersten Mal seit langer Zeit.`),
  text("stadt", "de", "B2", "Die Stadt der Katzen", `
Wer Istanbul verstehen will, sollte nicht mit den Palästen beginnen, sondern mit den Katzen. Sie liegen auf Motorrädern, schlafen in Schaufenstern und sitzen in Cafés, als hätten sie reserviert.
Niemand weiß genau, wie viele es sind. Manche Schätzungen sprechen von mehr als hunderttausend. Sicher ist nur, dass die meisten von ihnen keinem Menschen gehören und dennoch selten hungern, weil ganze Straßen sich gemeinsam um sie kümmern.
Vor vielen Haustüren stehen Schalen mit Wasser und Futter, im Winter kommen kleine Holzhütten dazu. Wer eine schlafende Katze von einem Stuhl vertreibt, muss mit vorwurfsvollen Blicken rechnen, und zwar nicht nur von der Katze.
Natürlich gibt es auch Kritik. Verletzte Tiere brauchen Pflege, und nicht jeder möchte sein Mittagessen teilen. Trotzdem würden wohl nur wenige bestreiten, dass die Stadt ohne ihre Katzen ärmer wäre.
Vielleicht liegt es daran, dass sie etwas können, was den Menschen in einer Millionenstadt oft schwerfällt: mitten im Lärm stehen bleiben, sich in die Sonne setzen und so tun, als hätte man alle Zeit der Welt.`),
  text("umbrella", "en", "A2", "The Yellow Umbrella", `
It was raining when Tom left the library. He had no umbrella, so he waited under the roof and looked at the grey street.
An old man stopped next to him and held out a bright yellow umbrella. "Take it," he said. "Give it to somebody else when the rain stops."
Tom wanted to say thank you, but the man was already walking away, wet and happy.
Tom walked home. The rain stopped at the corner of his street, so he looked for somebody who needed the umbrella. Nobody did. The sun was out now.
He put it next to the door and forgot about it. Three weeks later, it rained again. A girl was standing at the bus stop with her school books under her jacket.
Tom crossed the street and smiled. "Take it," he said. "But there is one rule."`),
  text("letter", "en", "B1", "The Last Letter", `
Nora had worked at the post office for only two weeks when she found the letter. It had fallen behind a wooden shelf, and the stamp on it was older than she was.
The address was still easy to read: Mr. Samuel Reed, 14 Harbour Lane. Nora knew the house. She passed it every morning on her bike, and there was always a light in the kitchen window.
"You could just throw it away," said her colleague. "Nobody is waiting for a letter after forty years."
But Nora couldn't stop thinking about it. After work she rode to Harbour Lane and knocked. A tall man with white hair opened the door and looked at the envelope for a long time.
"This is my brother's handwriting," he said at last. "We had a terrible argument, and I believed he had never written to me."
He read the letter twice. Then he picked up the phone, put it down again, and turned to Nora. "Would you mind staying for a minute?" he asked. "I don't think I can make this call alone."`),
  text("quiet", "en", "B2", "The Quietest Room", `
Somewhere beneath an ordinary office building there is a room so quiet that visitors can hear their own heartbeat. Its walls are covered with long wedges of foam, which swallow every sound before it can return.
Engineers use rooms like this to test microphones and loudspeakers. Visitors, however, usually come for a different reason: they want to know how long they can bear the silence.
At first, most people find it relaxing. After a few minutes, though, they begin to notice noises they have ignored their entire lives, such as the blood moving through their ears or the faint creak of a shoulder.
What makes the experience so strange is not that there is nothing to hear, but that you yourself become the loudest thing in the room.
When the door finally opens, the corridor outside seems almost unbearably noisy. Someone is typing, a lift is humming, a phone rings twice. Many visitors stop there for a moment and simply listen, as though the everyday world had been switched on just for them.`),
];
