/* Live-Standort teilen – freiwillig, je Auftrag (backend/src/location.ts).
 * Die App sendet ausschließlich, solange der Server für dieses Konto eine laufende Freigabe meldet (me.driver.locationSharing).
 * Es läuft nichts im Hintergrund: Ist die App zu, wird nichts gesendet. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { get, isDemo, post } from './api';
import { refreshAll, useSession } from './session';

const INTERVAL = 5000;
/** Ungenauere Messungen (WLAN, „Ungefährer Standort“) senden wir nicht: Der Punkt läge in der falschen Straße */
const MAX_ERROR = 150;
type Fix = { lat: number; lng: number; heading: number | null };
let sub: Location.LocationSubscription | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let wanted = false; // verhindert, dass ein noch startender Empfang nach dem Beenden weiterläuft
let precise = false; // aus der laufenden Freigabe; ältere Einwilligungen bleiben bei etwa 100 m
let latest: Fix | null = null; // noch nicht gesendet
let lastSent = 0;
let weak = false;
const listeners = new Set<() => void>();
const setWeak = (v: boolean) => { if (v !== weak) { weak = v; listeners.forEach(l => l()); } };

function stop() { wanted = false; latest = null; lastSent = 0; setWeak(false); sub?.remove(); sub = null; if (timer) clearInterval(timer); timer = null; }
function flush() {
  if (!wanted || !latest || Date.now() - lastSent < INTERVAL - 200) return;
  const fix = latest; latest = null; lastSent = Date.now();
  post<{ active: boolean }>('/driver/location', fix).then(r => { if (!r.active) { stop(); void refreshAll(); } }).catch(() => {});
}
async function start() {
  if (wanted) return;
  wanted = true;
  try {
    // Hier nie fragen: Die Geräte-Freigabe holt askPermission() nach dem Tipp auf „Live-Standort teilen“
    if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') { wanted = false; return; }
    const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: INTERVAL, distanceInterval: 10 }, pos => {
      if (!wanted) return;
      const { latitude, longitude, heading, accuracy } = pos.coords;
      if (accuracy != null && accuracy > MAX_ERROR) { setWeak(true); return; }
      setWeak(false);
      // Schon auf dem Gerät runden (etwa 10 m, bei alter Einwilligung 100 m) – die exakte Position verlässt es nicht
      const f = precise ? 10_000 : 1000, cut = (x: number) => Math.round(x * f) / f;
      latest = { lat: cut(latitude), lng: cut(longitude), heading: heading != null && heading >= 0 ? heading : null };
      flush();
    });
    if (!wanted) { s.remove(); return; }
    sub = s; timer = setInterval(flush, 1000); // die letzte Bewegung geht nicht verloren, auch wenn danach keine neue Messung kommt
  } catch { wanted = false; /* z. B. Browser ohne Standortdienst */ }
}

/** Einmal im Wurzel-Layout: startet und beendet das Senden passend zur Freigabe */
export function useLocationSharing() {
  const { me, token } = useSession();
  const on = !!token && !!me?.driver?.locationSharing;
  useEffect(() => { precise = !!me?.driver?.locationSharing?.precise; if (on && !isDemo()) void start(); else stop(); }, [on, me]);
}

/** Geräte-Freigabe (nur im Vordergrund) – wird erst nach dem Tipp des Kuriers abgefragt */
export async function askPermission(): Promise<boolean> {
  if (isDemo()) return true; // Demo im Browser: Standort wird simuliert
  return (await Location.requestForegroundPermissionsAsync().catch(() => null))?.status === 'granted';
}
/** Teilen läuft, aber das Gerät gibt den Standort nicht (mehr) frei? */
export function useDeviceBlocked(active: boolean) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let alive = true;
    if (active && !isDemo()) Location.getForegroundPermissionsAsync().then(p => { if (alive) setBlocked(p.status !== 'granted'); }).catch(() => {});
    return () => { alive = false; };
  }, [active]);
  return active && blocked;
}
/** Teilen läuft, aber das Gerät misst zu ungenau? */
export const useWeakSignal = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => weak, () => false);
export const openDeviceSettings = () => { if (Platform.OS !== 'web') void Linking.openSettings(); };

export type SharingInfo = {
  consent: { version: string; text: string }; active: { orderId: string; title: string; since: number } | null;
  log: { orderId: string; title: string; startedAt: number; endedAt: number | null; endReason: string | null }[];
};
export const getSharing = () => get<SharingInfo>('/driver/location-sharing');
export const setSharing = (orderId: string, share: boolean, version?: string) => post<SharingInfo>(`/orders/${orderId}/location-sharing`, { share, version });
