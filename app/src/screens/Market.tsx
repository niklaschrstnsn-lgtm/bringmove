/* Marktplatz: Suchen und Stöbern (auch ohne Anmeldung), Filter, Suchaufträge. Angemeldet als Tab in der unteren Leiste (customer/driver (tabs)/market), sonst /market */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ChoiceChips, Empty, Field, HeaderSub, HeaderTitle, Info, LinkBtn, Loading, Screen, Segmented, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ItemGrid } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, post, type MarketCard, type MarketQuery, type SavedSearch } from '@/lib/api';
import { useMarketMeta } from '@/lib/market';
import { zipOk } from '@/lib/places';
import { ZipField } from '@/components/ZipField';
import { RadiusMap } from '@/components/RadiusMap';

type Sort = 'new' | 'price_asc' | 'price_desc' | 'near';
const RADII = ['2', '5', '10', '25', '50', '100'];

function CatChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff' }}>
    <T w="semibold" size={14} color={on ? '#fff' : C.navy}>{label}</T></Pressable>;
}
const MarketHeader = ({ tab, right }: { tab?: boolean; right?: ReactNode }) => tab ? <HeaderTitle title="Marktplatz" right={right} /> : <HeaderSub title="Marktplatz" right={right} />;
/** Nur Ziffern (und ein Komma/Punkt) in Preisfeldern */
const priceInput = (v: string) => v.replace(/[^\d,.]/g, '').slice(0, 6);
const priceParam = (v: string) => { const n = Number(v.replace(',', '.')); return v && Number.isFinite(n) && n >= 0 ? String(Math.round(n)) : ''; };

/** tab: als Tab in der unteren Leiste (ohne Zurück-Pfeil); sonst eigene Seite (Gäste, Links von außen) */
export default function Market({ tab }: { tab?: boolean }) {
  const { token } = useSession();
  const { run, busy } = useAction();
  const meta = useMarketMeta();
  const { search } = useLocalSearchParams<{ search?: string }>();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [delivery, setDelivery] = useState(false);
  const [free, setFree] = useState(false);
  const [sellerType, setSellerType] = useState<'' | 'private' | 'business'>('');
  const [kind, setKind] = useState<'' | 'offer' | 'wanted'>('');
  const [more, setMore] = useState(false);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [cond, setCond] = useState<string[]>([]);
  const [zip, setZip] = useState('');
  const [radius, setRadius] = useState('');

  // Aus einer Benachrichtigung / „Meine Suchaufträge“: gespeicherte Suche übernehmen und als gesehen markieren
  const applied = useRef<string | null>(null);
  const saved = useQuery({ queryKey: ['market-searches'], queryFn: () => get<SavedSearch[]>('/market/searches'), enabled: !!token && !!search });
  useEffect(() => {
    const s = saved.data?.find(x => x.id === search);
    if (!s || applied.current === s.id) return;
    applied.current = s.id;
    const v = s.query;
    setText(v.q ?? ''); setQ(v.q ?? ''); setCat(v.cat ?? ''); setDelivery(v.bringmove === '1'); setFree(v.free === '1'); setSellerType((v.sellerType as '' | 'private' | 'business') ?? ''); setKind((v.kind as '' | 'offer' | 'wanted') ?? '');
    setMin(v.min ?? ''); setMax(v.max ?? ''); setCond(v.cond ? v.cond.split(',') : []); setZip(v.zip ?? ''); setRadius(v.radius ?? '');
    setMore(!!(v.min || v.max || v.cond || v.zip || v.kind || v.sellerType || v.bringmove || v.free)); setSort(v.zip ? 'near' : 'new');
    void post(`/market/searches/${s.id}/seen`, {}).catch(() => undefined);
  }, [saved.data, search]);

  const query: MarketQuery = {
    ...(q ? { q } : {}), ...(cat ? { cat } : {}), ...(delivery ? { bringmove: '1' } : {}), ...(free ? { free: '1' } : {}), ...(sellerType ? { sellerType } : {}), ...(kind ? { kind } : {}),
    ...(priceParam(min) ? { min: priceParam(min) } : {}), ...(priceParam(max) ? { max: priceParam(max) } : {}), ...(cond.length ? { cond: cond.join(',') } : {}),
    ...(zipOk(zip) ? { zip } : {}), ...(zipOk(zip) && radius ? { radius } : {}),
  };
  const effSort: Sort = sort === 'near' && !zipOk(zip) ? 'new' : sort;
  const params = new URLSearchParams({ ...query, sort: effSort, limit: '60' } as Record<string, string>).toString();
  const list = useQuery({ queryKey: ['market', params], queryFn: () => get<{ total: number; items: MarketCard[] }>(`/market/items?${params}`) });
  const filtered = Object.keys(query).length > 0;
  const extra = [delivery, free, kind, sellerType, min || max, cond.length, zip].filter(Boolean).length;
  const sell = (k?: 'wanted') => router.push(token ? (k ? { pathname: '/market/sell', params: { kind: k } } : '/market/sell') : '/login');
  const save = () => {
    if (!token) { router.push('/login'); return; }
    void run(() => post<SavedSearch>('/market/searches', { query }), { title: 'Suchauftrag gespeichert', text: 'Wir melden uns, sobald neue passende Inserate erscheinen.' });
  };
  const reset = () => { setText(''); setQ(''); setCat(''); setDelivery(false); setFree(false); setSellerType(''); setKind(''); setMin(''); setMax(''); setCond([]); setZip(''); setRadius(''); setSort('new'); };
  const toggleCond = (c: string) => setCond(cond.includes(c) ? cond.filter(x => x !== c) : [...cond, c]);
  return (
    <Screen header={<MarketHeader tab={tab} right={token ? <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable onPress={() => router.push('/market/searches')} accessibilityRole="button" accessibilityLabel="Meine Suchaufträge" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="bell" size={24} /></Pressable>
        <Pressable onPress={() => router.push('/market/mine')} accessibilityRole="button" accessibilityLabel="Mein Marktplatz" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="tag" size={24} /></Pressable>
      </View> : undefined} />}
      onRefresh={() => list.refetch()} refreshing={list.isRefetching}
      footer={<View style={{ gap: 2 }}><Button label="Artikel verkaufen" onPress={() => sell()} /><LinkBtn label="Du suchst etwas? Gesuch aufgeben" size={14.5} onPress={() => sell('wanted')} /></View>}>
      <View style={{ gap: 4 }}><T w="extrabold" size={28} color={C.navy}>Kaufen & verkaufen in deiner Nähe</T><T size={15.5}>Gebrauchtes aus deiner Nachbarschaft – auf Wunsch liefert ein geprüfter BringMove-Fahrer.</T></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: C.field, borderRadius: 16, paddingLeft: 14, paddingRight: 4, paddingVertical: 4 }}>
        <Icon name="search" size={22} color={C.muted} />
        <TextInput value={text} onChangeText={setText} onSubmitEditing={() => setQ(text.trim())} returnKeyType="search" placeholder="Wonach suchst du?" placeholderTextColor="#9AA3BA" accessibilityLabel="Marktplatz durchsuchen"
          style={{ flex: 1, minWidth: 0, fontSize: 16, color: C.ink, paddingVertical: 8 }} />
        {!!text && <Pressable onPress={() => { setText(''); setQ(''); }} accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={8}><Icon name="x" size={20} color={C.muted} /></Pressable>}
        <Pressable onPress={() => setQ(text.trim())} accessibilityRole="button" accessibilityLabel="Suchen" style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow" size={22} color="#fff" /></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        <CatChip label="Alle" on={!cat} onPress={() => setCat('')} />
        {meta.data?.categories.map(c => <CatChip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(cat === c.id ? '' : c.id)} />)}
        <View style={{ width: 12 }} />
      </ScrollView>
      <Segmented options={[{ value: 'new' as const, label: 'Neueste' }, { value: 'price_asc' as const, label: 'Preis ↑' }, { value: 'price_desc' as const, label: 'Preis ↓' }, ...(zipOk(zip) ? [{ value: 'near' as const, label: 'Nähe' }] : [])]} value={effSort} onChange={setSort} />
      <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} accessibilityLabel="Filter"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
        <Icon name="menu" size={20} color={C.blue} /><T w="semibold" color={C.blue} style={{ flex: 1 }} numberOfLines={1}>Filter{extra ? ` (${extra})` : ''}: Lieferung, Gesuche, Preis, Umkreis …</T><Icon name={more ? 'up' : 'down'} size={20} color={C.blue} />
      </Pressable>
      {more && <View style={{ gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.soft }}>
        <T w="bold" size={15} color={C.navy}>Anzeigen</T>
        <Segmented options={[{ value: '' as const, label: 'Alles' }, { value: 'offer' as const, label: 'Angebote' }, { value: 'wanted' as const, label: 'Gesuche' }]} value={kind} onChange={setKind} />
        <Segmented options={[{ value: '' as const, label: 'Alle Anbieter' }, { value: 'private' as const, label: 'Privat' }, { value: 'business' as const, label: 'Händler' }]} value={sellerType} onChange={setSellerType} />
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Toggle value={delivery} onChange={setDelivery} label="Lieferung möglich" /><T size={14.5}>Lieferung möglich</T></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Toggle value={free} onChange={setFree} label="Zu verschenken" /><T size={14.5}>Zu verschenken</T></View>
        </View>
        <T w="bold" size={15} color={C.navy}>Preis</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="von" value={min} onChangeText={v => setMin(priceInput(v))} keyboardType="numeric" suffix="€" /></View>
          <View style={{ flex: 1 }}><Field label="bis" value={max} onChangeText={v => setMax(priceInput(v))} keyboardType="numeric" suffix="€" /></View>
        </View>
        <T w="bold" size={15} color={C.navy}>Zustand</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Object.entries(meta.data?.conditions ?? {}).map(([k, label]) => <CatChip key={k} label={label} on={cond.includes(k)} onPress={() => toggleCond(k)} />)}</View>
        <T w="bold" size={15} color={C.navy}>Entfernung</T>
        <ZipField label="Von PLZ aus" icon="pin" value={zip} mode="any" source="market" onChange={v => { setZip(v); if (!v) setRadius(''); else if (sort === 'new') setSort('near'); }} />
        {zipOk(zip) && <><T size={13.5} color={C.muted}>Umkreis</T>
          <ChoiceChips options={[{ value: '', label: 'Egal' }, ...RADII.map(r => ({ value: r, label: `${r} km` }))]} value={radius} onChange={setRadius} />
          {!!radius && <RadiusMap zip={zip} km={Number(radius)} height={220} />}</>}
      </View>}
      {filtered && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <LinkBtn label="Suche speichern" icon="bell" size={15} onPress={busy ? () => undefined : save} />
        <LinkBtn label="Filter zurücksetzen" size={15} color={C.muted} onPress={reset} />
      </View>}
      {!list.data ? <Loading /> : list.data.items.length === 0
        ? <Empty icon="search" title={filtered ? 'Nichts gefunden' : 'Noch keine Inserate'} text={filtered ? 'Versuch es mit anderen Suchbegriffen oder weniger Filtern – oder speichere die Suche, dann melden wir neue Treffer.' : 'Sei die oder der Erste: Stell deinen ersten Artikel ein – kostenlos.'} />
        : <><T size={13.5} color={C.muted}>{list.data.total} {list.data.total === 1 ? 'Inserat' : 'Inserate'}</T><ItemGrid items={list.data.items} onOpen={i => router.push(`/market/item/${i.id}`)} /></>}
      <Info tone="grey">Bezahlen kannst du privat beim Verkäufer oder über BringMove (Geld wird bis zum Erhalt zurückgehalten, aktuell im Testmodus). Auf Wunsch liefert ein BringMove-Fahrer.</Info>
    </Screen>
  );
}
