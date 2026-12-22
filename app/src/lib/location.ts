/* Live-Standort teilen – freiwillig, je Auftrag (backend/src/location.ts).
 * Die App sendet ausschließlich, solange der Server für dieses Konto eine laufende Freigabe meldet (me.driver.locationSharing).
 * Es läuft nichts im Hintergrund: Ist die App zu, wird nichts gesendet. */
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { get, isDemo, post } from './api';
import { refreshAll, useSession } from './session';

const INTERVAL = 10_000;
let sub: Location.LocationSubscription | null = null;
let wanted = false; // verhindert, dass ein noch startender Empfang nach dem Beenden weiterläuft
let lastSent = 0;

function stop() { wanted = false; sub?.remove(); sub = null; }
async function start() {
  if (wanted) return;
  wanted = true;
  try {
    // Hier nie fragen: Die Geräte-Freigabe holt askPermission() nach dem Tipp auf „Live-Standort teilen“
    if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') { wanted = false; return; }
    const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: INTERVAL, distanceInterval: 50 }, pos => {
      if (!wanted || Date.now() - lastSent < INTERVAL) return;
      lastSent = Date.now();
      const { latitude, longitude, heading } = pos.coords;
      // Schon auf dem Gerät auf etwa 100 m runden – die genaue Position verlässt es nicht
      const rough = (x: number) => Math.round(x * 1000) / 1000;
      post<{ active: boolean }>('/driver/location', { lat: rough(latitude), lng: rough(longitude), heading: heading != null && heading >= 0 ? heading : null })
        .then(r => { if (!r.active) { stop(); void refreshAll(); } }).catch(() => {});
    });
    if (wanted) sub = s; else s.remove();
  } catch { wanted = false; /* z. B. Browser ohne Standortdienst */ }
}

/** Einmal im Wurzel-Layout: startet und beendet das Senden passend zur Freigabe */
export function useLocationSharing() {
  const { me, token } = useSession();
  const on = !!token && !!me?.driver?.locationSharing;
  useEffect(() => { if (on && !isDemo()) void start(); else stop(); }, [on, me]);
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
export const openDeviceSettings = () => { if (Platform.OS !== 'web') void Linking.openSettings(); };

export type SharingInfo = {
  consent: { version: string; text: string }; active: { orderId: string; title: string; since: number } | null;
  log: { orderId: string; title: string; startedAt: number; endedAt: number | null; endReason: string | null }[];
};
export const getSharing = () => get<SharingInfo>('/driver/location-sharing');
export const setSharing = (orderId: string, share: boolean, version?: string) => post<SharingInfo>(`/orders/${orderId}/location-sharing`, { share, version });
