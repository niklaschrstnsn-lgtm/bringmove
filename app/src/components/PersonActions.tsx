/* Jemandem privat schreiben oder jemanden blockieren (backend/src/people.ts) */
import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Check, ErrorText, Sheet, T } from '@/components/ui';
import { CButton } from '@/components/Community';
import { ApiError, post } from '@/lib/api';
import { refreshAll, useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';

/** Unterhaltung öffnen. Wer noch in keiner Gruppe war, bestätigt einmal das Mindestalter (sheet) */
export function useWriteTo() {
  const [ask, setAsk] = useState<{ id: string; postId?: string } | null>(null), [adult, setAdult] = useState(false), [busy, setBusy] = useState(false), { showToast } = useSession();
  const go = async (id: string, postId?: string, ok?: boolean) => {
    if (busy) return; setBusy(true);
    try { const r = await post<{ thread: string }>(`/people/${id}/chat`, { postId, adult: ok }); setAsk(null); router.push(`/chat/${encodeURIComponent(r.thread)}`); }
    catch (e) { if (e instanceof ApiError && e.code === 'adult' && !ok) setAsk({ id, postId }); else { setAsk(null); showToast({ title: e instanceof ApiError ? e.message : 'Der Chat konnte nicht geöffnet werden.' }); } }
    finally { setBusy(false); }
  };
  const sheet = <Sheet visible={!!ask} onClose={() => setAsk(null)} title="Nachricht schreiben" actions={<><Button label="Weiter" why="Bestätige zuerst dein Alter." disabled={!adult} loading={busy} onPress={() => { if (ask) void go(ask.id, ask.postId, true); }} /><Button label="Abbrechen" kind="link" onPress={() => setAsk(null)} /></>}>
    <T size={15}>Private Nachrichten gibt es erst ab 18 Jahren. Bleib freundlich, und schick kein Geld im Voraus an Leute, die du nicht kennst.</T><Check label="Ich bin mindestens 18 Jahre alt." on={adult} onPress={() => setAdult(!adult)} /></Sheet>;
  return { go, busy, sheet };
}
export function WriteButton({ id, name, postId }: { id: string; name: string; postId?: string }) {
  const w = useWriteTo();
  return <><CButton tone="tint" icon="pencilFill" label="Nachricht schreiben" a11y={`Nachricht an ${name} schreiben`} loading={w.busy} onPress={() => void w.go(id, postId)} />{w.sheet}</>;
}
export function BlockSheet({ id, name, visible, onClose, onDone }: { id: string; name: string; visible: boolean; onClose: () => void; onDone?: () => void }) {
  const { run, busy, error } = useAction();
  const block = async () => { if (await run(() => post(`/people/${id}/block`, { on: true }), { title: `${name} ist blockiert` })) { onClose(); onDone?.(); void refreshAll(); } };
  return <Sheet visible={visible} onClose={onClose} title={`${name} blockieren?`} actions={<><Button label="Blockieren" kind="danger" loading={busy} onPress={block} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
    <T size={15}>Ihr könnt euch dann nicht mehr schreiben und seht die Beiträge und Antworten des anderen nicht mehr. {name} bekommt darüber keine Mitteilung. Rückgängig machen kannst du es unter Profil → Einstellungen → Blockierte Personen.</T><ErrorText>{error}</ErrorText></Sheet>;
}
