// Which PDF pages lie open together, and how big they are.
import assert from "node:assert/strict";
import { bookSize, openAt, pdfSize } from "../js/flip.js";
assert.deepEqual(openAt(0, 10, 2), [null, 0]);
assert.deepEqual(openAt(1, 10, 2), [1, 2]);
assert.deepEqual(openAt(2, 10, 2), [1, 2]);
assert.deepEqual(openAt(9, 10, 2), [9, null]);
assert.deepEqual(openAt(4, 10, 1), [4]);
for (const count of [1, 2, 3, 24, 111]) for (const per of [1, 2]) { // turning forward and back shows every page once
  const run = (i, d) => { const out = []; while (i >= 0 && i < count) { const seen = openAt(i, count, per).filter((x) => x != null); out.push(...(d > 0 ? seen : [...seen].reverse())); i = d > 0 ? seen.at(-1) + 1 : seen[0] - 1; } return out; };
  const all = Array.from({ length: count }, (_, i) => i);
  assert.deepEqual(run(0, 1), all); assert.deepEqual(run(count - 1, -1), all.reverse());
}
const a4 = 210 / 297;
for (const [w, h, per] of [[976, 600, 2], [1132, 690, 2], [772, 950, 1], [349, 590, 1], [700, 240, 1]]) {
  const s = pdfSize(w, h, a4, "page");
  assert.equal(s.per, per, `${w}x${h}`); assert.ok(s.page * s.per <= w && s.height <= h + 1, "fits");
  const b = bookSize(w, h); assert.equal(b.per, per); assert.ok(b.page * b.per <= w && b.height <= h);
}
assert.equal(pdfSize(976, 600, 1.4, "page").per, 1); // pages wider than high stay alone
assert.equal(pdfSize(976, 600, a4, 1).per, 1); assert.equal(pdfSize(976, 600, a4, 0.5).per, 2);
console.log("flip: all passed");
