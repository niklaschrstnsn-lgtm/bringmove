/* „Anzeige aus Foto“ (backend ai.ts, Wortlaut der Zustimmung vom Eigentümer freigegeben): Nur das Titelbild geht an die KI, erst nach einem Tipp
 * und eigener Zustimmung. Die KI schlägt vor, ausgefüllt werden nur leere Felder, den Preis legt die Person selbst fest. Test: e2e/tests/app/ki-foto.spec.ts */
import { useState } from 'react';
import { Button, Sheet, T } from '@/components/ui';
import { ApiError, get, post, put, type MarketCard } from '@/lib/api';
import { money } from '@/lib/format';
import { refreshAll, useSession } from '@/lib/session';

export type PhotoIdea = { title: string | null; description: string | null; category: string | null };

/** Die Frage vor dem ersten Foto (Inserieren und KI-Chat). Der Wortlaut kommt vom Server */
export function PhotoConsentSheet({ ask, busy, onAllow, onClose, no }: { ask: { version: string; text: string[] } | null; busy: boolean; onAllow: () => void; onClose: () => void; no: string }) {
  return <Sheet visible={!!ask} onClose={onClose} title="Foto für die KI">
    {ask?.text.map(t => <T key={t}>{t}</T>)}
    <Button label="Fotos für die KI erlauben" loading={busy} onPress={onAllow} />
    <Button kind="outline" label={no} onPress={onClose} />
  </Sheet>;
}

export function PhotoAi({ imageId, onIdea }: { imageId: string; onIdea: (idea: PhotoIdea) => void }) {
  const { me, showToast } = useSession();
  const [ask, setAsk] = useState<{ version: string; text: string[] } | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  if (!me?.ai?.photo) return null;
  const fail = (e: unknown) => showToast({ title: e instanceof ApiError ? e.message : 'Das hat nicht geklappt.' });

  async function look() {
    setBusy(true); setNote('');
    try {
      const r = await post<{ idea: PhotoIdea | null; message: string | null }>('/ai/photo', { imageId });
      if (!r.idea) { setNote(r.message ?? ''); return; }
      onIdea(r.idea);
      // Preise erfindet niemand: nur, was echte ähnliche Inserate hier kosten
      const word = (r.idea.title ?? '').split(/\s+/).sort((a, b) => b.length - a.length)[0] ?? '';
      const found = word.length > 2 ? await get<{ items: (MarketCard & { mine?: boolean })[] }>(`/market/items?q=${encodeURIComponent(word)}&limit=40`).catch(() => null) : null;
      const prices = (found?.items ?? []).filter(i => i.kind !== 'wanted' && i.price > 0).map(i => i.price);
      setNote(`Von der KI vorgeschlagen, bitte prüf alles.${prices.length > 1 ? ` Inserate mit „${word}“ kosten hier ${money(Math.min(...prices))} bis ${money(Math.max(...prices))}.` : ''}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function start() {
    if (me!.ai!.photoOn) return look();
    try { setAsk(await get('/ai/photo-consent')); } catch (e) { fail(e); }
  }
  async function allow() {
    setBusy(true);
    try { await put('/ai/photo-consent', { on: true, version: ask!.version }); await refreshAll(); setAsk(null); await look(); } catch (e) { fail(e); setBusy(false); }
  }
  return <>
    <Button small kind="outline" label="Anzeige aus dem Titelbild ausfüllen" loading={busy && !ask} onPress={() => void start()} />
    {note ? <T size={13.5}>{note}</T> : null}
    <PhotoConsentSheet ask={ask} busy={busy} onAllow={() => void allow()} onClose={() => setAsk(null)} no="Selbst schreiben" />
  </>;
}
