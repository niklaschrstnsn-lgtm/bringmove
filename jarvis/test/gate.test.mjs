// Prüft den Passwortschutz ohne Netlify (Blobs werden im Speicher nachgebildet).
import assert from "node:assert/strict";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(dir, ".gate-bundle.mjs");
await build({ entryPoints: [path.join(dir, "../netlify/functions/app.mjs")], bundle: true, platform: "node", format: "esm", outfile: out, alias: { "@netlify/blobs": path.join(dir, "blobs-mock.mjs") }, logLevel: "silent" });
const { default: handler } = await import(pathToFileURL(out).href);

const B = "https://jarvis.test";
const form = (o) => new URLSearchParams(o);
const post = (p, body, cookie = "") => handler(new Request(B + p, { method: "POST", body: form(body), headers: { "content-type": "application/x-www-form-urlencoded", cookie } }));
const get = (p, cookie = "") => handler(new Request(B + p, { headers: { cookie } }));
const cookieOf = (r) => (r.headers.get("set-cookie") || "").split(";")[0];

let r = await get("/");
assert.match(await r.text(), /Passwort festlegen/);

r = await post("/setup", { password: "kurz", password2: "kurz" });
assert.equal(r.status, 400);
r = await post("/setup", { password: "abcdefghijk", password2: "anderes12345" });
assert.match(await r.text(), /stimmen nicht/);

r = await post("/setup", { password: "TestPasswort123", password2: "TestPasswort123" });
assert.equal(r.status, 303);
const session = cookieOf(r);
assert.match(session, /^jarvis_session=.+/);
assert.match(r.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/);

r = await get("/", session);
const app = await r.text();
assert.match(app, /data-agent="agent_/);

// zweites Festlegen ist nicht mehr möglich, Seite ohne Anmeldung geschützt
r = await post("/setup", { password: "Hacker12345!", password2: "Hacker12345!" });
assert.equal(r.status, 401);
r = await get("/");
const locked = await r.text();
assert.equal(r.status, 401);
assert.match(locked, /Anmelden/);
assert.doesNotMatch(locked, /agent_/);

// falscher Cookie
r = await get("/", "jarvis_session=abc");
assert.equal(r.status, 401);

// Anmelden
r = await post("/login", { password: "falsch" });
assert.equal(r.status, 401);
r = await post("/login", { password: "TestPasswort123" });
assert.equal(r.status, 303);
assert.equal(cookieOf(r), session);

// Sperre nach zu vielen Fehlversuchen
for (let i = 0; i < 8; i++) await post("/login", { password: "falsch" + i });
r = await post("/login", { password: "TestPasswort123" });
assert.equal(r.status, 429);

// Abmelden löscht den Cookie
r = await get("/logout", session);
assert.equal(r.status, 303);
assert.match(r.headers.get("set-cookie"), /Max-Age=0/);

console.log("Alle Prüfungen bestanden.");
