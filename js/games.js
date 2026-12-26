// The word games: quiz, match and type. app.js passes in its small helpers as `ui`.
import * as db from "./db.js";
import { isDue, schedule } from "./srs.js";
import { choices, judge, shuffle, clock } from "./gamelogic.js";

export const GAMES = [
  { id: "quiz", name: "Quiz", text: "Pick the right meaning. Wrong ones come back.", min: 4 },
  { id: "match", name: "Match", text: "Find the pairs as fast as you can.", min: 4 },
  { id: "type", name: "Type", text: "See the meaning, write the word.", min: 1 },
];
const KEYS = { de: "äöüß", tr: "çğıöşü", en: "" };

export function play(game, cards, set, ui) {
  const { h, icon, speak, view, setCleanup } = ui, hub = "#/play/" + encodeURIComponent(set.id);
  const wrap = h("div", { class: "wrap practice game" });
  view.append(wrap);
  let gone = false; const stops = [];
  setCleanup(() => { gone = true; stops.forEach((f) => f()); });
  const later = (f, ms) => { const t = setTimeout(() => { if (!gone) f(); }, ms); stops.push(() => clearTimeout(t)); };
  const top = (done, total, label) => h("div", { class: "fc-top" }, h("a", { class: "icon-btn", href: hub, "aria-label": "Leave the game", html: ui.closeIcon }),
    h("div", { class: "bar", role: "progressbar", "aria-label": "Progress", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": done }, h("span", { style: { width: (done / total) * 100 + "%" } })), h("span", { class: "num fine" }, label));
  const again = () => { wrap.remove(); stops.forEach((f) => f()); play(game, cards, set, ui); };
  const end = (title, text, missed) => {
    wrap.replaceChildren(h("div", { class: "game-end" }, h("h1", {}, title), h("p", { class: "lede" }, text),
      h("div", { class: "row-actions" }, h("button", { class: "btn primary", onclick: again }, "Play again"), h("a", { class: "btn", href: hub }, "Other games")),
      missed.length ? [h("h2", { class: "shelf-title" }, "Look at these again"), h("ul", { class: "classlist" }, missed.map((c) => h("li", {}, h("div", { class: "cw" }, h("b", { lang: c.lang }, c.front)), h("div", { class: "ct" }, h("span", { lang: c.target }, c.full)), h("button", { class: "icon-btn", "aria-label": `Read ${c.front} aloud`, html: ui.speakIcon, onclick: () => speak(c.front, c.lang) }))))] : null));
    wrap.querySelector("button").focus({ preventScroll: true });
  };

  if (game === "match") return match();
  // Quiz and Type: ten words; a wrong one returns a few questions later until it's right.
  const round = shuffle(cards).slice(0, 10), total = round.length, missed = new Set(), todo = [...round];
  let done = 0;
  const finish = () => { const ok = total - missed.size; end(ok === total ? "All correct!" : "Round finished", `${ok} of ${total} right the first time.`, [...missed]); };
  const settle = (card, right) => {
    todo.shift();
    if (right) done++; else { missed.add(card); todo.splice(Math.min(3, todo.length), 0, card); }
  };
  const next = () => (todo.length ? (game === "quiz" ? quiz : type)(todo[0]) : finish());
  const forward = () => h("button", { class: "btn primary big", onclick: next }, todo.length ? "Next" : "See the result");
  next();

  function quiz(card) {
    const flip = Math.random() < .35, ask = flip ? "back" : "front", side = flip ? "front" : "back"; // sometimes the other way round
    const lang = (s) => (s === "front" ? card.lang : card.target), opts = choices(card, cards, side);
    const result = h("div", { class: "game-result", "aria-live": "polite" });
    const buttons = opts.map((o) => h("button", { class: "answer", lang: lang(side), onclick: () => {
      const right = o === card;
      buttons.forEach((b, i) => { b.disabled = true; if (opts[i] === card) b.classList.add("right"); else if (opts[i] === o) b.classList.add("wrong"); });
      settle(card, right);
      if (right) { result.append(h("p", { class: "ok" }, "Correct")); later(next, 700); return; }
      result.append(h("p", {}, h("b", { lang: card.lang }, card.front), " means ", h("span", { lang: card.target }, card.full)), forward());
      result.lastChild.focus({ preventScroll: true });
    } }, o[side]));
    wrap.replaceChildren(top(done, total, `${done} of ${total}`),
      h("div", { class: "ask" }, h("p", { class: "fine" }, flip ? "Which word is it?" : "What does it mean?"), h("div", { class: "ask-word" }, h("h1", { lang: lang(ask) }, card[ask]), flip ? null : h("button", { class: "icon-btn", "aria-label": "Read aloud", html: ui.speakIcon, onclick: () => speak(card.front, card.lang) }))),
      h("div", { class: "answers" }, buttons), result);
  }

  function type(card) {
    const input = h("input", { class: "type-in", lang: card.lang, "aria-label": "Your answer", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: false, enterkeyhint: "done" });
    const result = h("div", { class: "game-result", "aria-live": "polite" });
    const check = h("button", { class: "btn primary big", type: "submit" }, "Check"), skip = h("button", { class: "btn ghost", type: "button", onclick: () => answer("") }, "I don't know");
    const keys = [...(KEYS[card.lang] || "")].map((k) => h("button", { class: "btn small key", type: "button", onclick: () => { input.setRangeText(k, input.selectionStart, input.selectionEnd, "end"); input.focus(); } }, k));
    async function answer(text) {
      if (input.disabled) return;
      const v = judge(text, card), right = v !== "wrong";
      input.disabled = true; check.remove(); skip.remove(); keys.forEach((k) => (k.disabled = true));
      input.classList.add(right ? "right" : "wrong");
      settle(card, right);
      result.append(h("p", { class: right ? "ok" : "" }, { right: "Correct", article: "The word is right, but watch the article:", almost: "Almost! It's spelled:", wrong: "The answer is:" }[v], v === "right" ? null : [" ", h("b", { lang: card.lang }, card.front)]), forward());
      result.lastChild.focus({ preventScroll: true });
      // Writing a word from memory counts as practising its flashcard, if the card is due.
      const w = card.word;
      if (w && isDue(w)) { w.srs = schedule(w.srs, right ? "good" : "again"); await db.put("words", w).catch(() => {}); }
    }
    wrap.replaceChildren(top(done, total, `${done} of ${total}`),
      h("div", { class: "ask" }, h("p", { class: "fine" }, `Write it in ${ui.langNames[card.lang] || "the original language"}${card.lang === "de" && /^(der|die|das) /.test(card.front) ? ", with der, die or das" : ""}`), h("h1", { class: "ask-meaning", lang: card.target }, card.full)),
      h("form", { class: "type-form", onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) answer(input.value); } }, input, keys.length ? h("div", { class: "keys" }, keys) : null, check, skip), result);
    input.focus({ preventScroll: true });
  }

  async function match() {
    const first = shuffle(cards)[0], pairs = shuffle(cards.filter((c) => c.lang === first.lang && c.target === first.target)).slice(0, 6);
    const kv = `match|${set.id}|${pairs.length}`, best = await db.kvGet(kv).catch(() => null);
    if (gone) return;
    const time = h("span", { class: "num match-time" }, "0.0 s"), missed = new Set();
    let start = 0, extra = 0, open = null, left = pairs.length, lock = false;
    const tick = setInterval(() => { if (start) time.textContent = clock(performance.now() - start + extra); }, 100);
    stops.push(() => clearInterval(tick));
    const tiles = shuffle(pairs.flatMap((c) => [[c, "front"], [c, "back"]])).map(([c, side]) => {
      const el = h("button", { class: "pair" + (c[side].length > 16 || /\S{10}/.test(c[side]) ? " long" : ""), lang: side === "front" ? c.lang : c.target, "aria-pressed": "false" }, c[side]);
      el.addEventListener("click", () => {
        if (lock) return;
        start ||= performance.now();
        if (open?.el === el) { el.setAttribute("aria-pressed", "false"); open = null; return; }
        el.setAttribute("aria-pressed", "true");
        if (!open) { open = { el, c, side }; return; }
        const a = open; open = null;
        if (a.c === c) {
          for (const x of [a.el, el]) { x.classList.add("gone"); x.disabled = true; }
          if (--left) return;
          clearInterval(tick);
          const ms = Math.round(performance.now() - start + extra), record = !best || ms < best;
          if (record) db.kvSet(kv, ms).catch(() => {});
          later(() => end(record && best ? "New record!" : "Done!", `${clock(ms)} for ${pairs.length} pairs.${best ? ` Your best ${record ? "was" : "is"} ${clock(best)}.` : ""}`, [...missed]), 450);
          return;
        }
        // A wrong pair costs one second.
        extra += 1000; missed.add(a.c); missed.add(c); lock = true;
        for (const x of [a.el, el]) x.classList.add("wrong");
        later(() => { for (const x of [a.el, el]) { x.classList.remove("wrong"); x.setAttribute("aria-pressed", "false"); } lock = false; }, 550);
      });
      return el;
    });
    wrap.classList.add("wide");
    wrap.replaceChildren(h("div", { class: "fc-top" }, h("a", { class: "icon-btn", href: hub, "aria-label": "Leave the game", html: ui.closeIcon }), time, h("span", { class: "fine match-best" }, best ? `Best ${clock(best)}` : "A wrong pair costs 1 second")),
      h("div", { class: "pairs" }, tiles));
  }
}
