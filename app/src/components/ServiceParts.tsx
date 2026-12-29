/* Helfer & Handwerker: gemeinsame Teile (Karte einer Anfrage, Helfer mit Sternen, Hinweis auf der Startseite) */
import { type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { HomeNow } from './HomeParts';
import { Glyph } from './Icon';
import { Avatar, Button, Card, Chip, Empty, HeaderSub, Loading, Screen, Stars, T } from './ui';
import { C } from '@/lib/theme';
import { money, rating } from '@/lib/format';
import { useSession } from '@/lib/session';
import { jobState, kindOf, useMyJobs, useServiceMarket, useServicesLive, type Helper, type ServiceJob } from '@/lib/services';

const open = (id: string) => router.push(`/helfer/${id}` as any);
export function JobCard({ j }: { j: ServiceJob }) {
  const s = jobState(j), price = j.price ?? (j.myOffer?.status === 'pending' ? j.myOffer.price : null);
  return <Card onPress={() => open(j.id)} accessibilityLabel={`${j.title}, ${s.label}`} style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center' }}>
    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Glyph name={kindOf(j.kind).icon} size={24} color={C.blue} /></View>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <T raw w="bold" size={16} color={C.navy} numberOfLines={2}>{j.title}</T>
      <T size={13.5} color={C.muted}>{`${j.when} · ${j.place}${j.km != null ? ` · ${String(j.km).replace('.', ',')} km` : ''}`}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}><Chip label={s.label} tone={s.tone} />{price != null && <T w="bold" size={15} color={C.navy}>{money(price)}</T>}</View>
    </View>
  </Card>;
}

export function HelperHead({ h, children }: { h: Helper; children?: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar initials={h.initials} uri={h.avatarUrl} size={50} />
    <View style={{ flex: 1, minWidth: 0 }}><T raw w="bold" size={16.5} color={C.navy}>{h.company ?? h.name}</T>
      {h.rating != null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Stars value={h.rating} size={14} /><T size={13.5} color={C.muted}>{`${rating(h.rating)} (${h.ratingCount})`}</T></View> : <T size={13.5} color={C.muted}>Noch keine Bewertung als Helfer</T>}
      <T size={13.5} color={C.muted}>{[h.done ? `${h.done} ${h.done === 1 ? 'Arbeit' : 'Arbeiten'} erledigt` : null, h.rides ? `${h.rides} ${h.rides === 1 ? 'Lieferfahrt' : 'Lieferfahrten'}` : null, 'Ausweis geprüft'].filter(Boolean).join(' · ')}</T></View>{children}</View>;
}

/** Auf den Startseiten: nur, was eine Antwort braucht oder gebucht ist */
export function ServiceNow({ role }: { role: 'customer' | 'driver' }) {
  const live = useServicesLive(), mine = useMyJobs(live && role === 'customer'), market = useServiceMarket(live && role === 'driver');
  const list = role === 'customer' ? (mine.data ?? []).filter(j => j.status === 'booked' || (j.status === 'open' && !!j.offers?.length)) : (market.data?.mine ?? []).filter(j => j.status === 'booked');
  return <>{list.slice(0, 2).map(j => { const s = jobState(j); return <HomeNow key={j.id} icon={kindOf(j.kind).icon} warm={s.tone === 'orange'} kicker={s.label} title={j.title} text={j.when} action="Ansehen" onPress={() => open(j.id)} />; })}</>;
}

/** Ohne passendes Konto oder solange der Bereich aus ist */
export function ServiceGate({ title, role, always, children }: { title: string; role?: 'customer' | 'driver'; /** gebuchte Arbeiten gehen auch bei ausgeschaltetem Bereich */ always?: boolean; children: ReactNode }) {
  const { me, ready } = useSession(), live = useServicesLive(), head = <HeaderSub title={title} />;
  if (!ready) return <Screen header={head}><Loading /></Screen>;
  if (!me) return <Screen header={head}><Empty icon="wrench" title="Hilfe für zu Hause" text="Mit einem kostenlosen Konto kannst du Helfer für Möbelaufbau, Tragen und Garten anfragen."><Button label="Konto erstellen" onPress={() => router.push({ pathname: '/register', params: { role: 'customer', weiter: '/helfer' } })} /><Button kind="link" label="Anmelden" onPress={() => router.push({ pathname: '/login', params: { weiter: '/helfer' } })} /></Empty></Screen>;
  if ((!live && !always) || (role && me.role !== role)) return <Screen header={head}><Empty icon="wrench" title="Gerade nicht verfügbar" text="Helfer & Handwerker ist hier noch nicht geöffnet."><Button label="Zur Startseite" onPress={() => router.replace(me.role === 'driver' ? '/driver' : '/customer')} /></Empty></Screen>;
  return <>{children}</>;
}
