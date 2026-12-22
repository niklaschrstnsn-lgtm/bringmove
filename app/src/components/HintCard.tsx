/* Neutraler Hinweis zu Gewerbe und Steuern (backend/src/hints.ts): Karte im Profil → Fenster mit Wortlaut → „Gelesen“ speichert den Zeitpunkt.
 * Nur Information: Wer nicht bestätigt, hat keine Nachteile. */
import { useState } from 'react';
import { Button, Card, ErrorText, Row, Sheet, T } from './ui';
import { C } from '@/lib/theme';
import { post, type Hint } from '@/lib/api';
import { useAction } from '@/lib/hooks';

export function HintCard({ hint }: { hint: Hint }) {
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useAction();
  const confirm = async () => { if (await run(() => post(`/driver/hints/${hint.id}/confirm`, { confirm: true }), { title: 'Gespeichert', text: 'Du findest den Hinweis in deiner Datenauskunft.' })) setOpen(false); };
  return (
    <>
      <Card onPress={() => setOpen(true)} accessibilityLabel={`Hinweis ansehen: ${hint.title}`}>
        <Row top icon="info" label={<><T w="bold" color={C.navy}>{hint.title}</T><T size={13.5} color={C.muted}>Kurze Information, ohne Folgen für dein Konto</T></>} right={<T w="semibold" size={14} color={C.blue}>Ansehen</T>} />
      </Card>
      <Sheet visible={open} onClose={() => setOpen(false)} title={hint.title} actions={<><Button label="Gelesen" loading={busy} onPress={confirm} /><Button label="Später" kind="link" onPress={() => setOpen(false)} /></>}>
        {hint.text.split('\n\n').map(p => <T key={p}>{p}</T>)}
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </>
  );
}
