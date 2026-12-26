// Tests the book server. First start it in server/books:  npx wrangler@4.60.0 dev --local --port 8788
// Then: node tools/test-books.mjs   (uses the local test password from server/books/.dev.vars; never touches the online server)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const U = "http://localhost:8788", password = (await readFile(new URL("../server/books/.dev.vars", import.meta.url), "utf8")).match(/ADMIN_PASSWORD="?([^"\r\n]+)/)[1];
const ask = async (method, path, body, token, origin = "http://localhost:8093") => { const r = await fetch(U + path, { method, headers: { Origin: origin, ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body && JSON.stringify(body) }); return [r.status, r.status === 204 ? null : await r.json()]; };
const book = { title: "Testbuch", author: "A", lang: "de", grade: "11", catalogId: null, words: 3, permission: "public domain", data: "QUJD" };
assert.equal((await ask("GET", "/books", null, null, "https://evil.example"))[0], 403);
assert.equal((await ask("OPTIONS", "/book"))[0], 204);
for (const t of [null, "x", "9999999999999.", "9999999999999.abc", "." ]) { assert.equal((await ask("POST", "/book", book, t))[0], 401); assert.equal((await ask("DELETE", "/book/12345678", null, t))[0], 401); }
assert.equal((await ask("POST", "/login", { password: "wrong password" }))[0], 401); assert.equal((await ask("POST", "/login", { password: 5 }))[0], 401);
const [s, { token }] = await ask("POST", "/login", { password }); assert.equal(s, 200);
const [until, mac] = token.split("."); assert.equal((await ask("POST", "/book", book, `${+until + 1}.${mac}`))[0], 401);
for (const bad of [{ title: "" }, { permission: "" }, { lang: "DROP" }, { data: "<x>" }, { data: "A".repeat(1900001) }, { words: 0 }, { catalogId: "a b" }]) assert.ok([400, 413].includes((await ask("POST", "/book", { ...book, ...bad }, token))[0]), JSON.stringify(bad).slice(0, 60));
const [, { id }] = await ask("POST", "/book", book, token), find = async () => (await ask("GET", "/books"))[1];
let b = (await find()).books.find((x) => x.id === id); assert.equal(b.title, "Testbuch"); assert.ok(!("permission" in b) && !("data" in b));
assert.equal((await ask("GET", "/book/" + id))[1].data, "QUJD");
const big = "A".repeat(1890000); assert.equal((await ask("POST", "/book", { ...book, id, data: big }, token))[0], 200);
const n = (await ask("GET", "/book/" + id))[1]; assert.equal(n.data.length, big.length); assert.ok(n.version > b.version);
assert.equal((await ask("DELETE", "/book/" + id, null, token))[0], 200); assert.equal((await ask("GET", "/book/" + id))[0], 404); assert.ok((await find()).removed.includes(id));
let last; for (let i = 0; i < 6; i++) last = (await ask("POST", "/login", { password: "guess " + i }))[0]; assert.equal(last, 429);
console.log("books: all passed");
