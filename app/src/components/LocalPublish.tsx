/* Veröffentlichen der eigenen Webseite: Erst was fehlt, dann ausdrücklich bestätigen. Ohne Haken geht nichts online. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Check, ErrorText, Sheet, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { setLocal, type LocalMine, type LocalSite, type Part } from '@/lib/local';

export function MissingList({ site, onPart }: { site: LocalSite; onPart: (p: Part) => void }) {
  return <View>{site.missing.map((m, i) => <Pressable key={m.text} onPress={() => onPart(m.part)} accessibilityRole="button" accessibilityLabel={`${m.text} ergänzen`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
    <T style={{ flex: 1 }}>{m.text}</T><Icon name="right" size={18} color={C.navySoft} /></Pressable>)}</View>;
}
export function PublishSheet({ site, visible, onClose, onPart }: { site: LocalSite; visible: boolean; onClose: () => void; onPart: (p: Part) => void }) {
  const { run, busy, error, setError } = useAction(), [ok, setOk] = useState(false), close = () => { setOk(false); setError(null); onClose(); };
  const go = async () => { const r = await run(() => post<LocalMine>('/local/mine/publish', { confirm: ok })); if (r) { setLocal(r); close(); } };
  if (site.missing.length) return <Sheet visible={visible} onClose={close} title="Das fehlt noch" actions={<Button label="Weiter bearbeiten" kind="outline" onPress={close} />}><T color={C.muted}>Danach kannst du deine Seite veröffentlichen.</T><MissingList site={site} onPart={p => { close(); onPart(p); }} /></Sheet>;
  return <Sheet visible={visible} onClose={close} title={site.needsReview ? 'Zur Prüfung senden?' : site.online ? 'Änderungen veröffentlichen?' : 'Seite veröffentlichen?'}
    actions={<><Button label={site.needsReview ? 'Zur Prüfung senden' : 'Jetzt veröffentlichen'} loading={busy} disabled={!ok} onPress={go} /><Button label="Noch nicht" kind="outline" onPress={close} /></>}>
    <T>{site.needsReview ? 'Unser Team prüft einmal Name, Adresse und Impressum. Danach geht deine Seite online. Texte, Bilder und Farben kannst du später jederzeit ohne Prüfung ändern.' : 'Deine Seite ist danach für alle sichtbar. Du kannst sie jederzeit ändern oder ausschalten.'}</T>
    {site.test && <T color={C.muted}>Das ist die Testseite. Sie bleibt als Testseite gekennzeichnet und erscheint nicht bei Google.</T>}
    <Check on={ok} onPress={() => setOk(!ok)} label="Meine Angaben stimmen, und ich darf alle Texte und Bilder verwenden." />
    <ErrorText>{error}</ErrorText>
  </Sheet>;
}
