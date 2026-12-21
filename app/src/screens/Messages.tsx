import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Empty, HeaderTitle, Icon, Screen, T, Thumb, Button } from '@/components/ui';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { get, type Thread } from '@/lib/api';
import { ago } from '@/lib/format';

/** Liste der Unterhaltungen (auch im Postfach) */
export function MessageList() {
  const { token } = useSession();
  const q = useQuery({ queryKey: ['threads'], queryFn: () => get<Thread[]>('/threads'), enabled: !!token, refetchInterval: 5000 });
  return (
    <>
      {(q.data ?? []).map(t => (
        <Pressable key={t.thread} accessibilityRole="button" onPress={() => router.push(`/chat/${encodeURIComponent(t.thread)}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: C.line }}>
          {t.thread.startsWith('support:') ? <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}><Icon name="headset" size={22} color="#fff" /></View> : <Thumb uri={t.image} size={48} radius={24} />}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T w="bold" size={16} color={C.navy}>{t.title}</T><T size={13} color={C.muted}>{t.last ? ago(t.last.at) : ''}</T></View>
            <T size={14} color={t.unread ? C.ink : C.muted} w={t.unread ? 'medium' : 'regular'} numberOfLines={1}>{t.subtitle ? `${t.subtitle}: ` : ''}{t.last ? `${t.last.mine ? 'Du: ' : ''}${t.last.body}` : ''}</T>
          </View>
          {t.unread > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{t.unread}</T></View>}
        </Pressable>
      ))}
      {q.data && !q.data.length && <Empty icon="msg" title="Noch keine Nachrichten" text="Hier landen deine Chats mit Kurieren, Käufern, Verkäufern und dem Support." />}
    </>
  );
}

export default function Messages() {
  const { token } = useSession();
  const header = <HeaderTitle title="Nachrichten" right={token ? <Bell /> : undefined} />;
  if (!token) return <Screen header={header}><Empty icon="msg" title="Melde dich an" text="Nachrichten mit Kurieren siehst du nach der Anmeldung."><Button label="Anmelden" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: 10 }} /></Empty></Screen>;
  return <Screen header={header} padded={false} gap={0} onRefresh={refreshAll}><MessageList /></Screen>;
}
