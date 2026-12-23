/* Ausweis angefordert (nur bei Auffälligkeiten): bis zur Bestätigung keine neuen Buchungen (backend/src/watch.ts) */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, T } from './ui';
import { C } from '@/lib/theme';
import type { Me } from '@/lib/api';

export function IdentityNotice({ me }: { me: Me }) {
  if (!me.identityRequest) return null;
  const sent = me.identityStatus === 'pending';
  return <Card padded style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="id" size={22} color={C.orange} /><T w="bold" size={16.5} color={C.navy} style={{ flex: 1 }}>{sent ? 'Dein Ausweis wird geprüft' : 'Bitte bestätige deine Identität'}</T></View>
    <T size={14.5}>{sent ? 'Neue Buchungen gehen weiter, sobald wir fertig sind.' : `${me.identityRequest.reason} Bis dahin gehen keine neuen Buchungen.`}</T>
    {!sent && <Button label="Ausweis fotografieren" kind="outline" onPress={() => router.push('/identity')} />}
  </Card>;
}
