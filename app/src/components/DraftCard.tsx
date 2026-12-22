/* Ausgefüllte, aber noch nicht veröffentlichte Transportanfrage (liegt nur auf diesem Gerät). Ohne diesen Hinweis wirkt es, als wäre
 * die Anfrage verschwunden – kein Kurier kann sie sehen. */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Soft, T } from './ui';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

export function DraftCard() {
  const { draft } = useSession();
  const title = (draft as { title?: string } | null)?.title?.trim();
  if (!title) return null;
  return (
    <Soft style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="alert" size={20} color={C.orange} /><T w="bold" color={C.navy} style={{ flex: 1 }}>{`„${title}“ ist noch nicht veröffentlicht`}</T></View>
      <T size={14}>Kuriere sehen deine Anfrage erst, wenn du sie veröffentlichst.</T>
      <Button label="Anfrage prüfen und veröffentlichen" kind="outline" onPress={() => router.push('/customer/request')} />
    </Soft>
  );
}
