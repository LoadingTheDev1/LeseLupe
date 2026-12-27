# Leselupe

**Alman Liseliler için, Alman Liselilerden.**

A free reading app for the German, English and Turkish books we read at school. Tap a word to see its meaning, save it, and practise it later. It runs in the browser on iPad, phone and laptop, and works offline.

Live: https://loadingthedev1.github.io/LeseLupe/

Made by [LoadingTheDev1](https://github.com/LoadingTheDev1).

Unofficial student project. No ads, no payments, no tracking, no accounts.

## What it does

- **Library**: one tab per grade (Hazırlık to 12. Sınıf) with the books on the school list. Import your own PDF, EPUB or TXT and it goes to the right tab. *Emilia Galotti* and *Der zerbrochne Krug* are included because they're in the public domain.
- **Site language**: Turkish by default, English in Settings. The English text in the code is the key; the Turkish text is in `js/i18n.js`. `node tools/test-i18n.mjs` finds texts without a Turkish version.
- **Tap a word**: base form, meanings in Turkish (the default) or English, separable verbs (*geht … ab → abgehen*), compound words and Turkish endings. Uncertain results are marked as a best guess.
- **Typos**: if a word is unknown, the dictionary suggests what may be meant. The text of a book is never changed.
- **Translate a sentence**: on the device, after one download of 15 to 40 MB.
- **Words**: saved with their sentence and book. Search, sort into lists, export as CSV.
- **Flashcards**: words come back after longer and longer breaks.
- **Word games**: Quiz, Match (against the clock) and Type, with your own words, one book's words or a class word list.
- **Class word lists**: for *Emilia Galotti*, *Der Richter und sein Henker* and *Kindred*. These are first drafts that no teacher has checked yet.
- **Free books**: search Project Gutenberg.
- **Stats, themes, text size, read-aloud, backup and restore**.

It can't read scanned PDFs (pages that are pictures) or copy-protected EPUBs, and it says so when you try.

## Install it on an iPad or phone

- **iPad and iPhone**: open the site in Safari, tap *Share*, then *Add to Home Screen*.
- **Android**: open it in Chrome, open the menu, then *Install app*.

The dictionary (about 11 MB) downloads by itself the first time the app is opened. For sentences, open *Settings → Offline* and download the translation you need. Make a backup now and then: if the browser's data is deleted, your books and words go with it.

## Privacy

Books you import, words, progress and settings stay in the browser on your device and are never uploaded.

Data leaves the device only in these cases:

- The library asks our book server which books are online for everyone, and downloads one when you open it. The server keeps no logs of this.
- You tap a word or ask for a sentence in Turkish or English. This is on by default. The sentence goes to our server at Cloudflare, is translated there by an AI model and is saved for everyone, without who asked. A single word is only sent when the dictionary doesn't know it or you ask whether its meaning is wrong. A random number from your device is used to count the daily limit. It is stored only as a fingerprint that changes every day and is deleted the next day.
- You open a book from *Free books*. The search list comes with the app; the book itself is passed on from Project Gutenberg by the book server.
- The AI can't answer, for example because the daily limit is used up. Your device then asks [MyMemory](https://mymemory.translated.net), which gets the sentence and sees your internet address, but not your name. When the free part of your connection is used up, the app adds the email address of this project, not yours. Languages our server doesn't translate go to MyMemory the same way when the device has no translator for them. The same goes for single words. The app reports only the number of characters to the server, so the admin page can show how much of the daily amount is used.
- You tap a word in a book that isn't German, English or Turkish. The word is looked up on Wiktionary.

## Translated sentences

The model on the device goes through English and is often wrong in Turkish. `js/ease.js` helps it with set phrases and plainer wording, and `js/siz.js` puts "sen" or "siz" back, because English only has "you" (tests: `tools/test-engine.mjs`, `tools/test-siz.mjs`). It is still weaker than an AI model, so the book server (`server/books/worker.js`, `POST /translate`) uses Gemma 4 on Cloudflare Workers AI. It keeps every sentence, so each one is translated once. Words come from the dictionary. Only when it has no meaning in the chosen language does `POST /word` ask the AI, with the word alone, and the answer is kept for everyone. Limits a day: 150 new sentences and 200 new words a device, 3,000 words and 6,500 of both in total (constants in the file). Tries that fail are not counted; `node tools/test-usage.mjs` checks this without using the AI. After that MyMemory steps in (`js/mymemory.js`). Only its machine translation is used, because anyone can add translations there and some are obscene. Every device asks it directly, with 5,000 characters a day for each internet connection. After that the app adds an email, which gives 50,000 a day to everyone together (at most 5,000 of them for one device). The server hands the email out when the AI can't answer: run `npx wrangler@4.60.0 secret put MYMEMORY_EMAIL` in `server/books`. It isn't in the code, but anyone who looks at the app's traffic can see it, so use a throwaway address. Our server can't ask MyMemory itself: MyMemory answers requests from Cloudflare with "403 Forbidden" (tested on 27 December 2026). When that is used up too, or offline, the app uses the model on the device. The admin page shows how many were used. The `.tr.json` and `.en.json` files in `books/` hold finished translations of a whole book (`"translations"` in `data/catalog.json`). Both books were translated by AI (*Emilia Galotti* was also corrected line by line by a second AI); no teacher has checked them.

## Copyright rule

**Never put a copyrighted book in this repository**, not even for a short time. Every student imports their own copy. Word lists may contain single words and translations, not passages from the book. `.gitignore` blocks PDF and EPUB files as a safety net.

## Publish it with GitHub Pages

1. Put all files in a public repository, with `index.html` at the top level.
2. Open *Settings → Pages*. Choose *Deploy from a branch*, then `main` and `/ (root)`.
3. After a minute or two the site is at `https://<your-name>.github.io/<repo>/`.

**For every update**, raise `VERSION` at the top of `sw.js` (for example `leselupe-v5`). If you add a file the app needs offline, add it to `SHELL` in the same file.

**Run it on your computer:** `node tools/serve.mjs 8000`, then open http://localhost:8000. Opening `index.html` directly doesn't work.

## Change books and word lists

- **Books per grade**: edit `data/catalog.json`.
- **A new word list**: copy a file in `data/wordlists/`, name it after the book's `id` in the catalog, set `"words": true` for that book, and add the file to `SHELL` in `sw.js`.

## Files

```
index.html, css/app.css   page and styles
js/app.js                 all screens
js/importers.js           PDF, EPUB and TXT to paragraphs
js/recognize.js           matches an imported file to the school list
js/lemma.js, dictionary.js   base forms and the offline dictionary
js/engine.js, translate.js   sentence translation (mymemory.js: the backup for the AI)
js/spell.js, fix.js       typo correction, with word lists from tools/build-spell.py
js/common.js              hand-written meanings for the most common words (corrects FreeDict)
js/everyday.js            hand-written meanings for everyday words and slang
js/games.js, gamelogic.js    the word games
js/admin.js, online.js      the admin page, and books that are online for everyone
js/srs.js                 when a flashcard comes back
js/share.js, textwords.js     share links for texts, and the word list of a text
js/db.js                  storage on the device (IndexedDB)
sw.js                     offline support
data/                     school list, word lists, dictionary
models/                   translation models
tools/                    scripts that build the data, and tests (node tools/test-*.mjs)
speedtest.html            measures translation speed on a device
```

## Admin page

At `#/admin` (link in Settings, under About) the admin logs in and puts books online for everyone. **These books are public: anyone on the internet can read them.** So only add books whose copyright has ended, or that the publisher allowed in writing to be public. The page asks for this each time and notes the answer.

The admin's device turns the PDF into text, and that text goes to the server. PDFs are shown as their real pages, so the PDF itself is uploaded too, in pieces of 0.75 MB (up to 45 MB per book; the free database holds 500 MB) (`server/books/`, a Cloudflare Worker with a D1 database). First setup, from the folder `server/books`:

1. `npx wrangler@4.60.0 d1 create leselupe-books`, then put the `database_id` it shows into `wrangler.jsonc`.
2. `npx wrangler@4.60.0 d1 execute leselupe-books --remote --file schema.sql`
3. `npx wrangler@4.60.0 deploy`
4. `npx wrangler@4.60.0 secret put ADMIN_PASSWORD` and type a password of at least 12 characters. The same command changes it later, which also logs everyone out.
5. Only for a database made before 27 December 2026: `npx wrangler@4.60.0 d1 execute leselupe-books --remote --file upgrade-pages.sql`, once.
6. Put the address of the server into `BOOKS_URL` in `js/online.js`.

EPUB chapters come from the book's table of contents, then from headings and styles; PDF chapters from bookmarks and big letters (`js/importers.js`, `buildSections`). Books that students import themselves are never uploaded. PDFs open on their real pages, where German and English words can be tapped (`js/pages.js`, `js/pagetext.js`), with a button to switch to the text. All books turn like a real book, one page upright and two on wide screens; text (EPUB, TXT, text view) is laid out in pages first. Pages flip by swiping, tapping beside the text or the arrow keys (`js/flip.js`). The built-in *Emilia Galotti* gets its pages from `pages` in `data/catalog.json`; that PDF was typeset for this app from the public-domain text. *Der zerbrochne Krug* works the same way: its text is in `tools/krug.txt`, and `python tools/build-krug.py` makes the text and the pages from it. Changing the text changes the sentences, so their translations have to be updated too.

## Ideas for version 2

Sharing student texts by link (built, but switched off with `TEXTS_ON` in `js/app.js`), a public list of texts that everyone sees (this needs a server and someone who checks the texts), and OCR for scans. None of this is built yet.

## Sources and licences

| What | Source | Licence |
|---|---|---|
| *Emilia Galotti* (Lessing, 1772) | [Project Gutenberg 9108](https://www.gutenberg.org/ebooks/9108), without its header, footer and notes | Public domain |
| *Der zerbrochne Krug* (Kleist, 1811) | [DraCor](https://dracor.org), checked against the [first print of 1811](https://de.wikisource.org/wiki/Der_zerbrochne_Krug) on Wikisource. The longer twelfth scene ("Variant") follows the text put online by Michael Mandelartz, Meiji University | Public domain (DraCor: CC0) |
| Book lists | [Alman Lisesi 2026/2027](https://www.ds-istanbul.net/kitap-listesi), titles and authors only | |
| German and Turkish dictionary | [Wiktionary](https://en.wiktionary.org) via [kaikki.org](https://kaikki.org) | CC BY-SA 4.0 |
| Turkish translations of words | [FreeDict](https://freedict.org) deu-tur, eng-tur | GPL 2 or later |
| Common words for typo correction | taken from the vocabularies of the Mozilla models | MPL 2.0 |
| Translation models | [Mozilla](https://github.com/mozilla/translations) | MPL 2.0 |
| Translation engine | [Bergamot](https://github.com/browsermt/bergamot-translator) 0.4.9 | MPL 2.0 |
| PDF reading | [pdf.js](https://mozilla.github.io/pdf.js/) | Apache 2.0 |
| EPUB reading | [JSZip](https://stuk.github.io/jszip/) | MIT or GPL 3 |
| Fonts | [Literata](https://github.com/googlefonts/literata), [IBM Plex Sans](https://github.com/IBM/plex), [Barlow Condensed](https://github.com/jpt/barlow) | SIL OFL 1.1 |

The licence texts are next to the files they cover.
