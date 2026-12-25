import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Field, HeaderSub, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { post } from '@/lib/api';
export default function Password() {
  const [a, setA] = useState(''), [b, setB] = useState(''), [c, setC] = useState('');
  const differ = !!c && c !== b; const { run, busy, error } = useAction();
  return <Screen header={<HeaderSub title="Passwort ändern" />}>
    <Field icon="lock" label="Aktuelles Passwort" value={a} onChangeText={setA} secure autoCapitalize="none" />
    <Field icon="lock" label="Neues Passwort" value={b} onChangeText={setB} secure autoCapitalize="none" />
    <Field icon="lock" label="Neues Passwort wiederholen" value={c} onChangeText={setC} secure autoCapitalize="none" error={differ ? 'Die Passwörter stimmen nicht überein.' : undefined} />
    <T size={13} color={C.muted}>Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen. Andere Geräte werden danach abgemeldet.</T>
    <LinkBtn label="Aktuelles Passwort vergessen?" size={14} onPress={() => router.push('/forgot')} />
    <ErrorText>{error}</ErrorText>
    <Button label="Passwort speichern" why={!a ? 'Gib zuerst dein aktuelles Passwort ein.' : !b ? 'Gib dein neues Passwort ein.' : 'Die neuen Passwörter sind noch nicht gleich.'} disabled={!a || !b || c !== b} loading={busy} onPress={async () => { if (await run(() => post('/me/password', { current: a, next: b }), { title: 'Passwort geändert' })) router.back(); }} />
  </Screen>;
}
