/* Zeilen „Abmelden“ und „Konto löschen“ mit Rückfrage (Profil und Laden-Bereich) */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Info, Row, Sheet, T } from './ui';
import { C } from '@/lib/theme';
import { del, type Me } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { HoldButton } from '@/components/Confirm';

// Erst alle Seiten darunter schließen: Sonst bliebe die Startseite des alten Kontos im Hintergrund liegen
function leave() { if (router.canDismiss()) router.dismissAll(); router.replace('/'); }

export function AccountEnd({ me }: { me: Me }) {
  const { logout, dropDraft } = useSession(), { run, busy, error } = useAction();
  const [sheet, setSheet] = useState<'logout' | 'delete' | null>(null);
  return <>
    <Row icon="logout" label="Abmelden" onPress={() => setSheet('logout')} />
    <View style={{ height: 1, backgroundColor: C.line }} />
    {me.role === 'admin'
      ? <View style={{ padding: 16 }}><T size={13.5} color={C.muted}>Dieses Konto ist ein Zugang zur BringMove-Konsole und lässt sich nicht in der App löschen. Ein Inhaber kann es in der Konsole unter „Team“ deaktivieren.</T></View>
      : <Row label={<T size={15.5} color={C.red}>Konto löschen</T>} onPress={() => setSheet('delete')} />}
    <Sheet visible={sheet === 'logout'} onClose={() => setSheet(null)} title="Abmelden?" actions={<><Button label="Abmelden" onPress={async () => { setSheet(null); await logout(); leave(); }} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}><T>Du kannst dich jederzeit wieder anmelden.</T></Sheet>
    <Sheet visible={sheet === 'delete'} onClose={() => setSheet(null)} title="Konto endgültig löschen?" actions={<><HoldButton label="Konto löschen" loading={busy} onConfirm={async () => { if (await run(() => del('/me'), { title: 'Dein Konto wurde gelöscht.' })) { setSheet(null); await dropDraft(); await logout(); leave(); } }} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
      <T>{me.shopAccount ? 'Dein Laden mit Artikeln, Neuigkeiten und Bewertungen, deine Webseite und deine Daten werden gelöscht. Rechnungen bewahren wir auf, solange es das Gesetz verlangt.' : 'Deine Daten werden gelöscht. Abgeschlossene Aufträge bleiben aus rechtlichen Gründen anonymisiert gespeichert.'}</T>
      {error && <Info>{error}</Info>}
    </Sheet>
  </>;
}
