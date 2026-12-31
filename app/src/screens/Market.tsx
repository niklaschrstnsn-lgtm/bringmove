/* Marktplatz: Suchen und Stöbern (auch ohne Anmeldung), Filter, Suchaufträge. Angemeldet als Tab in der unteren Leiste (customer/driver (tabs)/market), sonst /market */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Field, LinkBtn, Loading, Screen, Segmented, T, Toggle } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { AdSlot } from '@/components/AdSlot';
import { ItemList } from '@/components/ItemCard';
import { Gallery } from '@/components/Gallery';
import { C, paint, pen } from '@/lib/theme';
import { queryClient, useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, post, storage, type MarketCard, type MarketQuery, type SavedSearch } from '@/lib/api';
import { setMarketPlace, useMarketMeta, useMarketPlace } from '@/lib/market';
import { zipOk } from '@/lib/places';
import { askAccount } from '@/components/NeedAccount';

type Sort = 'new' | 'price_asc' | 'price_desc' | 'near';

function CatChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 13, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.fill : C.card }}>
    <T w="semibold" size={14} color={on ? '#fff' : C.navy}>{label}</T></Pressable>;
}
/** Kopf mit fester Suchleiste: Suchfeld (Live-Suche), rechts „Mein Marktplatz“. Ort und Filter stehen ruhig darunter (Wunsch Eigentümer 25.12.2026: aufräumen) */
function SearchHeader({ tab, text, onText, onSubmit, onClear, onFocus, onBlur, right }: {
  tab?: boolean; text: string; onText: (v: string) => void; onSubmit: () => void; onClear: () => void; onFocus: () => void; onBlur: () => void; right?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: tab ? 16 : 10, paddingTop: 10, paddingBottom: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line }}>
      {!tab && <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/')} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={24} /></Pressable>}
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 25, backgroundColor: paint('#EEF2FA'), paddingLeft: 6, paddingRight: 5 }}>
        <Pressable onPress={onSubmit} accessibilityRole="button" accessibilityLabel="Suchen" style={{ width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="search" size={22} color={C.navy} /></Pressable>
        <TextInput value={text} onChangeText={onText} onSubmitEditing={onSubmit} onFocus={onFocus} onBlur={onBlur} returnKeyType="search" placeholder="Was suchst du?" placeholderTextColor={pen('#7D879E')} accessibilityLabel="Marktplatz durchsuchen"
          style={[{ flex: 1, minWidth: 0, fontSize: 16, color: C.ink, paddingVertical: 8 }, { outlineStyle: 'none' } as object]} />
        {!!text && <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel="Suche leeren" style={{ width: 34, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={19} color={C.muted} /></Pressable>}
      </View>
      {right}
    </View>
  );
}
const RECENT_KEY = 'bringmove.market.recent';
/** Symbol je Marktplatz-Kategorie (IDs aus backend/src/market.ts MARKET_CATEGORIES) */
const CAT_ICON: Record<string, IconName> = {
  moebel: 'sofa', haushalt: 'washer', elektronik: 'monitor', garten: 'sprout', fahrrad: 'bike', sport: 'dumbbell', kinder: 'baby', mode: 'shirt',
  medien: 'book', spiele: 'gamepad', deko: 'image', buero: 'briefcase', instrumente: 'music', auto: 'wrench', sonstiges: 'box',
};
function CatTile({ label, icon, on, onPress }: { label: string; icon: IconName; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: on ? C.fill : pressed ? C.soft : paint('#EEF2FA') })}>
      <Icon name={icon} size={18} color={on ? '#fff' : C.blue} /><T w={on ? 'semibold' : 'medium'} size={14.5} color={on ? '#fff' : C.navy}>{label}</T>
    </Pressable>
  );
}
/** Kurze Namen für die Kacheln (volle Namen in Filtern und Inseraten) */
const CAT_SHORT: Record<string, string> = {
  moebel: 'Möbel', haushalt: 'Haushalt', elektronik: 'Elektronik', garten: 'Garten', fahrrad: 'Fahrräder', sport: 'Sport', kinder: 'Kinder', mode: 'Mode',
  medien: 'Bücher & Filme', spiele: 'Spielzeug', deko: 'Deko & Kunst', buero: 'Büro', instrumente: 'Musik', auto: 'Auto & Rad', sonstiges: 'Sonstiges',
};
type Suggest = { terms: { text: string; count: number }[]; categories: { id: string; name: string; count: number }[] };
/** Nur Ziffern (und ein Komma/Punkt) in Preisfeldern */
const priceInput = (v: string) => v.replace(/[^\d,.]/g, '').slice(0, 6);
const priceParam = (v: string) => { const n = Number(v.replace(',', '.')); return v && Number.isFinite(n) && n >= 0 ? String(Math.round(n)) : ''; };

/** tab: als Tab in der unteren Leiste (ohne Zurück-Pfeil); sonst eigene Seite (Gäste, Links von außen) */
export default function Market({ tab }: { tab?: boolean }) {
  const { token, me } = useSession();
  // Kunden verkaufen über „Anfragen“ in der Leiste – dort kein eigener Knopf unten (aufgeräumt)
  const ownSell = me?.role !== 'customer';
  const { run, busy } = useAction();
  const meta = useMarketMeta();
  const { search, q: asked } = useLocalSearchParams<{ search?: string; q?: string }>();
  const [text, setText] = useState(asked ?? '');
  const [q, setQ] = useState(asked ?? '');
  // Aus dem KI-Chat mit Suchwort geöffnet, während die Seite schon offen war
  const [seen, setSeen] = useState(asked);
  if (asked !== seen) { setSeen(asked); setText(asked ?? ''); setQ(asked ?? ''); }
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
  // Standort & Umkreis: eigene Seite /market/location, gemeinsam gespeichert
  const { zip, radius } = useMarketPlace();
  const setZip = (v: string) => setMarketPlace({ zip: v });
  const setRadius = (v: string) => setMarketPlace({ radius: v });
  const [focused, setFocused] = useState(false);
  // Vorschläge erst kurz nach dem Verlassen des Felds ausblenden (sonst geht der Tipp darauf verloren); neuer Fokus bricht das ab
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { void storage.get(RECENT_KEY).then(v => { try { setRecent(v ? JSON.parse(v) : []); } catch { /* kaputt → leer */ } }); }, []);
  // Live-Suche: kurz nach dem Tippen suchen, ohne extra Knopf
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const remember = (v: string) => { const w = v.trim(); if (w.length < 2) return; const next = [w, ...recent.filter(x => x.toLowerCase() !== w.toLowerCase())].slice(0, 8); setRecent(next); void storage.set(RECENT_KEY, JSON.stringify(next)); };
  const submit = (v = text) => { setText(v); setQ(v.trim()); remember(v); setFocused(false); };
  const sugQ = useQuery({ queryKey: ['market-suggest', q], queryFn: () => get<Suggest>(`/market/suggest?q=${encodeURIComponent(q)}`), enabled: focused && q.length >= 2, staleTime: 30_000 });
  const sug = focused && text.trim().length >= 2 && q === text.trim() ? sugQ.data : undefined;
  const clearRecent = () => { setRecent([]); void storage.del(RECENT_KEY); };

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
  const sell = (k?: 'wanted') => token ? router.push(k ? { pathname: '/market/sell', params: { kind: k } } : '/market/sell')
    : askAccount({ text: k ? 'Um ein Gesuch aufzugeben, brauchen wir dein Konto.' : 'Um etwas zu verkaufen oder zu verschenken, brauchen wir dein Konto.', weiter: k ? '/market/sell?kind=wanted' : '/market/sell' });
  const save = () => {
    if (!token) { askAccount({ text: 'Mit einem Konto speichern wir deine Suche und melden uns bei neuen Treffern.', weiter: '/market' }); return; }
    void run(() => post<SavedSearch>('/market/searches', { query }), { title: 'Suchauftrag gespeichert', text: 'Wir melden uns, sobald neue passende Inserate erscheinen.' });
  };
  const reset = () => { setText(''); setQ(''); setCat(''); setDelivery(false); setFree(false); setSellerType(''); setKind(''); setMin(''); setMax(''); setCond([]); setZip(''); setRadius(''); setSort('new'); };
  const toggleCond = (c: string) => setCond(cond.includes(c) ? cond.filter(x => x !== c) : [...cond, c]);
  return (
    <Screen header={<SearchHeader tab={tab} text={text} onText={setText} onSubmit={() => submit()} onClear={() => { setText(''); setQ(''); }}
        onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setFocused(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setFocused(false), 200); }}
        right={token ? <Pressable onPress={() => router.push('/market/mine')} accessibilityRole="button" accessibilityLabel="Mein Marktplatz" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="tag" size={24} /></Pressable>
          : <Pressable onPress={() => router.push({ pathname: '/login', params: { weiter: '/market' } })} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' }}><T w="semibold" size={15} color={C.blue}>Anmelden</T></Pressable>} />}
      onRefresh={() => { void queryClient.invalidateQueries({ queryKey: ['market-gallery'] }); return list.refetch(); }} refreshing={list.isRefetching}
      footer={ownSell ? <Button label="Artikel verkaufen" onPress={() => sell()} /> : undefined}>
      {focused && !text && recent.length > 0 && <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={15} color={C.navy}>Zuletzt gesucht</T><LinkBtn label="Löschen" size={14} color={C.muted} onPress={clearRecent} /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{recent.map(r => <Pressable key={r} onPress={() => submit(r)} accessibilityRole="button" accessibilityLabel={`Zuletzt gesucht: ${r}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, backgroundColor: C.soft }}><Icon name="clock" size={15} color={C.muted} /><T size={14} color={C.navy}>{r}</T></Pressable>)}</View>
      </View>}
      {sug && (sug.terms.length > 0 || sug.categories.length > 0) && <View style={{ borderRadius: 13, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, overflow: 'hidden' }}>
        {sug.terms.map(t => <Pressable key={t.text} onPress={() => submit(t.text)} accessibilityRole="button" accessibilityLabel={`Vorschlag: ${t.text}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 46, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Icon name="search" size={17} color={C.muted} /><T size={15} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>{t.text}</T>{t.count > 1 && <T size={13} color={C.muted}>{t.count}</T>}
        </Pressable>)}
        {sug.categories.map(c => <Pressable key={c.id} onPress={() => { setCat(c.id); submit(); }} accessibilityRole="button" accessibilityLabel={`„${text.trim()}“ in ${c.name}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 46, backgroundColor: C.soft }}>
          <Icon name={CAT_ICON[c.id] ?? 'box'} size={17} color={C.blue} /><T size={15} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>„{text.trim()}“ in <T w="bold" size={15} color={C.blue}>{c.name}</T></T><T size={13} color={C.muted}>{c.count}</T>
        </Pressable>)}
      </View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginVertical: -6 }}>
        <Pressable onPress={() => router.push('/market/location')} accessibilityRole="button" accessibilityLabel="Ort und Umkreis" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="pin" size={19} color={C.blue} /><T w="medium" size={15} color={C.navy} numberOfLines={1}>{zipOk(zip) ? `${zip}${radius ? ` · ${radius} km` : ''}` : 'Überall'}</T><Icon name="down" size={17} color={C.muted} />
        </Pressable>
        <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} accessibilityLabel="Filter" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="menu" size={18} color={C.blue} /><T w="semibold" size={15} color={extra || more ? C.blue : C.navy}>{extra ? `Filter (${extra})` : 'Filter'}</T>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
        <CatTile label="Alle" icon="grid" on={!cat} onPress={() => setCat('')} />
        {meta.data?.categories.map(c => <CatTile key={c.id} label={CAT_SHORT[c.id] ?? c.name} icon={CAT_ICON[c.id] ?? 'box'} on={cat === c.id} onPress={() => setCat(cat === c.id ? '' : c.id)} />)}
      </ScrollView>
      {!filtered && !more && <Gallery />}
      {more && <View style={{ gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.soft }}>
        <T w="bold" size={15} color={C.navy}>Sortieren</T>
        <Segmented options={[{ value: 'new' as const, label: 'Neueste' }, { value: 'price_asc' as const, label: 'Preis ↑' }, { value: 'price_desc' as const, label: 'Preis ↓' }, ...(zipOk(zip) ? [{ value: 'near' as const, label: 'Nähe' }] : [])]} value={effSort} onChange={setSort} />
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
        <T w="bold" size={15} color={C.navy}>Standort & Umkreis</T>
        <Pressable onPress={() => router.push('/market/location')} accessibilityRole="button" accessibilityLabel="Standort und Umkreis ändern"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
          <Icon name="pin" size={20} color={C.blue} /><T w="semibold" size={15} color={C.navy} style={{ flex: 1 }}>{zipOk(zip) ? `${zip}${radius ? ` · ${radius} km Umkreis` : ' · ganzer Ort'}` : 'Überall'}</T>
          <T w="semibold" size={14} color={C.blue}>Ändern</T><Icon name="right" size={18} color={C.blue} />
        </Pressable>
        {token && <LinkBtn label="Meine Suchaufträge" icon="bell" size={15} onPress={() => router.push('/market/searches')} />}
      </View>}
      {filtered && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <LinkBtn label="Suche speichern" icon="bell" size={15} onPress={busy ? () => undefined : save} />
        <LinkBtn label="Filter zurücksetzen" size={15} color={C.muted} onPress={reset} />
      </View>}
      {!list.data ? <Loading /> : list.data.items.length === 0
        ? <Empty icon="search" title={filtered ? 'Nichts gefunden' : 'Noch keine Inserate'} text={filtered ? 'Versuch es mit anderen Suchbegriffen oder weniger Filtern – oder speichere die Suche, dann melden wir neue Treffer.' : 'Sei die oder der Erste: Stell deinen ersten Artikel ein – kostenlos.'}>
            {!filtered && <View style={{ alignSelf: 'stretch', gap: 2, marginTop: 8 }}>{!ownSell && <Button label="Artikel verkaufen" onPress={() => sell()} />}<LinkBtn label="Du suchst etwas? Gesuch aufgeben" size={14.5} onPress={() => sell('wanted')} /></View>}
          </Empty>
        : <><T size={13.5} color={C.muted}>{list.data.total} {list.data.total === 1 ? 'Inserat' : 'Inserate'}</T><ItemList items={list.data.items} onOpen={i => router.push(`/market/item/${i.id}`)} after={3}><AdSlot place="market" /></ItemList></>}
      {list.data?.items.length === 0 && <AdSlot place="market" />}
    </Screen>
  );
}
