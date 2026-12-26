/* Bausteine der Laden-Profile: Karte in der Liste, Kopf, Artikel, Platzhalter solange die Läden aus sind */
import type { ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Button, Empty, HeaderSub, Screen, Stars, T } from '@/components/ui';
import { FOLLOW_SPACE, FollowButton, useCanFollow } from '@/components/FollowButton';
import { Icon } from '@/components/Icon';
import { Soon } from '@/components/Soon';
import { C, R } from '@/lib/theme';
import { money, rating } from '@/lib/format';
import type { ShopArticle, ShopCard } from '@/lib/shops';

export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'L';
export const people = (n: number) => n === 1 ? '1 Follower' : `${n} Follower`;
export const priceText = (a: ShopArticle) => a.price == null ? 'Preis auf Anfrage' : money(a.price);

export function ShopLogo({ s, size = 56 }: { s: Pick<ShopCard, 'name' | 'logo'>; size?: number }) {
  if (!s.logo) return <Avatar initials={initialsOf(s.name)} size={size} />;
  return <Image source={{ uri: s.logo }} accessibilityLabel={`Logo ${s.name}`} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }} resizeMode="cover" />;
}
export function OpenLine({ s, size = 14 }: { s: ShopCard; size?: number }) {
  return s.open ? <T w="medium" size={size} color={s.open.open ? C.green : C.muted}>{s.open.label}</T> : null;
}
export function RatingLine({ s, size = 14 }: { s: ShopCard; size?: number }) {
  return s.rating == null ? <T size={size} color={C.muted}>Noch keine Bewertungen</T>
    : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Stars value={s.rating} size={size} /><T size={size} color={C.navySoft}>{rating(s.rating)} ({s.ratingCount})</T></View>;
}

export function ShopRow({ s, first }: { s: ShopCard; first?: boolean }) {
  const can = useCanFollow();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}><Pressable onPress={() => router.push(`/shops/${s.id}` as any)} accessibilityRole="button" accessibilityLabel={`Laden ${s.name}`}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
      <ShopLogo s={s} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={can && !s.mine && { minHeight: 40, justifyContent: 'center', paddingRight: FOLLOW_SPACE }}><T w="bold" size={16} color={C.navy}>{s.name}</T></View>
        <T size={14} color={C.muted}>{[s.categoryName, s.city, s.branchCount ? `${s.branchCount + 1} Standorte` : null, s.km != null ? `${String(s.km).replace('.', ',')} km` : null].filter(Boolean).join(' · ')}</T>
        <RatingLine s={s} /><OpenLine s={s} />
      </View>
    </Pressable>
    <FollowButton corner path={`/shops/${s.id}/follow`} name={s.name} following={s.following} mine={s.mine} /></View>
  );
}

/** Artikel als Zweier-Raster mit Foto, Name und Preis */
export function ArticleGrid({ items, onOpen }: { items: ShopArticle[]; onOpen: (a: ShopArticle) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 16 }}>{items.map(a => (
      <Pressable key={a.id} onPress={() => onOpen(a)} accessibilityRole="button" accessibilityLabel={`Artikel ${a.name}`} style={({ pressed }) => ({ width: '50%', paddingHorizontal: 6, gap: 6, opacity: pressed ? 0.7 : 1 })}>
        {a.image ? <Image source={{ uri: a.image }} style={{ width: '100%', aspectRatio: 1, borderRadius: R.field, backgroundColor: C.greyBg, opacity: a.available ? 1 : 0.5 }} resizeMode="cover" />
          : <View style={{ width: '100%', aspectRatio: 1, borderRadius: R.field, backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}><Icon name="tag" size={34} color={C.navySoft} /></View>}
        <View><T w="medium" size={15} color={C.navy} numberOfLines={2}>{a.name}</T><T w="bold" size={15} color={C.navy}>{priceText(a)}</T>
          {!a.available && <T size={13} color={C.muted}>Gerade nicht da</T>}</View>
      </Pressable>))}</View>
  );
}

/** Reiter mit Linie: so breit wie der Text, damit auch „Bewertungen“ passt */
export function Tabs<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.line }}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label}
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, marginBottom: -1, borderBottomWidth: 2, borderBottomColor: on ? C.blue : 'transparent' }}><T w="semibold" size={15} color={on ? C.navy : C.muted}>{o.label}</T></Pressable>; })}</View>;
}
/** Text-Link linksbündig */
export const Left = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', marginLeft: -8 }}>{children}</View>;

/** Funktion gehört zu einem höheren Tarif */
export function Locked({ what, plan }: { what: string; plan: string }) {
  return <View style={{ gap: 10, paddingVertical: 6 }}><T color={C.navySoft}>{what} gibt es mit {plan}.</T><Button label="Abos ansehen" kind="outline" small onPress={() => router.push('/shops/plan' as any)} style={{ alignSelf: 'flex-start' }} /></View>;
}
/** Anzahl wählen */
export function Count({ value, onChange, min = 1, max, label }: { value: number; onChange: (n: number) => void; min?: number; max: number; label: string }) {
  const b = (icon: 'plus' | 'minus', n: number) => <Pressable onPress={() => onChange(n)} disabled={n < min || n > max} accessibilityRole="button" accessibilityLabel={icon === 'plus' ? `${label} erhöhen` : `${label} verringern`}
    style={{ width: 44, height: 44, borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center', opacity: n < min || n > max ? 0.4 : 1 }}>{icon === 'plus' ? <Icon name="plus" size={20} color={C.navy} /> : <T w="bold" size={20} color={C.navy}>–</T>}</Pressable>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><T style={{ flex: 1 }}>{label}</T>{b('minus', value - 1)}<T w="bold" size={17} color={C.navy} style={{ minWidth: 22, textAlign: 'center' }}>{value}</T>{b('plus', value + 1)}</View>;
}

export function ShopsSoon() {
  return <Screen header={<HeaderSub title="Läden" />}><Empty icon="store" title="Läden aus deiner Nähe" text="Bald findest du hier Geschäfte vor Ort mit ihren Artikeln und Öffnungszeiten."><Soon long /></Empty></Screen>;
}
