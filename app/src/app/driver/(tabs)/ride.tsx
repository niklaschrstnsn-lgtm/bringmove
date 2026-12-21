/* Meine Fahrt – aktive Fahrt mit Schritten Abholung → Lieferung */
import { ReportButton } from '@/components/Legal';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Chip, Empty, HeaderMain, Icon, IconFill, Info, Loading, MapSvg, Radio, Screen, Sheet, Soft, T, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { useRideLocation } from '@/lib/location';
import { get, post, type Order } from '@/lib/api';
import { hm, money, carryShort, carryLong, isoDate, nb } from '@/lib/format';
import { LocationCard } from './index';

const REASONS = ['Fahrzeug defekt', 'Krankheit / Notfall', 'Gegenstand passt nicht', 'Sonstiges'];
export default function Ride() {
  const { me } = useSession();
  const q = useQuery({ queryKey: ['ride'], queryFn: () => get<{ ride: Order | null }>('/driver/ride'), refetchInterval: 5000 });
  const r = q.data?.ride;
  // Standort erst am Tag der Fahrt (bzw. sobald sie begonnen hat)
  const today = !!r && (r.status !== 'confirmed' || r.window.date <= isoDate());
  const loc = useRideLocation(today);
  const { run, busy } = useAction();
  const [cancel, setCancel] = useState(false); const [reason, setReason] = useState(REASONS[0]);
  const header = <HeaderMain role="driver" />;
  if (q.isLoading) return <Screen header={header}><Loading /></Screen>;
  if (!r) return <Screen header={header}><Empty icon="wheel" title="Keine aktive Fahrt" text={me?.employer ? `Sobald dir ${me.employer.name} eine Fahrt zuteilt, findest du sie hier.` : 'Sobald ein Kunde dein Angebot annimmt, findest du die Fahrt hier.'}>{!me?.employer && <Button label="Aufträge ansehen" onPress={() => router.push('/driver/orders')} style={{ alignSelf: 'stretch', marginTop: 10 }} />}</Empty></Screen>;
  if (today && loc.granted === false) return <Screen header={header}><LocationCard ride={r} onOpen={loc.openSettings} /></Screen>;
  const toDrop = ['in_transit', 'at_dropoff'].includes(r.status);
  const flow = (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 44 }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>{toDrop ? <Icon name="check" size={18} color="#fff" strokeWidth={3} /> : <Icon name="pin" size={16} color="#fff" />}</View>
        <View style={{ flex: 1, height: 3, backgroundColor: toDrop ? C.blue : '#CFDAF3' }} /><Icon name="truck" size={30} color={C.blue} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20 }}><T w="medium" color={C.navy}>Abholung</T><T w="medium" color={C.navy}>Lieferung</T></View>
    </View>
  );
  const actions = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {['confirmed', 'at_pickup'].includes(r.status) && <Mini icon="clock" label={'Verspätung\nmelden'} onPress={() => router.push(`/driver/delay/${r.id}`)} />}
      <Mini icon="warn" label={'Problem\nmelden'} onPress={() => router.push({ pathname: '/problem', params: { order: r.id } })} />
      {['confirmed', 'at_pickup'].includes(r.status) && !r.forCompany && <Mini icon="x" label={'Fahrt\nstornieren'} onPress={() => setCancel(true)} />}
    </View>
  );
  const chat = <Button label="Chat mit Kunde" kind="outline" onPress={() => router.push(`/chat/${encodeURIComponent(r.thread!)}`)} />;
  // Direktzahlung: Kurier und Auftraggeber rechnen den Lieferpreis selbst ab (Teamfahrer: das Unternehmen)
  const payInfo = r.settlement === 'direct' && !r.forCompany ? <Info>{`Lieferpreis ${money(r.price)}: Den bekommst du direkt vom Auftraggeber. Klärt im Chat, ob bar, per PayPal oder Überweisung.`}</Info> : null;
  const delayInfo = r.delay ? ({ pending: `Neue Zeit ${r.delay.time} Uhr gesendet – wartet auf Bestätigung.`, accepted: `Neue Ankunftszeit ${r.delay.time} Uhr bestätigt.`, declined: 'Der Kunde hat die neue Zeit abgelehnt. Es gilt das vereinbarte Zeitfenster.' } as any)[r.delay.status] : null;
  return (
    <Screen header={header}>
      {!toDrop ? <>
        <Card style={{ padding: 14, gap: 14 }}>{r.status === 'confirmed' ? <Chip label={today ? 'Auftrag bestätigt · heute' : `Geplant · ${nb(r.window.label)}`} big wide /> : <Chip label="Am Abholort" tone="blue" dot big wide />}{flow}</Card>
        <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}><Thumb uri={r.image} size={108} h={96} />
          <View style={{ flex: 1, gap: 3 }}><T w="bold" size={19} color={C.navy}>{r.title}</T><T>Größe {r.size}{'\n'}{r.window.label}</T>{r.forCompany ? <T w="semibold" size={14} color={C.blue}>{`Für ${r.forCompany}`}</T> : <T w="bold" size={19} color={C.navy}>{money(r.price)}</T>}</View></Card>
        {delayInfo && <Info tone={r.delay?.status === 'declined' ? 'grey' : 'blue'}>{delayInfo}</Info>}
        {r.issue && !r.issue.resolved && <Info icon="alert">{`Problem gemeldet: ${r.issue.label}. Der Kunde wählt einen neuen Termin${r.issue.stage === 'pickup' ? ' oder storniert' : ''} – du wirst benachrichtigt.`}</Info>}
        <Card>
          <View style={{ flexDirection: 'row', gap: 12, padding: 14 }}><IconFill name="pin" size={24} /><View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Abholung</T><T>{r.pickup.street},{'\n'}{r.pickup.zip} {r.pickup.district}</T>{(r.pickup.sellerName || r.pickup.sellerPhone) && <T size={13} color={C.muted}>Verkäufer: {[r.pickup.sellerName && `Klingel: ${r.pickup.sellerName}`, r.pickup.sellerPhone].filter(Boolean).join(' · ')}</T>}{r.pickup.codeVia === 'customer' && <T size={13} color={C.muted}>Den Abholcode hat der Verkäufer vom Kunden bekommen. Fragen klärst du mit dem Kunden im Chat.</T>}</View></View>
          {!!carryShort(r.carry) && <Info icon="alert">{carryLong(r.carry)}</Info>}
          {r.assembly && <Info icon="alert">{`${r.assembly.label} – Werkzeug mitbringen.`}</Info>}
          <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderTopWidth: 1, borderTopColor: C.line }}><Icon name="truck" size={24} color={C.blue} /><View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Lieferung</T><T>{r.drop.district}</T><T size={13} color={C.muted}>Die vollständige Lieferadresse siehst du nach bestätigter Abholung.</T></View></View>
        </Card>
        {r.status === 'confirmed' && !today && <Info tone="grey">{`Die Abholung ist für ${r.window.label} vereinbart. Früher nur nach Absprache mit dem Kunden im Chat – er wird benachrichtigt, sobald du „Ich bin am Abholort“ tippst.`}</Info>}
        {r.status === 'confirmed' ? <><Button label="Navigation starten" onPress={() => router.push(`/driver/nav/${r.id}`)} /><Button label="Ich bin am Abholort" kind="outline" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${r.id}/arrive-pickup`))) router.push(`/driver/pickup/${r.id}`); }} /></>
          : <Button label="Abholung bestätigen" onPress={() => router.push(`/driver/pickup/${r.id}`)} />}
        {payInfo}{chat}{actions}
        {r.customer?.id && <ReportButton userId={r.customer.id} orderId={r.id} reportOrder />}
      </> : <>
        <Card style={{ padding: 14, gap: 14 }}><Chip label={r.status === 'at_dropoff' ? 'Am Lieferort' : 'Auf dem Weg zum Lieferort'} tone="blue" dot big wide />{flow}</Card>
        <Chip label={`Abholung bestätigt · ${hm(r.times.pickup!)} Uhr`} big wide />
        <View style={{ gap: 4 }}><T w="bold" size={21} color={C.navy}>Lieferung</T><T size={17}>{r.drop.street},{'\n'}{r.drop.zip} {r.drop.district}</T>{!!r.notes && <T size={13} color={C.muted}>{r.notes}</T>}</View>
        {r.status === 'in_transit' ? <Button label="Navigation starten" onPress={() => router.push(`/driver/nav/${r.id}`)} /> : <Button label="Übergabe bestätigen" onPress={() => router.push(`/driver/drop/${r.id}`)} />}
        {payInfo}{chat}
        <Soft style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12 }}><IconFill name="pin" size={26} /><T size={14} style={{ flex: 1 }}><T w="bold" size={14}>Am Lieferort:</T>{'\n'}Lass dir den {r.deliveryCodeLength ?? 4}-stelligen Übergabe-Code geben und mache die Pflichtfotos.</T>
          <View style={{ width: 90, height: 70, borderRadius: 10, overflow: 'hidden' }}><MapSvg progress={1} car={false} seed={3} height={70} /></View></Soft>
        {r.status === 'in_transit' && <Button label="Ich bin am Lieferort" kind="outline" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${r.id}/arrive-dropoff`))) router.push(`/driver/drop/${r.id}`); }} />}
        {actions}
      </>}
      <Sheet visible={cancel} onClose={() => setCancel(false)} title="Fahrt stornieren?" actions={<><Button label="Fahrt stornieren" kind="danger" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${r.id}/driver-cancel`, { reason }), { title: 'Fahrt storniert', text: 'Der Kunde wurde informiert.' })) { setCancel(false); router.dismissTo('/driver'); } }} /><Button label="Abbrechen" kind="link" onPress={() => setCancel(false)} /></>}>
        <T>Die Anfrage wird für den Kunden wieder geöffnet. Häufige Stornierungen wirken sich auf dein Konto aus.</T>
        {REASONS.map(x => <Radio key={x} label={x} on={reason === x} onPress={() => setReason(x)} />)}
      </Sheet>
    </Screen>
  );
}
function Mini({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 14, backgroundColor: C.soft2, borderWidth: 1, borderColor: C.line }}><Icon name={icon} size={20} /><T w="semibold" size={12.5} color={C.navy} center style={{ lineHeight: 15 }}>{label}</T></Pressable>;
}
