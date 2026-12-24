import assert from "node:assert/strict"; import { schedule, isDue, queue, daysUntil } from "../js/srs.js";
const now = new Date(2026, 9, 24, 22).getTime();
let s = schedule(null, "good", now); assert.equal(s.ivl, 1); assert.equal(daysUntil(s.due, now), 1); assert(!isDue({ tr: "x", srs: s }, now)); assert(isDue({ tr: "x", srs: s }, now + 86400000));
s = schedule(s, "good", s.due); assert.equal(s.ivl, 3); s = schedule(s, "good", s.due); assert.equal(s.ivl, 7);
const l = schedule(s, "again", now); assert.equal(l.ivl, 0); assert.equal(l.lapses, 1); assert(isDue({ tr: "x", srs: l }, now)); assert(l.ease < s.ease);
assert.equal(schedule(null, "easy", now).ivl, 4); assert(!isDue({ tr: "" }, now));
let m = s; for (let i = 0; i < 20; i++) m = schedule(m, "easy", m.due); assert.equal(m.ivl, 365);
assert.equal(queue(Array.from({ length: 50 }, (_, i) => ({ tr: "x", addedAt: i })), now).length, 20);
console.log("srs: all passed");
