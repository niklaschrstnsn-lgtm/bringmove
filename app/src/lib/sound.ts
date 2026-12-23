/* Hinweiston in der Web-App, solange BringMove offen ist (zwei kurze Töne, im Browser erzeugt – keine Tondatei).
 * Ist die App zu oder im Hintergrund, klingelt das Handy selbst über die Push-Mitteilung (public/sw.js). In der nativen App spielt das System den Ton.
 * Browser erlauben Ton erst nach dem ersten Tippen auf die Seite, deshalb wird er dabei freigeschaltet. */
import { Platform } from 'react-native';
import { storage } from './api';
import { webPushState } from './webpush';

const KEY = 'bringmove.sound'; // je Gerät, „0“ = aus
const GAP = 4000; // höchstens ein Ton alle 4 Sekunden
let ctx: any = null, last = 0;

function context() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const A = (window as any).AudioContext ?? (window as any).webkitAudioContext;
  if (!ctx && A) { try { ctx = new A(); } catch { ctx = null; } }
  return ctx;
}
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  // iOS hält den Ton nach einem Anruf oder Wechsel der App an → bei jedem Tippen wieder aufwecken
  document.addEventListener('pointerup', () => { const c = context(); if (c && c.state !== 'running') void c.resume?.()?.catch?.(() => {}); }, { passive: true });
}

export const soundOn = async () => (await storage.get(KEY)) !== '0';
export const setSoundOn = (on: boolean) => storage.set(KEY, on ? '1' : '0');

export function playSound() {
  const c = context();
  if (!c || c.state !== 'running') return;
  [[880, 0], [1174.7, 0.13]].forEach(([freq, at]) => {
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.34);
  });
}

/** Etwas Neues ist da: Ton nur, wenn die Seite sichtbar und der Ton an ist. Sind Mitteilungen auf dem Gerät an, klingelt schon das System. */
export async function ping() {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.visibilityState !== 'visible' || Date.now() - last < GAP) return;
  last = Date.now();
  if (await soundOn() && await webPushState() !== 'on') playSound();
}
