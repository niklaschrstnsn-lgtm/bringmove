// Jarvis in der Support-Konsole (bringmove.de/console/jarvis.html).
// Nutzt die Anmeldung der Konsole (gleicher Speicher wie console.js) und liest Live-Zahlen über die Konsolen-API.
import { Conversation } from "@elevenlabs/client";
import { startOrb } from "./orb.js";

const $ = (id) => document.getElementById(id);
const statusEl = $("status"), logEl = $("log"), talkBtn = $("talk"), textForm = $("textform"), textInput = $("text"), sendBtn = $("send");
const store = { get: (k) => { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch { return null; } } };
const token = store.get("bm-staff");

let conversation = null;
let mode = "idle";
let wakeLock = null;

const setStatus = (t) => { statusEl.textContent = t; };

async function api(path) {
  const r = await fetch("/api" + path, { headers: { authorization: "Bearer " + token } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.message || "Fehler " + r.status), { status: r.status });
  return body;
}

const euro = (c) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
// Namen von Kunden/Fahrern bleiben in der Konsole – an Jarvis gehen nur die Ereignisse selbst
const noNames = (t) => t.replace(/\s*\([^)]*\)/g, "");

async function liveLage() {
  const c = await api("/staff/cockpit");
  return {
    zeitpunkt: new Date(c.at).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }),
    heute: { anfragen: c.today.requests, zugestellt: c.today.delivered, umsatz: euro(c.today.gmvCents), einnahmen: euro(c.today.earningsCents), neueKunden: c.today.newCustomers, neueFahrer: c.today.newDrivers, neueInserate: c.today.newItems },
    letzte7Tage: { anfragen: c.week.requests, zugestellt: c.week.delivered, storniert: c.week.cancelled, umsatz: euro(c.week.gmvCents), einnahmen: euro(c.week.earningsCents), erstattungen: euro(c.week.refundCents), neueKunden: c.week.newCustomers, neueFahrer: c.week.newDrivers, kaeufe: c.week.purchases },
    jetzt: { fahrerOnline: c.live.driversOnline, offeneAnfragen: c.live.openRequests, laufendeFahrten: c.live.activeRides, fahrtenHeute: c.live.ridesToday, aktiveInserate: c.live.activeItems },
    gesamt: { kunden: c.totals.customers, gepruefteFahrer: c.totals.drivers, warteliste: c.totals.waitlist },
    wartetAufDich: c.todo.map((t) => `${t.label}: ${t.n}`),
    letzteEreignisse: c.feed.slice(0, 8).map((e) => noNames(e.text)),
    gebiete: c.areas.map((a) => `${a.name} (${a.active ? "aktiv" : "pausiert"})`),
  };
}

async function werbung() {
  const w = await api("/staff/campaigns?days=7");
  return JSON.stringify(w).slice(0, 6000);
}

function opener(l) {
  const parts = [];
  if (l.wartetAufDich.length) parts.push(`Auf Sie warten: ${l.wartetAufDich.slice(0, 3).join(", ")}.`);
  else parts.push("In der Konsole wartet gerade nichts auf Sie.");
  parts.push(`Die Warteliste steht bei ${l.gesamt.warteliste} Einträgen.`);
  return parts.join(" ");
}

function addLine(role, text) {
  if (!text) return;
  const p = document.createElement("p");
  p.className = role === "user" ? "me" : "jarvis";
  p.textContent = text;
  logEl.appendChild(p);
  while (logEl.children.length > 30) logEl.firstChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
}

function setConnected(on) {
  textInput.disabled = !on; sendBtn.disabled = !on;
  talkBtn.textContent = on ? "Beenden" : "Jarvis rufen";
  talkBtn.classList.toggle("active", on);
}

async function keepAwake(on) {
  try {
    if (on && "wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* nicht schlimm */ }
}

async function start() {
  mode = "connecting"; setStatus("Verbinde …"); talkBtn.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    mode = "idle"; talkBtn.disabled = false;
    setStatus("Ich brauche das Mikrofon, Sir. In Chrome: Schloss-Symbol neben der Adresse → Berechtigungen → Mikrofon erlauben.");
    return;
  }
  try {
    const [session, lage] = await Promise.all([api("/staff/jarvis/session"), liveLage().catch(() => null)]);
    const dynamicVariables = {
      lage: lage ? JSON.stringify(lage) : "Live-Zahlen konnten gerade nicht geladen werden.",
      lage_kurz: lage ? opener(lage) : "Die Live-Zahlen konnte ich gerade nicht laden.",
    };
    conversation = await Conversation.startSession({
      ...(session.signedUrl ? { signedUrl: session.signedUrl } : { agentId: session.agentId }),
      connectionType: "websocket",
      // Audio-Bausteine von bringmove.de statt blob:/data: (strenge CSP, siehe scripts/copy-worklets.mjs)
      workletPaths: { rawAudioProcessor: "/console/jarvis-worklets/rawAudioProcessor.js", audioConcatProcessor: "/console/jarvis-worklets/audioConcatProcessor.js" },
      libsampleratePath: "/console/jarvis-worklets/libsamplerate.worklet.js",
      dynamicVariables,
      clientTools: {
        live_lage: async () => JSON.stringify(await liveLage()),
        werbung: async () => werbung(),
      },
      onConnect: () => { setConnected(true); keepAwake(true); },
      onDisconnect: (d) => {
        conversation = null; mode = "idle"; setConnected(false); keepAwake(false);
        setStatus(d && d.reason === "error" ? "Verbindung unterbrochen. Bitte erneut rufen." : "Bis später, Sir.");
      },
      onError: (m) => setStatus("Fehler: " + (m || "unbekannt")),
      onModeChange: ({ mode: m }) => { mode = m; setStatus(m === "speaking" ? "Jarvis spricht …" : "Ich höre, Sir."); },
      onMessage: ({ message, role }) => addLine(role, message),
    });
  } catch (e) {
    mode = "idle"; setConnected(false);
    if (e && e.status === 401) { showLogin("Deine Anmeldung ist abgelaufen."); return; }
    if (e && e.status === 403) { setStatus("Jarvis ist nur für Inhaber und Administration freigeschaltet."); return; }
    setStatus("Jarvis ist gerade nicht erreichbar. " + (e && e.message ? e.message : ""));
  } finally { talkBtn.disabled = false; }
}

async function stop() { if (conversation) { setStatus("Beende …"); await conversation.endSession(); } }

function showLogin(msg) {
  $("app").hidden = true;
  $("gate").hidden = false;
  if (msg) $("gate-msg").textContent = msg;
}

talkBtn.addEventListener("click", () => (conversation ? stop() : start()));
textForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const t = textInput.value.trim();
  if (!t || !conversation) return;
  conversation.sendUserMessage(t); addLine("user", t); textInput.value = "";
});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && conversation) keepAwake(true); });

if (!token) showLogin();
else {
  startOrb($("orb"), () => ({ mode, conversation }));
  api("/staff/me").then((me) => {
    if (!me.permissions.includes("stats.read")) { setStatus("Jarvis ist nur für Inhaber und Administration freigeschaltet."); talkBtn.disabled = true; }
    else setStatus(`Bereit, Sir.`);
  }).catch((e) => { if (e.status === 401) showLogin("Deine Anmeldung ist abgelaufen."); });
}
