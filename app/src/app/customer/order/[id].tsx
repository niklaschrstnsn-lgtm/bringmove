import { LiveBadge } from '@/components/LiveShare';
import { useState } from 'react';
import { vehicleText } from '@/components/Modes';
import { Linking, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PriceBreakdown, ReportButton, WithdrawalCheck } from '@/components/Legal';
import { openMollie } from '@/lib/mollie';
import { TipCard } from '@/components/Tip';
import { Avatar, Button, Card, Chip, CodeShow, ErrorText, HeaderSub, Icon, Info, LinkBtn, List, Loading, Row, Screen, SectionHeader, Sheet, Soft, Stars, StatusSteps, T, Task, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { post } from '@/lib/api';
import { ago, dmy, firstName, hm, money, rating, carryLong, weightLabel } from '@/lib/format';

const IDX: Record<string, number> = { confirmed: 1, at_pickup: 1, in_transit: 2, at_dropoff: 3, delivered: 4 };

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const [cancel, setCancel] = useState(false);
  const [consent, setConsent] = useState(false);
  // Direktbuchung mit Mollie: Kurier hat bestätigt, Kunde bezahlt jetzt auf der Bezahlseite
  const payNow = async () => { const r = await run(() => post<{ checkoutUrl: string }>(`/orders/${id}/pay`, { withdrawalConsent: true })); if (r?.checkoutUrl) openMollie(r.checkoutUrl); };
  if (!q.data) return <Screen header={<HeaderSub title="Auftrag" />}><Loading /></Screen>;
  const o = q.data, d = o.driver;
  const ride = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'].includes(o.status);
  const chat = () => router.push(`/chat/${encodeURIComponent(o.thread!)}`);
  // Verkäufer ohne Handynummer: Kunde schickt den Abholcode selbst (Teilen-Menü, im Browser notfalls Zwischenablage)
  const shareCode = async () => {
    const msg = `Hallo! ${d ? firstName(d.name) : 'Der Kurier'} von BringMove holt „${o.title}“ ab (${o.window.label}). Bitte nenne ihm bei der Übergabe diesen Abholcode: ${o.pickupCode}`;
    try { await Share.share({ message: msg }); }
    catch {
      try { await (globalThis as any).navigator?.clipboard?.writeText(msg); showToast({ title: 'Nachricht kopiert', text: 'Füge sie im Chat mit dem Verkäufer ein.' }); }
      catch { showToast({ title: 'Teilen nicht möglich', text: `Dein Abholcode: ${o.pickupCode}` }); }
    }
  };
  return (
    <Screen header={<HeaderSub title="Auftrag" />}>
      {o.delay?.status === 'pending' && d && <Task icon="clock" title={`${d.name} verspätet sich`} text={`Neue Ankunftszeit: ${o.delay.time} Uhr statt ${o.window.slot} Uhr`}><Button label="Antworten" onPress={() => router.push(`/customer/delay/${o.id}`)} style={{ marginTop: 8 }} /></Task>}
      {o.issue && !o.issue.resolved && <Task icon="alert" kicker="Wichtig" title={o.issue.stage === 'pickup' ? 'Abholung war nicht möglich' : 'Übergabe war nicht möglich'}
        text={`${o.issue.label}${o.issue.note ? ` – ${o.issue.note}` : ''}. ${o.issue.stage === 'pickup' ? 'Wähle einen neuen Termin oder storniere kostenlos.' : 'Wähle einen neuen Liefertermin.'}`}>
        <Button label="Neuen Termin wählen" onPress={() => router.push(`/customer/reschedule/${o.id}`)} style={{ marginTop: 8 }} />
        {o.issue.stage === 'pickup' && <LinkBtn label="Kostenlos stornieren" color={C.red} onPress={() => setCancel(true)} />}</Task>}
      {IDX[o.status] != null && <Card padded><StatusSteps labels={['Bestätigt', 'Abholung', 'Unterwegs', 'Zustellung']} current={IDX[o.status]} /></Card>}
      {o.status === 'open' && o.payPending && <Soft style={{ gap: 10 }}><Chip label="Kurier hat bestätigt · jetzt bezahlen" tone="orange" dot />
        <T>{o.direct?.driver?.company ?? o.direct?.driver?.name ?? 'Der Kurier'} kann „{o.title}“ übernehmen. Gesamtpreis <T w="bold">{money(o.payPending.price)}</T>. Erst mit der Zahlung ist die Buchung fest.</T>
        <WithdrawalCheck on={consent} onChange={setConsent} />
        <ErrorText>{error}</ErrorText>
        <Button label="Zahlungspflichtig buchen" disabled={!consent} loading={busy} onPress={payNow} />
        <LinkBtn label="Buchung zurückziehen" color={C.red} size={14} onPress={() => setCancel(true)} /></Soft>}
      {o.status === 'open' && !o.payPending && o.checkout?.status === 'open' && o.checkout.url && <Soft style={{ gap: 8 }}><Chip label="Zahlung läuft" tone="blue" dot />
        <T>Du hast die Zahlung über {money(o.checkout.amount)} begonnen. Gebucht ist erst, wenn sie bestätigt ist.</T>
        <Button label="Zahlung fortsetzen" onPress={() => openMollie(o.checkout!.url!)} />
        <LinkBtn label="Stand prüfen" size={14} onPress={() => router.push(`/customer/pay/${o.id}` as any)} /></Soft>}
      {o.status === 'open' && o.direct?.waiting && !o.payPending && <Soft style={{ gap: 8 }}><Chip label="Direktbuchung · Warte auf Bestätigung" tone="blue" dot />
        <T>{o.direct.driver?.company ?? o.direct.driver?.name} bestätigt deine Buchung (Gesamtpreis <T w="bold">{money(o.direct.price)}</T>, „{o.direct.listingTitle}“). Du wirst benachrichtigt.</T>
        <T size={13} color={C.muted}>Kann der Kurier nicht, wird deine Anfrage automatisch für alle Kuriere in der Nähe sichtbar.</T>
        <LinkBtn label="Buchung zurückziehen" color={C.red} size={14} onPress={() => setCancel(true)} /></Soft>}
      {o.status === 'open' && !o.direct?.waiting && !o.payPending && <Soft style={{ gap: 8 }}><Chip label={o.reopened ? 'Wieder offen' : 'Warte auf Angebote'} tone="blue" dot /><T>{o.offerCount ? `${o.offerCount} Angebot${o.offerCount === 1 ? '' : 'e'}` : 'Noch keine Angebote'} · veröffentlicht {ago(o.createdAt)}</T>
        {o.offerCount > 0 && <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${o.id}`)} />}
        <LinkBtn label="Anfrage zurückziehen" color={C.red} size={14} onPress={() => setCancel(true)} /></Soft>}
      {o.status === 'cancelled' && <Info tone="grey">{o.cancelledBy === 'customer' ? 'Dieser Auftrag wurde von dir storniert.' : o.cancelledBy === 'staff' ? 'Dieser Auftrag wurde von unserem Team beendet.' : 'Dieser Auftrag wurde storniert.'}</Info>}
      {o.status === 'expired' && <Info tone="grey">Diese Anfrage ist abgelaufen – das Zeitfenster ist vorbei.</Info>}
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}><Thumb uri={o.image} size={104} />
        <View style={{ flex: 1, gap: 4 }}><T w="bold" size={19} color={C.navy}>{o.title}</T><T size={13} color={C.muted}>{o.category} · Größe {o.size}{o.value != null ? ` · Warenwert ${money(o.value)}` : ''}</T>{o.price != null && <T w="bold" size={19} color={C.navy}>{money(o.price)}</T>}
          {o.payment && <T size={13} color={o.payment.status === 'captured' ? C.green : C.muted}>{o.payment.test ? 'Testzahlung' : 'Zahlung'}: {o.payment.label}</T>}</View></Card>
      {d && o.price != null && o.status !== 'cancelled' && <PriceBreakdown total={o.price} partner={d.name} fee={o.serviceFee} />}
      {d && <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar initials={d.initials} />
        <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{d.name}</T><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{d.rating ? <><Stars value={d.rating} size={14} /><T size={14}>{rating(d.rating)}</T></> : <T size={14} color={C.muted}>Neu bei BringMove</T>}</View><T size={13} color={C.muted}>{vehicleText(d, o.mode)}</T></View>
        {ride && <Button small label="Chat" kind="outline" onPress={chat} style={{ minWidth: 80 }} />}</Card>}
      <List>
        <Row icon="clock" label="Zeitfenster" value={o.window.label.replace(', ', '\n')} />
        <Row icon="pin" label="Abholung" value={`${o.pickup.street}\n${o.pickup.district}`} />
        <Row icon="flag" label="Lieferung" value={`${o.drop.street}\n${o.drop.district}`} />
        <Row icon="users" label="Tragehilfe" value={carryLong(o.carry)} />
        {o.assembly && <Row icon="grid" label="Montage" value={o.assembly.label} />}
        {!!o.weight && <Row icon="box" label="Gewicht" value={weightLabel(o.weight)} />}
        {!!o.ad && <Row icon="send" label="Anzeige" value={o.ad.site ?? 'Link'} onPress={() => { void Linking.openURL(o.ad!.url); }} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={o.notes} />}
      </List>
      {o.pickupCode && d && <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholcode für den Verkäufer</T><CodeShow code={o.pickupCode} />{o.pickup.codeVia === 'customer'
        ? <><T size={13.5}>Schick diesen Code dem Verkäufer, z. B. im Kleinanzeigen-Chat. Er nennt ihn {firstName(d.name)} bei der Übergabe.</T><Button label="Code an Verkäufer schicken" kind="outline" onPress={shareCode} /></>
        : <T size={13} color={C.muted}>Per SMS an {o.pickup.sellerName || 'den Verkäufer'} gesendet. {firstName(d.name)} braucht ihn bei der Abholung.</T>}</Card>}
      {ride && d && (o.status === 'at_dropoff'
        ? <Card padded style={{ gap: 8 }}><T w="bold" size={16} color={C.navy}>Dein Übergabecode</T><Button label="Code anzeigen" onPress={() => router.push(`/customer/code/${o.id}`)} /></Card>
        : <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="lock" size={22} color={C.muted} /><View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Dein Übergabecode</T><T size={13} color={C.muted}>Wird freigegeben, sobald {firstName(d.name)} am Lieferort ist.</T></View></Card>)}
      {o.status === 'in_transit' && o.locationSharing && <LiveBadge />}
      {o.status === 'in_transit' && <Button label="Lieferung verfolgen" onPress={() => router.push(`/customer/track/${o.id}`)} />}
      {!!o.events?.length && <><SectionHeader title="Verlauf" /><Card padded style={{ gap: 14 }}>{o.events.map((e, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.blue, marginTop: 3, borderWidth: 3, borderColor: '#E1E9FD' }} /><View style={{ flex: 1 }}><T w="bold" size={14.5}>{dmy(e.at)}, {hm(e.at)}</T><T size={14.5}>{e.text}</T></View></View>))}</Card></>}
      {o.status === 'delivered' && <TipCard o={o} test={o.payment?.test} />}
      {o.status === 'delivered' && !o.myRating && <Button label="Kurier bewerten" onPress={() => router.push(`/customer/rate/${o.id}`)} />}
      {o.status === 'delivered' && <LinkBtn label="Beleg ansehen" onPress={() => router.push(`/receipt/${o.id}`)} />}
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
      {o.driver?.id && <ReportButton userId={o.driver.id} orderId={o.id} />}
      {(o.status === 'confirmed' || (o.issue?.stage === 'pickup' && !o.issue.resolved && o.status === 'at_pickup')) && <LinkBtn label="Auftrag stornieren" color={C.red} onPress={() => setCancel(true)} />}
      {['delivered', 'cancelled', 'expired'].includes(o.status) && <Button label="Ähnlichen Transport erneut anfragen" kind="outline" onPress={() => router.push({ pathname: '/customer/request', params: { from: o.id } })} />}
      <Sheet visible={cancel} onClose={() => setCancel(false)} title={o.status === 'open' ? (o.direct?.waiting ? 'Buchung zurückziehen?' : 'Anfrage zurückziehen?') : 'Auftrag stornieren?'} actions={<><Button label="Stornieren" kind="danger" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${id}/cancel`), { title: o.status === 'open' ? (o.direct?.waiting ? 'Buchung zurückgezogen' : 'Anfrage zurückgezogen') : 'Auftrag storniert' })) router.dismissTo('/customer'); setCancel(false); }} /><Button label="Abbrechen" kind="link" onPress={() => setCancel(false)} /></>}>
        <T>{o.status === 'open' ? (o.direct?.waiting ? 'Die Buchung wird zurückgezogen. Es entstehen keine Kosten.' : 'Die Anfrage wird zurückgezogen, Kuriere können nicht mehr anbieten. Es entstehen keine Kosten.') : `Bis zur Abholung ist die Stornierung kostenlos${o.price ? ', du bekommst den vollen Betrag zurück' : ''}. ${d?.name ?? 'Der Kurier'} wird informiert.`}</T>
      </Sheet>
    </Screen>
  );
}
