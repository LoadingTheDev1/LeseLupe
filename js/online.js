// Books the admin puts online for everyone (server/books/worker.js), and the calls the admin page makes.
import { T } from "./i18n.js";
import * as db from "./db.js";
// For tests on this computer: localStorage["leselupe-books"] = "http://localhost:8788"
const local = globalThis.location?.hostname === "localhost" && globalThis.localStorage?.getItem("leselupe-books");
export const BOOKS_URL = local || "https://leselupe-books.tekinemretuna.workers.dev"; // empty = the feature is off
export const MAX_DATA = 1900000;
export const MAX_PDF = 45e6; // bytes
const PART = 786432; // bytes of a PDF in one piece

const SAY = {
  password: "That password is wrong.", busy: "Too many tries. Wait a minute.", login: "You were logged out. Log in again.",
  setup: "The server has no password yet, or it's shorter than 12 characters.", big: "This book is too big to put online.", gone: "This book isn't online any more.",
};
async function call(method, path, body, token) {
  let res, data;
  const ask = (...a) => (method === "GET" ? fetch(...a).catch(async () => { await new Promise((ok) => setTimeout(ok, 700)); return fetch(...a); }) : fetch(...a)); // a short hiccup is tried again
  try {
    res = await ask(BOOKS_URL + path, { method, headers: { ...(body ? { "Content-Type": typeof body === "string" ? "text/plain" : "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) }, body: typeof body === "string" ? body : body && JSON.stringify(body), referrerPolicy: "no-referrer", signal: AbortSignal.timeout(body?.data || typeof body === "string" || path.startsWith("/part/") ? 120000 : 30000) });
    data = await res.json();
  } catch (e) { throw Object.assign(new Error(T("The book server couldn't be reached. Check your connection and try again.")), { code: "offline" }); }
  if (!res.ok) throw Object.assign(new Error((SAY[data?.error] && T(SAY[data.error])) || T("The server couldn't do that. Try again.")), { code: data?.error });
  return data;
}

const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const through = async (data, T) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(T)).arrayBuffer());
export async function pack(content) {
  if (typeof CompressionStream === "undefined") throw new Error(T("Update your browser to put books online."));
  return b64(await through(new TextEncoder().encode(JSON.stringify(content)), new CompressionStream("gzip")));
}
export async function unpack(data, mayBeEmpty = false) {
  if (typeof DecompressionStream === "undefined") throw new Error(T("Update your browser to open this book."));
  const c = JSON.parse(new TextDecoder().decode(await through(Uint8Array.from(atob(data), (x) => x.charCodeAt(0)), new DecompressionStream("gzip"))));
  const blocks = c.blocks.filter((b) => typeof b?.s === "string").map((b) => ({ h: b.h ? 1 : 0, s: b.s, ...(b.g ? { g: 1 } : {}) }));
  if (!blocks.length && !mayBeEmpty) throw new Error(T("This book is empty."));
  return blocks;
}

/** The last list this device saw, so the shelf also works offline. */
export async function knownBooks() { return BOOKS_URL ? (await db.kvGet("online").catch(() => null)) || [] : []; }
let asked = 0, asking = null;
/** Has this device ever seen the list? Before that, nobody can say which books are online. */
export async function listSeen() { return !BOOKS_URL || !!(await db.kvGet("online").catch(() => null)); }
/** Asks for the current list, at most every two minutes. Two questions at the same time share one answer. */
export async function refreshBooks(force = false) {
  if (asking) { const last = asking; if (!force) return last; await last.catch(() => {}); }
  asking = ask(force);
  try { return await asking; } finally { asking = null; }
}
async function ask(force) {
  if (!BOOKS_URL || !navigator.onLine || (!force && Date.now() - asked < 120000)) return;
  const { books, removed } = await call("GET", "/books");
  asked = Date.now();
  await db.kvSet("online", books);
  // Title and shelf change right away; the new text is fetched when the book is opened (openOnline in app.js).
  for (const o of books) {
    const b = await db.get("books", "online-" + o.id);
    if (b && b.version !== o.version) { Object.assign(b, { title: o.title, author: o.author, catalogId: o.catalogId, shelf: o.grade }); await db.put("books", b); }
  }
  // A book the admin took offline also disappears from the devices. Saved words stay.
  for (const id of removed) if (await db.get("books", "online-" + id)) { await db.del("books", "online-" + id); await db.del("content", "online-" + id); }
}
/** Runs `job(0…count-1)`, three at a time. */
async function each(count, job) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, count) }, async () => { while (next < count) await job(next++); }));
}
/** A book, with its PDF if it is shown as real pages. */
export async function fetchBook(id, onProgress = () => {}) {
  const r = await call("GET", "/book/" + id), blocks = await unpack(r.data, !!r.file);
  if (!r.file) return { blocks, version: r.version };
  const pieces = new Array(r.parts);
  let done = 0;
  await each(r.parts, async (n) => {
    pieces[n] = Uint8Array.from(atob((await call("GET", `/part/${r.file}/${n}`)).data), (x) => x.charCodeAt(0));
    onProgress(++done / r.parts);
  });
  const pdf = await new Blob(pieces).arrayBuffer();
  if (pdf.byteLength !== r.bytes) throw new Error(T("The book didn't arrive complete. Try again."));
  return { blocks, version: r.version, pdf, pageCount: r.pages };
}

/** A sentence in Turkish or English from the server. Fails quickly, so another translator can take over; the error then has the `email` for MyMemory. */
export async function translateOnline(text, from, to) { return (await askServer("/translate", { text, from, to, backup: true })).text; }
/** What a word means: {base, meaning}. Only the word is sent. */
export async function wordOnline(word, from, to) { return askServer("/word", { word, from, to, backup: true }, "base"); }
/** For the admin page: how many characters went to MyMemory, with the project's email or without. Nothing else is sent. */
export const countMyMemory = (n, email) => { fetch(BOOKS_URL + "/used", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n, email }), keepalive: true }).catch(() => {}); };
async function askServer(path, body, wants = "text") {
  let device = await db.kvGet("device").catch(() => null);
  if (!device) { device = crypto.randomUUID(); await db.kvSet("device", device).catch(() => {}); } // only for the daily limit; not kept with the sentence
  const stop = AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined;
  const res = await fetch(BOOKS_URL + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, device }), signal: stop });
  const data = await res.json();
  if (!res.ok || !data[wants]?.trim()) throw Object.assign(new Error(T("The online translator isn't available right now.")), { code: data.error || "server", email: data.email });
  return data;
}

const KEY = "leselupe-admin";
const token = () => sessionStorage.getItem(KEY) || "";
export const loggedIn = () => Number(token().split(".")[0]) > Date.now();
export const logout = () => sessionStorage.removeItem(KEY);
export async function login(password) { sessionStorage.setItem(KEY, (await call("POST", "/login", { password })).token); }
async function asAdmin(...args) { try { return await call(...args, token()); } catch (e) { if (e.code === "login") logout(); throw e; } }
export async function adminInfo() {
  const a = await asAdmin("GET", "/admin", null);
  return { permissions: Object.fromEntries(a.permissions.map((p) => [p.id, p.permission])), translations: a.translations };
}
export const publish = (book) => asAdmin("POST", "/book", book);
export const takeOffline = (id) => asAdmin("DELETE", "/book/" + id, null);
/** Sends a PDF in pieces. They only become visible once publish() names the file. */
export async function sendPdf(pdf, onProgress = () => {}) {
  if (pdf.byteLength > MAX_PDF) throw new Error(T("This PDF is too big ({0} MB). Up to {1} MB works. Try a smaller or compressed version.", Math.round(pdf.byteLength / 1e6), MAX_PDF / 1e6));
  const bytes = new Uint8Array(pdf), file = crypto.randomUUID(), parts = Math.ceil(bytes.length / PART);
  let done = 0;
  await each(parts, async (n) => {
    const piece = b64(bytes.subarray(n * PART, (n + 1) * PART));
    try { await asAdmin("POST", `/part/${file}/${n}`, piece); } catch (e) { if (e.code !== "offline") throw e; await asAdmin("POST", `/part/${file}/${n}`, piece); }
    onProgress(++done / parts);
  });
  return { file, parts, bytes: bytes.length };
}
