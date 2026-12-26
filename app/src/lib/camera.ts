/* Fotos aufnehmen. Auf Android-Handys im Browser nimmt die App das Foto selbst auf (components/CameraHost.web.tsx):
 * Öffnet man dort die Kamera-App, wirft das Handy bei wenig Speicher die Webseite aus dem Speicher und lädt sie danach neu –
 * Foto und Eingaben sind dann weg (Meldung des Eigentümers 25.12.2026). Überall sonst bleibt es bei der Kamera des Geräts. */
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { hold } from './hold';

export type Shot = { uri: string; file?: Blob; mimeType?: string };
export type Want = { front: boolean };
/** Foto, abgebrochen (null) oder ein anderer Weg */
export type CameraResult = Shot | 'system' | 'library' | null;

let host: ((w: Want) => Promise<CameraResult>) | null = null;
export const setCameraHost = (h: typeof host) => { host = h; };
const inApp = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) && !!navigator.mediaDevices?.getUserMedia && !!host;

const first = (r: ImagePicker.ImagePickerResult): Shot | null => { const a = r.canceled ? null : r.assets?.[0]; return a ? { uri: a.uri, file: (a as { file?: Blob }).file, mimeType: a.mimeType ?? undefined } : null; };

export async function shoot(opts: ImagePicker.ImagePickerOptions): Promise<Shot | null> {
  const release = hold();
  try {
    if (inApp()) {
      const r = await host!({ front: opts.cameraType === ImagePicker.CameraType.front });
      if (r === 'library') return first(await ImagePicker.launchImageLibraryAsync(opts));
      if (r !== 'system') return r;
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return first(await ImagePicker.launchImageLibraryAsync(opts));
    let res: ImagePicker.ImagePickerResult;
    try { res = await ImagePicker.launchCameraAsync(opts); } catch { res = await ImagePicker.launchImageLibraryAsync(opts); } // z. B. Simulator/Web ohne Kamera
    return first(res);
  } finally { release(); }
}
/** Mediathek öffnen, ohne dass sich die Seite dabei neu lädt */
export async function pick(opts: ImagePicker.ImagePickerOptions): Promise<ImagePicker.ImagePickerResult> {
  const release = hold();
  try { await ImagePicker.requestMediaLibraryPermissionsAsync(); return await ImagePicker.launchImageLibraryAsync(opts); } finally { release(); }
}
export const pickOne = async (opts: ImagePicker.ImagePickerOptions) => first(await pick(opts));
