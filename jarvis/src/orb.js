// Leuchtende Kugel – reagiert auf die Lautstärke von Jarvis bzw. des Mikrofons.
export function startOrb(canvas, getState) {
  const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height, CX = W / 2, CY = H / 2;
let level = 0;
let t = 0;

function draw() {
  t += 0.016;
  const { mode, conversation } = getState();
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
}

