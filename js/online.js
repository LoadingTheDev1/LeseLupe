// Books the admin puts online for everyone (server/books/worker.js), and the calls the admin page makes.
import * as db from "./db.js";
// For tests on this computer: localStorage["leselupe-books"] = "http://localhost:8788"
const local = globalThis.location?.hostname === "localhost" && globalThis.localStorage?.getItem("leselupe-books");
export const BOOKS_URL = local || "https://leselupe-books.tekinemretuna.workers.dev"; // empty = the feature is off
export const MAX_DATA = 1900000;

const SAY = {
  password: "That password is wrong.", busy: "Too many tries. Wait a minute.", login: "You were logged out. Log in again.",
  setup: "The server has no password yet, or it's shorter than 12 characters.", big: "This book is too big to put online.", gone: "This book isn't online any more.",
};
async function call(method, path, body, token) {
  let res, data;
  try {
    res = await fetch(BOOKS_URL + path, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body && JSON.stringify(body), referrerPolicy: "no-referrer", signal: AbortSignal.timeout(body?.data ? 120000 : 30000) });
    data = await res.json();
  } catch (e) { throw Object.assign(new Error("The book server couldn't be reached. Check your connection and try again."), { code: "offline" }); }
  if (!res.ok) throw Object.assign(new Error(SAY[data?.error] || "The server couldn't do that. Try again."), { code: data?.error });
  return data;
}

const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const through = async (data, T) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(T)).arrayBuffer());
export async function pack(content) {
  if (typeof CompressionStream === "undefined") throw new Error("Update your browser to put books online.");
  return b64(await through(new TextEncoder().encode(JSON.stringify(content)), new CompressionStream("gzip")));
}
export async function unpack(data) {
  if (typeof DecompressionStream === "undefined") throw new Error("Update your browser to open this book.");
  const c = JSON.parse(new TextDecoder().decode(await through(Uint8Array.from(atob(data), (x) => x.charCodeAt(0)), new DecompressionStream("gzip"))));
  const blocks = c.blocks.filter((b) => typeof b?.s === "string").map((b) => ({ h: b.h ? 1 : 0, s: b.s }));
  if (!blocks.length) throw new Error("This book is empty.");
  return blocks;
}

/** The last list this device saw, so the shelf also works offline. */
export async function knownBooks() { return BOOKS_URL ? (await db.kvGet("online").catch(() => null)) || [] : []; }
let asked = 0;
/** Asks for the current list, at most every two minutes. Returns null if there is nothing new to show. */
export async function refreshBooks(force = false) {
  if (!BOOKS_URL || !navigator.onLine || (!force && Date.now() - asked < 120000)) return null;
  const { books, removed } = await call("GET", "/books");
  asked = Date.now();
  let changed = JSON.stringify(books) !== JSON.stringify(await knownBooks());
  await db.kvSet("online", books);
  // Title and shelf change right away; the new text is fetched when the book is opened (openOnline in app.js).
  for (const o of books) {
    const b = await db.get("books", "online-" + o.id);
    if (b && b.version !== o.version) { Object.assign(b, { title: o.title, author: o.author, catalogId: o.catalogId, shelf: o.grade }); await db.put("books", b); }
  }
  // A book the admin took offline also disappears from the devices. Saved words stay.
  for (const id of removed) if (await db.get("books", "online-" + id)) { await db.del("books", "online-" + id); await db.del("content", "online-" + id); changed = true; }
  return changed ? books : null;
}
export const fetchBook = async (id) => { const r = await call("GET", "/book/" + id); return { blocks: await unpack(r.data), version: r.version }; };

const KEY = "leselupe-admin";
const token = () => sessionStorage.getItem(KEY) || "";
export const loggedIn = () => Number(token().split(".")[0]) > Date.now();
export const logout = () => sessionStorage.removeItem(KEY);
export async function login(password) { sessionStorage.setItem(KEY, (await call("POST", "/login", { password })).token); }
async function asAdmin(...args) { try { return await call(...args, token()); } catch (e) { if (e.code === "login") logout(); throw e; } }
export const permissions = async () => Object.fromEntries((await asAdmin("GET", "/admin", null)).permissions.map((p) => [p.id, p.permission]));
export const publish = (book) => asAdmin("POST", "/book", book);
export const takeOffline = (id) => asAdmin("DELETE", "/book/" + id, null);
