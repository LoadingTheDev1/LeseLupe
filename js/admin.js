// The admin page (#/admin): log in, put a book online for everyone, replace or remove one. app.js passes in its helpers as `ui`.
import { importFile, buildSections } from "./importers.js";
import { recognize } from "./recognize.js";
import { countWords } from "./text.js";
import * as online from "./online.js";

export async function renderAdmin(ui) {
  const { h, view, dialog, toast, busy, catalog, shelves, langNames } = ui;
  const wrap = h("div", { class: "wrap admin" });
  view.append(wrap);
  const fail = async (e) => { busy(null); if (e.code === "login") { toast(e.message, "error"); await draw(); } else await dialog("That didn't work", h("p", {}, e.message), [{ label: "OK", class: "primary" }]); };
  const field = (label, el) => h("label", { class: "field" }, h("span", {}, label), el);
  await draw();

  async function draw() {
    if (!online.BOOKS_URL) return wrap.replaceChildren(h("h1", {}, "Admin"), h("p", {}, "The book server isn't connected yet."));
    if (!online.loggedIn()) return loginForm();
    wrap.replaceChildren(h("h1", {}, "Admin"), h("p", { class: "fine" }, "Loading…"));
    try { await online.refreshBooks(true); list(await online.knownBooks(), await online.permissions()); } catch (e) {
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

  function list(books, allowed) {
    const row = (b) => h("li", { class: "admin-row" }, h("div", {}, h("strong", { lang: b.lang }, b.title), h("p", { class: "fine" }, [b.author, shelves.find((s) => s.id === b.grade)?.name, `${b.words.toLocaleString("en")} words`].filter(Boolean).join(", ")), h("p", { class: "fine" }, "Permission: " + (allowed[b.id] || "not noted"))),
      h("div", { class: "row-actions" }, h("button", { class: "btn small", "aria-label": `Replace ${b.title}`, onclick: () => choose(b) }, "Replace"), h("button", { class: "btn small danger", "aria-label": `Remove ${b.title}`, onclick: () => remove(b) }, "Remove")));
    wrap.replaceChildren(h("div", { class: "head-row" }, h("div", {}, h("h1", {}, "Admin"), h("p", { class: "fine" }, "Books here are public: anyone who opens Leselupe can read them.")),
      h("div", { class: "row-actions" }, h("button", { class: "btn primary", onclick: () => choose() }, "Put a book online"), h("button", { class: "btn", onclick: () => { online.logout(); loginForm(); } }, "Log out"))),
      h("h2", { class: "shelf-title" }, `Online for everyone (${books.length})`), books.length ? h("ul", { class: "admin-list" }, books.map(row)) : h("p", {}, "Nothing yet. Pick a PDF, EPUB or TXT to start."));
  }

  function choose(old) {
    const input = h("input", { type: "file", accept: ".epub,.pdf,.txt,application/epub+zip,application/pdf,text/plain", hidden: true });
    input.addEventListener("change", async () => {
      const f = input.files[0]; input.remove();
      if (!f) return;
      busy(`Reading ${f.name}…`);
      try { const book = await importFile(f, (m) => busy(m)); busy(null); form(book, f.name, old); } catch (e) { await fail(e); }
    });
    wrap.append(input); input.click();
  }

  function form(book, fileName, old) {
    const front = book.blocks.slice(0, 120).map((b) => b.s).join("\n").slice(0, 8000);
    const c = old ? catalog.books.find((x) => x.id === old.catalogId) : recognize(catalog.books, { fileName, title: book.title, author: book.author, front });
    const words = book.blocks.reduce((n, b) => n + countWords(b.s), 0), sections = buildSections(book.blocks);
    const title = h("input", { required: true, maxlength: 200, value: old?.title || c?.title || book.title }), author = h("input", { maxlength: 200, value: old?.author ?? c?.author ?? book.author });
    const lang = h("select", {}, Object.entries(langNames).map(([k, v]) => h("option", { value: k, selected: k === (old?.lang || c?.lang || book.lang) }, v)));
    const grade = h("select", {}, shelves.map((s) => h("option", { value: s.id, selected: s.id === (old?.grade || c?.grade || "other") }, s.name)));
    const which = h("select", {}, h("option", { value: "" }, "Not on a school list"), catalog.grades.map((g) => h("optgroup", { label: g.name }, catalog.books.filter((x) => x.grade === g.id).map((x) => h("option", { value: x.id, selected: x === c }, x.title)))));
    which.addEventListener("change", () => { const x = catalog.books.find((y) => y.id === which.value); if (x) { title.value = x.title; author.value = x.author; lang.value = x.lang; grade.value = x.grade; } grade.disabled = !!x; });
    grade.disabled = !!c;
    const proof = h("input", { maxlength: 400, placeholder: "Who allowed it, and when" }), proofField = h("div", { hidden: true }, field("Who gave the permission?", proof));
    const radio = (value, label) => h("label", { class: "admin-choice" }, h("input", { type: "radio", name: "allowed", value, required: true, onchange: () => { proofField.hidden = value !== "written"; proof.required = value === "written"; } }), h("span", {}, label));
    const go = h("button", { class: "btn primary", type: "submit" }, old ? "Replace for everyone" : "Put online for everyone");
    const f = h("form", { class: "fields", onsubmit: async (e) => {
      e.preventDefault();
      const how = f.elements.allowed.value; go.disabled = true; busy("Putting the book online…");
      try {
        const data = await online.pack({ blocks: book.blocks });
        if (data.length > online.MAX_DATA) throw new Error("This book is too big to put online.");
        await online.publish({ ...(old ? { id: old.id } : {}), title: title.value.trim(), author: author.value.trim(), lang: lang.value, grade: grade.value, catalogId: which.value || null, words, permission: how === "free" ? "Free to share (copyright ended or open licence)" : proof.value.trim(), data });
        busy(null); toast(`“${title.value.trim()}” is online for everyone.`); await draw();
      } catch (x) { go.disabled = false; await fail(x); }
    } }, field("School book", which), field("Title", title), field("Author", author), field("Language of the text", lang), field("Show in", grade),
      h("fieldset", {}, h("legend", {}, "Why may this book be public?"), radio("free", "The copyright has ended (the author, and any translator, died more than 70 years ago) or it has an open licence"), radio("written", "The publisher allowed in writing that anyone on the internet can read it"), proofField),
      h("div", { class: "row-actions" }, go, h("button", { class: "btn", type: "button", onclick: draw }, "Cancel")));
    wrap.replaceChildren(h("h1", {}, old ? "Replace a book" : "Check the book"), h("p", { class: "fine" }, `${fileName}: ${words.toLocaleString("en")} words, ${sections.length} ${sections.length === 1 ? "chapter" : "chapters"}`), f,
      h("h2", { class: "shelf-title" }, "How the text looks"), h("p", { class: "fine" }, "Three places in the book. If the text is scrambled here, it will be scrambled for students too."),
      h("div", { class: "admin-sample", lang: book.lang }, [0, .4, .8].map((at) => h("div", {}, book.blocks.slice(Math.floor(book.blocks.length * at)).slice(0, 4).map((b) => h("p", { class: b.h ? "head" : "" }, b.s.length > 320 ? b.s.slice(0, 320) + "…" : b.s))))));
    window.scrollTo(0, 0);
  }

  async function remove(b) {
    const ok = await dialog("Remove this book for everyone?", h("p", {}, `“${b.title}” disappears from every device the next time Leselupe opens with internet. Students keep their saved words but lose their place in the book.`), [{ label: "Cancel" }, { label: "Remove for everyone", value: "yes", class: "primary danger-fill" }]);
    if (ok !== "yes") return;
    busy("Removing…");
    try { await online.takeOffline(b.id); busy(null); toast(`“${b.title}” is offline.`); await draw(); } catch (e) { await fail(e); }
  }
}
