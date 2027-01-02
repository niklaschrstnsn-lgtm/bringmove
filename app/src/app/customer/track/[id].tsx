/* Der Kurier auf einen Blick (Vorlage des Eigentümers, 02.01.2027): Karte über die volle Breite, darunter ein Blatt mit großer Meldung, Ort und Kurier.
 * Nur echte Angaben. Die Telefonnummer des Kuriers gibt BringMove nicht heraus, deshalb gibt es hier nur „Nachricht“. */
import { useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MODE_ICON, vehicleText } from '@/components/Modes';
import { Avatar, Button, HeaderSub, Icon, Info, Loading, MapSvg, Screen, Sheet, softShadow, T } from '@/components/ui';
import { IconFill, type IconName } from '@/components/Icon';
import { LiveMap } from '@/components/LiveMap';
import { LiveBadge } from '@/components/LiveShare';
import { PickupCodeTask, useCodeToSend } from '@/components/PickupCode';
import { onWay } from '@/components/Start';
import { C, R } from '@/lib/theme';
import { useOrder } from '@/lib/hooks';
import { get, type Order, type Track } from '@/lib/api';
import { ago, firstName, hm, nb, rating } from '@/lib/format';

/** Große Meldung im Blatt: was gerade passiert, darunter der nächste Satz */
function headline(o: Order, t?: Track): [string, string] {
  const name = firstName(o.driver!.name), min = t?.remainingMin;
  if (o.status === 'at_dropoff') return [`${name} ist angekommen`, 'Prüfe deinen Gegenstand und zeige dann den Übergabe-Code.'];
  if (o.status === 'in_transit') return min != null ? [`${name} kommt in ca. ${min} Min.`, [t?.eta ? `Voraussichtlich um ${hm(t.eta)} Uhr` : '', t?.remainingKm != null ? `noch ${nb(`${String(t.remainingKm).replace('.', ',')} km`)}` : ''].filter(Boolean).join(', ')] : [`${name} bringt die Lieferung`, 'Die Ankunftszeit erscheint gleich.'];
  if (o.status === 'at_pickup') return [`${name} ist am Abholort`, 'Dein Gegenstand wird gerade abgeholt.'];
  if (onWay(o)) return [`${name} ist auf dem Weg zur Abholung`, min != null ? `Noch ca. ${min} Min. bis zum Abholort` : `Losgefahren um ${hm(o.times.setOff!)} Uhr`];
  if (o.status === 'delivered') return ['Zugestellt', `${name} hat deine Lieferung übergeben.`];
  return [`${name} holt deine Lieferung ab`, `Geplant: ${o.window.label}`];
}

const round = { minHeight: 52, borderRadius: 26, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 } as const;
const Panel = ({ children }: { children: ReactNode }) => <View style={{ borderWidth: 1.5, borderColor: C.line, borderRadius: R.card, backgroundColor: C.card, padding: 16, gap: 14 }}>{children}</View>;
const Square = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 52, height: 52, borderRadius: R.field, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} strokeWidth={icon === 'more' ? 3 : 2} color={C.navy} /></Pressable>;

export default function LiveTrack() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id), insets = useSafeAreaInsets(), win = useWindowDimensions(), codeToSend = useCodeToSend();
  const t = useQuery({ queryKey: ['track', id], queryFn: () => get<Track>(`/orders/${id}/track`), refetchInterval: 5000 });
  const [safe, setSafe] = useState(false), [more, setMore] = useState(false);
  if (!q.data?.driver) return <Screen header={<HeaderSub title="Lieferung verfolgen" />}>{q.data ? <Info tone="grey">Für diesen Auftrag ist gerade kein Kurier gebucht.</Info> : <Loading />}</Screen>;
  const o = q.data, d = o.driver!, tr = t.data, [title, text] = headline(o, tr);
  const toDrop = ['in_transit', 'at_dropoff', 'delivered'].includes(o.status), place = toDrop ? o.drop : o.pickup, car = !o.mode || o.mode === 'car';
  const tall = Math.max(320, Math.min(460, Math.round(win.height * 0.42))), inset = insets.top + 66;
  const top = d.rating != null && d.rating >= 4.8 && d.ratingCount >= 5; // nur mit genug echten Bewertungen
  const leave = (to: () => void) => { setSafe(false); setMore(false); to(); };
  const order = () => router.push(`/customer/order/${o.id}`);
  return (
    <Screen bleed padded={false} gap={0} bg={C.card}>
      <View>
        {tr?.pickup ? <LiveMap key={o.status} pickup={tr.pickup} drop={tr.drop} driver={tr.driverPosition} heading={tr.heading} route={o.status === 'in_transit' ? tr.route : []} target={toDrop ? 'drop' : 'pickup'} height={tall} inset={inset} follow calm car={car}
          focus={o.status === 'in_transit' ? undefined : toDrop ? 'drop' : 'pickup'} pill={toDrop ? 'Lieferort' : 'Abholort'} /> : <MapSvg progress={tr?.progress ?? 0} height={tall} />}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={[round, softShadow, { width: 52 }]}><Icon name="left" size={24} color="#0A1230" /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSafe(true)} style={[round, softShadow, { paddingHorizontal: 18 }]}><Icon name="shield" size={22} color="#1353D4" /><T w="semibold" size={16} color="#0A1230">Sicherheit</T></Pressable>
        </View>
      </View>
      <View style={{ marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: C.card, paddingHorizontal: 18, paddingTop: 10, gap: 14 }}>
        <View style={{ alignSelf: 'center', width: 52, height: 5, borderRadius: 3, backgroundColor: C.line }} />
        <View accessibilityLiveRegion="polite" style={{ gap: 4, paddingHorizontal: 8, paddingVertical: 6 }}>
          <T w="bold" size={23} color={C.navy} style={{ textAlign: 'center' }}>{title}</T>
          <T size={16} color={C.muted} style={{ textAlign: 'center' }}>{text}</T></View>
        {codeToSend(o) && <PickupCodeTask o={o} />}
        {o.status === 'at_dropoff' && <Button label="Übergabe-Code anzeigen" onPress={() => router.push(`/customer/code/${o.id}`)} />}
        {o.status === 'delivered' && !o.myRating && <Button label="Kurier bewerten" onPress={() => router.push(`/customer/rate/${o.id}`)} />}
        <Panel><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 2 }}><T size={14.5} color={C.muted}>{toDrop ? 'Lieferort' : 'Abholort'}</T><T w="bold" size={19} color={C.navy}>{place.street}</T><T size={14.5} color={C.muted}>{[place.zip, place.district].filter(Boolean).join(' ')}</T></View>
          <Square icon="more" label="Auftrag ansehen" onPress={order} /></View></Panel>
        <Panel>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ alignItems: 'center', zIndex: 1 }}><View style={{ borderRadius: 40, borderWidth: 3, borderColor: C.card }}><Avatar initials={d.initials} uri={d.avatarUrl} size={72} /></View>
              {d.rating != null && <View style={[{ flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: C.card, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: -14 }, softShadow]}><IconFill name="star" size={13} color={C.navy} /><T w="semibold" size={14} color={C.navy}>{rating(d.rating)}</T></View>}</View>
            <View style={{ width: 96, height: 70, marginLeft: -26, alignItems: 'center', justifyContent: 'center' }}>
              {car && ['Transporter', 'Van'].includes(d.vehicleType ?? '') ? <Image source={require('../../../../assets/images/brand/auto-transporter.webp')} accessibilityLabel="Transporter (Beispielbild)" style={{ width: 104, height: 70 }} resizeMode="contain" />
                : <Icon name={MODE_ICON[o.mode ?? 'car']} size={46} color={C.blue} />}</View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>{car && !!d.plate && <T w="bold" size={19} color={C.navy} style={{ textAlign: 'right' }}>{nb(d.plate)}</T>}
              <T size={14} color={C.muted} style={{ textAlign: 'right' }}>{car ? d.vehicle ?? 'Auto' : vehicleText(d, o.mode)}</T></View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexShrink: 1 }}><T w="semibold" size={17} color={C.navy}>{d.name}</T>{!!d.company && <T size={13.5} color={C.muted}>{d.company}</T>}</View>
            {top ? <View style={{ backgroundColor: C.greenBg, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}><T w="semibold" size={13.5} color={C.green}>Top bewertet</T></View>
              : d.rating == null ? <T size={13.5} color={C.muted}>Neu bei BringMove</T> : null}</View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!!o.thread && <Pressable accessibilityRole="button" onPress={() => router.push(`/chat/${encodeURIComponent(o.thread!)}`)} style={{ flex: 1, minHeight: 52, borderRadius: R.field, backgroundColor: C.soft, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}><Icon name="chat" size={22} color={C.navy} /><T w="semibold" size={16.5} color={C.navy}>Nachricht</T></Pressable>}
            <Square icon="more" label="Mehr zum Kurier" onPress={() => setMore(true)} /></View>
        </Panel>
        {tr?.sharing ? <View style={{ gap: 6, paddingHorizontal: 4 }}><LiveBadge />
          {!!tr.street && !!tr.driverPosition && <T w="bold" size={16} color={C.navy}>{`Gerade hier: ${tr.street}`}</T>}
          <T size={13.5} color={C.muted}>{tr.simulated ? 'Demo: simulierte Lieferfahrt. In der App siehst du auf der Karte, in welcher Straße der Kurier ist.'
            : tr.locationAt ? `${tr.precise ? 'Position' : 'Ungefähre Position'} aktualisiert ${ago(tr.locationAt)}${tr.etaSource === 'route' ? ' · Fahrzeit über Straßen berechnet' : ' · Fahrzeit geschätzt'}`
              : 'Die Position erscheint gleich. Bis dahin ist die Ankunft geschätzt.'}</T></View>
          : o.status === 'in_transit' && tr ? <T size={13.5} color={C.muted} style={{ paddingHorizontal: 4 }}>Kein Live-Standort für diesen Auftrag, die Ankunft ist geschätzt. Kuriere entscheiden freiwillig, ob sie ihn teilen. Fragen kannst du im Chat stellen.</T> : null}
      </View>
      <Sheet visible={safe} onClose={() => setSafe(false)} title="Sicherheit" actions={<Button label="Schließen" kind="link" onPress={() => setSafe(false)} />}>
        <T size={15}>Vergleiche Name{car && d.plate ? ' und Kennzeichen' : ''}, bevor du etwas übergibst oder annimmst. Den Übergabe-Code zeigst du erst, wenn du alles geprüft hast.</T>
        <Button label="Problem melden" kind="outline" onPress={() => leave(() => router.push({ pathname: '/problem', params: { order: o.id } }))} />
        <Button label="Hilfe & Support" kind="outline" onPress={() => leave(() => router.push('/help'))} />
        <Button label="Notruf 112 anrufen" kind="danger" onPress={() => leave(() => { void Linking.openURL('tel:112'); })} />
      </Sheet>
      <Sheet visible={more} onClose={() => setMore(false)} title={d.name} actions={<Button label="Schließen" kind="link" onPress={() => setMore(false)} />}>
        <Button label="Bewertungen ansehen" kind="outline" onPress={() => leave(() => router.push(`/reviews/${d.id}`))} />
        <Button label="Auftrag ansehen" kind="outline" onPress={() => leave(order)} />
      </Sheet>
    </Screen>
  );
}
