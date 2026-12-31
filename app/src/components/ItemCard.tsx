/* Marktplatz: Karte eines Inserats (eine Zeile je Artikel) und kleine Hilfen */
import { Pressable, View } from 'react-native';
import { T, Photo } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C, R } from '@/lib/theme';
import { ago, money, short } from '@/lib/format';
import { useState, type ReactNode } from 'react';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { askAccount } from '@/components/NeedAccount';
import { del, put, type MarketCard, type MarketStatus, type PurchaseStatus } from '@/lib/api';

export const priceLabel = (i: { price: number; priceType: string; kind?: string }) => i.kind === 'wanted'
  ? (i.price > 0 ? `bis ${money(i.price)}` : 'Preis offen')
  : i.priceType === 'free' ? 'Zu verschenken' : `${money(i.price)}${i.priceType === 'negotiable' ? ' VB' : ''}`;
export const STATUS_LABEL: Record<MarketStatus, string> = { active: 'Aktiv', review: 'In Prüfung', reserved: 'Reserviert', sold: 'Verkauft', removed: 'Entfernt', expired: 'Abgelaufen' };
export const PURCHASE_LABEL: Record<PurchaseStatus, string> = { requested: 'Angefragt', accepted: 'Reserviert', paid: 'Bezahlt', disputed: 'Problem gemeldet', completed: 'Abgeschlossen', declined: 'Abgelehnt', cancelled: 'Storniert' };
export const SIZE_LABEL: Record<string, string> = { XS: 'Sehr klein', S: 'Klein', M: 'Mittel', L: 'Groß' };

export function Badge({ label, tone = 'blue' }: { label: string; tone?: 'blue' | 'green' | 'orange' | 'grey' }) {
  const bg = { blue: C.soft, green: C.greenBg, orange: C.orangeBg, grey: C.greyBg }[tone];
  const fg = { blue: C.blue, green: C.green, orange: C.orange, grey: C.greyText }[tone];
  return <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T w="semibold" size={12} color={fg}>{label}</T></View>;
}

/** Ein Inserat als Zeile: Foto links, daneben Ort, Titel, Preis (Wunsch Eigentümer 31.12.2026: Artikel untereinander) */
export function ItemCard({ i, onPress }: { i: MarketCard; onPress: () => void }) {
  const wanted = i.kind === 'wanted', off = i.status !== 'active';
  return (<View>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${i.title}, ${priceLabel(i)}`}
      style={({ pressed }) => ({ flexDirection: 'row', minHeight: 132, borderRadius: R.card, borderWidth: i.highlighted ? 2 : 1, borderColor: i.highlighted ? C.blue : C.line, backgroundColor: i.highlighted ? C.soft : C.card, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 128, backgroundColor: C.soft2 }}>
        {i.image ? <Photo source={{ uri: i.image }} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: off ? 0.6 : 1 }} resizeMode="cover" />
          : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Icon name={wanted ? 'search' : 'box'} size={32} color={C.grey} />{wanted && <T w="semibold" size={13} color={C.muted}>Gesucht</T>}</View>}
        {(i.photos ?? 0) > 1 && <View accessible accessibilityLabel={`${i.photos} Fotos`} style={{ position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(11,18,64,0.72)', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3 }}><Icon name="camera" size={13} color="#fff" /><T w="semibold" size={12.5} color="#fff">{i.photos}</T></View>}
      </View>
      <View style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 4 }}>
        <T size={13} color={C.muted} numberOfLines={1} style={{ paddingRight: i.mine ? 0 : 30 }}>{`${short(i.district)}${i.km != null ? ` · ${String(i.km).replace('.', ',')} km` : ''}${i.top || !i.publishedAt ? '' : ` · ${ago(i.publishedAt)}`}`}</T>
        <T w="semibold" size={16} color={C.navy} numberOfLines={2}>{i.title}</T>
        <T w="extrabold" size={18} color={i.priceType === 'free' && !wanted ? C.green : C.navy}>{priceLabel(i)}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 'auto' }}>
          {off && <Badge label={STATUS_LABEL[i.status]} tone={i.status === 'sold' || i.status === 'removed' ? 'grey' : 'orange'} />}
          {i.top && <Badge label="Anzeige" />}{wanted && <Badge label="Gesuch" tone="orange" />}{i.business && <Badge label="Händler" tone="grey" />}
          {i.bringmove && !wanted && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="truck" size={16} color={C.blue} /><T w="semibold" size={13} color={C.blue}>Lieferung möglich</T></View>}
        </View>
      </View>
    </Pressable>
    {!i.mine && <Heart i={i} />}
  </View>);
}
/** Merken gleich in der Liste */
function Heart({ i }: { i: MarketCard }) {
  const { token } = useSession(), { run, busy } = useAction(), [on, setOn] = useState(i.favorite), [was, setWas] = useState(i.favorite);
  if (was !== i.favorite) { setWas(i.favorite); setOn(i.favorite); }
  const tap = async () => {
    if (!token) { askAccount({ text: 'Mit einem Konto merken wir uns dieses Inserat für dich.', weiter: '/market' }); return; }
    const next = !on; setOn(next);
    if (!await run(() => next ? put(`/market/favorites/${i.id}`) : del(`/market/favorites/${i.id}`), { title: next ? 'Gemerkt' : 'Von der Merkliste entfernt' })) setOn(!next);
  };
  return <Pressable onPress={() => void tap()} disabled={busy} accessibilityRole="button" accessibilityLabel={on ? 'Artikel nicht mehr merken' : 'Diesen Artikel merken'} style={{ position: 'absolute', right: 2, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name="heart" size={21} color={on ? C.red : C.muted} /></Pressable>;
}

/** `children` steht nach `after` Artikeln in der Liste (Anzeige eines Geschäfts) */
export function ItemList({ items, onOpen, after = items.length, children }: { items: MarketCard[]; onOpen: (i: MarketCard) => void; after?: number; children?: ReactNode }) {
  const row = (i: MarketCard) => <ItemCard key={i.id} i={i} onPress={() => onOpen(i)} />;
  return <View style={{ gap: 12 }}>{items.slice(0, after).map(row)}{children}{items.slice(after).map(row)}</View>;
}
