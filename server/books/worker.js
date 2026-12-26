// Books that the admin puts online for everyone. Anyone can read them; only the admin can add, replace or remove them.
// The password is the Cloudflare secret ADMIN_PASSWORD. It is never in the code.
const ORIGINS = ["https://loadingthedev1.github.io"];
const HOURS = 12, MAX_DATA = 1900000, MAX_PART = 1100000, MAX_PARTS = 60, MIN_PASSWORD = 12; // one database row holds at most 2 MB
const allowed = (o) => ORIGINS.includes(o) || /^http:\/\/localhost:\d+$/.test(o || "");
const utf8 = (s) => new TextEncoder().encode(s);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sign(secret, text) {
  const key = await crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, utf8(text)));
}
function same(a, b) { // takes equally long for every wrong value
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
async function isAdmin(req, env) {
  const [until, mac] = (req.headers.get("Authorization") || "").replace(/^Bearer /, "").split(".");
  return /^\d+$/.test(until) && Number(until) > Date.now() && !!mac && same(mac, await sign(env.ADMIN_PASSWORD, "admin|" + until));
}
const text = (v, max, min = 1) => typeof v === "string" && v.trim().length >= min && v.length <= max;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin"), path = new URL(req.url).pathname;
    const head = { "Access-Control-Allow-Origin": allowed(origin) ? origin : ORIGINS[0], Vary: "Origin", "Cache-Control": "no-store" };
    const reply = (status, body) => Response.json(body, { status, headers: head });
    if (!allowed(origin)) return reply(403, { error: "origin" });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...head, "Access-Control-Allow-Methods": "GET, POST, DELETE", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400" } });
    const piece = path.match(/^\/part\/([0-9a-f-]{36})\/(\d{1,2})$/), file = piece?.[1], n = Number(piece?.[2]);
    const id = path.match(/^\/book\/([\w-]{8,40})$/)?.[1];
    try {
      if (req.method === "GET" && path === "/books") {
        const { results } = await env.DB.prepare("SELECT id, title, author, lang, grade, catalog_id AS catalogId, words, version, pages, removed FROM books").all();
        return reply(200, { books: results.filter((b) => !b.removed).map(({ removed, ...b }) => b), removed: results.filter((b) => b.removed).map((b) => b.id) });
      }
      if (req.method === "GET" && id) {
        const b = await env.DB.prepare("SELECT data, version, file, parts, bytes, pages FROM books WHERE id = ? AND removed = 0").bind(id).first();
        return b ? reply(200, b) : reply(404, { error: "gone" });
      }

      // Books shown as real pages keep their PDF in pieces, because one row holds at most 2 MB.
      if (req.method === "GET" && piece) {
        const p = await env.DB.prepare("SELECT p.data FROM parts p JOIN books b ON b.file = p.file WHERE p.file = ? AND p.n = ? AND b.removed = 0").bind(file, n).first();
        return p ? reply(200, p) : reply(404, { error: "gone" });
      }

      // From here on: the admin only.
      if (!text(env.ADMIN_PASSWORD, 200, MIN_PASSWORD)) return reply(503, { error: "setup" });
      if (req.method === "POST" && path === "/login") {
        if (!(await env.LOGIN.limit({ key: req.headers.get("CF-Connecting-IP") || "none" })).success) return reply(429, { error: "busy" });
        const raw = await req.text();
        let password; try { password = raw.length < 1000 ? JSON.parse(raw)?.password : null; } catch { /* wrong input */ }
        if (typeof password !== "string" || !same(await sign("login", password), await sign("login", env.ADMIN_PASSWORD))) return reply(401, { error: "password" });
        const until = String(Date.now() + HOURS * 3600000);
        return reply(200, { token: until + "." + await sign(env.ADMIN_PASSWORD, "admin|" + until) });
      }
      if (!(await isAdmin(req, env))) return reply(401, { error: "login" });
      if (req.method === "GET" && path === "/admin") {
        const { results } = await env.DB.prepare("SELECT id, permission FROM books WHERE removed = 0").all();
        return reply(200, { permissions: results });
      }
      if (req.method === "POST" && piece) {
        const data = await req.text();
        if (data.length > MAX_PART || n >= MAX_PARTS) return reply(413, { error: "big" });
        if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) return reply(400, { error: "input" });
        if (await env.DB.prepare("SELECT 1 FROM books WHERE file = ?").bind(file).first()) return reply(400, { error: "input" }); // already in use
        await env.DB.batch([
          env.DB.prepare("DELETE FROM parts WHERE added < ? AND file NOT IN (SELECT file FROM books WHERE file IS NOT NULL)").bind(Date.now() - 86400000), // uploads that were never finished
          env.DB.prepare("INSERT OR REPLACE INTO parts (file, n, data, added) VALUES (?,?,?,?)").bind(file, n, data, Date.now()),
        ]);
        return reply(200, { n });
      }
      if (req.method === "POST" && path === "/book") {
        const raw = await req.text();
        if (raw.length > MAX_DATA + 5000) return reply(413, { error: "big" });
        let b; try { b = JSON.parse(raw); } catch { return reply(400, { error: "input" }); }
        const ok = b && text(b.title, 200) && typeof b.author === "string" && b.author.length <= 200 && /^[a-z]{2,3}$/.test(b.lang) && /^[\w-]{1,20}$/.test(b.grade) && (b.catalogId === null || /^[\w-]{1,80}$/.test(b.catalogId))
          && Number.isInteger(b.words) && b.words >= (b.file ? 0 : 1) && text(b.permission, 500, 3) && text(b.data, MAX_DATA) && /^[A-Za-z0-9+/]+=*$/.test(b.data) && (b.id === undefined || /^[\w-]{8,40}$/.test(b.id))
          && (b.file == null || /^[0-9a-f-]{36}$/.test(b.file) && [b.parts, b.bytes, b.pages].every((x) => Number.isInteger(x) && x > 0));
        if (!ok) return reply(400, { error: "input" });
        if (b.file && (await env.DB.prepare("SELECT COUNT(*) AS c FROM parts WHERE file = ? AND n < ?").bind(b.file, b.parts).first()).c !== b.parts) return reply(400, { error: "input" });
        const tidy = env.DB.prepare("DELETE FROM parts WHERE file = ?");
        const row = [b.title.trim(), b.author.trim(), b.lang, b.grade, b.catalogId, b.words, b.permission.trim(), Date.now(), b.data, ...(b.file ? [b.file, b.parts, b.bytes, b.pages] : [null, null, null, null])];
        if (b.id) {
          const old = await env.DB.prepare("SELECT file FROM books WHERE id = ?").bind(b.id).first();
          const r = await env.DB.prepare("UPDATE books SET title=?, author=?, lang=?, grade=?, catalog_id=?, words=?, permission=?, version=?, data=?, file=?, parts=?, bytes=?, pages=?, removed=0 WHERE id=?").bind(...row, b.id).run();
          if (r.meta.changes && old?.file && old.file !== b.file) await tidy.bind(old.file).run();
          return r.meta.changes ? reply(200, { id: b.id }) : reply(404, { error: "gone" });
        }
        const fresh = crypto.randomUUID();
        await env.DB.prepare("INSERT INTO books (title, author, lang, grade, catalog_id, words, permission, version, data, file, parts, bytes, pages, id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(...row, fresh).run();
        return reply(200, { id: fresh });
      }
      if (req.method === "DELETE" && id) {
        // The text and the pages are erased; only the id stays, so that devices know to delete their copy.
        const old = await env.DB.prepare("SELECT file FROM books WHERE id = ?").bind(id).first();
        const r = await env.DB.prepare("UPDATE books SET removed=1, file=NULL, parts=NULL, bytes=NULL, pages=NULL, title='', author='', permission='', data='', catalog_id=NULL, words=0, version=? WHERE id=? AND removed=0").bind(Date.now(), id).run();
        if (r.meta.changes && old?.file) await env.DB.prepare("DELETE FROM parts WHERE file = ?").bind(old.file).run();
        return r.meta.changes ? reply(200, { id }) : reply(404, { error: "gone" });
      }
      return reply(404, { error: "path" });
    } catch (e) { return reply(500, { error: "server" }); }
  },
};
