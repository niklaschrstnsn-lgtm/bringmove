import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { get, uploadPhoto, ApiError, type Order, type Offer } from './api';
import { renderPhoto, NO_EDIT } from './photos';
import { refreshAll, useSession } from './session';

export const useOrders = (scope: 'active' | 'past' | 'all' = 'all', enabled = true) =>
  useQuery({ queryKey: ['orders', scope], queryFn: () => get<Order[]>(`/orders${scope === 'all' ? '' : `?scope=${scope}`}`), enabled, refetchInterval: 5000 });
export const useOrder = (id?: string) => useQuery({ queryKey: ['order', id], queryFn: () => get<Order>(`/orders/${id}`), enabled: !!id, refetchInterval: 4000 });
export const useOffers = (id?: string) => useQuery({ queryKey: ['offers', id], queryFn: () => get<Offer[]>(`/orders/${id}/offers`), enabled: !!id, refetchInterval: 5000 });

/** Führt eine API-Aktion aus, zeigt Fehler als Toast und lädt danach alle Daten neu */
export function useAction() {
  const { showToast } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run<T>(fn: () => Promise<T>, success?: { title: string; text?: string }): Promise<T | undefined> {
    setBusy(true); setError(null);
    try { const r = await fn(); await refreshAll(); if (success) showToast(success); return r; }
    catch (e) { const msg = e instanceof ApiError ? e.message : 'Etwas ist schiefgelaufen.'; setError(msg); if (!(e instanceof ApiError) || e.status !== 400) showToast({ title: msg }); return undefined; }
    finally { setBusy(false); }
  }
  return { run, busy, error, setError };
}

/** Foto aufnehmen (Kamera) oder aus der Mediathek wählen und hochladen */
/** doc = Prüfunterlage → privat gespeichert, ohne Link (Vorschau immer über `local`) */
export async function pickAndUpload(source: 'camera' | 'library' = 'camera', front = false, square = false, doc = false): Promise<{ id: string; url: string | null; local: string } | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: square, ...(square ? { aspect: [1, 1] as [number, number] } : {}), cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back };
  let res: ImagePicker.ImagePickerResult;
  if (source === 'camera' && perm.granted) {
    try { res = await ImagePicker.launchCameraAsync(opts); } catch { res = await ImagePicker.launchImageLibraryAsync(opts); } // z. B. Simulator/Web ohne Kamera
  } else res = await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  // Im Browser kommen Handyfotos unverkleinert (oft > 8 MB) → vorher verkleinern; scheitert das, geht das Original hoch
  let small: string | null = null;
  try { small = await renderPhoto(a.uri, square ? { ...NO_EDIT, aspect: '1:1' } : NO_EDIT); } catch { small = null; }
  const up = small ? await uploadPhoto(small, 'image/jpeg', undefined, doc) : await uploadPhoto(a.uri, a.mimeType ?? 'image/jpeg', (a as any).file, doc);
  return { ...up, local: small ?? a.uri };
}

/** aktuelle Zeit als State (für relative Zeitangaben), aktualisiert sich regelmäßig */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}
