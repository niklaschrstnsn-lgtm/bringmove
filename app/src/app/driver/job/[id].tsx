import { useState } from 'react';
import { ContractNotice } from '@/components/ContractNotice';
import { PayoutBreakdown } from '@/components/Legal';
import { PriceAmpel } from '@/components/PriceAmpel';
import { Image, Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MODE_LABEL, type Mode } from '@/components/Modes';
import { Button, ChoiceChips, Chip, Field, HeaderSub, Icon, Info, LinkBtn, List, Loading, Row, Screen, Sheet, Soft, T, Card } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { del, post, type Order } from '@/lib/api';
import { ago, money, PRICE_HINT, carryLong, weightLabel, helpersIncl, sizeName } from '@/lib/format';

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  if (!q.data) return <Screen header={<HeaderSub title="Auftrag" />}><Loading /></Screen>;
  return <JobBody o={q.data} />;
}

function JobBody({ o }: { o: Order }) {
  const id = o.id;
  const { me } = useSession();
  const { run, busy } = useAction();
  const [price, setPrice] = useState<number>(() => { const [lo, hi] = o.priceHint ? [o.priceHint.min, o.priceHint.max] : PRICE_HINT[o.size]; return o.myOffer?.price ?? Math.round(lo + hi) / 2; });
  const wanted = o.carry?.helpers ?? 0;
  const [helpers, setHelpers] = useState<number>(() => o.myOffer?.helpers ?? wanted);
  // Transportart: nur wählbar, wenn mehrere deiner Arten passen (Backend prüft, ob sie zum Auftrag passt)
  const fit = o.fitModes ?? [];
  const [mode, setMode] = useState<Mode | undefined>(() => (o.myOffer?.mode && fit.includes(o.myOffer.mode) ? o.myOffer.mode : fit[0]) ?? undefined);
  const [lo, hi] = o.priceHint ? [o.priceHint.min, o.priceHint.max] : PRICE_HINT[o.size];
  // Mindestpreis gegen Dumping (Backend: minPriceFor) – steigt je mitgebrachtem Helfer
  const floor = (o.priceHint?.floor ?? 5) + helpers * (o.priceHint?.floorPerHelper ?? 0);
  // Kuriere ohne Gewerbe: Höchstpreis (Backend privateCapCents), sonst keine Obergrenze
  const cap = o.priceHint?.cap ?? null;
  const mine = o.myOffer, pending = mine?.status === 'pending';
  // Wunschpreis des Kunden: „Auftrag annehmen“ oder „Gegenangebot senden“; Nachbarschaftshilfe bietet immer 0 €
  const neighbor = me?.driver?.trade?.status === 'neighbor';
  const wish = o.wishPrice ?? null;
  const [counter, setCounter] = useState(() => wish == null || (pending && mine?.kind === 'counter'));
  const wishTooHigh = wish != null && cap != null && wish > cap;
  const online = !!me?.driver?.online;
  const taken = o.status !== 'open';
  const p = price;
  if (o.direct?.waiting && !taken) return <DirectBooking o={o} />;
  return (
    <Screen header={<HeaderSub title="Auftrag" />}
      footer={!taken && online ? <>
        <ContractNotice variant="offer" />
        {neighbor ? <Button label={pending ? 'Angebot aktualisieren' : 'Kostenlos helfen (nur Trinkgeld)'} loading={busy} onPress={() => run(() => post(`/orders/${id}/offer`, { helpers, ...(mode ? { mode } : {}) }), { title: 'Hilfe angeboten', text: 'Nachbarschaftshilfe · Der Kunde wird benachrichtigt.' })} />
          : !counter && wish != null ? <>
            <Button label={`Auftrag annehmen (${money(wish)})`} loading={busy} disabled={wishTooHigh} onPress={() => run(() => post(`/orders/${id}/offer`, { accept: true, helpers, ...(mode ? { mode } : {}) }), { title: 'Auftrag angenommen', text: `Zum Wunschpreis von ${money(wish)} · Der Kunde bestätigt die Buchung.` })} />
            <Button label="Gegenangebot senden" kind="outline" onPress={() => { setCounter(true); if (cap != null && price > cap) setPrice(cap); }} />
          </> : <>
            <Button label={wish != null ? (pending ? 'Gegenangebot aktualisieren' : 'Gegenangebot senden') : pending ? 'Angebot aktualisieren' : 'Angebot abgeben'} loading={busy} disabled={p < floor || (cap != null && p > cap)} onPress={() => run(() => post(`/orders/${id}/offer`, { price: p, helpers, ...(mode ? { mode } : {}) }), { title: pending ? 'Angebot aktualisiert' : wish != null ? 'Gegenangebot gesendet' : 'Angebot abgegeben', text: `${money(p)}${helpers ? ` ${helpersIncl(helpers)}` : ''} · Der Kunde wird benachrichtigt.` })} />
            {wish != null && <LinkBtn label={`Doch zum Wunschpreis annehmen (${money(wish)})`} onPress={() => setCounter(false)} />}
          </>}
        {pending && <LinkBtn label="Angebot zurückziehen" onPress={() => run(() => del(`/orders/${id}/offer`), { title: 'Angebot zurückgezogen' })} />}
      </> : undefined}>
      {o.image && <View style={{ marginHorizontal: -20, height: 210, backgroundColor: '#F3F4F6' }}><Image source={{ uri: o.image }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><T w="extrabold" size={26} color={C.navy} style={{ flex: 1 }}>{o.title}</T><View style={{ backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}><T w="bold" color={C.navy}>Größe {sizeName(o.size)}</T></View></View>
      <T color={C.muted}>{o.category} · {ago(o.createdAt)} eingestellt · {o.offerCount} Angebot{o.offerCount === 1 ? '' : 'e'}</T>
      <List>
        <Row icon="pin" label="Abholung" value={<View style={{ alignItems: 'flex-end' }}><T w="medium">{o.pickup.street ?? o.pickup.district}</T>{!o.pickup.street && <T size={12} color={C.muted}>Genaue Adresse nach Bestätigung</T>}</View>} />
        <Row icon="flag" label="Lieferung" value={o.drop.street ? `${o.drop.street}\n${o.drop.district}` : o.drop.district} />
        <Row icon="clock" label="Zeitfenster" value={o.window.label.replace(', ', '\n')} />
        {o.value != null && <Row icon="euro" label="Warenwert" value={money(o.value)} />}
        <Row icon="users" label="Tragehilfe" value={carryLong(o.carry)} />
        {o.assembly && <Row icon="grid" label="Montage" value={`${o.assembly.label} (Werkzeug mitbringen)`} />}
        {!!o.weight && <Row icon="box" label="Gewicht (Einschätzung)" value={weightLabel(o.weight)} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={o.notes} />}
      </List>
      <AdButton o={o} />
      {taken ? <>
        <Info tone="grey">{o.driver === undefined && o.customer ? 'Du hast diesen Auftrag erhalten.' : mine?.status === 'rejected' ? 'Der Kunde hat sich für ein anderes Angebot entschieden.' : 'Dieser Auftrag ist nicht mehr verfügbar.'}</Info>
        {o.customer && me?.company && o.status === 'confirmed' && <>
          <Row icon="user" label="Fährt" value={o.assignedTo?.name ?? 'Du (Firmenkonto)'} />
          <Button label="Kurier zuweisen" kind="outline" onPress={() => router.push('/driver/team')} />
        </>}
        {o.customer && !o.assignedTo && <Button label="Zur Fahrt" onPress={() => router.push('/driver/ride')} />}
      </> : <>
        {pending && <Soft style={{ gap: 6 }}><Chip label="Angebot abgegeben" dot /><T>{mine!.kind === 'accept' ? 'Zum Wunschpreis angenommen: ' : mine!.kind === 'neighbor' ? 'Nachbarschaftshilfe: ' : 'Dein Angebot: '}<T w="bold">{money(mine!.price)}</T>{mine!.helpers ? ` ${helpersIncl(mine!.helpers)}` : ''} · {ago(mine!.at)}</T><T size={13} color={C.muted}>Der Kunde vergleicht die Angebote. Du wirst benachrichtigt.</T></Soft>}
        {mine && ['rejected', 'expired'].includes(mine.status) && <Info tone="grey">Für diesen Auftrag kannst du kein Angebot mehr abgeben.</Info>}
        {!online ? <><Info>Du bist offline. Geh online, um ein Angebot abzugeben.</Info><Button label="Online gehen" loading={busy} onPress={() => run(() => post('/driver/online', { online: true }), { title: 'Du bist online' })} /></> : <>
          {wish != null && !neighbor && <Card padded style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={17} color={C.navy}>Wunschpreis des Kunden</T><T w="extrabold" size={24} color={C.navy}>{money(wish)}</T></View>
            {wish === 0 ? <T size={14}>Der Kunde sucht Nachbarschaftshilfe – kostenlos, mit freiwilligem Trinkgeld.</T>
              : wishTooHigh ? <Info tone="grey" icon="alert">{`Der Wunschpreis liegt über deinem Höchstpreis ohne Gewerbe (${money(cap!)}). Du kannst ein Gegenangebot senden.`}</Info>
              : !counter && <PayoutBreakdown price={wish} />}
          </Card>}
          {neighbor && <Info>{`Als Nachbarschaftshilfe hilfst du kostenlos${wish ? ` (der Kunde hat ${money(wish)} vorgeschlagen)` : ''}. Ein Trinkgeld nach der Lieferung bekommst du zu 100 %.`}</Info>}
          {!neighbor && counter && <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={19} color={C.navy}>{wish != null ? 'Dein Gegenangebot' : pending ? 'Angebot ändern' : 'Dein Angebot'}</T><T size={13} color={C.muted}>Empfohlen: {lo}–{hi} €</T></View>
          <T size={13} color={C.muted}>{`${o.priceHint?.km != null ? `Strecke ca. ${String(o.priceHint.km).replace('.', ',')} km (Luftlinie) · ` : ''}Mindestpreis ${money(floor)}${helpers ? ` inkl. ${helpers} Helfer` : ''}`}</T>
          {cap != null && <Info tone={p > cap ? 'grey' : 'blue'} icon={p > cap ? 'alert' : undefined}>{`Ohne Gewerbe kannst du höchstens ${money(cap)} verlangen – das deckt deine Fahrtkosten. Mit angemeldetem Kleingewerbe gibt es keine Obergrenze.`}</Info>}
          {cap != null && <PriceAmpel price={p} cap={cap} min={floor} onChange={setPrice} />}
          {p < floor && <Info tone="grey" icon="alert">{`Unter ${money(floor)} kannst du für diesen Auftrag nicht anbieten – so bleibt die Arbeit fair bezahlt.`}</Info>}
          <Card padded style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable onPress={() => setPrice(Math.max(floor, p - 0.5))} style={stepBtn} accessibilityLabel="Weniger" accessibilityRole="button"><T w="bold" size={24} color={C.blue}>−</T></Pressable>
            <T w="extrabold" size={34} color={C.navy}>{money(p)}</T>
            <Pressable onPress={() => setPrice(cap != null ? Math.min(cap, p + 0.5) : p + 0.5)} style={stepBtn} accessibilityLabel="Mehr" accessibilityRole="button"><Icon name="plus" size={20} color={C.blue} /></Pressable>
          </Card>
          <View style={{ flexDirection: 'row', gap: 8 }}>{[lo, Math.round(lo + hi) / 2, hi].map(v => <Pressable accessibilityRole="button" accessibilityState={{ selected: p === v }} key={v} onPress={() => setPrice(v)} style={{ flex: 1, alignItems: 'center', borderWidth: 1.5, borderColor: p === v ? C.blue : C.field, backgroundColor: p === v ? C.blue : '#fff', borderRadius: 22, paddingVertical: 10 }}><T w="semibold" size={14} color={p === v ? '#fff' : C.navy}>{money(v)}</T></Pressable>)}</View>
          <PayoutBreakdown price={p} />
          </>}
          {fit.length > 1 && <><T w="bold" size={16} color={C.navy}>Womit lieferst du?</T>
            <ChoiceChips options={fit.map(m => ({ value: m, label: MODE_LABEL[m] }))} value={mode ?? fit[0]} onChange={setMode} /></>}
          {fit.length === 1 && fit[0] !== 'car' && <Info>{`Du lieferst diesen Auftrag ${fit[0] === 'foot' ? 'zu Fuß' : `mit dem ${MODE_LABEL[fit[0]]}`}.`}</Info>}
          <T w="bold" size={16} color={C.navy}>Helfer, die du mitbringst</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(n => <Pressable key={n} onPress={() => setHelpers(n)} accessibilityRole="button" accessibilityState={{ selected: helpers === n }} style={{ flex: 1, alignItems: 'center', borderWidth: 1.5, borderColor: helpers === n ? C.blue : C.field, backgroundColor: helpers === n ? C.blue : '#fff', borderRadius: 22, paddingVertical: 10 }}><T w="semibold" size={14} color={helpers === n ? '#fff' : C.navy}>{n === 0 ? 'Keine' : `${n} Helfer`}</T></Pressable>)}</View>
          {helpers < wanted && <Info tone="grey" icon="alert">{`Der Kunde wünscht ${wanted} Helfer. Er sieht, dass du weniger mitbringst.`}</Info>}
          <Info>{`Dein Preis gilt für Abholung und Lieferung${helpers ? ` ${helpersIncl(helpers)}` : ''}. Der Kunde sieht deinen Namen, deine Bewertung und dein Fahrzeug.`}</Info>
        </>}
      </>}
    </Screen>
  );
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
      footer={<><Button label={`Zum Festpreis ${money(o.direct!.price)} bestätigen`} loading={busy} onPress={async () => { if (await run(() => post(`/orders/${o.id}/direct/accept`), { title: 'Buchung bestätigt', text: 'Der Kunde wird informiert. Die genaue Adresse ist jetzt freigegeben.' })) router.replace('/driver/ride'); }} />
        <LinkBtn label="Kann ich nicht übernehmen" color={C.red} onPress={() => setDecline(true)} /></>}>
      <Soft style={{ gap: 6 }}><Chip label="Direkt bei dir gebucht" tone="blue" dot /><T>Ein Kunde hat dein Angebot <T w="bold">„{o.direct!.listingTitle}“</T> zum Festpreis von <T w="bold">{money(o.direct!.price)}</T> gebucht.</T></Soft>
      {o.image && <View style={{ marginHorizontal: -20, height: 190, backgroundColor: '#F3F4F6' }}><Image source={{ uri: o.image }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>}
      <T w="extrabold" size={26} color={C.navy}>{o.title}</T>
      <T color={C.muted}>{o.category} · Größe {sizeName(o.size)} · {ago(o.createdAt)} gebucht</T>
      <List>
        <Row icon="pin" label="Abholung" value={<View style={{ alignItems: 'flex-end' }}><T w="medium">{o.pickup.district}</T><T size={12} color={C.muted}>Genaue Adresse nach Bestätigung</T></View>} />
        <Row icon="flag" label="Lieferung" value={o.drop.district} />
        <Row icon="clock" label="Zeitfenster" value={o.window.label.replace(', ', '\n')} />
        {o.value != null && <Row icon="euro" label="Warenwert" value={money(o.value)} />}
        <Row icon="users" label="Tragehilfe" value={carryLong(o.carry)} />
        {o.assembly && <Row icon="grid" label="Montage" value={`${o.assembly.label} (Werkzeug mitbringen)`} />}
        {!!o.weight && <Row icon="box" label="Gewicht (Einschätzung)" value={weightLabel(o.weight)} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={o.notes} />}
      </List>
      <AdButton o={o} />
      <Info>Lehnst du ab, wird die Anfrage für alle Kuriere in der Nähe sichtbar. Der Kunde wird informiert.</Info>
      <Sheet visible={decline} onClose={() => setDecline(false)} title="Buchung ablehnen?" actions={<><Button label="Ablehnen" kind="danger" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${o.id}/direct/decline`, { reason }), { title: 'Buchung abgelehnt', text: 'Die Anfrage ist jetzt für alle Kuriere sichtbar.' })) { setDecline(false); router.back(); } }} /><Button label="Zurück" kind="outline" onPress={() => setDecline(false)} /></>}>
        <Field icon="doc" label="Grund für den Kunden (optional)" value={reason} onChangeText={setReason} placeholder="z. B. Kein Termin frei" />
      </Sheet>
    </Screen>
  );
}
const stepBtn = { width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center' as const, justifyContent: 'center' as const };
