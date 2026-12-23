/* Karte für ein Fahrer-Angebot zum Festpreis (Kundenliste und eigene Angebote) */
import { Image, View } from 'react-native';
import { Avatar, Card, Chip, Icon, Stars, T } from './ui';
import { C } from '@/lib/theme';
import { money, rating } from '@/lib/format';
import type { Listing } from '@/lib/api';
import { MODE_COMES, MODE_ICON } from './Modes';

export const SIZE_SHORT: Record<string, string> = { XS: 'nur Kleinstes', S: 'bis Größe S', M: 'bis Größe M', L: 'bis Größe L' };
/** „VW Caddy“ oder „Kommt mit dem Fahrrad · bis 15 kg, bis 8 km“ */
export const comesWith = (l: Listing) => l.mode === 'car' ? l.driver?.vehicle ?? 'Kommt mit dem Auto' : `${MODE_COMES[l.mode].replace(/^k/, 'K')}${l.limits ? ` · bis ${l.limits.kg}\u00A0kg, bis ${l.limits.km}\u00A0km` : ''}`;
export const areaLabel = (l: Listing) => l.area === 'all' ? 'Ganzes Einsatzgebiet' : l.area.length <= 3 ? l.area.map(a => a.name).join(', ') : `${l.area.length} Stadtteile`;
export const helpersLabel = (n: number) => n === 0 ? 'Ohne Tragehilfe' : n === 1 ? '1 Helfer inklusive' : `${n} Helfer inklusive`;

export function ListingCard({ l, onPress, showStatus }: { l: Listing; onPress?: () => void; showStatus?: boolean }) {
  const d = l.driver;
  return (
    <Card onPress={onPress} style={{ padding: 0, gap: 10, overflow: 'hidden' }}>
      {l.vehiclePhoto && <View style={{ height: 150, backgroundColor: '#EEF1F6' }}>
        <Image source={{ uri: l.vehiclePhoto }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Foto vom Fahrzeug" />
        {l.driverPhoto && <Image source={{ uri: l.driverPhoto }} style={{ position: 'absolute', left: 12, bottom: -22, width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: '#fff' }} accessibilityLabel="Foto vom Kurier" />}
      </View>}
      <View style={{ paddingHorizontal: 14, paddingTop: l.vehiclePhoto ? 18 : 14, paddingBottom: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        {!l.vehiclePhoto && l.driverPhoto && <Image source={{ uri: l.driverPhoto }} style={{ width: 56, height: 56, borderRadius: 28 }} accessibilityLabel="Foto vom Kurier" />}
        <View style={{ flex: 1, gap: 4 }}>
          <T w="bold" size={16} color={C.navy}>{l.title}</T>
          {!showStatus && d && <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <T size={14}>{d.company ?? d.name}</T><Stars value={d.rating ?? 0} size={13} /><T size={13} color={C.muted}>{d.rating ? rating(d.rating) : 'Neu'} · {d.rides} Lieferungen</T>
          </View>}
          {showStatus && <View style={{ flexDirection: 'row' }}><Chip label={l.active ? 'Aktiv' : 'Pausiert'} tone={l.active ? 'green' : 'grey'} dot /></View>}
          {showStatus && !!l.pausedReason && <T size={13} color={C.orange}>{l.pausedReason === 'vehicle' ? 'Anderes Fahrzeug: bitte neues Foto aufnehmen' : 'Diese Transportart steht nicht mehr in deinem Profil'}</T>}
        </View>
        <View style={{ alignItems: 'flex-end' }}><T w="bold" size={19} color={C.navy}>{money(l.price)}</T><T size={12} color={C.muted}>{showStatus ? 'Lieferpreis' : 'Gesamtkosten'}</T></View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Meta icon="expand" text={SIZE_SHORT[l.maxSize]} />
        {l.mode === 'car' && <Meta icon="users" text={helpersLabel(l.helpers)} />}
        <Meta icon="pin" text={areaLabel(l)} />
        <Meta icon={MODE_ICON[l.mode]} text={comesWith(l)} />
      </View>
      </View>
    </Card>
  );
}
function Meta({ icon, text }: { icon: 'expand' | 'users' | 'pin' | 'car' | 'cargobike' | 'bike' | 'walk'; text: string }) {
  return <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icon name={icon} size={15} color={C.muted} /><T size={13} color={C.muted}>{text}</T></View>;
}
export function ProviderRow({ l }: { l: Listing }) {
  const d = l.driver; if (!d) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      {l.driverPhoto ? <Image source={{ uri: l.driverPhoto }} style={{ width: 64, height: 64, borderRadius: 32 }} accessibilityLabel="Foto vom Kurier" /> : <Avatar initials={d.initials} />}
      <View style={{ flex: 1 }}>
        <T w="bold" size={17} color={C.navy}>{d.company ?? d.name}</T>
        {d.company && <T size={13} color={C.muted}>Ansprechpartner: {d.name}</T>}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={d.rating ?? 0} size={14} /><T size={14}>{d.rating ? `${rating(d.rating)} (${d.ratingCount})` : 'Noch keine Bewertungen'} · {d.rides} Lieferungen</T></View>
      </View>
    </View>
  );
}
