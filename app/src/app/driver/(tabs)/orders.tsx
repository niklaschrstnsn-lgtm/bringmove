import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Card, Chip, Empty, HeaderTitle, Icon, Info, Screen, Segmented, Stars, T, Thumb } from '@/components/ui';
import { FilterChips } from '@/components/PastList';
import { C, R } from '@/lib/theme';
import { navyBg } from '@/components/PickupCode';
import { useSession, refreshAll } from '@/lib/session';
import { get, type Case, type Order } from '@/lib/api';
import { ago, dmy, money, short, carryShort, sizeName, twoLines } from '@/lib/format';
import { JobFacts } from '@/components/JobFacts';
import { OfferRow } from './index';
import { MarketLocked, OtherJobs, marketOpen, useOtherJobs } from '@/components/MarketState';
import { FadeIn } from '@/components/anim';
import { SearchStrip } from '@/components/Searching';
import { useNow } from '@/lib/hooks';
import { MODE_LABEL } from '@/components/Modes';

const SORTS: Record<string, string> = { new: 'Neueste zuerst', distance: 'Nächste zuerst', time: 'Frühestes Zeitfenster', price: 'Geringster Warenwert', guide: 'Höchster Richtwert' };
export default function DriverOrders() {
  const params = useLocalSearchParams<{ seg?: string }>();
  const { me } = useSession();
  const [seg, setSeg] = useState(params.seg ?? 'near');
  const [sort, setSort] = useState('new');
  const [filter, setFilter] = useState('Alle');
  const [everywhere, setEverywhere] = useState(false);
  const [mode, setMode] = useState<'all' | 'car' | 'cargobike' | 'bike' | 'foot'>('all');
  const myModes = me?.driver?.modes ?? [];
  const byMode = (list?: Order[]) => mode === 'all' ? list : list?.filter(o => o.fitModes?.includes(mode));
  const area = me?.driver?.workArea;
  const now = useNow();
  const market = useQuery({ queryKey: ['market', sort, everywhere], queryFn: () => get<Order[]>(`/driver/market?sort=${sort}${everywhere ? '&all=1' : ''}`), enabled: seg === 'near' && marketOpen(me), refetchInterval: 8000 });
  const others = useOtherJobs(everywhere, seg === 'near' && marketOpen(me) && !me?.employer);
  const jobs = byMode(market.data), otherJobs = others.data ?? []; // „Weitere Aufträge“ passen meist gerade nicht zur Transportart, deshalb ungefiltert
  const offers = useQuery({ queryKey: ['myOffers'], queryFn: () => get<any[]>('/driver/offers'), enabled: seg === 'offers' });
  const rides = useQuery({ queryKey: ['rides'], queryFn: () => get<Order[]>('/driver/rides'), enabled: seg === 'history' });
  const cases = useQuery({ queryKey: ['cases'], queryFn: () => get<Case[]>('/cases'), enabled: seg === 'history' });
  const title = seg === 'near' ? area?.baseZip ? 'Transportaufträge\nin deiner Nähe' : 'Offene\nTransportaufträge' : seg === 'offers' ? 'Meine Angebote' : 'Meine Lieferfahrten';
  const sub = seg === 'near' ? (everywhere || !area?.baseZip ? 'Aufträge aus allen Gebieten' : `Im Umkreis von ${area?.radiusKm ?? 10} km${area?.baseDistrict ? ` um ${short(area.baseDistrict)}` : ''}`) : seg === 'offers' ? 'Abgegebene Angebote und ihr Status' : `${me?.driver?.completedRides ?? 0} abgeschlossene Lieferfahrten`;
  let hist = rides.data ?? [];
  if (filter === 'Abgeschlossen') hist = hist.filter(o => o.status === 'delivered');
  if (filter === 'Storniert') hist = hist.filter(o => o.status === 'cancelled');
  if (filter === 'Problem/Klärung') hist = hist.filter(o => cases.data?.some(c => c.orderId === o.id));
  const card = (o: Order) => (
    <Card key={o.id} onPress={() => router.push(`/driver/job/${o.id}`)} style={{ flexDirection: 'row', gap: 14, padding: 10 }}>
      <Thumb uri={o.image} size={76} />
      <View style={{ flex: 1, gap: 1 }}><T w="bold" size={17} color={C.navy}>{o.title} · {sizeName(o.size)}</T><T size={14.5}>{short(o.pickup.district)} → {short(o.drop.district)}</T><T size={14.5}>{twoLines(o.window.label.replace(' Uhr', ''), ' ')}</T>
        <JobFacts o={o} />
        {!!carryShort(o.carry) && <T w="semibold" size={13} color={C.orange}>{carryShort(o.carry)}</T>}
        {o.assembly && <T w="semibold" size={13} color={C.orange}>{o.assembly.label}</T>}
        {o.items && <T w="semibold" size={13} color={C.navy}>{`${o.items.pieces} Teile`}</T>}
        {o.vehicleNeed && <T w="semibold" size={13} color={C.navy}>{o.vehicleNeed.label}</T>}
        {!!o.detailTags?.length && <T size={13} color={C.navy}>{o.detailTags.join(' · ')}</T>}
        {o.express && <T w="semibold" size={13} color={C.orange}>{o.express.offersOpen ? `Sofort · ${o.express.offerLabel}` : o.express.label}</T>}
        {o.why ? <T w="semibold" size={13} color={C.muted}>{o.why.text}</T> : o.fitsSchedule === false && <T w="semibold" size={13} color={C.muted}>Außerhalb deiner Zeiten</T>}
        <T size={13} color={C.muted}>{ago(o.createdAt)} · {o.offerCount} Angebot{o.offerCount === 1 ? '' : 'e'}{o.myOffer?.status === 'pending' ? ' · Dein Angebot' : ''}</T>
        {!o.myOffer && !o.why && o.status === 'open' && <Pressable accessibilityRole="button" accessibilityLabel={`Angebot abgeben: ${o.title}`} onPress={() => router.push(`/driver/job/${o.id}`)}
          style={({ pressed }) => ({ marginTop: 8, minHeight: 42, borderRadius: R.pill, backgroundColor: navyBg(), opacity: pressed ? 0.85 : 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 })}>
          <T w="semibold" size={14.5} color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>Angebot abgeben</T><Icon name="right" size={18} color="#fff" /></Pressable>}</View>
      {now - o.createdAt < 20 * 60_000 && !o.myOffer && !o.why && <View style={{ alignSelf: 'flex-start', backgroundColor: C.orangeBg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}><T w="bold" size={13} color={C.orange}>Neu</T></View>}
    </Card>
  );
  return (
    <Screen header={<HeaderTitle title={title} sub={sub} right={<Bell />} />} onRefresh={refreshAll}>
      <Segmented value={seg} onChange={setSeg} options={[{ value: 'near', label: area?.baseZip ? 'In der Nähe' : 'Offen' }, { value: 'offers', label: 'Meine Angebote' }, { value: 'history', label: 'Meine Lieferfahrten' }]} />
      {seg === 'near' && <>
        <Pressable accessibilityRole="button" onPress={() => setSort(Object.keys(SORTS)[(Object.keys(SORTS).indexOf(sort) + 1) % Object.keys(SORTS).length])} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 10 }}><T w="medium" color={C.navy}>{SORTS[sort]}</T><Icon name="down" size={16} /></Pressable>
        {/* Zwei klare Möglichkeiten statt eines Knopfs, der heimlich umschaltet. Ohne PLZ und feste Zeiten gibt es nichts zu wählen. */}
        {(!!area?.baseZip || !!me?.driver?.availability?.limited) && <Segmented value={everywhere ? 'all' : 'near'} onChange={v => setEverywhere(v === 'all')} options={[{ value: 'near', label: area?.baseZip ? `Umkreis ${area.radiusKm} km` : 'Zu meinen Zeiten' }, { value: 'all', label: 'Alle Aufträge' }]} />}
        {/* Mehrere Transportarten: nach einer filtern (nur Anzeige, der Server zeigt ohnehin nur Passendes) */}
        {myModes.length > 1 && <Segmented value={mode} onChange={v => setMode(v as typeof mode)} options={[{ value: 'all', label: 'Alle Arten' }, ...myModes.map(m => ({ value: m, label: MODE_LABEL[m] }))]} />}
        {!area?.baseZip && <T size={13} color={C.muted}>Mit deiner PLZ zeigen wir dir nur Aufträge in deiner Nähe und wie weit sie entfernt sind.</T>}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pressable onPress={() => router.push('/driver/area')} accessibilityRole="button" style={{ flexDirection: 'row', gap: 4, alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Icon name="pin" size={15} /><T w="medium" color={C.navy}>Einsatzgebiet</T></Pressable>
          <Pressable onPress={() => router.push('/driver/availability')} accessibilityRole="button" style={{ flexDirection: 'row', gap: 4, alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Icon name="cal" size={15} /><T w="medium" color={C.navy}>Meine Zeiten</T></Pressable>
        </View>
        {me?.driver?.availability?.limited && !everywhere && <T size={13} color={C.muted}>{`Nur Anfragen zu deinen Zeiten: ${me.driver.availability.summary}`}</T>}
        {!marketOpen(me) && <MarketLocked me={me} />}
        {market.isError && !market.data && <Empty icon="box" title="Aufträge konnten nicht geladen werden" text="Prüfe deine Internetverbindung. Wir versuchen es gleich noch einmal." />}
        {marketOpen(me) && !me?.driver?.online && <Info>Du bist offline. Geh online, um Angebote abzugeben.</Info>}
        {!!jobs?.length && !!otherJobs.length && <T w="bold" size={17} color={C.navy}>Passt zu dir</T>}
        {marketOpen(me) && !market.isError && <SearchStrip key={String(everywhere)} count={jobs?.length} />}
        {(jobs ?? []).map((o, i) => <FadeIn key={o.id} delay={Math.min(i, 5) * 80}>{card(o)}</FadeIn>)}
        {jobs && !jobs.length && <Empty title={mode !== 'all' ? `Gerade nichts für ${MODE_LABEL[mode]}` : everywhere ? 'Aktuell keine neuen Anfragen' : 'Keine passenden Anfragen'} text={everywhere ? 'Wir benachrichtigen dich, sobald neue Aufträge eingehen.' : 'Sobald es eine Anfrage gibt, die zu dir passt, siehst du sie hier.'} />}
        {!!market.data && <OtherJobs jobs={otherJobs} card={card} />}
      </>}
      {seg === 'offers' && (offers.data?.length ? offers.data.map(f => <OfferRow key={f.id} f={f} />) : <Empty icon="euro" title="Noch keine Angebote" text="Gib bei offenen Aufträgen dein erstes Angebot ab." />)}
      {seg === 'history' && <>
        <FilterChips value={filter} onChange={setFilter} />
        {hist.length ? hist.map(o => (
          <Card key={o.id} style={{ flexDirection: 'row', gap: 16, padding: 12 }}><Thumb uri={o.image} size={88} />
            <View style={{ flex: 1, gap: 4 }}><T w="bold" size={18} color={C.navy}>{o.title}</T><T w="semibold">{dmy(o.times.delivered ?? o.times.cancelled ?? o.createdAt)}</T><T size={14}>{short(o.pickup.district)} → {short(o.drop.district)}</T>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{o.status === 'delivered' ? <Chip label="Abgeschlossen" /> : <Chip label="Storniert" tone="grey" />}{o.status === 'delivered' && o.price != null && <T w="bold" color={C.navy}>{money(o.price)}</T>}</View>
              {!!o.customerRating && <Stars value={o.customerRating} size={17} />}</View></Card>
        )) : <Empty icon="wheel" title="Keine Lieferfahrten" text="Für diesen Filter gibt es keine Lieferfahrten." />}
      </>}
    </Screen>
  );
}
