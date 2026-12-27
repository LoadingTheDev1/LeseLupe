// What makes the games fun: points, levels, a goal for the day, stars, confetti and small sounds.
// Points are kept on this device only.
import { T } from "./i18n.js";
import * as db from "./db.js";

export const GOAL = 300;
/** Level 2 needs 200 points, level 3 another 400, level 4 another 600 and so on. */
export function level(xp) {
  let n = 1;
  while (xp >= 200 * n) { xp -= 200 * n; n++; }
  return { n, into: xp, need: 200 * n };
}
/** Points for one answer. `combo` is how many were right in a row, this one included. */
export const points = (combo, repeated, base = 10) => (repeated ? 5 : base + 2 * Math.min(Math.max(combo - 1, 0), 5));
/** One to three stars: a finished round is always worth one. */
export const stars = (part) => (part >= 0.9 ? 3 : part >= 0.6 ? 2 : 1);

const dayOf = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
let chain = Promise.resolve();
export async function score() {
  await chain;
  const s = (await db.kvGet("points").catch(() => null)) || { xp: 0, day: "", today: 0 };
  return s.day === dayOf() ? s : { xp: s.xp, day: dayOf(), today: 0 };
}
/** Adds points one after the other, so quick answers don't overwrite each other. */
export function award(n) {
  chain = chain.then(async () => {
    const old = (await db.kvGet("points")) || { xp: 0 }, day = dayOf();
    await db.kvSet("points", { xp: old.xp + n, day, today: (old.day === day ? old.today : 0) + n });
  }).catch(() => {});
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function confetti(n = 70) {
  if (calm() || !document.body.animate) return;
  const box = document.createElement("div");
  box.className = "confetti"; box.setAttribute("aria-hidden", "true");
  document.body.append(box);
  const colors = ["#2f86ff", "#ffc83d", "#ff5d73", "#22b07d", "#9a5cf0"], w = innerWidth, down = innerHeight * 0.75;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i"), side = i % 2 ? 1 : -1, x = side * (Math.random() * w * 0.5), up = -(120 + Math.random() * 260), spin = Math.random() * 900 - 450;
    p.style.background = colors[i % colors.length];
    if (i % 3 === 0) p.style.borderRadius = "50%";
    box.append(p);
    p.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${x * 0.7}px,${up}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35, easing: "ease-in" }, { transform: `translate(${x}px,${down}px) rotate(${spin}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 900, easing: "ease-out", fill: "both" });
  }
  setTimeout(() => box.remove(), 2600);
}

let audio = null;
const TUNES = { right: [[660, 0], [880, 0.08]], wrong: [[220, 0], [185, 0.1]], win: [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]] };
export function sound(name) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    for (const [f, at] of TUNES[name]) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = name === "wrong" ? "sine" : "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.22);
    }
  } catch { /* no sound on this device */ }
}

const svg = (inner, box = 24) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${inner}</svg>`;
export const STAR = svg('<path fill="currentColor" d="M12 2.2l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.3l-6 3.3 1.3-6.7-5-4.7 6.8-.8z"/>');
export const FLAME = svg('<path fill="currentColor" d="M12.5 2c.6 3.6 5.5 6 5.5 11.500A6.2 6.2 0 0 1 12 20a6.2 6.2 0 0 1-6-6.500c0-2.7 1.5-4.3 2.6-5.8.4 1.5 1 2.3 2 2.800C10.3 7.5 10.8 4.3 12.5 2z"/>');
const cone = '<path fill="currentColor" d="M4 9.500h3.500L12 5.500v13l-4.5-4H4z"/>', line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"';
export const SOUND_ON = svg(`${cone}<path ${line} d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.500a8 8 0 0 1 0 11"/>`), SOUND_OFF = svg(`${cone}<path ${line} d="M16 9.500l5 5M21 9.500l-5 5"/>`);
/** The pictures on the game buttons. */
export const ART = {
  practice: svg('<rect x="17" y="9" width="36" height="46" rx="5" fill="#fff" opacity=".45" transform="rotate(12 35 32)"/><rect x="11" y="10" width="36" height="46" rx="5" fill="#fff"/><path d="M17 22h24" stroke="#0a58c2" stroke-width="4" stroke-linecap="round"/><path d="M17 33h24M17 42h15" stroke="#a9cdfa" stroke-width="4" stroke-linecap="round"/>', 64),
  quiz: svg('<g fill="#fff"><rect x="6" y="8" width="24" height="22" rx="6" opacity=".45"/><rect x="34" y="8" width="24" height="22" rx="6" opacity=".45"/><rect x="6" y="34" width="24" height="22" rx="6" opacity=".45"/><rect x="34" y="34" width="24" height="22" rx="6"/></g><path d="M40 45l5 5 8-9" fill="none" stroke="#7a35c9" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>', 64),
  match: svg('<rect x="5" y="12" width="28" height="32" rx="6" fill="#fff" opacity=".5" transform="rotate(-8 19 28)"/><rect x="29" y="20" width="28" height="32" rx="6" fill="#fff" transform="rotate(6 43 36)"/><path d="M43 43c-6-4-8-7-8-10a4.2 4.2 0 0 1 8-1.800A4.2 4.2 0 0 1 51 33c0 3-2 6-8 10z" fill="#0c7d5c"/>', 64),
  type: svg('<rect x="8" y="12" width="48" height="44" rx="9" fill="#fff" opacity=".45"/><rect x="8" y="7" width="48" height="42" rx="9" fill="#fff"/><text x="32" y="39" text-anchor="middle" font-family="Plex, sans-serif" font-weight="600" font-size="31" fill="#c7421a">ä</text>', 64),
};

/** Level and today's goal, shown above the games. */
export function scoreCard(h, s) {
  const l = level(s.xp), done = s.today >= GOAL;
  return h("div", { class: "score-card" },
    h("div", { class: "lvl", style: { "--p": (l.into / l.need) * 100 + "%" } }, h("b", {}, String(l.n))),
    h("div", { class: "score-text" },
      h("div", { class: "score-line" }, h("strong", {}, T("Level {0}", l.n)), h("span", { class: "num" }, done ? T("Goal for today reached! {0} points", s.today) : T("Today's goal: {0} of {1} points", s.today, GOAL))),
      h("div", { class: "goal" + (done ? " done" : "") }, h("span", { style: { width: Math.min(100, (s.today / GOAL) * 100) + "%" } })),
      h("span", { class: "fine num" }, T("{0} points to level {1}", l.need - l.into, l.n + 1))));
}

/** The end of a round: stars, points that count up, and the level bar filling. */
export function resultPanel(h, { title, text, star = 0, gained, now, loud }) {
  const before = level(now.xp - gained), after = level(now.xp), up = after.n > before.n, goal = now.today >= GOAL && now.today - gained < GOAL;
  const num = h("b", { class: "num" }, "+" + (calm() ? gained : 0)), fill = h("span", { style: { width: (up ? 0 : (before.into / before.need) * 100) + "%" } });
  const panel = h("div", { class: "win" },
    star ? h("div", { class: "stars", role: "img", "aria-label": T("{0} of 3 stars", star) }, [1, 2, 3].map((i) => h("span", { class: i <= star ? "on" : "", html: STAR }))) : null,
    h("h1", {}, title), text ? h("p", {}, text) : null,
    gained ? h("p", { class: "gained" }, num, " ", T("points")) : null,
    up ? h("p", { class: "level-up" }, T("Level up! You are now level {0}", after.n)) : goal ? h("p", { class: "level-up" }, T("You reached your goal for today!")) : null,
    gained ? h("div", { class: "lvl-row" }, h("span", {}, T("Level {0}", after.n)), h("div", { class: "goal" }, fill), h("span", {}, String(after.n + 1))) : null);
  if (gained && !calm()) {
    const from = performance.now(), run = (t) => { const p = Math.min(1, Math.max(0, (t - from) / 900)); num.textContent = "+" + Math.round(gained * (1 - (1 - p) ** 3)); if (p < 1 && num.isConnected) requestAnimationFrame(run); };
    requestAnimationFrame(run);
    setTimeout(() => { num.textContent = "+" + gained; }, 1000); // also right when the app was in the background
  }
  setTimeout(() => { fill.style.width = (after.into / after.need) * 100 + "%"; }, 350);
  if (star !== 1 || up || goal) confetti(up || goal || star === 3 ? 110 : 60);
  if (loud) sound("win");
  return panel;
}
