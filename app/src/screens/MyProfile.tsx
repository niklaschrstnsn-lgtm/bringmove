/* Mein Profil der Kunden (Vorlage des Eigentümers, Bild 6): Foto, Name, drei echte Zahlen, Liste. Alles Persönliche steht hinter dem Zahnrad (/account).
 * Ein Haken am Namen erscheint nicht: Kunden werden nicht mit Ausweis geprüft. */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Screen, T } from '@/components/ui';
import { Glyph, Icon, type ArtName } from '@/components/Icon';
import { CHead, CO, Count, HeadButton, card } from '@/components/Community';
import { AvatarEdit } from '@/components/AvatarEdit';
import { ContactCheck } from '@/components/ContactCheck';
import { IdentityNotice } from '@/components/IdentityNotice';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { useMe } from '@/lib/session';

export function MyProfile() {
  const me = useMe(), q = useQuery({ queryKey: ['community-me'], queryFn: () => get<{ posts: number; groups: number; likes: number; since: number }>('/community/me'), refetchInterval: 20_000 }), n = q.data;
  const since = n ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', month: '2-digit', year: 'numeric' }).format(n.since).replace('.', '/') : '';
  const numbers: [string, number | undefined, string][] = [['Beiträge', n?.posts, '/groups/feed/mine'], ['Gruppen', n?.groups, '/customer/gruppen?zeig=meine&von=profil'], ['Gefällt mir', n?.likes, '/groups/feed/mine']];
  const rows: [ArtName, string, string, number?][] = [['teamFill', 'Meine Gruppen', '/customer/gruppen?zeig=meine&von=profil'], ['postFill', 'Meine Beiträge', '/groups/feed/mine'], ['chatFill', 'Meine Nachrichten', '/customer/messages', me.unreadMessages], ['boxFill', 'Meine Aufträge', '/customer/orders'], ['gearFill', 'Einstellungen', '/account'], ['helpFill', 'Hilfe & Support', '/help']];
  const go = (to: string) => () => (to.startsWith('/customer') ? router.navigate(to as any) : router.push(to as any));
  return <Screen header={<CHead title="Mein Profil" onBack={() => router.navigate('/customer/community' as any)} right={<HeadButton icon="gear" label="Konto und Einstellungen" onPress={go('/account')} />} />} onRefresh={() => q.refetch()} gap={12}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 2 }}><AvatarEdit me={me} size={104} />
      <View style={{ flex: 1, gap: 2 }}><T raw w="semibold" size={22} color={C.navy} style={{ lineHeight: 28 }}>{me.firstName} {me.lastName}</T><T size={14.5} color={C.muted}>BringMove Mitglied{since ? `\nseit ${since}` : ''}</T></View></View>
    <View style={{ flexDirection: 'row', paddingVertical: 6 }}>{numbers.map(([label, value, to], i) => <Pressable key={label} onPress={go(to)} accessibilityRole="button" accessibilityLabel={`${label}: ${value ?? 0}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: CO.edge }}>
      <T w="semibold" size={20} color={C.navy}>{value ?? '–'}</T><T size={14.5} color={C.navySoft}>{label}</T></Pressable>)}</View>
    <ContactCheck me={me} what="zu buchen" /><IdentityNotice me={me} />
    <View style={{ gap: 9 }}>{rows.map(([icon, label, to, count]) => <Pressable key={label} onPress={go(to)} accessibilityRole="button" accessibilityLabel={count ? `${label}, ${count} neu` : label} style={({ pressed }) => [card, { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 58, paddingHorizontal: 16, borderRadius: 14, opacity: pressed ? 0.7 : 1 }]}>
      <View style={{ width: 30, alignItems: 'center' }}><Glyph name={icon} size={icon === 'teamFill' ? 21 : 25} color={CO.blue} /></View><T w="medium" size={16.5} color={C.navy} style={{ flex: 1 }}>{label}</T>{!!count && <Count n={count} />}<Icon name="right" size={22} color={C.navy} strokeWidth={2.4} /></Pressable>)}</View>
  </Screen>;
}
