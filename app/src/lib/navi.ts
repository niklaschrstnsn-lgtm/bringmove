/* Wegbeschreibung für Kuriere (Backend: tracking.ts navRoute). Die Position bleibt auf dem Gerät; nur zum Berechnen der Route
 * geht sie an den Server, der sie nicht speichert. Der Kunde sieht davon nichts (Live-Standort ist etwas Eigenes: location.ts). */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { ApiError, post } from './api';
import { watchPlace } from './gps';

export type NaviRoute = { km: number; minutes: number; line: [number, number][]; steps: { at: number; type: number; text: string; name: string | null }[]; target: 'pickup' | 'drop' };
type Pt = { lat: number; lng: number };
export type NaviFix = Pt & { heading: number | null };

const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180) * 111_320; return Math.hypot((b[1] - a[1]) * k, (b[0] - a[0]) * 110_540); };
/** Wo auf der Route bin ich? off = Abstand zur Linie in Metern, next = nächster Hinweis, toNext = Meter bis dahin */
export function whereOn(r: NaviRoute, p: Pt) {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180), ky = 110_540, sum = [0];
  let off = Infinity, along = 0, seg = 0;
  for (let i = 0; i + 1 < r.line.length; i++) {
    const a = r.line[i]!, b = r.line[i + 1]!, ax = (a[1] - p.lng) * kx, ay = (a[0] - p.lat) * ky, dx = (b[1] - a[1]) * kx, dy = (b[0] - a[0]) * ky, len = meters(a, b);
    const f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + f * dx, ay + f * dy);
    if (d < off) { off = d; seg = i; along = sum[i]! + f * len; }
    sum.push(sum[i]! + len);
  }
  const total = sum[sum.length - 1]!, left = Math.max(0, total - along);
  // Der erste Hinweis („Losfahren“) gilt am Start; danach zählt immer der nächste, der noch vor mir liegt
  const n = r.steps.findIndex((s, i) => i > 0 && (sum[s.at] ?? total) > along + 5), next = n < 0 ? r.steps.length - 1 : n;
  const a = r.line[seg], b = r.line[seg + 1];
  return { off, next, toNext: Math.max(0, (sum[r.steps[next]?.at ?? 0] ?? total) - along), left, minutes: total ? Math.max(1, Math.round((r.minutes * left) / total)) : 1,
    bearing: a && b ? (Math.atan2((b[1] - a[1]) * kx, (b[0] - a[0]) * ky) * 180 / Math.PI + 360) % 360 : null };
}
/** „250 m“, „1,2 km“ – gerundet, damit die Anzeige nicht flackert */
export const distText = (m: number) => m < 15 ? 'Jetzt' : m < 100 ? `${Math.round(m / 10) * 10} m` : m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;

const synth = () => Platform.OS === 'web' && typeof SpeechSynthesisUtterance !== 'undefined' ? globalThis.speechSynthesis : undefined;
export const canSpeak = () => !!synth();
/** Muss einmal direkt beim Tippen laufen, sonst bleibt das iPhone stumm */
export function speak(text: string) { const s = synth(); if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; s.speak(u); }
export const hush = () => synth()?.cancel();

/** Position verfolgen, Route holen und neu berechnen, sobald der Weg verlassen wird. Läuft nur, solange die Seite offen ist. */
export function useNavi(orderId: string, on: boolean, slow: boolean) {
  const [fix, setFix] = useState<NaviFix | null>(null);
  const [route, setRoute] = useState<NaviRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true, sub: { remove: () => void } | null = null, cur: NaviRoute | null = null, asked = 0, busy = false, stray = 0;
    const load = async (p: Pt) => {
      if (busy || Date.now() - asked < 12_000) return;
      busy = true; asked = Date.now();
      try { const r = await post<NaviRoute>(`/orders/${orderId}/route`, { lat: p.lat, lng: p.lng }); if (alive) { cur = r; stray = 0; setRoute(r); setError(null); } }
      catch (e) { if (alive && !cur) setError(e instanceof ApiError ? e.message : 'Keine Verbindung. Wir versuchen es gleich noch einmal.'); }
      finally { busy = false; }
    };
    void (async () => {
      try {
        const ok = (await Location.requestForegroundPermissionsAsync()).status === 'granted';
        if (!alive) return;
        if (!ok) { setError('Für die Wegbeschreibung braucht die App deinen Standort. Erlaube ihn in den Einstellungen oder nutze die Karten-App.'); return; }
        const s = await watchPlace(pos => {
          if (!alive) return;
          const { latitude: lat, longitude: lng, heading, accuracy } = pos;
          if (accuracy != null && accuracy > 150) { if (!cur) setError('Das Standortsignal ist noch zu ungenau. Geh kurz ins Freie.'); return; }
          setFix({ lat, lng, heading: heading != null && heading >= 0 ? heading : null });
          if (!cur) { void load({ lat, lng }); return; }
          // Zwei Messungen hintereinander neben dem Weg: neu berechnen
          stray = whereOn(cur, { lat, lng }).off > Math.max(slow ? 30 : 50, accuracy ?? 0) ? stray + 1 : 0;
          if (stray >= 2) void load({ lat, lng });
        }, { onError: () => { if (alive && !cur) setError('Dein Standort ist gerade nicht verfügbar. Prüfe, ob die Ortung am Handy an ist, oder nutze die Karten-App.'); } });
        if (alive) sub = s; else s.remove();
      } catch { if (alive) setError('Dein Standort ist gerade nicht verfügbar. Nutze die Karten-App.'); }
    })();
    // Bildschirm bleibt an, solange die Wegbeschreibung läuft
    let lock: { release: () => Promise<void> } | null = null;
    const nav = globalThis.navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } } | undefined;
    const awake = () => { if (Platform.OS === 'web' && document.visibilityState === 'visible') nav?.wakeLock?.request('screen').then(l => { if (alive) lock = l; else void l.release(); }).catch(() => {}); };
    awake(); if (Platform.OS === 'web') document.addEventListener('visibilitychange', awake);
    return () => { alive = false; sub?.remove(); hush(); if (Platform.OS === 'web') document.removeEventListener('visibilitychange', awake); void lock?.release().catch(() => {}); };
  }, [orderId, on, slow]);
  return on ? { fix, route, error } : { fix: null, route: null, error: null };
}
