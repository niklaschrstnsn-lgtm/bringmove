/* Marktplatz: meine Inserate, Käufe, Verkäufe und Merkliste */
import { withAccount } from '@/components/NeedAccount';
import { useFees } from '@/lib/fees';
import { useMarketLive } from '@/lib/market';
import { MarketSoon } from '@/components/MarketSoon';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, LinkBtn, Loading, Screen, Segmented, T, Photo } from '@/components/ui';
import { useSession } from '@/lib/session';
import { Icon } from '@/components/Icon';
import { Badge, ItemGrid, priceLabel, PURCHASE_LABEL } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { del, get, type MarketCard, type MarketDraft, type Purchase } from '@/lib/api';
import { dmy, money } from '@/lib/format';

type Tab = 'items' | 'buying' | 'selling' | 'favorites';

function PurchaseRow({ p }: { p: Purchase }) {
  const tone = ['requested', 'accepted', 'paid', 'disputed'].includes(p.status) ? 'orange' : p.status === 'completed' ? 'green' : 'grey';
  return (
    <Pressable onPress={() => router.push(`/market/purchase/${p.id}`)} accessibilityRole="button" accessibilityLabel={`${p.item.title}, ${PURCHASE_LABEL[p.status]}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <T w="bold" size={16} color={C.navy} numberOfLines={1}>{p.item.title}</T>
        <T size={13.5} color={C.muted}>{p.role === 'seller' ? `an ${p.other?.name ?? '–'}` : `von ${p.other?.name ?? '–'}`} · {money(p.price)} · {dmy(p.createdAt)}</T>
        <Badge label={PURCHASE_LABEL[p.status]} tone={tone} />
      </View>
      <Icon name="right" size={20} />
    </Pressable>
  );
}

/** Außerhalb von BringMove verkauft („Anderweitig verkauft“): kein Kauf in der App, deshalb der Preis aus dem Inserat */
function SoldRow({ i }: { i: MarketCard }) {
  return (
    <Pressable onPress={() => router.push(`/market/item/${i.id}`)} accessibilityRole="button" accessibilityLabel={`${i.title}, Verkauft`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16 }}>
      <View style={{ width: 56, height: 56, borderRadius: 13, overflow: 'hidden', backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}>
        {i.image ? <Photo source={{ uri: i.image }} style={{ width: '100%', height: '100%' }} /> : <Icon name="tag" size={22} color={C.muted} />}</View>
      <View style={{ flex: 1, gap: 3 }}>
        <T w="bold" size={16} color={C.navy} numberOfLines={1}>{i.title}</T>
        <T size={13.5} color={C.muted}>{`Inseriert für ${priceLabel(i)}${i.soldAt ? ` · ${dmy(i.soldAt)}` : ''}`}</T>
        <Badge label="Anderweitig verkauft" tone="green" />
      </View>
      <Icon name="right" size={20} />
    </Pressable>
  );
}

function DraftRow({ d, onDelete }: { d: MarketDraft; onDelete: () => void }) {
  const name = d.title || (d.kind === 'wanted' ? 'Gesuch ohne Titel' : 'Inserat ohne Titel');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 1, borderColor: C.line, borderRadius: 16, borderStyle: 'dashed' }}>
      <Pressable onPress={() => router.push({ pathname: '/market/sell', params: { draft: d.id } })} accessibilityRole="button" accessibilityLabel={`Entwurf ${name} weiter bearbeiten`}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 52, height: 52, borderRadius: 13, overflow: 'hidden', backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}>
          {d.image ? <Photo source={{ uri: d.image }} style={{ width: '100%', height: '100%' }} /> : <Icon name="tag" size={22} color={C.muted} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{name}</T>
          <T size={13} color={C.muted}>Entwurf · zuletzt {dmy(d.updatedAt)} · weiter bearbeiten</T>
        </View>
      </Pressable>
      <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Entwurf ${name} löschen`} hitSlop={8} style={{ padding: 6 }}><Icon name="trash" size={19} color={C.muted} /></Pressable>
    </View>
  );
}

function Mine() {
  const { direct } = useFees();
  const [tab, setTab] = useState<Tab>('items');
  const items = useQuery({ queryKey: ['market-mine'], queryFn: () => get<MarketCard[]>('/market/my/items'), enabled: tab === 'items' || tab === 'selling' });
  const buying = useQuery({ queryKey: ['market-purchases', 'buyer'], queryFn: () => get<Purchase[]>('/market/purchases?role=buyer'), enabled: tab === 'buying' });
  const selling = useQuery({ queryKey: ['market-purchases', 'seller'], queryFn: () => get<Purchase[]>('/market/purchases?role=seller'), enabled: tab === 'selling' });
  const qc = useQueryClient();
  const { showToast } = useSession();
  const drafts = useQuery({ queryKey: ['market-drafts'], queryFn: () => get<MarketDraft[]>('/market/drafts'), enabled: tab === 'items' });
  const removeDraft = async (d: MarketDraft) => {
    try { await del(`/market/drafts/${d.id}`); void qc.invalidateQueries({ queryKey: ['market-drafts'] }); showToast({ title: 'Entwurf gelöscht' }); }
    catch { showToast({ title: 'Entwurf konnte nicht gelöscht werden.' }); }
  };
  const favs = useQuery({ queryKey: ['market-favorites'], queryFn: () => get<MarketCard[]>('/market/favorites'), enabled: tab === 'favorites' });
  // Verkauftes steht unter „Verkäufe“, nicht mehr bei den laufenden Inseraten (Wunsch Eigentümer 31.12.2026)
  const running = items.data?.filter(i => i.status !== 'sold');
  const deals = selling.data ?? [], pending = deals.filter(p => p.status !== 'completed'), done = deals.filter(p => p.status === 'completed');
  const elsewhere = (items.data ?? []).filter(i => i.status === 'sold' && !done.some(p => p.item.id === i.id)), sold = done.length + elsewhere.length;
  const open = (i: MarketCard) => router.push(`/market/item/${i.id}`);
  const refetch = () => { void items.refetch(); void drafts.refetch(); void buying.refetch(); void selling.refetch(); void favs.refetch(); };
  return (
    <Screen header={<HeaderSub title="Mein Marktplatz" />} onRefresh={refetch} refreshing={false}
      footer={tab === 'items' ? <View style={{ gap: 2 }}><Button label="Artikel verkaufen" onPress={() => router.push('/market/sell')} /><LinkBtn label="Du suchst etwas? Gesuch aufgeben" size={14.5} onPress={() => router.push({ pathname: '/market/sell', params: { kind: 'wanted' } })} /></View> : undefined}>
      <Segmented options={[{ value: 'items' as const, label: 'Inserate' }, { value: 'buying' as const, label: 'Käufe' }, { value: 'selling' as const, label: 'Verkäufe' }, { value: 'favorites' as const, label: 'Gemerkt' }]} value={tab} onChange={setTab} />
      {tab === 'items' && <LinkBtn label="Gewerblich verkaufen? Händlerprofil" icon="doc" size={14} onPress={() => router.push('/market/business')} />}
      {tab === 'selling' && !direct && <LinkBtn label="Verkaufserlöse & Auszahlungskonto" icon="card" size={14} onPress={() => router.push('/market/payouts')} />}
      {tab === 'favorites' && <LinkBtn label="Meine Suchaufträge" icon="bell" size={14} onPress={() => router.push('/market/searches')} />}
      {tab === 'items' && (drafts.data?.length ?? 0) > 0 && <View style={{ gap: 8 }}>
        <T w="bold" size={16} color={C.navy}>Entwürfe ({drafts.data!.length})</T>
        {drafts.data!.map(d => <DraftRow key={d.id} d={d} onDelete={() => removeDraft(d)} />)}
      </View>}
      {tab === 'items' && (!running ? <Loading /> : running.length
        ? <><ItemGrid items={running} onOpen={open} showStatus />{running.some(i => (i.openRequests ?? 0) + (i.openOffers ?? 0) > 0) && <T size={13.5} color={C.orange}>Du hast offene Kaufanfragen oder Preisvorschläge – öffne das Inserat, um zu antworten.</T>}</>
        : drafts.data?.length ? null : items.data!.length ? <Empty icon="tag" title="Gerade nichts online" text="Deine verkauften Artikel stehen unter „Verkäufe“." /> : <Empty icon="tag" title="Noch nichts eingestellt" text="Verkaufe, was du nicht mehr brauchst – Käufer können es sich auf Wunsch von BringMove liefern lassen." />)}
      {tab === 'buying' && (!buying.data ? <Loading /> : buying.data.length ? buying.data.map(p => <PurchaseRow key={p.id} p={p} />)
        : <Empty icon="cart" title="Noch keine Käufe" text="Deine Kaufanfragen erscheinen hier." />)}
      {tab === 'selling' && (!selling.data || !items.data ? <Loading /> : deals.length + sold ? <>
        {pending.map(p => <PurchaseRow key={p.id} p={p} />)}
        {sold > 0 && <T w="bold" size={16} color={C.navy}>{`Verkauft (${sold})`}</T>}
        {done.map(p => <PurchaseRow key={p.id} p={p} />)}{elsewhere.map(i => <SoldRow key={i.id} i={i} />)}</>
        : <Empty icon="euro" title="Noch keine Verkäufe" text="Kaufanfragen und verkaufte Artikel erscheinen hier." />)}
      {tab === 'favorites' && (!favs.data ? <Loading /> : favs.data.length ? <ItemGrid items={favs.data} onOpen={open} />
        : <Empty icon="heart" title="Merkliste ist leer" text="Tippe auf das Herz bei einem Inserat, um es zu merken." />)}
    </Screen>
  );
}

/** Marktplatz vorerst aus: nur „Bald verfügbar“ */
const MinePage = withAccount('Mein Marktplatz', 'Hier stehen deine Inserate, Käufe und gemerkten Artikel.', Mine);
export default function MineGate() { return useMarketLive() ? <MinePage /> : <MarketSoon />; }
