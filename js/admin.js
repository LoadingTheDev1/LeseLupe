// The admin page (#/admin): log in, put a book online for everyone, replace or remove one. app.js passes in its helpers as `ui`.
import { importFile, buildSections, onlyPages } from "./importers.js";
import { previews } from "./pages.js";
import { recognize } from "./recognize.js";
import { countWords } from "./text.js";
import * as online from "./online.js";

export async function renderAdmin(ui) {
  const { h, view, dialog, toast, busy, catalog, shelves, langNames } = ui;
  const wrap = h("div", { class: "wrap admin" });
  view.append(wrap);
  const fail = async (e) => { busy(null); if (e.code === "login") { toast(e.message, "error"); await draw(); } else await dialog("That didn't work", h("p", {}, e.message), [{ label: "OK", class: "primary" }]); };
  const field = (label, el) => h("label", { class: "field" }, h("span", {}, label), el);
  let grade = shelves.some((s) => s.id === ui.shelf) ? ui.shelf : shelves[0].id;
  await draw();

  async function draw() {
    if (!online.BOOKS_URL) return wrap.replaceChildren(h("h1", {}, "Admin"), h("p", {}, "The book server isn't connected yet."));
    if (!online.loggedIn()) return loginForm();
    wrap.replaceChildren(h("h1", {}, "Admin"), h("p", { class: "fine" }, "Loading…"));
    try { await online.refreshBooks(true); const info = await online.adminInfo(); list(await online.knownBooks(), info.permissions, info.translations); } catch (e) {
      if (e.code === "login") return loginForm();
      wrap.replaceChildren(h("h1", {}, "Admin"), h("p", { class: "error" }, e.message), h("button", { class: "btn", onclick: draw }, "Try again"));
    }
  }

  function loginForm() {
    const pw = h("input", { type: "password", autocomplete: "current-password", required: true }), err = h("p", { class: "error", "aria-live": "polite" }), go = h("button", { class: "btn primary", type: "submit" }, "Log in");
    wrap.replaceChildren(h("h1", {}, "Admin"), h("p", { class: "lede" }, "Log in to put books online for everyone."),
      h("form", { class: "fields admin-login", onsubmit: async (e) => {
        e.preventDefault(); go.disabled = true; err.textContent = "";
        try { await online.login(pw.value); await draw(); } catch (x) { err.textContent = x.message; go.disabled = false; pw.select(); }
      } }, field("Password", pw), err, go));
    pw.focus({ preventScroll: true });
  }

  // New sentences translated today. The free allowance starts again at midnight UTC, which is shown in local time.
  function usage(tr) {
    const reset = new Date(); reset.setUTCHours(24, 0, 0, 0);
    const min = Math.max(1, Math.ceil((reset - Date.now()) / 60000)), left = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
    const n = (x) => x.toLocaleString("en");
    return h("section", { class: "card pad" }, h("h2", { class: "shelf-title" }, "AI translations"),
      h("p", {}, h("strong", {}, `${n(tr.today)} of ${n(tr.perDay)}`), " new sentences used today"),
      h("div", { class: "bar" }, h("span", { style: { width: Math.min(100, (100 * tr.today) / tr.perDay) + "%" } })),
      h("p", {}, `Resets at ${reset.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, in ${left}`),
      h("p", { class: "fine" }, `${n(tr.saved)} sentences saved in total. Saved sentences don't count again, and the books built into the app (Emilia Galotti, Der zerbrochene Krug) aren't counted here.`));
  }

  // Every book of one grade: the school list first, then other books the admin added to it.
  function list(books, allowed, tr) {
    const schoolBook = (id) => catalog.books.find((c) => c.id === id), gradeOf = (b) => schoolBook(b.catalogId)?.grade || b.grade;
    const line = (title, author, lang, state, buttons) => h("li", { class: "admin-row" }, h("div", {}, h("strong", { lang }, title), h("p", { class: "fine" }, author), state), h("div", { class: "row-actions" }, buttons));
    const onlineRow = (b) => line(b.title, b.author, b.lang, [h("p", { class: "admin-on" }, `Online for everyone, ${b.pages ? b.pages + " original pages" : b.words.toLocaleString("en") + " words"}`), h("p", { class: "fine" }, "Permission: " + (allowed[b.id] || "not noted"))],
      [h("button", { class: "btn small", "aria-label": `Change the file of ${b.title}`, onclick: () => choose({ old: b }) }, "Change file"), h("button", { class: "btn small danger", "aria-label": `Remove ${b.title}`, onclick: () => remove(b) }, "Remove")]);
    const missing = (c) => line(c.title, c.author, c.lang, h("p", { class: "fine" }, c.bundled ? "Already built into the app" : "Not online: students add their own copy"),
      h("button", { class: "btn small primary", "aria-label": `Add a file for ${c.title}`, onclick: () => choose({ school: c }) }, c.bundled ? "Use my file" : "Add file"));
    const body = h("div"), tabs = h("div", { class: "chips admin-grades", role: "group", "aria-label": "Grade" });
    const show = () => {
      tabs.replaceChildren(...shelves.map((s) => h("button", { class: "btn small" + (s.id === grade ? " primary" : ""), "aria-pressed": String(s.id === grade), onclick: () => { grade = s.id; show(); } }, `${s.name} (${books.filter((b) => gradeOf(b) === s.id).length})`)));
      const here = books.filter((b) => gradeOf(b) === grade), rows = [];
      for (const c of catalog.books.filter((x) => x.grade === grade)) { const mine = here.filter((b) => b.catalogId === c.id); rows.push(...(mine.length ? mine.map(onlineRow) : [missing(c)])); }
      rows.push(...here.filter((b) => !schoolBook(b.catalogId)).map(onlineRow));
      body.replaceChildren(rows.length ? h("ul", { class: "admin-list" }, rows) : h("p", {}, "Nothing here yet."),
        h("p", {}, h("button", { class: "btn", onclick: () => choose({}) }, "Add a book that isn't on the list")));
    };
    show();
    wrap.replaceChildren(h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Admin"), h("p", { class: "fine" }, "Files you add here are public: anyone who opens Leselupe can read them. The number shows how many are online.")),
      h("button", { class: "btn", onclick: () => { online.logout(); loginForm(); } }, "Log out")), tr ? usage(tr) : "", tabs, body);
  }

  function choose({ old, school }) {
    const input = h("input", { type: "file", accept: ".epub,.pdf,.txt,application/epub+zip,application/pdf,text/plain", hidden: true });
    input.addEventListener("change", async () => {
      const f = input.files[0]; input.remove();
      if (!f) return;
      busy(`Reading ${f.name}…`);
      try { const book = await importFile(f, (m) => busy(m), { pages: true }); busy(null); form(book, f.name, old, school); } catch (e) { await fail(e); }
    });
    wrap.append(input); input.click();
  }

  function form(book, fileName, old, school) {
    const front = book.blocks.slice(0, 120).map((b) => b.s).join("\n").slice(0, 8000);
    const seen = recognize(catalog.books, { fileName, title: book.title, author: book.author, front });
    const c = old ? catalog.books.find((x) => x.id === old.catalogId) : school || seen, wanted = old || school;
    const mixUp = seen && c && seen !== c ? h("p", { class: "error" }, `Check the file: it looks like “${seen.title}”, not “${wanted?.title || c.title}”.`) : null;
    const words = book.blocks.reduce((n, b) => n + countWords(b.s), 0), sections = buildSections(book.blocks);
    const title = h("input", { required: true, maxlength: 200, value: old?.title || c?.title || book.title }), author = h("input", { maxlength: 200, value: old?.author ?? c?.author ?? book.author });
    const lang = h("select", {}, Object.entries(langNames).map(([k, v]) => h("option", { value: k, selected: k === (old?.lang || c?.lang || book.lang) }, v)));
    const shelf = h("select", {}, shelves.map((s) => h("option", { value: s.id, selected: s.id === (c?.grade || old?.grade || grade) }, s.name)));
    const which = h("select", {}, h("option", { value: "" }, "Not on a school list"), catalog.grades.map((g) => h("optgroup", { label: g.name }, catalog.books.filter((x) => x.grade === g.id).map((x) => h("option", { value: x.id, selected: x === c }, x.title)))));
    which.addEventListener("change", () => { const x = catalog.books.find((y) => y.id === which.value); if (x) { title.value = x.title; author.value = x.author; lang.value = x.lang; shelf.value = x.grade; } shelf.disabled = !!x; });
    shelf.disabled = !!c;
    const proof = h("input", { maxlength: 400, placeholder: "Who allowed it, and when" }), proofField = h("div", { hidden: true }, field("Who gave the permission?", proof));
    const radio = (value, label) => h("label", { class: "admin-choice" }, h("input", { type: "radio", name: "allowed", value, required: true, onchange: () => { proofField.hidden = value !== "written"; proof.required = value === "written"; } }), h("span", {}, label));
    const go = h("button", { class: "btn primary", type: "submit" }, old ? "Replace for everyone" : "Put online for everyone");
    const f = h("form", { class: "fields", onsubmit: async (e) => {
      e.preventDefault();
      const how = f.elements.allowed.value; go.disabled = true; busy("Putting the book online…");
      try {
        const data = await online.pack({ blocks: book.blocks });
        if (data.length > online.MAX_DATA) throw new Error("This book is too big to put online.");
        // A PDF that is too big can still go online as text, if it has text to read.
        const file = book.pdf && (onlyPages(book, lang.value) || book.pdf.byteLength <= online.MAX_PDF) ? { ...await online.sendPdf(book.pdf, (p) => busy(`Uploading the pages, ${Math.round(p * 100)}%`)), pages: book.pageCount } : {};
        await online.publish({ ...(old ? { id: old.id } : {}), title: title.value.trim(), author: author.value.trim(), lang: lang.value, grade: shelf.value, catalogId: which.value || null, words, permission: how === "free" ? "Free to share (copyright ended or open licence)" : proof.value.trim(), data, ...file });
        busy(null); toast(`“${title.value.trim()}” is online for everyone.`); grade = shelf.value; await draw();
      } catch (x) { go.disabled = false; await fail(x); }
    } }, field("School book", which), field("Title", title), field("Author", author), field("Language of the text", lang), field("Show in", shelf),
      h("fieldset", {}, h("legend", {}, "Why may this book be public?"), radio("free", "The copyright has ended (the author, and any translator, died more than 70 years ago) or it has an open licence"), radio("written", "The publisher allowed in writing that anyone on the internet can read it"), proofField),
      h("div", { class: "row-actions" }, go, h("button", { class: "btn", type: "button", onclick: draw }, "Cancel")));
    const info = h("p", { class: "fine" }), look = h("div");
    let turn = 0;
    const showLook = async () => {
      const only = onlyPages(book, lang.value), pages = only || (book.pdf && book.pdf.byteLength <= online.MAX_PDF), mine = ++turn;
      const count = `${book.pageCount} ${book.pageCount === 1 ? "page" : "pages"}`, asText = `${words.toLocaleString("en")} words, ${sections.length} ${sections.length === 1 ? "chapter" : "chapters"}`;
      info.textContent = `${fileName}: ` + (only ? `${count}, shown as in the PDF` : pages ? `${count}, ${asText}` : asText + (book.pdf ? `. The PDF is over ${online.MAX_PDF / 1e6} MB, so only its text goes online.` : ""));
      const shots = h("div", { class: "admin-pages" }, h("p", { class: "fine" }, "Drawing the pages…"));
      look.replaceChildren(...(pages ? [h("h2", { class: "shelf-title" }, "How the pages look"), h("p", { class: "fine" }, lang.value === "tr" ? "Turkish PDFs are shown as they are, without translation." : only ? "This PDF is a scan, so students see its pages but can't tap words." : "Students can tap words on these pages, or switch to the text below."), shots] : []),
        ...(only ? [] : [h("h2", { class: "shelf-title" }, "How the text looks"), h("p", { class: "fine" }, "Three places in the book. If the text is scrambled here, it will be scrambled for students too."),
          h("div", { class: "admin-sample", lang: book.lang }, [0, .4, .8].map((at) => h("div", {}, book.blocks.slice(Math.floor(book.blocks.length * at)).slice(0, 4).map((b) => h("p", { class: b.h ? "head" : "" }, b.s.length > 320 ? b.s.slice(0, 320) + "…" : b.s)))))]));
      if (!pages) return;
      try { const got = await previews(book.pdf.slice(0), [1, Math.ceil(book.pageCount * .4), Math.ceil(book.pageCount * .8)]); if (mine === turn) shots.replaceChildren(...got); } catch (e) { if (mine === turn) shots.replaceChildren(h("p", { class: "error" }, "The pages of this PDF can't be drawn.")); }
    };
    lang.addEventListener("change", showLook); which.addEventListener("change", showLook);
    wrap.replaceChildren(h("h1", {}, old ? "Change the file" : "Check the book"), info, mixUp || "", f, look);
    showLook();
    window.scrollTo(0, 0);
  }

  async function remove(b) {
    const ok = await dialog("Remove this book for everyone?", h("p", {}, `“${b.title}” disappears from every device the next time Leselupe opens with internet. Students keep their saved words but lose their place in the book.`), [{ label: "Cancel" }, { label: "Remove for everyone", value: "yes", class: "primary danger-fill" }]);
    if (ok !== "yes") return;
    busy("Removing…");
    try { await online.takeOffline(b.id); busy(null); toast(`“${b.title}” is offline.`); await draw(); } catch (e) { await fail(e); }
  }
}
