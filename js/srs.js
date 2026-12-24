// Simple spaced repetition. The state is stored on the saved word itself, so backups include it.
const DAY = 86400000;
export const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const NEW_PER_ROUND = 20;
export function isDue(w, now = Date.now()) { return !!w.tr && (!w.srs || w.srs.due <= now); }
/** grade: "again" | "good" | "easy" */
export function schedule(srs, grade, now = Date.now()) {
  const s = srs || { ivl: 0, ease: 2.3, reps: 0, lapses: 0 };
  if (grade === "again") return { ivl: 0, ease: Math.max(1.4, s.ease - 0.2), reps: 0, lapses: s.lapses + (s.ivl ? 1 : 0), due: now, last: now };
  let ivl;
  if (grade === "easy") ivl = s.ivl ? Math.ceil(s.ivl * s.ease * 1.3) : 4;
  else ivl = !s.ivl ? 1 : s.ivl === 1 ? 3 : Math.ceil(s.ivl * s.ease);
  ivl = Math.min(ivl, 365);
  const day = new Date(startOfDay(now)); day.setDate(day.getDate() + ivl); // calendar days, safe across clock changes
  return { ivl, ease: Math.min(3, s.ease + (grade === "easy" ? 0.1 : 0)), reps: s.reps + 1, lapses: s.lapses, due: day.getTime(), last: now };
}
/** Due reviews first (oldest first), then a limited number of new words. */
export function queue(words, now = Date.now()) {
  const due = words.filter((w) => isDue(w, now));
  return [...due.filter((w) => w.srs).sort((a, b) => a.srs.due - b.srs.due), ...due.filter((w) => !w.srs).sort((a, b) => a.addedAt - b.addedAt).slice(0, NEW_PER_ROUND)];
}
export const daysUntil = (due, now = Date.now()) => Math.max(0, Math.round((startOfDay(due) - startOfDay(now)) / DAY));
