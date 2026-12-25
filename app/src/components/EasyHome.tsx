/* Start in der Ansicht „Einfach & groß“: gleiche Aufgaben und Aufträge wie im normalen Start, dazu vier große Wege */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Bell, Card, Icon, IconFill, Screen, T } from './ui';
import { DraftCard } from './DraftCard';
import { SavedDrafts } from './SavedDrafts';
import { Logo, RunningOrders } from './Start';
import { NextTask } from './CustomerHome';
import { EasyCard, PHOTO, Robot } from './Easy';
import { EasySheet } from './EasySwitch';
import type { IconName } from './Icon';
import { C, R } from '@/lib/theme';
import { useMarketLive } from '@/lib/market';
import { refreshAll, useSession } from '@/lib/session';
import { useNow, useOrders } from '@/lib/hooks';

const MORE: { icon: IconName; label: string; to: Href }[] = [
  { icon: 'user', label: 'Mein Konto und Einstellungen', to: '/customer/profile' }, { icon: 'tag', label: 'Angebote von Kurieren', to: '/listings' }, { icon: 'headset', label: 'Hilfe und Kontakt', to: '/help' },
];
const Pill = ({ icon, label, to }: { icon: IconName; label: string; to: Href }) => <Pressable onPress={() => router.push(to)} accessibilityRole="button" accessibilityLabel={`Assistent: ${label}`}
  style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, borderRadius: 27, backgroundColor: '#fff', borderWidth: 1, borderColor: C.stepLine, opacity: pressed ? 0.8 : 1 })}><Icon name={icon} size={24} color={C.blue} /><T w="bold" size={16} color={C.blue}>{label}</T></Pressable>;

export function EasyHome() {
  const market = useMarketLive(), { me } = useSession(), active = useOrders('active', true), past = useOrders('past', true), now = useNow(60_000), [look, setLook] = useState(false);
  if (!me) return null;
  const running = active.data ?? [], unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  return <Screen gap={16} onRefresh={refreshAll} header={<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 12, paddingVertical: 10 }}><Logo height={36} /><Bell /></View>}>
    <View style={{ gap: 2 }}><T accessibilityRole="header" w="extrabold" size={34} color={C.navy}>Guten Tag!</T><T size={18} color={C.navy}>Was möchten Sie heute machen?</T></View>
    <DraftCard />
    {me.registration.done < me.registration.steps && <Card onPress={() => router.push('/customer/verify')} accessibilityLabel="Registrierung abschließen" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: C.soft, borderColor: C.stepLine }}>
      <IconFill name="info" size={28} color={C.green} /><View style={{ flex: 1 }}><T w="bold" size={16.5} color={C.navy}>Bitte schließen Sie Ihre Registrierung ab</T><T size={14.5}>Es fehlt noch Ihre Handynummer.</T></View><Icon name="right" size={24} color={C.navy} /></Card>}
    <NextTask active={running} unrated={unrated} />
    {!!running.length && <RunningOrders orders={running} />}
    <View style={{ padding: 14, gap: 14, borderRadius: R.card, backgroundColor: C.soft }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Robot size={70} /><View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>BringMove-Assistent</T><T size={15}>Wie kann ich Ihnen helfen?</T></View></View>
      <View style={{ flexDirection: 'row', gap: 12 }}><Pill icon="mic" label="Sprache" to="/customer/sprechen" /><Pill icon="keyboard" label="Tastatur" to="/customer/assistent" /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1, height: 1, backgroundColor: C.stepLine }} /><T size={14.5} color={C.navy}>Sie entscheiden</T><View style={{ flex: 1, height: 1, backgroundColor: C.stepLine }} /></View>
    </View>
    <EasyCard icon="cart" title={'Hilfe im\nAlltag'} photo={PHOTO.alltag} onPress={() => router.navigate('/customer/alltag')} />
    <EasyCard icon="store" title={'Geschäfte\nentdecken'} photo={PHOTO.laeden} onPress={() => router.navigate('/customer/discover')} />
    {market && <EasyCard icon="tag" title="Marktplatz" photo={PHOTO.wohnen} onPress={() => router.navigate('/customer/market')} />}
    <EasyCard icon="truck" title={'Transport &\nMontage'} photo={PHOTO.transport} onPress={() => router.push('/customer/anfrage?art=transport')} />
    <SavedDrafts />
    <View style={{ marginTop: 4 }}>{[...MORE, { icon: 'expand' as const, label: 'Zur normalen Ansicht wechseln', to: null }].map(m => <Pressable key={m.label} onPress={() => m.to ? router.navigate(m.to) : setLook(true)} accessibilityRole="button" accessibilityLabel={m.label} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderTopWidth: 1, borderTopColor: C.line, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={m.icon} size={26} color={C.green} /><T w="semibold" size={16} color={C.navy} style={{ flex: 1 }}>{m.label}</T><Icon name="right" size={22} color={C.navy} /></Pressable>)}</View>
    <EasySheet visible={look} onClose={() => setLook(false)} />
  </Screen>;
}
