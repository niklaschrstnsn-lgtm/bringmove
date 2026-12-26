import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Bell, Empty, HeaderTitle, Icon, Screen, Sheet, T, Thumb, Button } from '@/components/ui';
import { LoadState } from '@/components/LoadState';
import { PushCard } from '@/components/PushCard';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { del, get, post, type Thread } from '@/lib/api';
import { ago } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { PickBar, PickFooter, SwipeRow, usePick, type Pick } from '@/components/SwipeRow';

const isSupport = (t: Thread) => t.thread.startsWith('support:');

function ThreadRow({ t, pick, onDelete, onSwipe }: { t: Thread; pick: Pick; onDelete: (t: Thread) => void; onSwipe: (t: Thread) => void }) {
  const last = t.last ? `${t.last.mine ? 'Du: ' : ''}${t.last.body}` : isSupport(t) ? 'Fragen? Schreib uns.' : '';
  return (
    <SwipeRow id={t.thread} name={t.title} pick={pick} onPress={() => router.push(`/chat/${encodeURIComponent(t.thread)}`)} fixed={isSupport(t)} trash={!t.last ? undefined : isSupport(t) ? `Verlauf leeren: ${t.title}` : `Chat löschen: ${t.title}`} onTrash={() => onDelete(t)} onSwipe={() => onSwipe(t)}>
      {isSupport(t) ? <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}><Icon name="headset" size={24} color={C.blue} /></View>
        : t.person ? <Avatar initials={t.person.initials} uri={t.person.avatarUrl} size={52} /> : <Thumb uri={t.image} size={52} radius={10} />}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T w="semibold" size={16} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>{t.title}</T>
          {t.last && <T size={13} color={C.muted}>{ago(t.last.at)}</T>}
        </View>
        {isSupport(t) && <T size={13.5} color={C.muted}>Angeheftet</T>}
        {!!t.subtitle && <T size={13.5} color={C.muted} numberOfLines={1}>{t.subtitle}</T>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <T size={14.5} color={t.unread ? C.ink : C.muted} w={t.unread ? 'semibold' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>{last}</T>
          {t.unread > 0 && <View accessibilityLabel={`${t.unread} ungelesen`} style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{t.unread}</T></View>}
        </View>
      </View>
    </SwipeRow>
  );
}

export const ChatsFooter = ({ pick }: { pick: Pick }) => <PickFooter pick={pick} one="Chat" many="Chats" text="Die Chats verschwinden nur bei dir. Kommt eine neue Nachricht, taucht der Chat wieder auf." remove={async threads => { const r = await post('/threads/delete', { threads }); refreshAll(); return r; }} />;

/** Liste der Unterhaltungen (auch im Postfach): laufende zuerst, abgeschlossene darunter */
export function MessageList({ pick }: { pick: Pick }) {
  const { token, me } = useSession();
  const q = useQuery({ queryKey: ['threads'], queryFn: () => get<Thread[]>('/threads'), enabled: !!token, refetchInterval: 5000 });
  const { run, busy } = useAction(), [gone, setGone] = useState<Thread | null>(null);
  // Wischen und dann „Löschen“ antippen sind schon zwei Schritte, dort keine Rückfrage mehr
  const remove = async (t: Thread | null) => { if (t && await run(() => del(`/threads/${encodeURIComponent(t.thread)}`), { title: isSupport(t) ? 'Verlauf geleert' : 'Chat gelöscht' })) { setGone(null); refreshAll(); } };
  // Der Support steht immer ganz oben und bleibt stehen (Wunsch Eigentümer 26.12.2026)
  const open = (q.data ?? []).filter(t => t.canWrite).sort((a, b) => Number(isSupport(b)) - Number(isSupport(a))), past = (q.data ?? []).filter(t => !t.canWrite);
  return (
    <>
      <LoadState q={q} what="Nachrichten" />
      <PickBar pick={pick} ids={(q.data ?? []).filter(t => t.last && !isSupport(t)).map(t => t.thread)} />
      {open.map(t => <ThreadRow key={t.thread} t={t} pick={pick} onDelete={setGone} onSwipe={remove} />)}
      {!!past.length && <T accessibilityRole="header" w="semibold" size={14} color={C.muted} style={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: 4 }}>Frühere Chats</T>}
      {past.map(t => <ThreadRow key={t.thread} t={t} pick={pick} onDelete={setGone} onSwipe={remove} />)}
      {q.data && !q.data.length && <Empty icon="msg" title="Noch keine Nachrichten" text={me?.shopAccount ? 'Hier landen deine Chats mit unserem Support.' : 'Hier landen deine Chats mit Kurieren, Käufern, Verkäufern und dem Support.'} />}
      <Sheet visible={!!gone} onClose={() => setGone(null)} title={gone && isSupport(gone) ? 'Verlauf leeren?' : 'Chat löschen?'} actions={<><Button label={gone && isSupport(gone) ? 'Verlauf leeren' : 'Chat löschen'} kind="danger" loading={busy} onPress={() => remove(gone)} /><Button label="Abbrechen" kind="link" onPress={() => setGone(null)} /></>}>
        <T>{gone && isSupport(gone) ? 'Die bisherigen Nachrichten verschwinden bei dir. Der Support bleibt oben stehen, du kannst ihm jederzeit neu schreiben.' : 'Der Chat verschwindet nur bei dir, dein Gegenüber sieht ihn weiter. Kommt eine neue Nachricht, taucht er wieder auf.'}</T>
      </Sheet>
    </>
  );
}

export default function Messages() {
  const { token } = useSession(), pick = usePick();
  const header = <HeaderTitle title="Nachrichten" right={token ? <Bell /> : undefined} />;
  if (!token) return <Screen header={header}><Empty icon="msg" title="Melde dich an" text="Nachrichten mit Kurieren siehst du nach der Anmeldung."><Button label="Anmelden" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: 10 }} /></Empty></Screen>;
  return <Screen header={header} padded={false} gap={0} onRefresh={refreshAll} footer={pick.on ? <ChatsFooter pick={pick} /> : undefined}>
    <View style={{ paddingHorizontal: 20 }}><PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Nachrichten – auch wenn BringMove zu ist." /></View>
    <MessageList pick={pick} />
  </Screen>;
}
