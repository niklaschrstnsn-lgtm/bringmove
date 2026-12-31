import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Icon, LinkBtn, Screen, Sheet, T, Thumb } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { LoadState } from '@/components/LoadState';
import { PickBar, PickFooter, SwipeRow, usePick, type Pick } from '@/components/SwipeRow';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { linkTo, queryClient, refreshAll } from '@/lib/session';
import { del, get, post, type Notification } from '@/lib/api';
import { ago } from '@/lib/format';

/** Symbol je Art der Meldung; Unbekanntes bekommt die Glocke */
const ICON: Record<string, IconName> = {
  new_request: 'box', express_expired: 'clock', new_offer: 'handshake', offer_accepted: 'handshake', offer_rejected: 'x', direct_booking: 'cal', direct_confirmed: 'check', direct_declined: 'x',
  on_way: 'truck', at_pickup: 'pin', in_transit: 'truck', at_dropoff: 'home', delivered: 'check', delay: 'clock', delay_accepted: 'check', delay_declined: 'x', rescheduled: 'cal', issue: 'warn', cancelled: 'x', driver_cancelled: 'x',
  pickup_code: 'lock', code_locked: 'lock', code_unlocked: 'lock', message: 'chat', hint: 'doc', market: 'tag', shop: 'store', case_question: 'headset', case_closed: 'headset',
  selfie_due: 'camera', selfie_ok: 'check', listing_paused: 'camera', verified: 'shield', rejected: 'warn', suspended: 'warn', identity_ok: 'shield', identity_rejected: 'warn',
  private_limit: 'info', trade_ok: 'check', trade_rejected: 'warn', identity_request: 'id',
  tip: 'euro', refund: 'euro', refund_info: 'euro', team_joined: 'users', team_removed: 'users', ride_assigned: 'truck', ride_unassigned: 'truck', driver_assigned: 'user',
};
const iconOf = (type: string): IconName => ICON[type] ?? (/^(payout|claim)_/.test(type) ? 'euro' : 'bell');
const URGENT = ['at_dropoff', 'delay', 'case_question', 'selfie_due'];
/** Chat-Nachrichten stehen unter „Nachrichten“, nicht noch einmal hier */
const isChat = (n: Notification) => n.type === 'message' && n.link?.screen === 'chat';

const Heading = ({ children }: { children: string }) => <T accessibilityRole="header" w="semibold" size={14} color={C.muted} style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4 }}>{children}</T>;

export const NotesFooter = ({ pick }: { pick: Pick }) => <PickFooter pick={pick} one="Meldung" many="Meldungen" text="Deine Aufträge und Chats bleiben erhalten." remove={async ids => { const r = await post('/notifications/delete', { ids }); queryClient.setQueryData<Notification[]>(['notifications'], l => l?.filter(x => !ids.includes(x.id))); refreshAll(); return r; }} />;

/** Benachrichtigungen (auch im Postfach) */
export function NotificationList({ pick }: { pick: Pick }) {
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => get<Notification[]>('/notifications'), refetchInterval: 6000 });
  const list = (q.data ?? []).filter(n => !isChat(n)), unread = list.filter(n => !n.read), read = list.filter(n => n.read);
  const open = async (n: Notification) => { await post(`/notifications/${n.id}/read`).catch(() => {}); refreshAll(); linkTo(n.link); };
  const { run, busy } = useAction(), [all, setAll] = useState(false);
  // Sofort aus der Liste nehmen; klappt es nicht, holt das Neuladen sie zurück
  const remove = async (n: Notification) => { queryClient.setQueryData<Notification[]>(['notifications'], l => l?.filter(x => x.id !== n.id)); await run(() => del(`/notifications/${n.id}`)); refreshAll(); };
  const removeAll = async () => { if (await run(() => del('/notifications'), { title: 'Benachrichtigungen gelöscht' })) { queryClient.setQueryData(['notifications'], []); setAll(false); } };
  const item = (n: Notification) => {
    const orange = n.important && !n.read && URGENT.includes(n.type);
    return (
      <SwipeRow key={n.id} id={n.id} name={n.title} pick={pick} far onPress={() => open(n)} trash={`Löschen: ${n.title}`} onTrash={() => remove(n)} onSwipe={() => remove(n)}>
        {n.image ? <Thumb uri={n.image} size={48} radius={10} /> : <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: orange ? C.orangeBg : C.soft2, alignItems: 'center', justifyContent: 'center' }}><Icon name={iconOf(n.type)} size={23} color={orange ? C.orange : C.navy} /></View>}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <T w={n.read ? 'medium' : 'bold'} size={16} color={C.navy} style={{ flex: 1 }}>{n.title}</T>
            {!n.read && <View accessibilityLabel="Neu" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.fill, marginTop: 7 }} />}
          </View>
          <T raw={n.type === 'message'} size={14.5} color={n.read ? C.muted : C.ink}>{n.body}</T>
          <T size={13} color={C.muted}>{ago(n.at)}</T>
        </View>
      </SwipeRow>
    );
  };
  return (
    <>
      <LoadState q={q} what="Meldungen" />
      <PickBar pick={pick} ids={list.map(n => n.id)} />
      {!!unread.length && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}><Heading>Neu</Heading>
        <Pressable onPress={async () => { await post('/notifications/read-all').catch(() => {}); refreshAll(); }} accessibilityRole="button" style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 }}><T w="semibold" size={14} color={C.blue}>Alle als gelesen</T></Pressable></View>}
      {unread.map(item)}
      {!!read.length && <Heading>Gelesen</Heading>}
      {read.map(item)}
      {q.data && !list.length && <Empty icon="bell" title="Keine Benachrichtigungen" text="Hier erscheinen Updates zu deinen Aufträgen." />}
      {!!list.length && <T size={13} color={C.muted} center style={{ marginTop: 18, paddingHorizontal: 20 }}>Gelesene Meldungen bleiben 90 Tage sichtbar.</T>}
      {!!list.length && !pick.on && <LinkBtn label="Alle löschen" size={15} color={C.red} onPress={() => setAll(true)} />}
      <Sheet visible={all} onClose={() => setAll(false)} title="Alle Benachrichtigungen löschen?" actions={<><Button label="Alle löschen" kind="danger" loading={busy} onPress={removeAll} /><Button label="Abbrechen" kind="link" onPress={() => setAll(false)} /></>}>
        <T>Deine Aufträge und Chats bleiben erhalten.</T>
      </Sheet>
    </>
  );
}

export default function Notifications() {
  const pick = usePick();
  return <Screen header={<HeaderSub title="Benachrichtigungen" />} padded={false} gap={0} footer={pick.on ? <NotesFooter pick={pick} /> : undefined}><NotificationList pick={pick} /></Screen>;
}
