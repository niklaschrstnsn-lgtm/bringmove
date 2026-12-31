/* Foto im KI-Chat (customer/ki.tsx): erst Zustimmung, dann aufnehmen oder auswählen. Das Foto wird verkleinert (dabei fallen Standort und
 * Aufnahmedaten weg), geht direkt an den Server und wird nirgends gespeichert. Die KI nennt nur Gegenstand und Größe. */
import { useEffect, useEffectEvent, useState } from 'react';
import { Platform, Pressable } from 'react-native';
import { Icon } from '@/components/Icon';
import { PhotoConsentSheet } from '@/components/PhotoAi';
import { Button, Sheet } from '@/components/ui';
import { ApiError, get, post, put } from '@/lib/api';
import { pickPhotos, renderPhoto, takePhoto, NO_EDIT } from '@/lib/photos';
import { refreshAll, useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export type ItemIdea = { title: string | null; size: string | null };

export function ChatPhoto({ openNow, disabled, onPhoto, onIdea }: { /** von der Kamera der Startseite: gleich fragen */ openNow?: boolean; disabled: boolean; onPhoto: (uri: string) => void; onIdea: (idea: ItemIdea | null, message: string | null) => void }) {
  const { me, showToast } = useSession();
  const [ask, setAsk] = useState<{ version: string; text: string[] } | null>(null), [choose, setChoose] = useState(false), [busy, setBusy] = useState(false);
  const auto = useEffectEvent(() => { if (openNow && me?.ai?.photo) void start(); });
  useEffect(() => { const t = setTimeout(() => auto(), 0); return () => clearTimeout(t); }, []);
  if (!me?.ai?.photo || Platform.OS !== 'web') return null;
  const fail = (e: unknown) => showToast({ title: e instanceof ApiError ? e.message : 'Das Foto konnte nicht geöffnet werden.' });

  async function start() {
    if (me!.ai!.photoOn) { setChoose(true); return; }
    try { setAsk(await get('/ai/photo-consent')); } catch (e) { fail(e); }
  }
  async function allow() {
    setBusy(true);
    try { await put('/ai/photo-consent', { on: true, version: ask!.version }); await refreshAll(); setAsk(null); setChoose(true); } catch (e) { fail(e); }
    setBusy(false);
  }
  async function send(source: 'camera' | 'library') {
    let uri = '';
    try {
      const p = source === 'camera' ? await takePhoto() : (await pickPhotos(1))[0];
      setChoose(false);
      if (!p) return;
      uri = await renderPhoto(p.uri, NO_EDIT);
    } catch (e) { setChoose(false); fail(e); return; }
    onPhoto(uri);
    try { const r = await post<{ idea: ItemIdea | null; message: string | null }>('/ai/photo-chat', { image: uri }); onIdea(r.idea, r.message); }
    catch (e) { onIdea(null, e instanceof ApiError ? e.message : 'Die KI kann das Foto gerade nicht ansehen.'); }
  }
  return <>
    <Pressable onPress={() => void start()} disabled={disabled} accessibilityRole="button" accessibilityLabel="Foto schicken" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.card, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}><Icon name="camera" size={22} color={C.blue} /></Pressable>
    <PhotoConsentSheet ask={ask} busy={busy} onAllow={() => void allow()} onClose={() => setAsk(null)} no="Ohne Foto weiter" />
    <Sheet visible={choose} onClose={() => setChoose(false)} title="Foto schicken">
      <Button label="Foto aufnehmen" icon="camera" onPress={() => void send('camera')} />
      <Button label="Aus der Galerie" kind="outline" onPress={() => void send('library')} />
    </Sheet>
  </>;
}
