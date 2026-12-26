import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { get, uploadPhoto, ApiError, type Order, type Offer } from './api';
import { renderPhoto, NO_EDIT } from './photos';
import { pickOne, shoot } from './camera';
import { queryClient, refreshAll, useSession } from './session';

export const useOrders = (scope: 'active' | 'past' | 'all' = 'all', enabled = true) =>
  useQuery({ queryKey: ['orders', scope], queryFn: () => get<Order[]>(`/orders${scope === 'all' ? '' : `?scope=${scope}`}`), enabled, refetchInterval: 5000 });
export const useOrder = (id?: string) => useQuery({ queryKey: ['order', id], queryFn: () => get<Order>(`/orders/${id}`), enabled: !!id, refetchInterval: 4000 });
export const useOffers = (id?: string) => useQuery({ queryKey: ['offers', id], queryFn: () => get<Offer[]>(`/orders/${id}/offers`), enabled: !!id, refetchInterval: 5000 });

/** Antwortet der Server mit dem Auftrag, zeigen die Seiten ihn sofort – ohne ihn noch einmal zu laden */
function showNow(r: unknown) {
  const o = r as Order | null | undefined;
  if (!o || typeof o !== 'object' || !o.id || !o.status || !o.pickup || !o.window) return;
  queryClient.setQueryData(['order', o.id], o);
  queryClient.setQueryData(['ride'], (x: { ride: Order | null } | undefined) => (x?.ride?.id === o.id && o.status !== 'delivered' ? { ...x, ride: o } : x));
}
/** So lange darf das Neuladen einen Knopf höchstens aufhalten (App-Test 25.12.2026: „Abholung bestätigen“ lud mehrere Sekunden,
 *  weil auf jede geöffnete Abfrage gewartet wurde). Danach läuft es im Hintergrund weiter. */
const REFRESH_WAIT = 500;
const refreshBriefly = () => Promise.race([refreshAll(), new Promise(done => setTimeout(done, REFRESH_WAIT))]);

/** Führt eine API-Aktion aus, zeigt Fehler als Toast und lädt danach alle Daten neu */
/** So lange steht der Haken im Knopf */
export const tick = () => new Promise<void>(r => setTimeout(r, 550));
export function useAction() {
  const { showToast } = useSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** tick: Der Knopf (done={done}) zeigt vor dem Weitergehen kurz einen Haken */
  async function run<T>(fn: () => Promise<T>, success?: { title?: string; text?: string; tick?: boolean }): Promise<T | undefined> {
    setBusy(true); setError(null);
    try { const r = await fn(); showNow(r); await refreshBriefly(); if (success?.tick) { setDone(true); await tick(); } if (success?.title) showToast({ title: success.title, text: success.text }); return r; }
    catch (e) { const msg = e instanceof ApiError ? e.message : 'Etwas ist schiefgelaufen.'; setError(msg); if (!(e instanceof ApiError) || e.status !== 400) showToast({ title: msg }); return undefined; }
    finally { setBusy(false); setDone(false); }
  }
  return { run, busy, done, error, setError };
}

/** Ladezeichen am Foto: `upload(feld, async picked => { … pickAndUpload(…, picked) …; Foto eintragen })`.
 *  `uploading(feld)` gilt ab der Auswahl, bis das Foto eingetragen ist. So lange wird für dasselbe Feld kein zweites angenommen. */
export function useUpload() {
  const [fields, setFields] = useState<string[]>([]);
  const uploading = (field?: string) => (field === undefined ? fields.length > 0 : fields.includes(field));
  async function upload(field: string, fn: (picked: () => void) => Promise<void>) {
    if (fields.includes(field)) return;
    try { await fn(() => setFields(x => [...x, field])); } finally { setFields(x => x.filter(f => f !== field)); }
  }
  return { upload, uploading };
}

/** Foto aufnehmen (Kamera) oder aus der Mediathek wählen und hochladen */
/** doc = Prüfunterlage → privat gespeichert, ohne Link (Vorschau immer über `local`) */
export async function pickAndUpload(source: 'camera' | 'library' = 'camera', front = false, square = false, doc = false, /** sobald ein Foto gewählt ist, vor dem Hochladen */ picked?: () => void): Promise<{ id: string; url: string | null; local: string } | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: square, ...(square ? { aspect: [1, 1] as [number, number] } : {}), cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back };
  const a = source === 'camera' ? await shoot(opts) : await pickOne(opts);
  if (!a) return null;
  picked?.();
  // Im Browser kommen Handyfotos unverkleinert (oft > 8 MB) → vorher verkleinern; scheitert das, geht das Original hoch
  let small: string | null = null;
  try { small = await renderPhoto(a.uri, square ? { ...NO_EDIT, aspect: '1:1' } : NO_EDIT); } catch { small = null; }
  const up = small ? await uploadPhoto(small, 'image/jpeg', undefined, doc) : await uploadPhoto(a.uri, a.mimeType ?? 'image/jpeg', a.file, doc);
  return { ...up, local: small ?? a.uri };
}

/** aktuelle Zeit als State (für relative Zeitangaben), aktualisiert sich regelmäßig */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}
