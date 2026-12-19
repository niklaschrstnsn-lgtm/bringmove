import { Conversation } from "@elevenlabs/client";

const app = document.getElementById("app");
const agentId = app.dataset.agent;
const statusEl = document.getElementById("status");
const logEl = document.getElementById("log");
const talkBtn = document.getElementById("talk");
const textForm = document.getElementById("textform");
const textInput = document.getElementById("text");
const sendBtn = document.getElementById("send");
const canvas = document.getElementById("orb");
const ctx = canvas.getContext("2d");

let conversation = null;
let mode = "idle"; // idle | connecting | listening | speaking
let wakeLock = null;

function setStatus(text) {
  statusEl.textContent = text;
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
  textInput.disabled = !on;
  sendBtn.disabled = !on;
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
  mode = "connecting";
  setStatus("Verbinde …");
  talkBtn.disabled = true;
  try {
    // Mikrofon vorab erfragen, damit eine Ablehnung verständlich gemeldet wird
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    mode = "idle";
    talkBtn.disabled = false;
    setStatus("Ich brauche das Mikrofon, Sir. Bitte in Chrome erlauben: Schloss-Symbol neben der Adresse → Berechtigungen → Mikrofon.");
    return;
  }
  try {
    conversation = await Conversation.startSession({
      agentId,
      connectionType: "websocket",
      onConnect: () => {
        setConnected(true);
        keepAwake(true);
      },
      onDisconnect: (d) => {
        conversation = null;
        mode = "idle";
        setConnected(false);
        keepAwake(false);
        setStatus(d && d.reason === "error" ? "Verbindung unterbrochen. Bitte erneut rufen." : "Bis später, Sir.");
      },
      onError: (message) => {
        setStatus("Fehler: " + (message || "unbekannt"));
      },
      onModeChange: ({ mode: m }) => {
        mode = m;
        setStatus(m === "speaking" ? "Jarvis spricht …" : "Ich höre, Sir.");
      },
      onMessage: ({ message, role }) => addLine(role, message),
    });
  } catch (e) {
    mode = "idle";
    setConnected(false);
    setStatus("Jarvis ist gerade nicht erreichbar. " + (e && e.message ? e.message : ""));
  } finally {
    talkBtn.disabled = false;
  }
}

async function stop() {
  if (!conversation) return;
  setStatus("Beende …");
  await conversation.endSession();
}

talkBtn.addEventListener("click", () => (conversation ? stop() : start()));

textForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = textInput.value.trim();
  if (!text || !conversation) return;
  conversation.sendUserMessage(text);
  addLine("user", text);
  textInput.value = "";
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && conversation) keepAwake(true);
});

// --- Leuchtende Kugel ---------------------------------------------------------
const W = canvas.width, H = canvas.height, CX = W / 2, CY = H / 2;
let level = 0;
let t = 0;

function draw() {
  t += 0.016;
  let target = 0.04 + Math.sin(t * 1.2) * 0.02; // ruhiges Atmen
  if (conversation) {
    const v = mode === "speaking" ? conversation.getOutputVolume() : conversation.getInputVolume();
    target = Math.max(target, Math.min(1, v * 2.2));
  }
  if (mode === "connecting") target = 0.15 + Math.abs(Math.sin(t * 4)) * 0.15;
  level += (target - level) * 0.18;

  const speaking = mode === "speaking";
  const hue = speaking ? 195 : 205;
  const base = 150 + level * 70;

  ctx.clearRect(0, 0, W, H);

  // äußeres Glühen
  const glow = ctx.createRadialGradient(CX, CY, base * 0.4, CX, CY, base * 2);
  glow.addColorStop(0, `hsla(${hue}, 100%, 60%, ${0.35 + level * 0.4})`);
  glow.addColorStop(1, "hsla(210, 100%, 50%, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(CX, CY, base * 2, 0, Math.PI * 2);
  ctx.fill();

  // Ringe
  for (let i = 0; i < 3; i++) {
    const r = base * (1.05 + i * 0.18) + Math.sin(t * (1.5 + i) + i) * 4 * (1 + level * 4);
    ctx.strokeStyle = `hsla(${hue}, 100%, ${70 - i * 10}%, ${0.55 - i * 0.15})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const start = t * (0.6 + i * 0.25) * (i % 2 ? -1 : 1);
    ctx.arc(CX, CY, r, start, start + Math.PI * (1.2 + i * 0.25));
    ctx.stroke();
  }

  // Kern
  const core = ctx.createRadialGradient(CX - base * 0.25, CY - base * 0.3, base * 0.1, CX, CY, base);
  core.addColorStop(0, "hsla(190, 100%, 92%, 1)");
  core.addColorStop(0.45, `hsla(${hue}, 100%, 60%, 0.95)`);
  core.addColorStop(1, "hsla(220, 100%, 25%, 0.9)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(CX, CY, base * 0.82, 0, Math.PI * 2);
  ctx.fill();

  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
