/* Karte für ein Fahrer-Angebot zum Festpreis (Kundenliste und eigene Angebote) */
import { View } from 'react-native';
import { Avatar, Card, Chip, Icon, Stars, T, Photo } from './ui';
import { C } from '@/lib/theme';
import { money, rating } from '@/lib/format';
import type { Listing } from '@/lib/api';
import { MODE_COMES, MODE_ICON, MODE_LABEL } from './Modes';

export const SIZE_SHORT: Record<string, string> = { XS: 'nur Kleinstes', S: 'bis Größe S', M: 'bis Größe M', L: 'bis Größe L' };
/** „VW Caddy“ oder „Kommt mit dem Fahrrad · bis 15 kg, bis 8 km“ */
export const comesWith = (l: Listing) => l.mode === 'car' ? l.driver?.vehicle ?? 'Kommt mit dem Auto' : `${MODE_COMES[l.mode].replace(/^k/, 'K')}${l.limits ? ` · bis ${l.limits.kg}\u00A0kg, bis ${l.limits.km}\u00A0km` : ''}`;
export const areaLabel = (l: Listing) => l.area === 'all' ? 'Ganzes Einsatzgebiet' : l.area.length <= 3 ? l.area.map(a => a.name).join(', ') : `${l.area.length} Stadtteile`;
export const helpersLabel = (n: number) => n === 0 ? 'Ohne Tragehilfe' : n === 1 ? '1 Helfer inklusive' : `${n} Helfer inklusive`;

/** Kurzzeile fürs Wichtigste: „Zu Fuß · bis 5 kg · bis 2 km“ oder „VW Caddy · bis Größe M · 1 Helfer“ */
export const shortLine = (l: Listing) => l.mode === 'car'
  ? [l.driver?.vehicle ?? 'Auto', SIZE_SHORT[l.maxSize], l.helpers ? `${l.helpers} Helfer` : null].filter(Boolean).join(' · ')
  : [MODE_LABEL[l.mode], ...(l.limits ? [`bis ${l.limits.kg}\u00A0kg`, `bis ${l.limits.km}\u00A0km`] : [SIZE_SHORT[l.maxSize]])].join(' · ');

/** Kompakte Karte (Wunsch Eigentümer 24.12.2026): nur Foto, Name, Bewertung, kurzer Text, Preis und eine Zeile. Alles Weitere steht im Angebot. */
export function ListingCard({ l, onPress, showStatus }: { l: Listing; onPress?: () => void; showStatus?: boolean }) {
  const d = l.driver, photo = l.driverPhoto ?? l.vehiclePhoto;
  return (
    <Card onPress={onPress} style={{ padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {photo ? <Photo source={{ uri: photo }} style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityLabel="Foto vom Kurier" /> : d ? <Avatar initials={d.initials} size={44} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          {showStatus ? <View style={{ flexDirection: 'row' }}><Chip label={l.active ? 'Aktiv' : 'Pausiert'} tone={l.active ? 'green' : 'grey'} dot /></View>
            : d && <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <T w="semibold" size={15} color={C.navy} numberOfLines={1} style={{ flexShrink: 1 }}>{d.company ?? d.name}</T>
              {d.rating ? <><Icon name="star" size={13} color={C.accent} /><T size={13} color={C.muted}>{rating(d.rating)}</T></> : <T size={13} color={C.muted}>Neu</T>}
            </View>}
          <T size={14} numberOfLines={2}>{l.title}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}><T w="bold" size={17} color={C.navy}>{money(l.price)}</T><T size={12} color={C.muted}>{showStatus ? 'Lieferpreis' : 'gesamt'}</T></View>
      </View>
      {showStatus && !!l.pausedReason && <T size={13} color={C.orange}>{l.pausedReason === 'vehicle' ? 'Anderes Fahrzeug: bitte neues Foto aufnehmen' : 'Diese Transportart steht nicht mehr in deinem Profil'}</T>}
      <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><Icon name={MODE_ICON[l.mode]} size={15} color={C.muted} /><T size={13} color={C.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{shortLine(l)}</T></View>
    </Card>
  );
}
export function ProviderRow({ l }: { l: Listing }) {
  const d = l.driver; if (!d) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      {l.driverPhoto ? <Photo source={{ uri: l.driverPhoto }} style={{ width: 64, height: 64, borderRadius: 32 }} accessibilityLabel="Foto vom Kurier" /> : <Avatar initials={d.initials} />}
      <View style={{ flex: 1 }}>
        <T w="bold" size={17} color={C.navy}>{d.company ?? d.name}</T>
        {d.company && <T size={13} color={C.muted}>Ansprechpartner: {d.name}</T>}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={d.rating ?? 0} size={14} /><T size={14}>{d.rating ? `${rating(d.rating)} (${d.ratingCount})` : 'Noch keine Bewertungen'} · {d.rides} Lieferungen</T></View>
      </View>
    </View>
  );
}
