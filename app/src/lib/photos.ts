/* Fotos für Inserate: mehrere auf einmal wählen, drehen, zuschneiden, verkleinern, hochladen.
 * Zuschneiden: festes Seitenverhältnis (Original, Quadrat, 4:3, 3:4), Ausschnitt mittig oder an den Rand geschoben.
 * Beim Auswählen mehrerer Fotos bietet das Handy kein Zuschneiden an – deshalb ein eigener Schritt danach. */
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { uploadPhoto } from './api';

export type Aspect = 'original' | '1:1' | '4:3' | '3:4';
export type Edit = { rotate: number; aspect: Aspect; shift: -1 | 0 | 1 };
export const NO_EDIT: Edit = { rotate: 0, aspect: 'original', shift: 0 };
export const ASPECTS: { value: Aspect; label: string }[] = [{ value: 'original', label: 'Original' }, { value: '1:1', label: 'Quadrat' }, { value: '4:3', label: 'Quer 4:3' }, { value: '3:4', label: 'Hoch 3:4' }];
const RATIO: Record<Aspect, number | null> = { original: null, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4 };
const MAX_SIDE = 1600;

/** Mehrere Fotos aus der Mediathek (Reihenfolge der Auswahl) */
export async function pickPhotos(max: number): Promise<{ uri: string; file?: Blob; mime?: string }[]> {
  if (max < 1) return [];
  await ImagePicker.requestMediaLibraryPermissionsAsync();
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: max, orderedSelection: true });
  if (res.canceled || !res.assets) return [];
  return res.assets.slice(0, max).map(a => ({ uri: a.uri, file: (a as any).file, mime: a.mimeType ?? undefined }));
}
/** Foto mit der Kamera */
export async function takePhoto(): Promise<{ uri: string; file?: Blob; mime?: string } | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  let res: ImagePicker.ImagePickerResult;
  if (perm.granted) { try { res = await ImagePicker.launchCameraAsync(opts); } catch { res = await ImagePicker.launchImageLibraryAsync(opts); } }
  else res = await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, file: (a as any).file, mime: a.mimeType ?? undefined };
}

/** Drehen + Zuschneiden + Verkleinern; liefert eine neue lokale Bild-URI (im Browser eine data:-URL) */
export async function renderPhoto(uri: string, e: Edit): Promise<string> {
  const base = await ImageManipulator.manipulate(uri).renderAsync();
  const turned = ((e.rotate % 360) + 360) % 360;
  let w = base.width, h = base.height;
  if (turned === 90 || turned === 270) [w, h] = [h, w];
  let ctx = ImageManipulator.manipulate(uri);
  if (turned) ctx = ctx.rotate(turned);
  const r = RATIO[e.aspect];
  if (r) {
    let cw = w, ch = Math.round(w / r);
    if (ch > h) { ch = h; cw = Math.round(h * r); }
    const freeX = w - cw, freeY = h - ch;
    const pos = (free: number) => Math.round(free * (e.shift === -1 ? 0 : e.shift === 1 ? 1 : 0.5));
    ctx = ctx.crop({ originX: pos(freeX), originY: pos(freeY), width: cw, height: ch });
    w = cw; h = ch;
  }
  if (Math.max(w, h) > MAX_SIDE) ctx = ctx.resize(w >= h ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: Platform.OS === 'web' });
  return Platform.OS === 'web' && out.base64 ? `data:image/jpeg;base64,${out.base64}` : out.uri;
}

/** Vorbereiten (verkleinern) und hochladen. Scheitert die Bearbeitung (z. B. Format), wird das Original hochgeladen. */
export async function preparePhoto(p: { uri: string; file?: Blob; mime?: string }, e: Edit = NO_EDIT) {
  let uri: string | null = null;
  try { uri = await renderPhoto(p.uri, e); } catch { uri = null; }
  const up = uri ? await uploadPhoto(uri, 'image/jpeg') : await uploadPhoto(p.uri, p.mime ?? 'image/jpeg', p.file);
  return { id: up.id, uri: uri ?? p.uri };
}
