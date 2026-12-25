/* Postfach: Nachrichten (Chats) und Benachrichtigungen an einem Ort – erreichbar oben rechts auf jeder Hauptseite */
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HeaderSub, Screen, Segmented } from '@/components/ui';
import { PushCard } from '@/components/PushCard';
import { usePick } from '@/components/SwipeRow';
import { ChatsFooter, MessageList } from '@/screens/Messages';
import { NotesFooter, NotificationList } from './notifications';
import { useSession, refreshAll } from '@/lib/session';

type Tab = 'messages' | 'notifications';
export default function Inbox() {
  const { me } = useSession();
  const params = useLocalSearchParams<{ tab?: string }>();
  const msgs = me?.unreadMessages ?? 0, notes = me?.unreadNotifications ?? 0;
  // Ohne Vorgabe: dort starten, wo etwas Neues ist (Nachrichten zuerst)
  const [tab, setTab] = useState<Tab>(params.tab === 'notifications' || params.tab === 'messages' ? params.tab : !msgs && notes ? 'notifications' : 'messages');
  const chats = usePick(), alerts = usePick();
  const footer = tab === 'messages' ? (chats.on ? <ChatsFooter pick={chats} /> : undefined) : alerts.on ? <NotesFooter pick={alerts} /> : undefined;
  return (
    <Screen header={<HeaderSub title="Postfach" />} padded={false} gap={0} onRefresh={refreshAll} footer={footer}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
        <Segmented options={[{ value: 'messages' as const, label: msgs ? `Nachrichten (${msgs})` : 'Nachrichten' }, { value: 'notifications' as const, label: notes ? `Benachrichtigungen (${notes})` : 'Benachrichtigungen' }]} value={tab} onChange={setTab} />
      </View>
      <View style={{ paddingHorizontal: 20 }}><PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Nachrichten – auch wenn BringMove zu ist." /></View>
      {tab === 'messages' ? <MessageList pick={chats} /> : <NotificationList pick={alerts} />}
    </Screen>
  );
}
