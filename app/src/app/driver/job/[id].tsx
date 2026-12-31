import { DetailRows } from '@/components/RequestDetails';
import { useState } from 'react';
import { ContractNotice } from '@/components/ContractNotice';
import { PayoutBreakdown, ReportButton } from '@/components/Legal';
import { LimitNotice, leftOf } from '@/components/PrivateLimit';
import { ContactCheck } from '@/components/ContactCheck';
import { Linking, Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MODE_LABEL, type Mode } from '@/components/Modes';
import { Button, ChoiceChips, Chip, Field, HeaderSub, Icon, Info, LinkBtn, List, Loading, Row, Screen, Sheet, Soft, T, Card, Photo } from '@/components/ui';
import { C, F, R, live, paint } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { del, post, type CarryTo, type Order } from '@/lib/api';
import { ago, money, PRICE_HINT, carryLong, weightLabel, helpersIncl, sizeName, twoLines } from '@/lib/format';
import { ItemsList } from '@/components/Items';
import { CarryChoice, withAgreed } from '@/components/CarryPledge';
import { CustomerCard } from '@/components/CustomerCard';
import { CannotOffer } from '@/components/MarketState';

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  if (!q.data) return <Screen header={<HeaderSub title="Auftrag" />}><Loading /></Screen>;
  return <JobBody o={q.data} />;
}

function JobBody({ o }: { o: Order }) {
  const id = o.id;
  const { me, showToast } = useSession();
  const { run, busy } = useAction();
  const [price, setPrice] = useState<number | null>(() => { const [lo, hi] = o.priceHint ? [o.priceHint.min, o.priceHint.max] : PRICE_HINT[o.size]; return o.myOffer?.price ?? ((o.fitModes?.[0] ?? 'car') === 'car' ? o.priceHint?.costGuide : null) ?? Math.round(lo + hi) / 2; });
  const wanted = o.carry?.helpers ?? 0;
  const [helpers, setHelpers] = useState<number>(() => o.myOffer?.helpers ?? wanted);
  // Tragen: Pflichtangabe, wenn der Kunde es wünscht; „trage nicht“ und Helfer schließen sich aus
  const [carryTo, setCarryTo] = useState<CarryTo | null>(() => o.myOffer?.carryTo?.key ?? null);
  const pickCarry = (v: CarryTo) => { setCarryTo(v); if (v === 'none') setHelpers(0); };
  const pickHelpers = (n: number) => { setHelpers(n); if (n && carryTo === 'none') setCarryTo(null); };
  const send = (what: { price: number } | { accept: true }, done: { title: string; text: string }) => {
    if (o.carryWanted && !carryTo) return showToast({ title: 'Trägst du?', text: 'Bitte wähle noch aus, ob und wie weit du trägst.' });
    void run(() => post(`/orders/${id}/offer`, { ...what, helpers, ...(mode ? { mode } : {}), ...(o.carryWanted ? { carryTo } : {}) }), done);
  };
  // Transportart: nur wählbar, wenn mehrere deiner Arten passen (Backend prüft, ob sie zum Auftrag passt)
  const fit = o.fitModes ?? [];
  const [mode, setMode] = useState<Mode | undefined>(() => (o.myOffer?.mode && fit.includes(o.myOffer.mode) ? o.myOffer.mode : fit[0]) ?? undefined);
  const [lo, hi] = o.priceHint ? [o.priceHint.min, o.priceHint.max] : PRICE_HINT[o.size];
  // Privat ohne Gewerbe: unverbindlicher Richtwert für die reinen Fahrtkosten (keine Preisvorgabe)
  const guide = mode && mode !== 'car' ? null : o.priceHint?.costGuide ?? null; // nur mit dem Auto
  const mine = o.myOffer, pending = mine?.status === 'pending';
  // Wunschpreis gibt es nur noch bei älteren Anfragen (seit 23.12.2026 nennt immer der Kurier den Preis)
  const wish = o.wishPrice ?? null;
  const [withdraw, setWithdraw] = useState(false);
  const [counter, setCounter] = useState(() => wish == null || (pending && mine?.kind === 'counter'));
  const online = !!me?.driver?.online;
  const taken = o.status !== 'open';
  const limit = me?.driver?.privateLimit ?? null; // privat ohne Gewerbe (components/PrivateLimit.tsx)
  const full = !taken && !pending && !!limit?.reached;
  const blocked = !taken && !pending ? o.fitWhy ?? null : null; // ansehen ja, anbieten nein
  const p = price ?? 0;
  if (o.direct?.waiting && !taken) return <DirectBooking o={o} />;
  return (
    <Screen header={<HeaderSub title="Auftrag" />}
      footer={!taken && online && !blocked && !full ? <>
        {!counter && wish != null ? <>
          <Button label={pending && mine?.kind === 'accept' ? 'Angaben aktualisieren' : `Auftrag annehmen (${money(wish)})`} loading={busy} onPress={() => send({ accept: true }, { title: pending ? 'Angebot aktualisiert' : 'Auftrag angenommen', text: `Zum Wunschpreis von ${money(wish)} · Der Kunde bestätigt die Buchung.` })} />
          <Button label="Gegenangebot senden" kind="outline" onPress={() => setCounter(true)} />
        </> : <>
          <Button label={wish != null ? (pending ? 'Gegenangebot aktualisieren' : 'Gegenangebot senden') : pending ? 'Angebot aktualisieren' : 'Angebot abgeben'} loading={busy} disabled={price == null} onPress={() => send({ price: p }, { title: pending ? 'Angebot aktualisiert' : wish != null ? 'Gegenangebot gesendet' : 'Angebot abgegeben', text: `${money(p)}${helpers ? ` ${helpersIncl(helpers)}` : ''} · Der Kunde wird benachrichtigt.` })} />
          {wish != null && <LinkBtn label={`Wunschpreis annehmen (${money(wish)})`} onPress={() => setCounter(false)} />}
        </>}
        {pending && <LinkBtn label="Angebot zurückziehen" onPress={() => setWithdraw(true)} />}
      </> : undefined}>
      {o.image && <View style={{ marginHorizontal: -20, height: 180, backgroundColor: paint('#F3F4F6') }}><Photo source={{ uri: o.image }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><T w="bold" size={22} color={C.navy} style={{ flex: 1 }}>{o.title}</T><View style={{ backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 }}><T w="bold" color={C.navy}>Größe {sizeName(o.size)}</T></View></View>
      <T color={C.muted}>{o.category} · {ago(o.createdAt)} eingestellt{o.status === 'open' ? ` · ${o.offerCount} Angebot${o.offerCount === 1 ? '' : 'e'}` : ''}</T>
      <List>
        <Row icon="pin" label="Abholung" value={<View style={{ alignItems: 'flex-end', flexShrink: 1 }}><T w="medium">{o.pickup.street ?? o.pickup.district}</T>{!o.pickup.street && <T size={12} color={C.muted}>Adresse nach Bestätigung</T>}</View>} />
        <Row icon="flag" label="Lieferung" value={o.drop.street ? `${o.drop.street}\n${o.drop.district}` : o.drop.district} />
        <Row icon="clock" label="Zeitfenster" value={twoLines(o.window.label)} />
        {o.priceHint?.km != null && <Row icon="truck" label="Strecke" value={`ca. ${String(o.priceHint.km).replace('.', ',')} km (Luftlinie)`} />}
      </List>
      {taken ? <>
        <Info tone="grey">{o.driver === undefined && o.customer ? 'Du hast diesen Auftrag erhalten.' : mine?.status === 'rejected' ? 'Der Kunde hat sich für ein anderes Angebot entschieden.' : 'Dieser Auftrag ist nicht mehr verfügbar.'}</Info>
        {o.customer && me?.company && o.status === 'confirmed' && <>
          <Row icon="user" label="Fährt" value={o.assignedTo?.name ?? 'Du (Firmenkonto)'} />
          <Button label="Kurier zuweisen" kind="outline" onPress={() => router.push('/driver/team')} />
        </>}
        {o.customer && !o.assignedTo && <Button label="Zur Lieferfahrt" onPress={() => router.push('/driver/ride')} />}
      </> : <>
        {!!blocked && <CannotOffer why={blocked} />}
        {full && !blocked && me && <LimitNotice me={me} />}
        {me && !me.employer && !blocked && <ContactCheck me={me} what="Angebote abzugeben" />}
        {pending && <Soft style={{ gap: 6 }}><Chip label="Angebot abgegeben" dot /><T>{mine!.kind === 'accept' ? 'Zum Wunschpreis angenommen: ' : 'Dein Angebot: '}<T w="bold">{money(mine!.price)}</T>{mine!.helpers ? ` ${helpersIncl(mine!.helpers)}` : ''} · {ago(mine!.at)}</T><T size={13} color={C.muted}>Der Kunde vergleicht die Angebote. Du wirst benachrichtigt.</T></Soft>}
        {mine?.status === 'outdated' && <Info icon="alert">{`Der Kunde hat die Anfrage geändert. Dein Angebot über ${money(mine.price)} gilt nicht mehr. Prüfe die neuen Angaben und gib ein neues Angebot ab.`}</Info>}
        {mine && ['rejected', 'expired'].includes(mine.status) && <Info tone="grey">Für diesen Auftrag kannst du kein Angebot mehr abgeben.</Info>}
        {blocked || full ? null : !online ? <><Info>Du bist offline. Geh online, um ein Angebot abzugeben.</Info><Button label="Online gehen" loading={busy} onPress={() => run(() => post('/driver/online', { online: true }), { title: 'Du bist online' })} /></> : <>
          {wish != null && <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={17} color={C.navy}>Wunschpreis des Kunden</T><T w="bold" size={24} color={C.navy}>{money(wish)}</T></View>
            {!counter && <PayoutBreakdown price={wish} />}
          </View>}
          {guide != null && <Info>{`Deine reinen Fahrtkosten für diese Strecke liegen bei etwa ${money(guide)} (${money(o.priceHint?.perKm ?? 0)} je km). Das ist nur ein Richtwert, den Preis legst du selbst fest.`}</Info>}
          {counter && <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={19} color={C.navy}>{wish != null ? 'Dein Gegenangebot' : pending ? 'Angebot ändern' : 'Dein Angebot'}</T>{guide == null && <T size={13} color={C.muted}>Richtwert: {lo}–{hi} €</T>}</View>
          <T size={13} color={C.muted}>Den Preis legst du frei fest, auch per Eingabe.</T>
          <PriceInput value={price} onChange={setPrice} />
          {guide == null && <View style={{ flexDirection: 'row', gap: 8 }}>{[lo, Math.round(lo + hi) / 2, hi].map(v => <Pressable accessibilityRole="button" accessibilityState={{ selected: p === v }} key={v} onPress={() => setPrice(v)} style={{ flex: 1, alignItems: 'center', borderWidth: 1.5, borderColor: p === v ? C.blue : C.field, backgroundColor: p === v ? C.fill : C.card, borderRadius: 13, paddingVertical: 10 }}><T w="semibold" size={14} color={p === v ? '#fff' : C.navy}>{money(v)}</T></Pressable>)}</View>}
          <PayoutBreakdown price={p} />
          {limit && <T size={13} color={C.muted}>{`Privat ohne Gewerbe: noch ${money(leftOf(limit))} in diesem Jahr frei.`}</T>}
          </>}
        </>}
      </>}
      <T w="bold" size={17} color={C.navy}>Zum Gegenstand</T>
      <List>
        {o.value != null && <Row icon="euro" label="Warenwert" value={money(o.value)} />}
        <Row icon="users" label="Tragehilfe" value={withAgreed(carryLong(o.carry), o.carryAgreed)} />
        {o.assembly && <Row icon="grid" label="Montage" value={`${o.assembly.label} (Werkzeug mitbringen)`} />}
        {o.vehicleNeed && <Row icon="truck" label="Fahrzeug (Wunsch)" value={o.vehicleNeed.label} />}
        <DetailRows d={o.details} />
        {o.recipient && <Row icon="user" label="Empfänger" value={o.recipient.name} />}
        {o.express && o.status === 'open' && <Row icon="clock" label="Sofort-Transport" value={o.express.offersOpen ? o.express.offerLabel : 'Angebotszeit vorbei'} />}
        {o.items && <View><Row icon="box" label="Gegenstände" value={`${o.items.pieces} Teile`} />
          <View style={{ paddingHorizontal: 16, paddingBottom: 14, marginTop: -4 }}><ItemsList items={o.items} /></View></View>}
        {!!o.weight && <Row icon="box" label="Gewicht (Einschätzung)" value={weightLabel(o.weight)} />}
        {!!o.dims && <Row icon="expand" label="Maße laut Kunde" value={[o.dims.length, o.dims.width, o.dims.height].map(v => v || '?').join(' × ') + ' cm'} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={o.notes} />}
      </List>
      <AdButton o={o} />
      <CustomerCard orderId={o.id} />
      {!taken && online && !blocked && !full && <>
        {fit.length > 1 && <><T w="bold" size={16} color={C.navy}>Womit lieferst du?</T>
          <ChoiceChips options={fit.map(m => ({ value: m, label: MODE_LABEL[m] }))} value={mode ?? fit[0]} onChange={setMode} /></>}
        {fit.length === 1 && fit[0] !== 'car' && <Info>{`Du lieferst diesen Auftrag ${fit[0] === 'foot' ? 'zu Fuß' : `mit dem ${MODE_LABEL[fit[0]]}`}.`}</Info>}
        {o.carryWanted && <CarryChoice value={carryTo} onChange={pickCarry} />}
        <T w="bold" size={16} color={C.navy}>Helfer, die du mitbringst</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(n => <Pressable key={n} onPress={() => pickHelpers(n)} accessibilityRole="button" accessibilityState={{ selected: helpers === n }} style={{ flex: 1, alignItems: 'center', borderWidth: 1.5, borderColor: helpers === n ? C.blue : C.field, backgroundColor: helpers === n ? C.fill : C.card, borderRadius: 13, paddingVertical: 10 }}><T w="semibold" size={14} color={helpers === n ? '#fff' : C.navy}>{n === 0 ? 'Keine' : `${n} Helfer`}</T></Pressable>)}</View>
        {helpers < wanted && <Info tone="grey" icon="alert">{`Der Kunde wünscht ${wanted} Helfer. Er sieht, dass du weniger mitbringst.`}</Info>}
        <Info>{`Dein Preis gilt für Abholung und Lieferung${helpers ? ` ${helpersIncl(helpers)}` : ''}. Der Kunde sieht deinen Namen, deine Bewertung und ${mode && mode !== 'car' ? 'womit du lieferst' : 'dein Fahrzeug'}.`}</Info>
        <ContractNotice variant="offer" />
      </>}
      <ReportButton orderId={o.id} userId={o.customer?.id} reportOrder />
      <Sheet visible={withdraw} onClose={() => setWithdraw(false)} title="Angebot zurückziehen?" actions={<>
        <Button label="Zurückziehen" kind="danger" loading={busy} onPress={async () => { await run(() => del(`/orders/${id}/offer`), { title: 'Angebot zurückgezogen' }); setWithdraw(false); }} />
        <Button label="Abbrechen" kind="outline" onPress={() => setWithdraw(false)} /></>}>
        <T>Der Kunde sieht dein Angebot dann nicht mehr. Solange der Auftrag offen ist, kannst du ein neues abgeben.</T>
      </Sheet>
    </Screen>
  );
}
const PRICE_MAX = 2000; // wie im Backend (PRICE_INPUT_MAX_EUR)
const priceText = (n: number) => n.toFixed(2).replace('.', ',');
/** Preis direkt eintippen oder in 50-Cent-Schritten ändern; das Backend rechnet in 50-Cent-Schritten, deshalb runden wir sichtbar */
function PriceInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null); // nur, solange das Feld bearbeitet wird
  const type = (s: string) => {
    const clean = s.replace(/[^\d.,]/g, '').slice(0, 7), n = Number(clean.replace(',', '.'));
    setTyped(clean); onChange(clean && Number.isFinite(n) ? Math.min(PRICE_MAX, Math.round(n * 2) / 2) : null);
  };
  const step = (d: number) => { setTyped(null); onChange(Math.min(PRICE_MAX, Math.max(0, (value ?? 0) + d))); };
  const raw = typed == null ? NaN : Number(typed.replace(',', '.'));
  return <View style={{ gap: 6 }}>
    <Card padded style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <Pressable onPress={() => step(-0.5)} style={stepBtn} accessibilityLabel="Weniger" accessibilityRole="button"><T w="bold" size={24} color={C.blue}>−</T></Pressable>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <TextInput value={typed ?? (value == null ? '' : priceText(value))} onChangeText={type} onBlur={() => setTyped(null)} keyboardType="decimal-pad" selectTextOnFocus accessibilityLabel="Dein Preis in Euro" placeholder="0,00" placeholderTextColor={C.muted}
          style={[{ width: 116, height: 50, borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.field, backgroundColor: C.card, textAlign: 'center', fontFamily: F.bold, fontSize: 23, color: C.navy }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <T w="bold" size={22} color={C.navy}>€</T>
      </View>
      <Pressable onPress={() => step(0.5)} style={stepBtn} accessibilityLabel="Mehr" accessibilityRole="button"><Icon name="plus" size={20} color={C.blue} /></Pressable>
    </Card>
    {value != null && Number.isFinite(raw) && Math.abs(raw - value) > 0.001 && <T size={13} color={C.muted}>{raw > PRICE_MAX ? `Höchstens ${money(PRICE_MAX)}.` : `Wir runden auf 50 Cent: ${money(value)}`}</T>}
  </View>;
}
/** Link zur Verkaufsanzeige: Fotos, Maße, Beschreibung selbst ansehen */
export function AdButton({ o }: { o: Order }) {
  if (!o.ad) return null;
  return <Button kind="outline" label={`Anzeige ansehen${o.ad.site ? ` (${o.ad.site})` : ''}`} onPress={() => { void Linking.openURL(o.ad!.url); }} />;
}
/** Direktbuchung über eines deiner Angebote: zum Festpreis bestätigen oder ablehnen */
function DirectBooking({ o }: { o: Order }) {
  const { run, busy } = useAction();
  const [decline, setDecline] = useState(false), [reason, setReason] = useState('');
  return (
    <Screen header={<HeaderSub title="Direktbuchung" />}
      footer={<><Button label={`Zum Festpreis ${money(o.direct!.price)} bestätigen`} loading={busy} disabled={!!o.fitWhy} onPress={async () => { if (await run(() => post(`/orders/${o.id}/direct/accept`), { title: 'Buchung bestätigt', text: 'Der Kunde wird informiert. Die genaue Adresse ist jetzt freigegeben.' })) router.replace('/driver/ride'); }} />
        <LinkBtn label="Kann ich nicht übernehmen" color={C.red} onPress={() => setDecline(true)} /></>}>
      <Soft style={{ gap: 6 }}><Chip label="Direkt bei dir gebucht" tone="blue" dot /><T>Ein Kunde hat dein Angebot <T w="bold">„{o.direct!.listingTitle}“</T> zum Festpreis von <T w="bold">{money(o.direct!.price)}</T> gebucht.</T></Soft>
      {o.image && <View style={{ marginHorizontal: -20, height: 190, backgroundColor: paint('#F3F4F6') }}><Photo source={{ uri: o.image }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>}
      {!!o.fitWhy && <Info icon="alert">{`${o.fitWhy}. Bestätigen kannst du diese Buchung deshalb nicht. Lehne sie ab, dann sehen sie andere Kuriere.`}</Info>}
      <T w="bold" size={22} color={C.navy}>{o.title}</T>
      <T color={C.muted}>{o.category} · Größe {sizeName(o.size)} · {ago(o.createdAt)} gebucht</T>
      <List>
        <Row icon="pin" label="Abholung" value={<View style={{ alignItems: 'flex-end', flexShrink: 1 }}><T w="medium">{o.pickup.district}</T><T size={12} color={C.muted}>Adresse nach Bestätigung</T></View>} />
        <Row icon="flag" label="Lieferung" value={o.drop.district} />
        <Row icon="clock" label="Zeitfenster" value={twoLines(o.window.label)} />
        {o.value != null && <Row icon="euro" label="Warenwert" value={money(o.value)} />}
        <Row icon="users" label="Tragehilfe" value={carryLong(o.carry)} />
        {o.assembly && <Row icon="grid" label="Montage" value={`${o.assembly.label} (Werkzeug mitbringen)`} />}
        {o.vehicleNeed && <Row icon="truck" label="Fahrzeug (Wunsch)" value={o.vehicleNeed.label} />}
        <DetailRows d={o.details} />
        {o.recipient && <Row icon="user" label="Empfänger" value={o.recipient.name} />}
        {o.express && o.status === 'open' && <Row icon="clock" label="Sofort-Transport" value={o.express.offersOpen ? o.express.offerLabel : 'Angebotszeit vorbei'} />}
        {o.items && <View><Row icon="box" label="Gegenstände" value={`${o.items.pieces} Teile`} />
          <View style={{ paddingHorizontal: 16, paddingBottom: 14, marginTop: -4 }}><ItemsList items={o.items} /></View></View>}
        {!!o.weight && <Row icon="box" label="Gewicht (Einschätzung)" value={weightLabel(o.weight)} />}
        {!!o.dims && <Row icon="expand" label="Maße laut Kunde" value={[o.dims.length, o.dims.width, o.dims.height].map(v => v || '?').join(' × ') + ' cm'} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={o.notes} />}
      </List>
      <AdButton o={o} />
      <CustomerCard orderId={o.id} />
      <Info>Lehnst du ab, wird die Anfrage für alle Kuriere in der Nähe sichtbar. Der Kunde wird informiert.</Info>
      <PayoutBreakdown price={o.direct!.price} />
      <ReportButton orderId={o.id} reportOrder />
      <Sheet visible={decline} onClose={() => setDecline(false)} title="Buchung ablehnen?" actions={<><Button label="Ablehnen" kind="danger" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${o.id}/direct/decline`, { reason }), { title: 'Buchung abgelehnt', text: 'Die Anfrage ist jetzt für alle Kuriere sichtbar.' })) { setDecline(false); router.back(); } }} /><Button label="Zurück" kind="outline" onPress={() => setDecline(false)} /></>}>
        <Field icon="doc" label="Grund für den Kunden (optional)" value={reason} onChangeText={setReason} placeholder="z. B. Kein Termin frei" />
      </Sheet>
    </Screen>
  );
}
const stepBtn = live(() => ({ width: 44, height: 44, borderRadius: 13, backgroundColor: C.soft, alignItems: 'center' as const, justifyContent: 'center' as const }));
