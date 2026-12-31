import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Card, Chip, Empty, HeaderTitle, Icon, Info, RadioList, Screen, Segmented, Sheet, Stars, T, Thumb } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { FilterChips } from '@/components/PastList';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { get, type Case, type Order } from '@/lib/api';
import { ago, dmy, money, short, carryShort, sizeName } from '@/lib/format';
import { useJobFacts } from '@/components/JobFacts';
import { OfferRow } from './index';
import { MarketLocked, OtherJobs, marketOpen, useOtherJobs } from '@/components/MarketState';
import { FadeIn } from '@/components/anim';
import { SearchStrip } from '@/components/Searching';
import { useNow } from '@/lib/hooks';
import { useSavedJobs } from '@/components/SaveJob';
import { MODE_LABEL } from '@/components/Modes';

const SORTS: Record<string, string> = { new: 'Neueste zuerst', distance: 'Nächste zuerst', time: 'Frühestes Zeitfenster', price: 'Geringster Warenwert', guide: 'Höchster Richtwert' };
export default function DriverOrders() {
  const params = useLocalSearchParams<{ seg?: string }>();
  const { me } = useSession();
  const [seg, setSeg] = useState(params.seg ?? 'near');
  const [sort, setSort] = useState('new');
  const [sortOpen, setSortOpen] = useState(false);
  const [filter, setFilter] = useState('Alle');
  const [everywhere, setEverywhere] = useState(false);
  const [mode, setMode] = useState<'all' | 'car' | 'cargobike' | 'bike' | 'foot'>('all');
  const myModes = me?.driver?.modes ?? [];
  const byMode = (list?: Order[]) => mode === 'all' ? list : list?.filter(o => o.fitModes?.includes(mode));
  const area = me?.driver?.workArea;
  const market = useQuery({ queryKey: ['market', sort, everywhere], queryFn: () => get<Order[]>(`/driver/market?sort=${sort}${everywhere ? '&all=1' : ''}`), enabled: seg === 'near' && marketOpen(me), refetchInterval: 8000 });
  const others = useOtherJobs(everywhere, seg === 'near' && marketOpen(me) && !me?.employer);
  const jobs = byMode(market.data), otherJobs = others.data ?? []; // „Weitere Aufträge“ passen meist gerade nicht zur Transportart, deshalb ungefiltert
  const saved = useSavedJobs(seg === 'saved' && !me?.employer);
  const offers = useQuery({ queryKey: ['myOffers'], queryFn: () => get<any[]>('/driver/offers'), enabled: seg === 'offers' });
  const rides = useQuery({ queryKey: ['rides'], queryFn: () => get<Order[]>('/driver/rides'), enabled: seg === 'history' });
  const cases = useQuery({ queryKey: ['cases'], queryFn: () => get<Case[]>('/cases'), enabled: seg === 'history' });
  const title = seg === 'near' ? area?.baseZip ? 'Transportaufträge in der Nähe' : 'Transportaufträge' : seg === 'offers' ? 'Meine Angebote' : seg === 'saved' ? 'Gemerkte Aufträge' : 'Meine Lieferfahrten';
  const sub = seg === 'near' ? (everywhere || !area?.baseZip ? 'Aufträge aus allen Gebieten' : `Im Umkreis von ${area?.radiusKm ?? 10} km${area?.baseDistrict ? ` um ${short(area.baseDistrict)}` : ''}`) : seg === 'offers' ? 'Abgegebene Angebote und ihr Status' : seg === 'saved' ? 'Offene Aufträge, die du dir gemerkt hast' : `${me?.driver?.completedRides ?? 0} abgeschlossene Lieferfahrten`;
  let hist = rides.data ?? [];
  if (filter === 'Abgeschlossen') hist = hist.filter(o => o.status === 'delivered');
  if (filter === 'Storniert') hist = hist.filter(o => o.status === 'cancelled');
  if (filter === 'Problem/Klärung') hist = hist.filter(o => cases.data?.some(c => c.orderId === o.id));
  const card = (o: Order) => <JobRow key={o.id} o={o} />;
  return (
    <Screen header={<HeaderTitle title={title} sub={sub} right={<Bell />} />} onRefresh={refreshAll}>
      <Segmented value={seg} onChange={setSeg} options={[{ value: 'near', label: 'Offen' }, { value: 'offers', label: 'Angebote' }, ...(me?.employer ? [] : [{ value: 'saved', label: 'Gemerkt' }]), { value: 'history', label: 'Fahrten' }]} />
      {seg === 'near' && <>
        {/* Eine Zeile Werkzeuge: Sortieren, Umkreis, Transportart, Gebiet, Zeiten (wischbar) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }} style={{ marginHorizontal: -2, flexGrow: 0 }}>
          <Tool icon="sliders" label={SORTS[sort]} a11y={`Sortieren: ${SORTS[sort]}`} onPress={() => setSortOpen(true)} caret />
          {(!!area?.baseZip || !!me?.driver?.availability?.limited) && <Tool icon="target" label={everywhere ? 'Alle Aufträge' : area?.baseZip ? `Umkreis ${area.radiusKm} km` : 'Zu meinen Zeiten'} on={!everywhere} onPress={() => setEverywhere(!everywhere)} />}
          {myModes.length > 1 && myModes.map(m => <Tool key={m} label={MODE_LABEL[m]} on={mode === m} onPress={() => setMode(mode === m ? 'all' : m)} />)}
          <Tool icon="pin" label="Einsatzgebiet" onPress={() => router.push('/driver/area')} />
          <Tool icon="cal" label="Meine Zeiten" onPress={() => router.push('/driver/availability')} />
        </ScrollView>
        {!area?.baseZip && <T size={13} color={C.muted}>Tipp: Mit deiner PLZ siehst du, wie weit Aufträge entfernt sind.</T>}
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
      {seg === 'saved' && (saved.data?.length ? saved.data.map(card) : saved.data ? <Empty icon="heart" title="Noch nichts gemerkt" text="Tippe auf einem Auftrag oben rechts auf das Herz, um ihn dir zu merken." /> : null)}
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
      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title="Sortieren">
        <RadioList value={sort} onChange={v => { setSort(v); setSortOpen(false); }} options={Object.entries(SORTS).map(([value, label]) => ({ value, label, hint: value === 'guide' ? 'Schätzung, du nennst deinen Preis selbst' : undefined }))} />
      </Sheet>
    </Screen>
  );
}

/** Werkzeug-Knopf in der Zeile über der Liste */
function Tool({ label, icon, on, caret, a11y, onPress }: { label: string; icon?: IconName; on?: boolean; caret?: boolean; a11y?: string; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? label} accessibilityState={{ selected: !!on }}
    style={({ pressed }) => ({ flexDirection: 'row', gap: 6, alignItems: 'center', height: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1,
      borderColor: on ? C.blue : C.line, backgroundColor: on ? C.soft : pressed ? C.soft2 : C.card })}>
    {!!icon && <Icon name={icon} size={15} color={on ? C.blue : C.navy} />}
    <T w="semibold" size={13.5} color={on ? C.blue : C.navy}>{label}</T>
    {caret && <Icon name="down" size={14} />}
  </Pressable>;
}

/** Auftrag in der Liste: oben Gegenstand, Weg und Termin, unten Preis und Stand */
function JobRow({ o }: { o: Order }) {
  const now = useNow();
  const { way, price, net } = useJobFacts(o);
  const isNew = now - o.createdAt < 20 * 60_000 && !o.myOffer && !o.why;
  const tags = [carryShort(o.carry) || null, o.assembly?.label, o.items ? `${o.items.pieces} Teile` : null, o.vehicleNeed?.label, ...(o.detailTags ?? []),
    o.express ? (o.express.offersOpen ? `Sofort · ${o.express.offerLabel}` : o.express.label) : null, o.weight === 'heavy' ? 'Schwer' : null].filter(Boolean) as string[];
  const note = o.why?.text ?? (o.fitsSchedule === false ? 'Außerhalb deiner Zeiten' : null);
  return (
    <Card onPress={() => router.push(`/driver/job/${o.id}`)} style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Thumb uri={o.image} size={60} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T w="bold" size={16} color={C.navy} numberOfLines={1} style={{ flexShrink: 1 }}>{`${o.title} · ${sizeName(o.size)}`}</T>
            {isNew && <View style={{ backgroundColor: C.orangeBg, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T w="bold" size={12} color={C.orange}>Neu</T></View>}
          </View>
          <T size={14} color={C.navy} numberOfLines={1}>{`${short(o.pickup.district)} → ${short(o.drop.district)}`}</T>
          <T size={13.5} color={C.muted} numberOfLines={1}>{o.window.label.replace(' Uhr', '').replace(' – ', '–')}</T>
        </View>
      </View>
      {!!way && <T size={13} color={C.muted}>{way}</T>}
      {!!tags.length && <T w="semibold" size={13} color={C.orange}>{tags.join(' · ')}</T>}
      {!!note && <T w="semibold" size={13} color={C.muted}>{note}</T>}
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{!!price && <T w="bold" size={15} color={C.navy}>{price}</T>}</View>
          <T size={12.5} color={C.muted}>{`${o.offerCount} Angebot${o.offerCount === 1 ? '' : 'e'} · ${ago(o.createdAt)}`}</T>
        </View>
        {!!net && <T size={12.5} color={C.muted}>{net}</T>}
        {o.myOffer?.status === 'pending' && <T w="semibold" size={13} color={C.green}>{`Dein Angebot: ${money(o.myOffer.price)}`}</T>}
      </View>
    </Card>
  );
}
