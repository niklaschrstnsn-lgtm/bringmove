// Jarvis für BringMove – Passwortschutz und Auslieferung der Seite.
// Beim allerersten Aufruf legt der Inhaber selbst ein Passwort fest (wird nur als
// scrypt-Hash in Netlify Blobs gespeichert). Danach ist die Seite nur nach Anmeldung
// erreichbar; die Agent-ID von Jarvis steht erst nach der Anmeldung im HTML.
import { getStore } from "@netlify/blobs";
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";

const AGENT_ID = process.env.JARVIS_AGENT_ID || "agent_8801ma82scgbf8vs9pfrc8g9859x";
const COOKIE = "jarvis_session";
const MAX_FAILS = 8; // Fehlversuche je 15 Minuten
const WINDOW_MS = 15 * 60 * 1000;

const store = () => getStore({ name: "jarvis", consistency: "strong" });

function hashPassword(pw, salt = randomBytes(16)) {
  const hash = scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  return { salt: salt.toString("base64"), hash: hash.toString("base64") };
}

function checkPassword(pw, rec) {
  const { hash } = hashPassword(pw, Buffer.from(rec.salt, "base64"));
  return timingSafeEqual(Buffer.from(hash, "base64"), Buffer.from(rec.hash, "base64"));
}

const sessionToken = (rec) => createHmac("sha256", Buffer.from(rec.key, "base64")).update("jarvis-session-v1").digest("base64url");

function readCookie(req, name) {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

function loggedIn(req, rec) {
  const got = readCookie(req, COOKIE);
  const want = sessionToken(rec);
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const SECURITY = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "connect-src 'self' https://*.elevenlabs.io wss://*.elevenlabs.io https://*.livekit.cloud wss://*.livekit.cloud; " +
    "media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};

const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...SECURITY, ...extra } });
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });
const sessionCookie = (rec) => `${COOKIE}=${sessionToken(rec)}; Path=/; Max-Age=${180 * 24 * 3600}; HttpOnly; Secure; SameSite=Lax`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function shell(title, inner, scripts = "") {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#020814">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
${inner}
${scripts}
</body>
</html>`;
}

function formPage({ mode, error = "" }) {
  const setup = mode === "setup";
  return shell("Jarvis · BringMove", `
<main class="gate">
  <div class="mini-orb" aria-hidden="true"></div>
  <h1>J.A.R.V.I.S.</h1>
  <p class="sub">BringMove</p>
  <form method="post" action="${setup ? "/setup" : "/login"}" class="card">
    <h2>${setup ? "Passwort festlegen" : "Anmelden"}</h2>
    ${setup ? `<p class="hint">Willkommen, Sir. Lege jetzt dein persönliches Passwort fest. Nur damit kommt man später zu Jarvis. Mindestens 10 Zeichen.</p>` : ""}
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
    <label for="pw">Passwort</label>
    <input id="pw" name="password" type="password" required minlength="${setup ? 10 : 1}" autocomplete="${setup ? "new-password" : "current-password"}" autofocus>
    ${setup ? `<label for="pw2">Passwort wiederholen</label><input id="pw2" name="password2" type="password" required minlength="10" autocomplete="new-password">` : ""}
    <button type="submit">${setup ? "Passwort speichern" : "Anmelden"}</button>
  </form>
</main>`);
}

function appPage() {
  return shell("Jarvis", `
<main class="app" id="app" data-agent="${esc(AGENT_ID)}">
  <header class="top">
    <span class="brand">J.A.R.V.I.S.<small>BringMove</small></span>
    <a class="logout" href="/logout">Abmelden</a>
  </header>
  <section class="stage">
    <canvas id="orb" width="600" height="600" aria-hidden="true"></canvas>
    <p id="status" class="status" aria-live="polite">Bereit, Sir.</p>
  </section>
  <section id="log" class="log" aria-live="polite"></section>
  <form id="textform" class="textform" autocomplete="off">
    <input id="text" type="text" placeholder="Oder hier schreiben …" aria-label="Nachricht an Jarvis" disabled>
    <button type="submit" id="send" disabled aria-label="Senden">➤</button>
  </form>
  <button id="talk" class="talk" type="button">Jarvis rufen</button>
</main>`, `<script type="module" src="/jarvis.js"></script>`);
}

export default async (req) => {
  const url = new URL(req.url);
  const s = store();
  const rec = await s.get("auth", { type: "json" });

  if (url.pathname === "/logout") {
    return redirect("/", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  }

  if (!rec) {
    // Ersteinrichtung: Passwort festlegen
    if (req.method === "POST" && url.pathname === "/setup") {
      const form = await req.formData();
      const pw = String(form.get("password") || "");
      const pw2 = String(form.get("password2") || "");
      if (pw.length < 10) return html(formPage({ mode: "setup", error: "Bitte mindestens 10 Zeichen verwenden." }), 400);
      if (pw !== pw2) return html(formPage({ mode: "setup", error: "Die beiden Passwörter stimmen nicht überein." }), 400);
      const fresh = { ...hashPassword(pw), key: randomBytes(32).toString("base64"), createdAt: new Date().toISOString() };
      // nur setzen, wenn in der Zwischenzeit niemand anderes ein Passwort angelegt hat
      const again = await s.get("auth", { type: "json" });
      if (again) return redirect("/");
      await s.setJSON("auth", fresh);
      return redirect("/", sessionCookie(fresh));
    }
    return html(formPage({ mode: "setup" }));
  }

  if (req.method === "POST" && url.pathname === "/login") {
    const now = Date.now();
    const fails = ((await s.get("fails", { type: "json" })) || []).filter((t) => now - t < WINDOW_MS);
    if (fails.length >= MAX_FAILS) {
      return html(formPage({ mode: "login", error: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen." }), 429);
    }
    const form = await req.formData();
    const pw = String(form.get("password") || "");
    if (pw && checkPassword(pw, rec)) {
      await s.setJSON("fails", []);
      return redirect("/", sessionCookie(rec));
    }
    fails.push(now);
    await s.setJSON("fails", fails);
    await new Promise((r) => setTimeout(r, 800));
    return html(formPage({ mode: "login", error: "Das Passwort stimmt nicht." }), 401);
  }

  if (!loggedIn(req, rec)) return html(formPage({ mode: "login" }), 401);
  return html(appPage());
};

export const config = { path: ["/", "/login", "/setup", "/logout"] };
