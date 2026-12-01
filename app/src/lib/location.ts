/* Standort während einer aktiven Fahrt an das Backend senden (Live-Karte, Straße und Fahrzeit beim Kunden).
 * Alle 5 s bzw. 15 m; nur solange eine Fahrt läuft. */
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { isDemo, post } from './api';

let sub: Location.LocationSubscription | null = null;
let lastSent = 0;
let lastGeocode = 0;
let street: string | null = null;

export function useRideLocation(active: boolean) {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!active) { sub?.remove(); sub = null; return; }
      if (isDemo()) { setGranted(true); return; } // Demo im Browser: Standort wird simuliert
      const { status } = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: 'denied' as const }));
      if (cancelled) return;
      const ok = status === 'granted'; setGranted(ok);
      if (!ok || sub) return;
      try {
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 15 }, async pos => {
          if (Date.now() - lastSent < 5_000) return; lastSent = Date.now();
          const { latitude: lat, longitude: lng, heading, speed } = pos.coords;
          // Straßenname über den Geocoder des Handys (iOS/Android, ohne Zusatzdienst); höchstens alle 20 s
          if (Platform.OS !== 'web' && Date.now() - lastGeocode > 20_000) {
            lastGeocode = Date.now();
            try { const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }); street = a?.street ?? a?.name ?? street; } catch { /* ohne Straße */ }
          }
          post('/driver/location', { lat, lng, street, heading: heading != null && heading >= 0 ? heading : null, speed: speed != null && speed >= 0 ? speed : null }).catch(() => {});
        });
      } catch { /* z. B. Web ohne Standortdienst */ }
    })();
    return () => { cancelled = true; };
  }, [active]);
  const openSettings = async () => {
    const r = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (r?.status === 'granted') { setGranted(true); return; }
    if (Platform.OS !== 'web') Linking.openSettings();
  };
  return { granted, openSettings };
}
