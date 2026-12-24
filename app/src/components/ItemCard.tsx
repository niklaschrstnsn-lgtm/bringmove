/* Marktplatz: Karte eines Inserats (Raster mit zwei Spalten) und kleine Hilfen */
import { Image, Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { money, short } from '@/lib/format';
import type { MarketCard, MarketStatus, PurchaseStatus } from '@/lib/api';

export const priceLabel = (i: { price: number; priceType: string; kind?: string }) => i.kind === 'wanted'
  ? (i.price > 0 ? `bis ${money(i.price)}` : 'Preis offen')
  : i.priceType === 'free' ? 'Zu verschenken' : `${money(i.price)}${i.priceType === 'negotiable' ? ' VB' : ''}`;
export const STATUS_LABEL: Record<MarketStatus, string> = { active: 'Aktiv', review: 'In Prüfung', reserved: 'Reserviert', sold: 'Verkauft', removed: 'Entfernt', expired: 'Abgelaufen' };
export const PURCHASE_LABEL: Record<PurchaseStatus, string> = { requested: 'Angefragt', accepted: 'Reserviert', paid: 'Bezahlt', disputed: 'Problem gemeldet', completed: 'Abgeschlossen', declined: 'Abgelehnt', cancelled: 'Storniert' };
export const SIZE_LABEL: Record<string, string> = { XS: 'Sehr klein', S: 'Klein', M: 'Mittel', L: 'Groß' };

export function Badge({ label, tone = 'blue' }: { label: string; tone?: 'blue' | 'green' | 'orange' | 'grey' }) {
  const bg = { blue: C.soft, green: C.greenBg, orange: C.orangeBg, grey: C.greyBg }[tone];
  const fg = { blue: C.blue, green: C.green, orange: C.orange, grey: C.greyText }[tone];
  return <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2 }}><T w="semibold" size={12} color={fg}>{label}</T></View>;
}

export function ItemCard({ i, onPress, showStatus }: { i: MarketCard; onPress: () => void; showStatus?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${i.title}, ${priceLabel(i)}`}
      style={{ flexBasis: '47%', flexGrow: 1, maxWidth: '50%', borderRadius: 12, borderWidth: i.highlighted ? 2 : 1, borderColor: i.highlighted ? C.blue : C.line, backgroundColor: i.highlighted ? C.soft : C.white, overflow: 'hidden' }}>
      <View style={{ aspectRatio: 1, backgroundColor: C.soft2 }}>
        {i.image ? <Image source={{ uri: i.image }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Icon name={i.kind === 'wanted' ? 'search' : 'box'} size={32} color={C.grey} />{i.kind === 'wanted' && <T w="semibold" size={13} color={C.muted}>Gesucht</T>}</View>}
        {(i.top || i.kind === 'wanted') && <View style={{ position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', gap: 4 }}>{i.top && <Badge label="Anzeige" />}{i.kind === 'wanted' && <Badge label="Gesuch" tone="orange" />}</View>}
        {i.favorite && <View style={{ position: 'absolute', top: 8, right: 8, backgroundColor: C.white, borderRadius: 14, padding: 4 }}><Icon name="heart" size={16} color={C.red} /></View>}
        {(showStatus || i.status !== 'active') && i.status !== 'active' && <View style={{ position: 'absolute', left: 8, top: 8 }}><Badge label={STATUS_LABEL[i.status]} tone={i.status === 'sold' || i.status === 'removed' ? 'grey' : 'orange'} /></View>}
      </View>
      <View style={{ padding: 10, gap: 3 }}>
        <T w="extrabold" size={16} color={i.priceType === 'free' && i.kind !== 'wanted' ? C.green : C.navy}>{priceLabel(i)}</T>
        <T size={14} numberOfLines={2} style={{ minHeight: 36 }}>{i.title}</T>
        <T size={12.5} color={C.muted} numberOfLines={1}>{short(i.district)}{i.km != null ? ` · ${String(i.km).replace('.', ',')} km` : ''}</T>
        {i.business && <T w="semibold" size={12} color={C.orange}>Händler</T>}
        {i.bringmove && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="truck" size={14} color={C.blue} /><T w="semibold" size={12} color={C.blue}>Lieferung möglich</T></View>}
      </View>
    </Pressable>
  );
}

export function ItemGrid({ items, onOpen, showStatus }: { items: MarketCard[]; onOpen: (i: MarketCard) => void; showStatus?: boolean }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{items.map(i => <ItemCard key={i.id} i={i} onPress={() => onOpen(i)} showStatus={showStatus} />)}</View>;
}
