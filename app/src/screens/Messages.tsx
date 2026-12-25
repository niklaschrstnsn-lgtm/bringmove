import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Bell, Empty, HeaderTitle, Icon, Screen, Sheet, T, Thumb, Button } from '@/components/ui';
import { LoadState } from '@/components/LoadState';
import { PushCard } from '@/components/PushCard';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { del, get, type Thread } from '@/lib/api';
import { ago } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { TrashBtn } from '@/app/notifications';

const isSupport = (t: Thread) => t.thread.startsWith('support:');

function ThreadRow({ t, onDelete }: { t: Thread; onDelete: (t: Thread) => void }) {
  const last = t.last ? `${t.last.mine ? 'Du: ' : ''}${t.last.body}` : isSupport(t) ? 'Fragen? Schreib uns.' : '';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line }}>
    <Pressable accessibilityRole="button" onPress={() => router.push(`/chat/${encodeURIComponent(t.thread)}`)} style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14, paddingLeft: 20, paddingRight: t.last ? 0 : 20 }}>
      {isSupport(t) ? <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}><Icon name="headset" size={24} color={C.blue} /></View>
        : t.person ? <Avatar initials={t.person.initials} uri={t.person.avatarUrl} size={52} /> : <Thumb uri={t.image} size={52} radius={10} />}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T w="semibold" size={16} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>{t.title}</T>
          {t.last && <T size={13} color={C.muted}>{ago(t.last.at)}</T>}
        </View>
        {!!t.subtitle && <T size={13.5} color={C.muted} numberOfLines={1}>{t.subtitle}</T>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <T size={14.5} color={t.unread ? C.ink : C.muted} w={t.unread ? 'semibold' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>{last}</T>
          {t.unread > 0 && <View accessibilityLabel={`${t.unread} ungelesen`} style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{t.unread}</T></View>}
        </View>
      </View>
    </Pressable>
    {t.last && <TrashBtn label={`Chat löschen: ${t.title}`} onPress={() => onDelete(t)} />}
    </View>
  );
}

/** Liste der Unterhaltungen (auch im Postfach): laufende zuerst, abgeschlossene darunter */
export function MessageList() {
  const { token, me } = useSession();
  const q = useQuery({ queryKey: ['threads'], queryFn: () => get<Thread[]>('/threads'), enabled: !!token, refetchInterval: 5000 });
  const { run, busy } = useAction(), [gone, setGone] = useState<Thread | null>(null);
  const remove = async () => { if (gone && await run(() => del(`/threads/${encodeURIComponent(gone.thread)}`), { title: 'Chat gelöscht' })) { setGone(null); refreshAll(); } };
  const open = (q.data ?? []).filter(t => t.canWrite), past = (q.data ?? []).filter(t => !t.canWrite);
  return (
    <>
      <LoadState q={q} what="Nachrichten" />
      {open.map(t => <ThreadRow key={t.thread} t={t} onDelete={setGone} />)}
      {!!past.length && <T accessibilityRole="header" w="semibold" size={14} color={C.muted} style={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: 4 }}>Frühere Chats</T>}
      {past.map(t => <ThreadRow key={t.thread} t={t} onDelete={setGone} />)}
      {q.data && !q.data.length && <Empty icon="msg" title="Noch keine Nachrichten" text={me?.shopAccount ? 'Hier landen deine Chats mit unserem Support.' : 'Hier landen deine Chats mit Kurieren, Käufern, Verkäufern und dem Support.'} />}
      <Sheet visible={!!gone} onClose={() => setGone(null)} title="Chat löschen?" actions={<><Button label="Chat löschen" kind="danger" loading={busy} onPress={remove} /><Button label="Abbrechen" kind="link" onPress={() => setGone(null)} /></>}>
        <T>{gone && isSupport(gone) ? 'Der bisherige Verlauf verschwindet bei dir. Unserem Support kannst du jederzeit neu schreiben.' : 'Der Chat verschwindet nur bei dir, dein Gegenüber sieht ihn weiter. Kommt eine neue Nachricht, taucht er wieder auf.'}</T>
      </Sheet>
    </>
  );
}

export default function Messages() {
  const { token } = useSession();
  const header = <HeaderTitle title="Nachrichten" right={token ? <Bell /> : undefined} />;
  if (!token) return <Screen header={header}><Empty icon="msg" title="Melde dich an" text="Nachrichten mit Kurieren siehst du nach der Anmeldung."><Button label="Anmelden" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: 10 }} /></Empty></Screen>;
  return <Screen header={header} padded={false} gap={0} onRefresh={refreshAll}>
    <View style={{ paddingHorizontal: 20 }}><PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Nachrichten – auch wenn BringMove zu ist." /></View>
    <MessageList />
  </Screen>;
}
