/* Position laufend messen. Im Browser direkt über das Gerät: expo-location fragt dort nur grob ab (ohne enableHighAccuracy)
 * und verwechselt die Kennungen, wenn schon einmal gemessen wurde – dann kommt keine Position an (31.12.2026). */
import { Platform } from 'react-native';
import * as Location from 'expo-location';

export type Gps = { latitude: number; longitude: number; heading: number | null; accuracy: number | null };
export async function watchPlace(onFix: (g: Gps) => void, { every = 1000, meters = 3, onError }: { every?: number; meters?: number; onError?: () => void } = {}): Promise<{ remove: () => void }> {
  if (Platform.OS === 'web') {
    const geo = globalThis.navigator?.geolocation;
    if (!geo) throw new Error('no geolocation');
    const id = geo.watchPosition(p => onFix(p.coords), () => onError?.(), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 });
    return { remove: () => geo.clearWatch(id) };
  }
  return Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: every, distanceInterval: meters }, p => onFix(p.coords));
}
