import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Empty, HeaderSub, Icon, IconFill, Screen, T, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { linkTo, refreshAll } from '@/lib/session';
import { get, post, type Notification } from '@/lib/api';
import { ago } from '@/lib/format';

const ICON: Record<string, any> = { new_request: 'box', delivered: 'check', at_pickup: 'car', in_transit: 'truck', delay: 'clock', message: 'chat', hint: 'info', case_question: 'headset', selfie_due: 'shieldFace', selfie_ok: 'check', listing_paused: 'camera', verified: 'check' };
/** Benachrichtigungen (auch im Postfach) */
export function NotificationList() {
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => get<Notification[]>('/notifications'), refetchInterval: 6000 });
  const list = q.data ?? [], unread = list.filter(n => !n.read), read = list.filter(n => n.read);
  const open = async (n: Notification) => { await post(`/notifications/${n.id}/read`).catch(() => {}); refreshAll(); linkTo(n.link); };
  const item = (n: Notification) => {
    const orange = n.important && !n.read && ['at_dropoff', 'delay', 'case_question', 'selfie_due'].includes(n.type);
    return (
      <Pressable key={n.id} accessibilityRole="button" onPress={() => open(n)} style={{ flexDirection: 'row', gap: 14, padding: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: orange ? C.orangeBg : '#fff' }}>
        {n.image ? <Thumb uri={n.image} size={56} radius={10} /> : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: orange ? '#fff' : '#EEF1F6', alignItems: 'center', justifyContent: 'center' }}>
          {['driver_cancelled', 'offer_rejected', 'rejected'].includes(n.type) ? <IconFill name="info" size={44} color={C.slate} /> : <Icon name={ICON[n.type] ?? 'bell'} size={26} color={orange ? C.orange : C.navy} />}</View>}
        <View style={{ flex: 1, gap: 3 }}><T w="bold" size={16} color={C.navy}>{n.title}</T><T size={14.5}>{n.body}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}><T size={13} color={C.muted}>{ago(n.at)}</T>{n.link && <T w="semibold" size={14.5} color={C.blue}>Ansehen</T>}</View></View>
        {n.link && <View style={{ justifyContent: 'center' }}><Icon name="right" size={20} /></View>}
      </Pressable>
    );
  };
  return (
    <>
      {!!unread.length && <Pressable onPress={async () => { await post('/notifications/read-all'); refreshAll(); }} accessibilityRole="button" style={{ alignSelf: 'flex-end', paddingHorizontal: 20, paddingVertical: 10 }}><T w="semibold" size={14} color={C.blue}>Alle als gelesen</T></Pressable>}
      {!!unread.length && <View style={{ backgroundColor: C.soft, paddingVertical: 10, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center' }}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.blue }} /><T w="bold" size={17} color={C.navy}>Neu</T></View>}
      {unread.map(item)}
      {!!read.length && <View style={{ backgroundColor: C.soft, paddingVertical: 10, paddingHorizontal: 20 }}><T w="bold" size={19} color={C.navy}>Gelesen</T></View>}
      {read.map(item)}
      {q.data && !list.length && <Empty icon="bell" title="Keine Benachrichtigungen" text="Hier erscheinen Updates zu deinen Aufträgen." />}
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 16 }}><IconFill name="info" size={16} color={C.disabled} /><T size={13} color={C.muted} center>Gelesene Meldungen bleiben{'\n'}90 Tage sichtbar.</T></View>
    </>
  );
}

export default function Notifications() {
  return <Screen header={<HeaderSub title="Benachrichtigungen" />} padded={false} gap={0}><NotificationList /></Screen>;
}
