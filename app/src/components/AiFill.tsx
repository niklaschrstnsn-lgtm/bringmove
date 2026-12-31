/* „Beschreib es in einem Satz“: Die KI-Hilfe füllt Schritt 1 der Anfrage aus (docs/VERSCHMELZEN.md Teil c). Nur sichtbar, wenn sie angeboten wird,
 * gesendet wird erst mit dem Knopf und nur mit Zustimmung. Sie schreibt nur ins Formular, abgeschickt wird wie immer in Schritt 4. */
import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, LinkBtn, T } from '@/components/ui';
import { askAi, type AiSuggestion } from '@/lib/ai';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { wayFor } from '@/lib/wegweiser';

const ALARM = { emergency: 'Bist du in Gefahr oder ist jemand verletzt? Ruf bitte sofort 112 oder die Polizei unter 110 an.', fraud: 'Vorsicht, das kann ein Betrug sein. Gib kein Geld, keinen Schmuck und keine Bankkarte weiter. Im Zweifel hilft die Polizei: 110.' };
/** Notfall oder Betrug erkannt: nichts wird gesendet, dafür der passende Notruf */
export const AlarmNote = ({ kind }: { kind: 'emergency' | 'fraud' }) => <View accessibilityRole="alert" style={{ gap: 8 }}><T w="bold" color={C.red}>{ALARM[kind]}</T>
  <Button small kind="danger" icon="phone" label={kind === 'fraud' ? '110 anrufen' : '112 anrufen'} onPress={() => void Linking.openURL(kind === 'fraud' ? 'tel:110' : 'tel:112')} /></View>;
/** onFill übernimmt den Vorschlag und gibt zurück, was ausgefüllt wurde */
export function AiFill({ onFill }: { onFill: (s: AiSuggestion) => string[] }) {
  const { me } = useSession(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [alarm, setAlarm] = useState<'emergency' | 'fraud' | null>(null);
  const latest = useRef(onFill); useEffect(() => { latest.current = onFill; }); // was der Kunde tippt, während die KI rechnet, bleibt stehen
  if (!me?.ai?.available) return null;
  if (!me.ai.on) return <LinkBtn icon="chat" label="Mit KI-Hilfe ausfüllen" onPress={() => router.push('/ki-hilfe' as any)} />;
  const send = async () => {
    const way = wayFor(text); setNote('');
    if (way.alarm) { setAlarm(way.kind === 'fraud' ? 'fraud' : 'emergency'); return; }
    setAlarm(null); setBusy(true);
    const r = await askAi(text); setBusy(false);
    const filled = r.suggestion ? latest.current(r.suggestion) : [];
    setNote(r.message ?? (filled.length ? `Ausgefüllt: ${filled.join(', ')}. Die KI kann sich irren, bitte prüfen.` : 'Daraus konnte die KI nichts übernehmen. Füll die Felder bitte selbst aus.'));
  };
  return <Card padded style={{ gap: 10 }}>
    <Field label="Beschreib es in einem Satz" value={text} onChangeText={setText} multiline placeholder="z. B. Mein Sofa soll morgen Nachmittag abgeholt werden" hint="Die KI-Hilfe füllt die Felder für dich aus. Adresse und Nummer trägst du danach selbst ein." />
    <Button small label="Ausfüllen lassen" loading={busy} disabled={text.trim().length < 3} why={text.trim().length < 3 ? 'Schreib zuerst, was transportiert werden soll.' : null} onPress={() => void send()} />
    {alarm ? <AlarmNote kind={alarm} />
      : note ? <T size={14} color={C.navy} accessibilityLiveRegion="polite">{note}</T> : null}
  </Card>;
}
