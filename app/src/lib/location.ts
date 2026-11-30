/* Standort während einer aktiven Fahrt an das Backend senden (für Live-Standort und ETA beim Kunden) */
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { isDemo, post } from './api';

let sub: Location.LocationSubscription | null = null;
let lastSent = 0;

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
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 15_000, distanceInterval: 50 }, pos => {
          if (Date.now() - lastSent < 15_000) return; lastSent = Date.now();
          post('/driver/location', { lat: pos.coords.latitude, lng: pos.coords.longitude }).catch(() => {});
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
