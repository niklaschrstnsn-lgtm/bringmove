/* Marktplatz: ein Inserat – Fotos, Preis, Verkäufer, Angebot abgeben oder zum Preis nehmen (private Zahlung), Nachricht, Merken, Melden.
 * Für die Verkäuferin/den Verkäufer: Kaufanfragen und Preisvorschläge, Bearbeiten, Verkauft, Verlängern, Löschen. */
import { OfferPrice, offerProblem, offerText, parseOffer } from '@/components/OfferPrice';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Check, ErrorText, Field, HeaderSub, Info, LinkBtn, List, Loading, Radio, Row, Screen, Sheet, Stars, T, Photo } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { Badge, PURCHASE_LABEL, SIZE_LABEL, STATUS_LABEL, priceLabel } from '@/components/ItemCard';
import { C, R } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { shareLink } from '@/lib/share';
import { useAction } from '@/lib/hooks';
import { del, get, post, put, type MarketItem, type MarketOffer } from '@/lib/api';
import { dmy, marketFee, money, monthYear, rating, weightLabel, listedOn } from '@/lib/format';
import { TrustBadges } from '@/components/Trust';
import { useMarketMeta } from '@/lib/market';
import { Impressum, SellerTypeNote } from '@/components/BusinessInfo';
import { askAccount } from '@/components/NeedAccount';

type SheetKind = 'buy' | 'offer' | 'report' | 'sold' | 'delete' | 'promote' | null;
type PromoKind = 'bump' | 'highlight' | 'top' | 'gallery';

/** Fotos als abgerundete Karte, seitlich wischen; oben links der Zustand des Inserats, unten rechts die Zahl der Fotos */
function Gallery({ images, title, badge }: { images: string[]; title: string; badge?: ReactNode }) {
  const [w, setW] = useState(0), [idx, setIdx] = useState(0);
  if (!images.length) return badge ? <View style={{ flexDirection: 'row' }}>{badge}</View> : null;
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ borderRadius: R.card, overflow: 'hidden', aspectRatio: 4 / 3, backgroundColor: C.soft2 }}>
      {w > 0 && <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={e => setIdx(Math.round(e.nativeEvent.contentOffset.x / w))} scrollEventThrottle={50}>
        {images.map((u, n) => <Photo key={u} source={{ uri: u }} style={{ width: w, height: Math.round(w * 0.75) }} resizeMode="cover" accessibilityLabel={`Foto ${n + 1} von ${images.length}: ${title}`} />)}
      </ScrollView>}
      {badge && <View style={{ position: 'absolute', left: 12, top: 12, backgroundColor: C.float, borderRadius: 8 }}>{badge}</View>}
      {images.length > 1 && <View style={{ position: 'absolute', right: 12, bottom: 12, backgroundColor: 'rgba(11,18,64,0.72)', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4 }}><T w="semibold" size={13} color="#fff">{idx + 1}/{images.length}</T></View>}
    </View>
  );
}

/** Aktion als Kachel: Symbol und ein Wort. `name` = voller Name für Vorlesehilfen */
function Tile({ icon, label, name, red, onPress }: { icon: IconName; label: string; name?: string; red?: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={name ?? label}
    style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 76, paddingHorizontal: 6, borderRadius: R.card, borderWidth: 1, borderColor: C.line, backgroundColor: pressed ? C.soft : C.card })}>
    <Icon name={icon} size={24} color={red ? C.red : C.blue} /><T w="semibold" size={14.5} color={red ? C.red : C.blue} center>{label}</T>
  </Pressable>;
}

function SellerCard({ i }: { i: MarketItem }) {
  const s = i.seller; if (!s) return null;
  return (
    <Card onPress={() => router.push(`/market/seller/${s.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <Avatar initials={s.initials} size={50} uri={s.avatarUrl} />
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={16} color={C.navy}>{s.business ?? s.name}</T><T size={13} color={C.muted}>{i.business ? 'Händler' : 'Privat'}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{s.rating != null ? <><Stars value={s.rating} size={14} /><T size={13} color={C.muted}>{rating(s.rating)} ({s.ratingCount})</T></> : <T size={13} color={C.muted}>Noch keine Bewertungen</T>}</View>
        <View style={{ marginTop: 2 }}><TrustBadges s={s} /></View>
        <T size={13} color={C.muted}>Aktiv seit {monthYear(s.memberSince)}{s.replyLabel ? ` · ${s.replyLabel}` : ''}</T>
      </View>
      <Icon name="right" size={20} />
    </Card>
  );
}

function OfferRow({ f, onDecide, busy }: { f: MarketOffer; onDecide: (f: MarketOffer, a: 'accept' | 'decline') => void; busy: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}><T w="semibold">{f.buyer} bietet {money(f.amount)}</T><T size={13} color={C.muted}>{f.status === 'accepted' ? 'Angenommen – wartet auf Kaufanfrage' : `gültig bis ${dmy(f.expiresAt)}`}</T></View>
      {f.status === 'pending' && <><Button small kind="outline" label="Ablehnen" disabled={busy} onPress={() => onDecide(f, 'decline')} /><Button small label="Annehmen" disabled={busy} onPress={() => onDecide(f, 'accept')} /></>}
    </View>
  );
}

export default function ItemScreen() {
  const { id, boost: boostParam } = useLocalSearchParams<{ id: string; boost?: string }>();
  const { token, showToast } = useSession();
  const meta = useMarketMeta();
  const { run, busy, error, setError } = useAction();
  const q = useQuery({ queryKey: ['market-item', id], queryFn: () => get<MarketItem>(`/market/items/${id}`) });
  // Wie viele Kuriere in der Gegend des Verkäufers hätten ein passendes Fahrzeug? (nur die Zahl, cargo.ts)
  const it = q.data, a = it?.attrs ?? {}, cm = (k: string) => Number(a[k]) || 0;
  const fitBody = it ? { pickupZip: it.zip, size: it.size, weight: it.weight ?? 'unknown', ...(cm('width') || cm('depth') || cm('height') ? { dims: { length: cm('width'), width: cm('depth'), height: cm('height') } } : {}) } : null;
  const fit = useQuery({ queryKey: ['fit', JSON.stringify(fitBody)], queryFn: () => post<{ couriers: number | null }>('/orders/fit', fitBody), enabled: !!it?.bringmove && !it.mine && it.kind !== 'wanted', staleTime: 60_000 });
  const [sheet, setSheet] = useState<SheetKind>(null), [imprint, setImprint] = useState(false);
  const [handover, setHandover] = useState<'pickup' | 'bringmove'>('pickup');
  const [privateOk, setPrivateOk] = useState(false);
  const [payPick, setPayMode] = useState<'platform' | 'private'>('platform');
  const [amount, setAmount] = useState('');
  const sending = useRef(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [promo, setPromo] = useState<PromoKind>('top');
  // Direkt nach dem Veröffentlichen: einmal Werbung anbieten
  const [boost, setBoost] = useState(boostParam === '1');
  if (q.isError) return <Screen header={<HeaderSub title="Inserat" />}><Info tone="grey">{q.error instanceof Error ? q.error.message : 'Dieses Inserat ist nicht mehr verfügbar.'}</Info></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Inserat" />}><Loading /></Screen>;
  const i = q.data;
  const open = (k: SheetKind) => { setError(null); if (k === 'offer') setAmount(offerText(i.myOffer?.status === 'pending' ? i.myOffer.amount : i.price)); if (k === 'buy') { setHandover(i.pickup ? 'pickup' : 'bringmove'); setPrivateOk(false); } setSheet(k); };
  /** Gäste sehen alles, handeln aber erst mit Konto; danach geht es bei diesem Inserat weiter. Melden bleibt ohne Konto möglich */
  const needLogin = (text: string) => { if (token) return false; askAccount({ text, weiter: `/market/item/${i.id}` }); return true; };
  const contact = async () => { if (needLogin('Zum Schreiben brauchst du ein Konto, damit dir geantwortet werden kann.')) return; const r = await run(() => post<{ thread: string }>(`/market/items/${i.id}/contact`)); if (r) router.push(`/chat/${encodeURIComponent(r.thread)}`); };
  const toggleFav = () => { if (needLogin('Mit einem Konto merken wir uns dieses Inserat für dich.')) return; void run(() => i.favorite ? del(`/market/favorites/${i.id}`) : put(`/market/favorites/${i.id}`), { title: i.favorite ? 'Von der Merkliste entfernt' : 'Gemerkt' }).then(() => q.refetch()); };
  const share = async () => { const r = await shareLink(`${i.title}, ${priceLabel(i)}`, i.share!); if (r === 'copied') showToast({ title: 'Link kopiert' }); else if (r === 'failed') showToast({ title: 'Teilen nicht möglich', text: i.share! }); };
  const buyPrice = i.myOffer?.status === 'accepted' ? i.myOffer.amount : i.price;
  const canPlatform = meta.data?.payModes ? meta.data.payModes.includes('platform') : true, payMode = canPlatform ? payPick : 'private'; // zurzeit nur direkt beim Verkäufer (backend/src/directpay.ts)
  const platform = i.priceType !== 'free' && payMode === 'platform';
  const buyTotal = platform ? Math.round((buyPrice + marketFee(buyPrice)) * 100) / 100 : buyPrice;
  const buy = async () => { const p = await run(() => post<{ id: string }>(`/market/items/${i.id}/buy`, { handover, paymentMode: i.priceType === 'free' ? 'private' : payMode, acceptPrivate: privateOk }), { title: 'Kaufanfrage gesendet', text: 'Der Verkäufer wird benachrichtigt.' }); if (p) { setSheet(null); router.push(`/market/purchase/${p.id}`); } };
  /** Genau der Preis: gleich zur Kaufanfrage. Darunter: Preisvorschlag wie bisher. `sending` fängt den Doppeltipp ab */
  const sent = i.myOffer?.status === 'pending' && parseOffer(amount) === i.myOffer.amount;
  const offerWhy = offerProblem(amount, i.price) ?? (sent ? 'Dieses Angebot hast du schon gesendet.' : null);
  const offer = async () => {
    if (offerWhy || sending.current) return;
    if (parseOffer(amount)! >= i.price) { open('buy'); return; }
    sending.current = true;
    try { if (await run(() => post(`/market/items/${i.id}/offers`, { amount }), { title: 'Angebot gesendet', text: 'Du bekommst Bescheid, sobald der Verkäufer antwortet.' })) { setSheet(null); void q.refetch(); } }
    finally { sending.current = false; }
  };
  const report = async () => { if (await run(() => post('/market/reports', { targetType: 'item', targetId: i.id, reason, details }), { title: 'Danke für deine Meldung', text: 'Unser Team prüft das Inserat.' })) { setSheet(null); setReason(''); setDetails(''); } };
  const decide = (f: MarketOffer, a: 'accept' | 'decline') => { void run(() => post(`/market/offers/${f.id}/${a}`), { title: a === 'accept' ? 'Preisvorschlag angenommen' : 'Preisvorschlag abgelehnt' }).then(() => q.refetch()); };
  const markSold = async () => { if (await run(() => post(`/market/items/${i.id}/sold`), { title: 'Als verkauft markiert', text: 'Du findest den Artikel unter „Verkäufe“.' })) { setSheet(null); void q.refetch(); } };
  const remove = async () => { if (await run(() => del(`/market/items/${i.id}`), { title: 'Inserat gelöscht' })) { setSheet(null); router.back(); } };
  const promote = async () => { const r = await run(() => post<{ until: number | null }>(`/market/items/${i.id}/promote`, { kind: promo, confirm: true }), { title: promo === 'bump' ? 'Anzeige hochgeschoben' : promo === 'top' ? 'Top-Anzeige gebucht' : promo === 'gallery' ? 'Galerie gebucht' : 'Anzeige hervorgehoben', text: 'Testzahlung – es wurde kein echtes Geld abgebucht.' }); if (r) { setSheet(null); closeBoost(); void q.refetch(); } };
  const closeBoost = () => { setBoost(false); router.setParams({ boost: undefined }); };
  const pkg = meta.data?.promotions.find(p => p.id === promo);
  const wanted = i.kind === 'wanted';
  const renew = () => { void run(() => post(`/market/items/${i.id}/renew`), { title: 'Inserat verlängert' }).then(() => q.refetch()); };
  const statusInfo = i.mine && i.status !== 'active' ? (i.status === 'review' ? `In Prüfung: ${i.reviewReason ?? 'Unser Team sieht sich das Inserat an.'} Bis dahin ist es für andere nicht sichtbar.` : i.status === 'removed' ? `Vom Team entfernt: ${i.removedReason ?? ''}. Wenn du nicht einverstanden bist, schreib uns im Support-Chat.` : i.status === 'expired' ? 'Abgelaufen – verlängere das Inserat, damit es wieder gefunden wird.' : null) : null;

  const agreed = i.myOffer?.status === 'accepted', bought = !!i.myPurchase && ['requested', 'accepted', 'paid', 'disputed', 'completed'].includes(i.myPurchase.status);
  const footer = i.mine ? (i.status === 'expired' ? <Button label={`Um ${meta.data?.itemDays ?? 60} Tage verlängern`} onPress={renew} loading={busy} /> : undefined)
    : wanted ? <Button label="Ich habe das – Nachricht schreiben" onPress={contact} loading={busy} disabled={i.status !== 'active'} />
    : bought ? <Button label={`Deine Kaufanfrage: ${PURCHASE_LABEL[i.myPurchase!.status]}`} onPress={() => router.push(`/market/purchase/${i.myPurchase!.id}`)} />
    : !i.canBuy ? <View style={{ gap: 8 }}><Button label={i.status === 'reserved' ? 'Reserviert' : i.status === 'sold' ? 'Verkauft' : 'Nicht verfügbar'} disabled /></View>
    : <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label={i.priceType === 'free' ? 'Haben wollen' : agreed ? `Für ${money(buyPrice)} nehmen` : 'Angebot abgeben'} style={{ flex: 1.35 }} onPress={() => { if (!needLogin('Für ein Angebot brauchst du ein Konto. So wissen beide Seiten, mit wem sie es zu tun haben.')) open(i.priceType === 'free' || agreed ? 'buy' : 'offer'); }} />
      <Button label="Nachricht" kind="outline" style={{ flex: 1 }} onPress={contact} />
    </View>;
  const canSold = ['active', 'reserved'].includes(i.status) && !i.requests?.some(r => r.status === 'accepted');
  const badge = i.status !== 'active' ? <Badge label={STATUS_LABEL[i.status]} tone={i.status === 'sold' || i.status === 'removed' ? 'grey' : 'orange'} /> : i.mine ? <Badge label="Online" tone="green" /> : null;
  const facts = [wanted ? 'Gesuch' : i.conditionLabel, `Größe ${SIZE_LABEL[i.size]?.toLowerCase() ?? i.size}`, i.district].filter(Boolean).join(' · ');

  return (
    <Screen header={<HeaderSub title="Inserat" right={<View style={{ flexDirection: 'row' }}>{!!i.share && <Pressable onPress={() => void share()} accessibilityRole="button" accessibilityLabel="Inserat teilen" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={22} /></Pressable>}{!i.mine && <Pressable onPress={toggleFav} accessibilityRole="button" accessibilityLabel={i.favorite ? 'Von der Merkliste entfernen' : 'Merken'} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" size={24} color={i.favorite ? C.red : C.navy} /></Pressable>}</View>} />}
      footer={footer} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Gallery images={i.images} title={i.title} badge={badge} />
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 14, rowGap: 2 }}>
          <T w="bold" size={22} color={C.navy} style={{ flexShrink: 1 }}>{i.title}</T>
          <T w="extrabold" size={22} color={i.priceType === 'free' ? C.green : C.navy}>{priceLabel(i)}</T>
        </View>
        <T size={15} color={C.muted}>{facts}</T>
        {!!i.publishedAt && <T size={14} color={C.muted}>Eingestellt: {listedOn(i.publishedAt)}</T>}
        {i.quantity > 1 && <T size={14} color={C.muted}>{i.quantity} Stück{wanted ? ' gesucht' : i.priceType === 'free' ? '' : ' · Preis für alle zusammen, wenn nicht anders beschrieben'}</T>}
        {i.myOffer && <T size={14} color={i.myOffer.status === 'accepted' ? C.green : C.muted}>Dein Angebot: {money(i.myOffer.amount)} – {({ pending: 'wartet auf Antwort', accepted: 'angenommen! Wähle jetzt Abholung oder Lieferung.', declined: 'abgelehnt', withdrawn: 'zurückgezogen', expired: 'abgelaufen' })[i.myOffer.status]}</T>}
        {i.mine && (i.top || i.highlighted) && <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>{i.top && <Badge label="Top-Anzeige" />}{i.highlighted && <Badge label="Hervorgehoben" />}</View>}
      </View>
      {statusInfo && <Info icon="alert">{statusInfo}</Info>}
      {i.mine && <View style={{ flexDirection: 'row', borderRadius: R.card, backgroundColor: C.soft, paddingVertical: 12 }}>
        {[[String(i.views ?? 0), 'Aufrufe'], [String((i.requests?.length ?? 0) + (i.offers?.length ?? 0)), 'Anfragen'], [dmy(i.expiresAt).slice(0, 6), 'läuft bis']].map(([v, l]) => <View key={l} style={{ flex: 1, alignItems: 'center' }}><T w="bold" size={19} color={C.navy}>{v}</T><T size={13} color={C.muted}>{l}</T></View>)}
      </View>}
      {i.mine && i.status === 'reserved' && <T size={13.5} color={C.muted}>Reserviert: Während eines laufenden Kaufs kannst du das Inserat nicht ändern.</T>}
      {i.mine && i.status !== 'removed' && <View style={{ flexDirection: 'row', gap: 10 }}>
        {['active', 'review'].includes(i.status) && <Tile icon="pencil" label="Bearbeiten" onPress={() => router.push({ pathname: '/market/sell', params: { id: i.id } })} />}
        {canSold && <Tile icon="check" label="Verkauft" name="Anderweitig verkauft" onPress={() => open('sold')} />}
        <Tile icon="trash" label="Löschen" name="Inserat löschen" red onPress={() => open('delete')} />
      </View>}
      {!i.mine && !wanted && (bought || !i.canBuy) && <View style={{ flexDirection: 'row' }}><Tile icon="chat" label="Nachricht" onPress={contact} /></View>}
      {i.mine && !i.description && ['active', 'review'].includes(i.status) && <List><Row icon="pencil" label="Beschreibung ergänzen" value="fehlt noch" onPress={() => router.push({ pathname: '/market/sell', params: { id: i.id } })} /></List>}
      {!!i.description && <View style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>Beschreibung</T><T raw size={16}>{i.description}</T></View>}
      <List>
        <Row icon="truck" label="Übergabe" value={[i.pickup && 'Abholung', i.bringmove && 'Lieferung'].filter(Boolean).join(', ')} />
        {i.trade && <Row icon="refresh" label="Tausch" value="möglich" />}
        <Row icon="tag" label="Kategorie" value={i.categoryName} />
        {i.attributes.map(a => <Row key={a.label} icon={a.label === 'Maße' ? 'expand' : 'task'} label={a.label} value={a.value} />)}
        {!!weightLabel(i.weight) && <Row icon="users" label="Gewicht" value={weightLabel(i.weight)} />}
      </List>
      {i.bringmove && !i.mine && !wanted && <Info>Lieferung mit BringMove: Ein Kurier aus deiner Region holt den Artikel ab und bringt ihn zu dir – ca. {money(i.transport.from)}–{money(i.transport.to)} je nach Kurier. Den Transport buchst du, sobald der Verkäufer zugesagt hat.{fitText(fit.data?.couriers)}</Info>}
      {!i.mine && <SellerCard i={i} />}
      {!i.mine && !wanted && <SellerTypeNote business={i.business} />}
      {i.businessInfo && <><List><Row icon="doc" label={i.mine ? 'Dein Impressum' : 'Impressum & Widerruf'} value={imprint ? 'schließen' : 'ansehen'} onPress={() => setImprint(!imprint)} /></List>{imprint && <Impressum b={i.businessInfo} />}</>}

      {i.mine && !!i.requests?.length && <Card padded style={{ gap: 6 }}><T w="bold" size={17} color={C.navy}>Kaufanfragen</T>
        {i.requests.map(r => <Pressable key={r.id} onPress={() => router.push(`/market/purchase/${r.id}`)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <View style={{ flex: 1 }}><T w="semibold">{r.buyer} · {money(r.price)}</T><T size={13} color={C.muted}>{r.handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung'} · {PURCHASE_LABEL[r.status]}</T></View><Icon name="right" size={18} /></Pressable>)}
      </Card>}
      {i.mine && !!i.offers?.length && <Card padded style={{ gap: 2 }}><T w="bold" size={17} color={C.navy}>Preisvorschläge</T>{i.offers.map(f => <OfferRow key={f.id} f={f} onDecide={decide} busy={busy} />)}</Card>}
      {i.mine && i.promotion && i.status === 'active' && (!!meta.data?.promotions.length || !!i.promotion.history.length) && <Card padded style={{ gap: 6 }}>
        <T w="bold" size={17} color={C.navy}>Mehr Leute erreichen</T>
        <T size={13} color={C.muted}>Testmodus: Es wird kein echtes Geld abgebucht.</T>
        {i.promotion.galleryUntil && <T size={13.5} color={C.green}>In der Galerie bis {dmy(i.promotion.galleryUntil)}</T>}
        {i.promotion.topUntil && <T size={13.5} color={C.green}>Top-Anzeige bis {dmy(i.promotion.topUntil)}</T>}
        {i.promotion.highlightUntil && <T size={13.5} color={C.green}>Hervorgehoben bis {dmy(i.promotion.highlightUntil)}</T>}
        {(meta.data?.promotions ?? []).map(p => {
          const blocked = p.id === 'bump' && !!i.promotion?.nextBumpAt;
          return <Pressable key={p.id} onPress={() => { setPromo(p.id); open('promote'); }} disabled={blocked} accessibilityRole="button" accessibilityLabel={`${p.label} für ${money(p.price)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, opacity: blocked ? 0.5 : 1 }}>
            <Icon name={p.id === 'bump' ? 'up' : p.id === 'top' ? 'star' : p.id === 'gallery' ? 'image' : 'eye'} size={20} color={C.blue} />
            <View style={{ flex: 1 }}><T w="semibold">{p.label} · {money(p.price)}</T><T size={13} color={C.muted}>{blocked ? 'Wieder möglich ab morgen.' : p.text}</T></View>
            <Icon name="right" size={18} />
          </Pressable>;
        })}
        {i.promotion.history.length > 0 && <>
          <T w="bold" size={15} color={C.navy} style={{ marginTop: 6 }}>Deine Käufe</T>
          {i.promotion.history.map(h => <Pressable key={h.id} onPress={() => router.push(`/market/receipt/${h.id}`)} accessibilityRole="button" accessibilityLabel={`Beleg ${h.label} vom ${dmy(h.at)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <View style={{ flex: 1 }}><T size={14}>{h.label} · {money(h.amount)}{h.test ? ' (Test)' : ''}</T><T size={12.5} color={C.muted}>{dmy(h.at)}{h.refunded ? ` · ${money(h.refunded)} erstattet` : ''}</T></View>
            <T w="semibold" size={13.5} color={C.blue}>Beleg</T>
          </Pressable>)}
        </>}
      </Card>}
      {!i.mine && <LinkBtn label="Inserat melden" icon="flag" color={C.muted} size={14} onPress={() => open('report')} />}

      <Sheet visible={sheet === 'buy'} onClose={() => setSheet(null)} title={i.priceType === 'free' ? 'Artikel anfragen' : 'Kaufanfrage senden'}
        actions={<><Button label={`Kaufanfrage senden · ${money(buyTotal)}`} why="Bestätige zuerst den Hinweis zur Zahlung." disabled={!platform && !privateOk} loading={busy} onPress={buy} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T w="bold" color={C.navy}>Übergabe</T>
        {i.pickup && <Radio label={`Ich hole ab (${i.district})`} on={handover === 'pickup'} onPress={() => setHandover('pickup')} />}
        {i.bringmove && <Radio label={`Lieferung mit BringMove (ca. ${money(i.transport.from)}–${money(i.transport.to)})`} on={handover === 'bringmove'} onPress={() => setHandover('bringmove')} />}
        {i.priceType !== 'free' && canPlatform && <>
          <T w="bold" color={C.navy}>Bezahlung</T>
          <Radio label={`Über BringMove bezahlen (+ ${money(marketFee(buyPrice))} Servicegebühr)`} on={payMode === 'platform'} onPress={() => setPayMode('platform')} />
          <Radio label="Privat beim Verkäufer bezahlen (ohne Gebühr)" on={payMode === 'private'} onPress={() => setPayMode('private')} />
        </>}
        {platform
          ? <Info>Du bezahlst nach der Zusage des Verkäufers über BringMove. Wir halten das Geld zurück, bis du den Erhalt bestätigst – geht etwas schief, bekommst du es zurück. <T w="semibold">Testmodus: Es fließt noch kein echtes Geld.</T></Info>
          : <><Info icon="alert">Zahlung privat: Du bezahlst den Artikel direkt beim Verkäufer, z. B. bar bei der Übergabe. Die Zahlung läuft nicht über BringMove – es gibt keinen Käuferschutz von BringMove. Zahle nie im Voraus an Unbekannte.</Info>
            <Check label="Verstanden: Ich zahle privat, ohne Käuferschutz von BringMove." on={privateOk} onPress={() => setPrivateOk(!privateOk)} /></>}
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'offer'} onClose={() => setSheet(null)} title="Angebot abgeben"
        actions={<><Button label={offerWhy ? 'Angebot senden' : parseOffer(amount)! >= i.price ? `Für ${money(i.price)} nehmen` : `${money(parseOffer(amount)!)} anbieten`} why={!amount.trim() || sent ? offerWhy : undefined} disabled={!!offerWhy} loading={busy} onPress={offer} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <OfferPrice price={i.price} value={amount} onChange={v => { setError(null); setAmount(v); }} />
        <T size={13.5} color={C.muted}>Der Verkäufer hat {meta.data?.offerHours ?? 48} Stunden Zeit zu antworten.{i.myOffer?.status === 'pending' && !sent ? ' Dein neues Angebot ersetzt das bisherige.' : ''}</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'report'} onClose={() => setSheet(null)} title="Inserat melden"
        actions={<><Button label="Meldung senden" why="Wähle zuerst einen Grund." disabled={!reason} loading={busy} onPress={report} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        {Object.entries(meta.data?.reportReasons ?? {}).map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}
        <Field label="Was ist los? (optional)" value={details} onChangeText={setDetails} multiline />
        <T size={13} color={C.muted}>Wir prüfen jede Meldung. Entscheidungen trifft immer ein Mensch.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'sold'} onClose={() => setSheet(null)} title="Anderweitig verkauft?"
        actions={<><Button label="Als verkauft markieren" loading={busy} onPress={markSold} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Das Inserat wird als verkauft angezeigt. Offene Kaufanfragen und Preisvorschläge werden beendet.</T>
      </Sheet>
      <Sheet visible={sheet === 'promote'} onClose={() => setSheet(null)} title={pkg ? `${pkg.label} buchen` : 'Werbung buchen'}
        actions={<><Button label={`Jetzt bezahlen · ${money(pkg?.price ?? 0)}`} loading={busy} onPress={promote} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>{pkg?.text}</T>
        {promo !== 'bump' && <T size={14} color={C.muted}>Hast du das Paket schon, verlängert es sich um weitere {pkg?.days} Tage.</T>}
        <T size={13.5} color={C.muted}>Verkaufst oder löschst du das Inserat vorher, verfällt die restliche Zeit. Entfernt unser Team das Inserat, erstatten wir die nicht genutzten Tage. Einen Tag vor Ablauf erinnern wir dich.</T>
        <Info><T size={15}><T w="semibold" size={15}>Testzahlung:</T> Die Bezahlung ist noch im Testmodus – es wird kein echtes Geld abgebucht.</T></Info>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={boost && sheet === null && i.mine && i.status === 'active' && !!i.promotion && !!meta.data?.promotions.length} onClose={closeBoost} title="Dein Inserat ist online"
        actions={<><Button label={`${pkg?.label ?? 'Werbung'} buchen · ${money(pkg?.price ?? 0)}`} loading={busy} onPress={promote} /><Button label="Nein danke" kind="link" onPress={closeBoost} /></>}>
        <T>Mit Werbung sehen mehr Leute in deiner Nähe {wanted ? 'dein Gesuch' : 'deinen Artikel'} – du kannst sie auch später noch im Inserat buchen.</T>
        {(meta.data?.promotions ?? []).map(p => { const on = promo === p.id;
          return <Pressable key={p.id} onPress={() => setPromo(p.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${p.label} für ${money(p.price)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.soft : C.card }}>
            <Icon name={p.id === 'bump' ? 'up' : p.id === 'top' ? 'star' : p.id === 'gallery' ? 'image' : 'eye'} size={22} color={C.blue} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T w="bold" color={C.navy} style={{ flex: 1 }}>{p.label}</T><T w="bold" color={C.navy}>{money(p.price)}</T></View>
              <T size={13} color={C.muted}>{p.text}</T>
            </View>
          </Pressable>; })}
        <Info><T size={15}><T w="semibold" size={15}>Testzahlung:</T> Die Bezahlung ist noch im Testmodus – es wird kein echtes Geld abgebucht.</T></Info>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'delete'} onClose={() => setSheet(null)} title="Inserat löschen?"
        actions={<><Button label="Löschen" kind="danger" loading={busy} onPress={remove} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Das Inserat verschwindet sofort. Offene Anfragen werden beendet.</T>
      </Sheet>
    </Screen>
  );
}
/** Zusatz zur Lieferung: echte Zahl passender Kuriere, ohne Zusage */
const fitText = (n: number | null | undefined) => n ? ` In der Gegend des Verkäufers fahren gerade ${n} ${n === 1 ? 'Kurier' : 'Kuriere'} mit passendem Fahrzeug.` : '';
