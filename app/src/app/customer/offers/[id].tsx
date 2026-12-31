import { useState } from 'react';
import { PriceBreakdown, WithdrawalCheck } from '@/components/Legal';
import { MODE_ICON, vehicleText } from '@/components/Modes';
import { useTermsLive } from '@/lib/legal';
import { FadeIn } from '@/components/anim';
import { LogoDraw, WaitBar } from '@/components/Searching';
import { PushCard } from '@/components/PushCard';
import { CancelSheet } from '@/components/CancelSheet';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, HeaderSub, Icon, Info, LinkBtn, Loading, Screen, Sheet, Stars, T, Thumb } from '@/components/ui';
import { C, R } from '@/lib/theme';
import { Glyph } from '@/components/Icon';
import { CHECKED_TEXT, payMethodText, useFees } from '@/lib/fees';
import { ContactCheck, contactOpen } from '@/components/ContactCheck';
import { useMe } from '@/lib/session';
import { useAction, useOffers, useOrder } from '@/lib/hooks';
import { post, type Offer } from '@/lib/api';
import { money, rating, helpersIncl } from '@/lib/format';
import { CarryLine } from '@/components/CarryPledge';

/** Grünes Kennzeichen mit Haken, wie „Auftrag aktiv“ in den Vorlagen des Eigentümers */
const GreenTag = ({ text }: { text: string }) => <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.greenBg, borderRadius: 999, paddingVertical: 5, paddingLeft: 5, paddingRight: 11 }}>
  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={12} color="#fff" strokeWidth={3} /></View><T w="semibold" size={13} color={C.green}>{text}</T></View>;

export default function Offers() {
  const termsLive = useTermsLive();
  const { id, accept: acceptParam } = useLocalSearchParams<{ id: string; accept?: string }>();
  const o = useOrder(id), offers = useOffers(id);
  const { run, busy } = useAction();
  const fees = useFees();
  const me = useMe();
  const locked = contactOpen(me); // Buchen erst mit bestätigter E-Mail und Handynummer
  const [chosen, setChosen] = useState<Offer | null>(null);
  // „Annehmen“ in der Push-Mitteilung: genau dieses Angebot mit Bestätigung öffnen (einmal)
  const [fromPush, setFromPush] = useState(!!acceptParam);
  const pick = chosen ?? (fromPush ? offers.data?.find(f => f.id === acceptParam) ?? null : null);
  const setPick = (f: Offer | null) => { setChosen(f); setFromPush(false); };
  const [cancel, setCancel] = useState(false);
  const [consent, setConsent] = useState(false);
  if (!o.data) return <Screen header={<HeaderSub title="Kurierangebote" />}><Loading /></Screen>;
  const order = o.data, list = offers.data ?? [];
  const accept = async () => {
    const r = await run(() => post(`/orders/${id}/offers/${pick!.id}/accept`, { withdrawalConsent: true }), { title: 'Auftrag bestätigt', text: 'Hier findest du alle Details und deinen nächsten Schritt.' });
    setPick(null); setConsent(false); if (r) { router.dismissTo('/customer'); router.push(`/customer/order/${id}`); }
  };
  return (
    <Screen header={<HeaderSub title="Kurierangebote" />}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Thumb uri={order.image} size={56} /><T w="bold" size={18} color={C.navy} style={{ flex: 1 }}>{order.title}</T></View>
      <View style={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>{([['cal', 'Termin', order.window.label], ['pin', 'Abholung', order.pickup.district], ['flag', 'Lieferung', order.drop.district]] as const).map(([icon, l, v]) =>
        <View key={l} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Glyph name={icon} size={20} /><T size={15} color={C.navySoft} style={{ width: 82 }}>{l}</T><T size={15} color={C.navy} style={{ flex: 1 }}>{v}</T></View>)}</View>
      {order.status !== 'open' ? <Info>Für diese Anfrage wurde bereits ein Angebot angenommen.</Info>
        : !list.length ? <><View style={{ paddingTop: 34, paddingBottom: 22 }}><LogoDraw width={200} loop /></View><View style={{ gap: 10 }}><T accessibilityRole="header" w="bold" size={18} color={C.navy} center>Warten auf Angebote</T><WaitBar label="Warten auf Angebote" /><T center color={C.navySoft}>Deine Anfrage ist online. Neue Angebote erscheinen hier von selbst.</T></View><PushCard variant="prompt" text="Wir sagen dir sofort Bescheid, sobald ein Kurier ein Angebot macht." /></>
        : <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={17} color={C.navy}>{list.length} Angebot{list.length > 1 ? 'e' : ''}</T><T size={13} color={C.muted}>Günstigstes zuerst</T></View>
          {list.map((f, i) => (
            <FadeIn key={f.id} delay={Math.min(i, 5) * 90}><Card style={{ overflow: 'hidden', borderColor: C.lineStrong }}>
              <View style={{ padding: 14, gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Avatar initials={f.driver.initials} uri={f.driver.avatarUrl} />
                <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17} color={C.navy}>{f.driver.name}</T>
                  {f.driver.company && <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icon name="truck" size={15} color={C.blue} /><T w="semibold" size={13} color={C.blue}>{f.driver.company}</T></View>}
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/reviews/${f.driver.id}`)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><Stars value={f.driver.rating ?? 0} size={15} /><T size={14}>{f.driver.rating ? rating(f.driver.rating) : 'Neu'} · {f.driver.rides} Lieferungen</T></Pressable></View>
                <View style={{ alignItems: 'flex-end' }}><T w="extrabold" size={24} color={C.navy}>{money(f.deliveryPrice ?? f.price)}</T>
                  {f.kind && order.wishPrice != null && <T w="medium" size={12.5} color={f.kind === 'counter' ? C.navySoft : C.green}>{f.kind === 'accept' ? 'Zu deinem Wunschpreis' : 'Gegenangebot'}</T>}</View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.soft, borderRadius: R.field, paddingVertical: 10, paddingHorizontal: 12 }}>
                <Glyph name={MODE_ICON[f.mode ?? 'car']} size={26} />
                <T w="semibold" size={14.5} color={C.navy} style={{ flex: 1 }}>{vehicleText(f.driver, f.mode)}</T>
                {!!f.helpers && <T w="semibold" size={13} color={C.navy}>{helpersIncl(f.helpers)}</T>}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <GreenTag text="Ausweis und Selfie geprüft" />
                {i === 0 && list.length > 1 && <GreenTag text="Günstigstes Angebot" />}
              </View>
              {f.driver.bio ? <Pressable accessibilityRole="button" accessibilityLabel={`Profil von ${f.driver.name}`} onPress={() => router.push(`/reviews/${f.driver.id}`)}><T raw size={14} color={C.ink} numberOfLines={2}>„{f.driver.bio}“</T></Pressable> : null}
              <CarryLine wanted={f.carryWanted} pledge={f.carryTo} />
              {fees.direct && <T size={14} color={C.ink}>Bezahlung: {payMethodText(f.driver.payMethods)}</T>}
              {f.helpers < f.requestedHelpers && <Info tone="grey" icon="alert">{f.helpers ? `Nur ${f.helpers} statt ${f.requestedHelpers} gewünschter Helfer.` : `Ohne Helfer – du hattest ${f.requestedHelpers} gewünscht.`}</Info>}
              <Button label="Angebot wählen" onPress={() => setPick(f)} />
              </View>
            </Card></FadeIn>
          ))}
          <Info>{fees.direct ? `Das sind die Preise, die Kuriere selbst festlegen. Du zahlst sie direkt an den Kurier, dazu kommen keine Gebühren. ${CHECKED_TEXT}` : `Das sind die Lieferpreise, die Kuriere selbst festlegen. Dazu kommen einmalig ${money(fees.serviceFee)} Servicegebühr. Du zahlst beides zusammen über BringMove. ${CHECKED_TEXT}`}</Info>
        </>}
      {order.status === 'open' && <LinkBtn label="Anfrage zurückziehen" color={C.red} onPress={() => setCancel(true)} />}
      <Sheet visible={!!pick} onClose={() => { setPick(null); setConsent(false); }} title="Buchung abschließen" actions={<>
        {locked ? <ContactCheck me={me} what="zu buchen" onOpen={() => setPick(null)} /> : <WithdrawalCheck on={consent} onChange={setConsent} />}
        <Button label="Zahlungspflichtig buchen" onPress={accept} loading={busy} why={consent || locked ? null : 'Setze zuerst den Haken oben.'} disabled={!consent || locked} /><Button label="Abbrechen" kind="link" onPress={() => { setPick(null); setConsent(false); }} /></>}>
        {pick && <><T>{pick.driver.name} holt deinen Gegenstand <T w="bold">{order.window.label}</T> ab.</T>
          {!!pick.helpers && <T w="semibold" center color={C.navy}>{helpersIncl(pick.helpers)}</T>}
          <CarryLine wanted={pick.carryWanted} pledge={pick.carryTo} />
          <PriceBreakdown total={pick.price} partner={pick.driver.company ?? pick.driver.name} methods={pick.driver.payMethods} atPickup={!!order.recipient} />
          <T size={13} color={C.muted}>{fees.direct ? 'Mit der Buchung werden Adresse und Kontakt freigegeben. Andere Angebote werden automatisch abgelehnt. Bis zur Abholung kannst du kostenlos stornieren. ' : `Du bezahlst den Gesamtpreis beim Buchen. Der Anteil des Kuriers wird erst freigegeben, wenn die Übergabe mit deinem Übergabe-Code bestätigt ist. Mit der bezahlten Buchung werden Adresse und Kontakt freigegeben. Andere Angebote werden automatisch abgelehnt. Stornierst du vor der Abholung, bekommst du den vollen Betrag zurück. `}{termsLive ? 'Mit „Zahlungspflichtig buchen“ akzeptierst du die AGB.' : ''}</T>
          </>}
      </Sheet>
      <CancelSheet order={order} visible={cancel} onClose={() => setCancel(false)} />
    </Screen>
  );
}
