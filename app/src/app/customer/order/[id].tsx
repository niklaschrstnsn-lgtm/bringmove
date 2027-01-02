import { orderState } from '@/lib/orderstate';
import { withAgreed } from '@/components/CarryPledge';
import { DetailRows } from '@/components/RequestDetails';
import { LiveBadge } from '@/components/LiveShare';
import { useState } from 'react';
import { vehicleText } from '@/components/Modes';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PriceBreakdown, ReportButton } from '@/components/Legal';
import { TipCard } from '@/components/Tip';
import { useFees } from '@/lib/fees';
import { CancelSheet } from '@/components/CancelSheet';
import { Avatar, Button, Card, Chip, HeaderSub, Icon, Info, LinkBtn, List, Loading, Row, Screen, SectionHeader, Soft, Stars, StatusSteps, T, Task, Thumb } from '@/components/ui';
import { C, R, line } from '@/lib/theme';
import { useOrder } from '@/lib/hooks';
import { ago, dmy, firstName, hm, money, rating, carryLong, weightLabel, twoLines } from '@/lib/format';
import { ItemsList } from '@/components/Items';
import { OfferFaces, WaitBar } from '@/components/Searching';
import { onWay } from '@/components/Start';
import type { Order } from '@/lib/api';
import { ActivePill, BigBtn, navyBg, PickupCodeCard, PickupCodeTask, useCodeToSend } from '@/components/PickupCode';

const IDX: Record<string, number> = { confirmed: 1, at_pickup: 1, in_transit: 2, at_dropoff: 3, delivered: 4 };

/** Wo ist der Kurier gerade? Steht ganz oben und wechselt von selbst, sobald er etwas bestätigt */
function CourierNow({ o }: { o: Order }) {
  if (!o.driver || (o.issue && !o.issue.resolved)) return null;
  const name = firstName(o.driver.name), at = (t?: number | null) => (t ? ` seit ${hm(t)} Uhr` : '');
  const now = onWay(o) ? { icon: 'truck' as const, title: `${name} ist auf dem Weg zur Abholung`, text: `Unterwegs${at(o.times.setOff)}` }
    : o.status === 'at_pickup' ? { icon: 'pin' as const, title: `${name} ist am Abholort`, text: `Dort${at(o.times.atPickup)}` }
      : o.status === 'in_transit' ? { icon: 'truck' as const, title: `${name} bringt die Lieferung`, text: `Abgeholt um ${hm(o.times.pickup!)} Uhr` }
        : o.status === 'at_dropoff' ? { icon: 'home' as const, title: `${name} ist am Lieferort`, text: `Dort${at(o.times.atDropoff)}` } : null;
  if (!now) return null;
  return <View accessibilityLiveRegion="polite"><Card padded onPress={() => router.push(`/customer/track/${o.id}`)} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><Icon name={now.icon} size={28} color={C.blue} />
    <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17} color={C.navy}>{now.title}</T><T size={14} color={C.muted}>{now.text}</T></View><Icon name="right" size={22} color={C.muted} /></Card></View>;
}

export default function OrderDetail() {
  const fees = useFees();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const codeToSend = useCodeToSend();
  const [cancel, setCancel] = useState(false);
  if (!q.data) return <Screen header={<HeaderSub title="Auftrag" />}><Loading /></Screen>;
  const o = q.data, d = o.driver;
  const ride = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'].includes(o.status);
  const chat = () => router.push(`/chat/${encodeURIComponent(o.thread!)}`);
  const sendCode = codeToSend(o); // Verkäufer ohne Handynummer: Kunde schickt den Abholcode selbst
  return (
    <Screen header={<HeaderSub title="Auftrag" />}>
      {o.test && <Info icon="info">Testauftrag: Nur Kuriere mit Testkonto sehen ihn. Andere Kuriere werden nicht benachrichtigt.</Info>}
      {o.delay?.status === 'pending' && d && <Task icon="clock" title={`${d.name} verspätet sich`} text={`Neue Ankunftszeit: ${o.delay.time} Uhr statt ${o.window.slot} Uhr`}><Button label="Antworten" onPress={() => router.push(`/customer/delay/${o.id}`)} style={{ marginTop: 8 }} /></Task>}
      {o.issue && !o.issue.resolved && <Task icon="alert" kicker="Wichtig" title={o.issue.stage === 'pickup' ? 'Abholung war nicht möglich' : 'Übergabe war nicht möglich'}
        text={`${o.issue.label}${o.issue.note ? ` – ${o.issue.note}` : ''}. ${o.issue.stage === 'pickup' ? 'Wähle einen neuen Termin oder storniere kostenlos.' : 'Wähle einen neuen Liefertermin.'}`}>
        <Button label="Neuen Termin wählen" onPress={() => router.push(`/customer/reschedule/${o.id}`)} style={{ marginTop: 8 }} />
        {o.issue.stage === 'pickup' && <LinkBtn label="Kostenlos stornieren" color={C.red} onPress={() => setCancel(true)} />}</Task>}
      <CourierNow o={o} />
      {sendCode && <PickupCodeTask o={o} />}
      {IDX[o.status] != null && <Card padded style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><T w="bold" size={13} color={C.navySoft} style={{ letterSpacing: 0.8 }}>AUFTRAGSFORTSCHRITT</T>{IDX[o.status] >= 4 ? <ActivePill done /> : <Chip label={`Schritt ${IDX[o.status] + 1} von 4`} tone="blue" />}</View>
        <StatusSteps labels={['Gebucht', 'Abholung', 'Unterwegs', 'Zustellung']} current={IDX[o.status]} /></Card>}
      {o.status === 'open' && o.direct?.waiting && <Soft style={{ gap: 8 }}><Chip label="Direktbuchung · Warte auf Bestätigung" tone="blue" dot />
        <T>{o.direct.driver?.company ?? o.direct.driver?.name} bestätigt deine Buchung (Gesamtpreis <T w="bold">{money(o.direct.price)}</T>, „{o.direct.listingTitle}“). Du wirst benachrichtigt.</T>
        <T size={13} color={C.muted}>Kann der Kurier nicht, wird deine Anfrage automatisch für alle Kuriere in der Nähe sichtbar.</T>
        <LinkBtn label="Buchung zurückziehen" color={C.red} size={14} onPress={() => setCancel(true)} /></Soft>}
      {o.status === 'open' && !o.direct?.waiting && <Soft style={{ gap: 8 }}><Chip label={orderState(o).label} tone={o.offerCount ? 'green' : 'blue'} dot /><T>{orderState(o).text} Veröffentlicht {ago(o.createdAt)}.</T>
        {o.offerCount ? <OfferFaces id={o.id} /> : <WaitBar label="Warten auf Angebote" />}
        {o.offerCount > 0 && <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${o.id}`)} />}
        {o.canEdit && <BigBtn filled={!o.offerCount} icon="pencil" label="Anfrage bearbeiten" onPress={() => router.push({ pathname: '/customer/request', params: { edit: o.id } })} />}
        <Pressable accessibilityRole="button" accessibilityLabel="Anfrage zurückziehen" onPress={() => setCancel(true)} style={{ minHeight: 54, borderRadius: R.field, borderWidth: 1.5, borderColor: line('#F3C4C4'), backgroundColor: C.card, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="refresh" size={18} color={C.red} /><T w="semibold" size={15.5} color={C.red}>Anfrage zurückziehen</T></Pressable></Soft>}
      {o.status === 'cancelled' && <Info tone="grey">{o.cancelledBy === 'customer' ? 'Dieser Auftrag wurde von dir storniert.' : o.cancelledBy === 'staff' ? 'Dieser Auftrag wurde von unserem Team beendet.' : 'Dieser Auftrag wurde storniert.'}</Info>}
      {o.status === 'expired' && <Info tone="grey">Diese Anfrage ist abgelaufen – das Zeitfenster ist vorbei.</Info>}
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}><View><Thumb uri={o.image} size={104} />
        <View style={{ position: 'absolute', top: 6, right: 6, width: 30, height: 30, borderRadius: 9, backgroundColor: navyBg(), alignItems: 'center', justifyContent: 'center' }}><Icon name={o.category === 'Möbel' ? 'sofa' : o.category === 'Elektrogeräte' ? 'washer' : 'box'} size={17} color="#fff" /></View></View>
        <View style={{ flex: 1, gap: 4 }}><T w="bold" size={19} color={C.navy}>{o.title}</T><T size={13} color={C.muted}>{o.category} · Größe {o.size}{o.value != null ? ` · Warenwert ${money(o.value)}` : ''}</T>
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 2 }} />
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="pin" size={15} color={C.navySoft} /><T size={13.5} color={C.navySoft} style={{ flex: 1 }}>{o.pickup.district.replace('Darmstadt-', '')} → {o.drop.district.replace('Darmstadt-', '')}</T></View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="cal" size={15} color={C.navySoft} /><T size={13.5} color={C.navySoft} style={{ flex: 1 }}>{o.window.label}</T></View>{o.price != null && !(d && o.status !== 'cancelled') && <T w="bold" size={19} color={C.navy}>{money(o.price)}</T>}
          {o.payment && <T size={13} color={o.payment.status === 'captured' || o.payment.paid ? C.green : C.muted}>{o.payment.test ? 'Testzahlung' : 'Zahlung'}: {o.payment.label}</T>}</View></Card>
      {d && o.price != null && o.status !== 'cancelled' && <PriceBreakdown total={o.price} partner={d.name} fee={o.serviceFee} payment={o.payment} />}
      {d && <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar initials={d.initials} uri={d.avatarUrl} />
        <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{d.name}</T><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{d.rating ? <><Stars value={d.rating} size={14} /><T size={14}>{rating(d.rating)}</T></> : <T size={14} color={C.muted}>Neu bei BringMove</T>}</View><T size={13} color={C.muted}>{vehicleText(d, o.mode)}</T></View>
        {ride && <Button small label="Chat" kind="outline" onPress={chat} style={{ minWidth: 80 }} />}</Card>}
      <List>
        <Row icon="clock" label="Zeitfenster" value={twoLines(o.window.label)} />
        <Row icon="pin" label="Abholung" value={`${o.pickup.street}\n${o.pickup.district}`} />
        <Row icon="flag" label="Lieferung" value={`${o.drop.street}\n${o.drop.district}`} />
        <Row icon="users" label="Tragehilfe" value={withAgreed(carryLong(o.carry), o.carryAgreed)} />
        {o.assembly && <Row icon="grid" label="Montage" value={o.assembly.label} />}
        {o.vehicleNeed && <Row icon="truck" label="Fahrzeug" value={o.vehicleNeed.label} />}
        <DetailRows d={o.details} />
        {o.recipient && <Row icon="user" label="Empfänger" value={`${o.recipient.name} · ${o.recipient.notifiedAt ? 'per E-Mail informiert' : 'wird nach der Buchung informiert'}`} />}
        {o.express && o.status === 'open' && <Row icon="clock" label="Sofort-Transport" value={o.express.offersOpen ? o.express.offerLabel : 'Angebotszeit vorbei'} />}
        {o.items && <View><Row icon="box" label="Gegenstände" value={`${o.items.pieces} Teile`} />
          <View style={{ paddingHorizontal: 16, paddingBottom: 14, marginTop: -4 }}><ItemsList items={o.items} stage={o.status === 'delivered' ? 'delivery' : ['in_transit', 'at_dropoff'].includes(o.status) ? 'pickup' : undefined} /></View></View>}
        {!!o.weight && <Row icon="box" label="Gewicht" value={weightLabel(o.weight)} />}
        {!!o.dims && <Row icon="expand" label="Maße" value={[o.dims.length, o.dims.width, o.dims.height].map(v => v || '?').join(' × ') + ' cm'} />}
        {!!o.ad && <Row icon="send" label="Anzeige" value={o.ad.site ?? 'Link'} onPress={() => { void Linking.openURL(o.ad!.url); }} />}
        {!!o.notes && <Row icon="doc" label="Hinweise" value={<T raw w="medium" size={15} style={{ textAlign: 'right', flexShrink: 1, maxWidth: '55%' }}>{o.notes}</T>} />}
      </List>
      {o.pickupCode && d && !sendCode && <PickupCodeCard o={o} />}
      {ride && d && (o.status === 'at_dropoff'
        ? <Card padded style={{ gap: 8 }}><T w="bold" size={16} color={C.navy}>Dein Übergabe-Code</T><Button label="Code anzeigen" onPress={() => router.push(`/customer/code/${o.id}`)} /></Card>
        : <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="lock" size={22} color={C.muted} /><View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Dein Übergabe-Code</T><T size={13} color={C.muted}>Wird freigegeben, sobald {firstName(d.name)} am Lieferort ist.</T></View></Card>)}
      {o.status === 'in_transit' && o.locationSharing && <LiveBadge />}
      {o.status === 'in_transit' && <Button label="Lieferung verfolgen" onPress={() => router.push(`/customer/track/${o.id}`)} />}
      {!!o.events?.length && <><SectionHeader title="Verlauf" /><Card padded style={{ gap: 14 }}>{o.events.map((e, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.fill, marginTop: 3, borderWidth: 3, borderColor: line('#E1E9FD') }} /><View style={{ flex: 1 }}><T w="bold" size={14.5}>{dmy(e.at)}, {hm(e.at)}</T><T size={14.5}>{e.text}</T></View></View>))}</Card></>}
      {o.status === 'delivered' && o.payment?.status !== 'direct' && !fees.direct && <TipCard o={o} test={o.payment?.test} />}
      {o.status === 'delivered' && !o.myRating && <Button label="Kurier bewerten" onPress={() => router.push(`/customer/rate/${o.id}`)} />}
      {o.status === 'delivered' && <LinkBtn label="Beleg ansehen" onPress={() => router.push(`/receipt/${o.id}`)} />}
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
      {o.driver?.id && <ReportButton userId={o.driver.id} orderId={o.id} />}
      {(o.status === 'confirmed' || (o.issue?.stage === 'pickup' && !o.issue.resolved && o.status === 'at_pickup')) && <LinkBtn label="Auftrag stornieren" color={C.red} onPress={() => setCancel(true)} />}
      {['delivered', 'cancelled', 'expired'].includes(o.status) && <Button label="Ähnlichen Transport erneut anfragen" kind="outline" onPress={() => router.push({ pathname: '/customer/request', params: { from: o.id } })} />}
      <CancelSheet order={o} visible={cancel} onClose={() => setCancel(false)} />
    </Screen>
  );
}
