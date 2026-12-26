# Leselupe

**Alman Liseliler için, Alman Liselilerden.**

A free reading app for the German, English and Turkish books we read at school. Tap a word to see its meaning, save it, and practise it later. It runs in the browser on iPad, phone and laptop, and works offline.

Live: https://loadingthedev1.github.io/LeseLupe/

Made by [LoadingTheDev1](https://github.com/LoadingTheDev1).

Unofficial student project. No ads, no payments, no tracking, no accounts.

## What it does

- **Library**: one tab per grade (Hazırlık to 12. Sınıf) with the books on the school list. Import your own PDF, EPUB or TXT and it goes to the right tab. *Emilia Galotti* is included because it's in the public domain.
- **Tap a word**: base form, meanings in Turkish (the default) or English, separable verbs (*geht … ab → abgehen*), compound words and Turkish endings. Uncertain results are marked as a best guess.
- **Typos**: if a word is unknown, the dictionary suggests what may be meant. The text of a book is never changed.
- **Translate a sentence**: on the device, after one download of 15 to 40 MB.
- **Ask AI** (needs internet): corrects a sentence, translates it and explains one mistake. It appears once the server below is connected.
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
- You tap *Ask AI*. That one sentence goes through our small server to Cloudflare Workers AI, with a random number that limits how often one device can ask. The server keeps no logs or copies of it.
- You search or download from *Free books* (Project Gutenberg and Gutendex).
- You press *Translate online once* or turn on *Online translation* in Settings. The text goes to [MyMemory](https://mymemory.translated.net). If you enter an email there for a higher limit, it's sent to MyMemory too.
- You tap a word in a book that isn't German, English or Turkish. The word is looked up on Wiktionary.

## Copyright rule

**Never put a copyrighted book in this repository**, not even for a short time. Every student imports their own copy. Word lists may contain single words and translations, not passages from the book. `.gitignore` blocks PDF and EPUB files as a safety net.

## Publish it with GitHub Pages

1. Put all files in a public repository, with `index.html` at the top level.
2. Open *Settings → Pages*. Choose *Deploy from a branch*, then `main` and `/ (root)`.
3. After a minute or two the site is at `https://<your-name>.github.io/<repo>/`.

**For every update**, raise `VERSION` at the top of `sw.js` (for example `leselupe-v5`). If you add a file the app needs offline, add it to `SHELL` in the same file.

**Run it on your computer:** `node tools/serve.mjs 8000`, then open http://localhost:8000. Opening `index.html` directly doesn't work.

## The Ask AI server

`server/` holds a small Cloudflare Worker. It has no secret key: Cloudflare connects the AI itself. On the free plan it stops for the day when the free amount is used up, and nothing is charged. The app allows 20 answers per device and day (`AI_DAILY` in `js/ai.js`).

1. In the `server` folder, run `npx wrangler@4.60.0 login` and allow access in the browser.
2. Run `npx wrangler@4.60.0 deploy`. It prints an address ending in `.workers.dev`.
3. Put that address into `AI_URL` in `js/ai.js`. To switch the AI off again, make it empty.

If the site moves to another address, change `ORIGINS` in `server/worker.js`.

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
js/engine.js, translate.js   sentence translation
js/spell.js, fix.js       typo correction, with word lists from tools/build-spell.py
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

The admin's device turns the PDF into text; only the text goes to the server (`server/books/`, a Cloudflare Worker with a D1 database). First setup, from the folder `server/books`:

1. `npx wrangler@4.60.0 d1 create leselupe-books`, then put the `database_id` it shows into `wrangler.jsonc`.
2. `npx wrangler@4.60.0 d1 execute leselupe-books --remote --file schema.sql`
3. `npx wrangler@4.60.0 deploy`
4. `npx wrangler@4.60.0 secret put ADMIN_PASSWORD` and type a password of at least 12 characters. The same command changes it later, which also logs everyone out.
5. Put the address of the server into `BOOKS_URL` in `js/online.js`.

Books that students import themselves are never uploaded.

## Ideas for version 2

Sharing student texts by link (built, but switched off with `TEXTS_ON` in `js/app.js`), a public list of texts that everyone sees (this needs a server and someone who checks the texts), and OCR for scans. None of this is built yet.

## Sources and licences

| What | Source | Licence |
|---|---|---|
| *Emilia Galotti* (Lessing, 1772) | [Project Gutenberg 9108](https://www.gutenberg.org/ebooks/9108), without its header, footer and notes | Public domain |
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
