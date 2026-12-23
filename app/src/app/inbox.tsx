/* Postfach: Nachrichten (Chats) und Benachrichtigungen an einem Ort – erreichbar oben rechts auf jeder Hauptseite */
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HeaderSub, Screen, Segmented } from '@/components/ui';
import { PushCard } from '@/components/PushCard';
import { MessageList } from '@/screens/Messages';
import { NotificationList } from './notifications';
import { useSession, refreshAll } from '@/lib/session';

type Tab = 'messages' | 'notifications';
export default function Inbox() {
  const { me } = useSession();
  const params = useLocalSearchParams<{ tab?: string }>();
  const msgs = me?.unreadMessages ?? 0, notes = me?.unreadNotifications ?? 0;
  // Ohne Vorgabe: dort starten, wo etwas Neues ist (Nachrichten zuerst)
  const [tab, setTab] = useState<Tab>(params.tab === 'notifications' || params.tab === 'messages' ? params.tab : !msgs && notes ? 'notifications' : 'messages');
  return (
    <Screen header={<HeaderSub title="Postfach" />} padded={false} gap={0} onRefresh={refreshAll}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
        <Segmented options={[{ value: 'messages' as const, label: msgs ? `Nachrichten (${msgs})` : 'Nachrichten' }, { value: 'notifications' as const, label: notes ? `Benachrichtigungen (${notes})` : 'Benachrichtigungen' }]} value={tab} onChange={setTab} />
      </View>
      <View style={{ paddingHorizontal: 20 }}><PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Nachrichten – auch wenn BringMove zu ist." /></View>
      {tab === 'messages' ? <MessageList /> : <NotificationList />}
    </Screen>
  );
}
