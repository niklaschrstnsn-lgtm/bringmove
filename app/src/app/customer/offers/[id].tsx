import { useState } from 'react';
import { PriceBreakdown, WithdrawalCheck } from '@/components/Legal';
import { MODE_ICON, vehicleText } from '@/components/Modes';
import { useTermsLive } from '@/lib/legal';
import { PushCard } from '@/components/PushCard';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, ErrorText, HeaderSub, Icon, Info, LinkBtn, Loading, Screen, Sheet, Stars, T, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { CHECKED_TEXT, useFees } from '@/lib/fees';
import { ContactCheck, contactOpen } from '@/components/ContactCheck';
import { useMe, useSession } from '@/lib/session';
import { openMollie } from '@/lib/mollie';
import { useAction, useOffers, useOrder } from '@/lib/hooks';
import { post, type Offer } from '@/lib/api';
import { money, rating, helpersIncl } from '@/lib/format';

export default function Offers() {
  const termsLive = useTermsLive();
  const { id, accept: acceptParam } = useLocalSearchParams<{ id: string; accept?: string }>();
  const o = useOrder(id), offers = useOffers(id);
  const { run, busy, error, setError } = useAction();
  const fees = useFees();
  const me = useMe();
  const { showToast } = useSession();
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
    // Mit Mollie kommt eine Bezahlseite zurück: dorthin weiter, bestätigt wird erst nach der Zahlung (Rückkehrseite /customer/pay)
    const r = await run(() => post<{ checkoutUrl?: string }>(`/orders/${id}/offers/${pick!.id}/accept`, { withdrawalConsent: true }));
    if (!r) return; // Fehler bleibt im Fenster sichtbar
    setPick(null); setConsent(false);
    // Erst das Fenster zu Ende schließen lassen, sonst bleibt es im Browser über der nächsten Seite stehen
    if (r.checkoutUrl) { const url = r.checkoutUrl; setTimeout(() => openMollie(url), 350); return; }
    { showToast({ title: 'Auftrag bestätigt', text: 'Du findest alle Details unter „Auftrag ansehen“.' }); router.dismissTo('/customer'); }
  };
  return (
    <Screen header={<HeaderSub title="Kurierangebote" />}>
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}><Thumb uri={order.image} size={104} />
        <View style={{ flex: 1, gap: 6 }}><T w="bold" size={19} color={C.navy}>{order.title}</T><T>{order.pickup.district} →{'\n'}{order.drop.district}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}><Icon name="clock" size={16} /><T size={14} style={{ flex: 1 }}>{order.window.label}</T></View></View></Card>
      {order.status !== 'open' ? <Info>Für diese Anfrage wurde bereits ein Angebot angenommen.</Info>
        : !list.length ? <><Empty icon="users" title="Noch keine Angebote" text={'Kuriere in deiner Nähe wurden informiert.\nNeue Angebote erscheinen hier.'} /><PushCard variant="prompt" text="Wir sagen dir sofort Bescheid, sobald ein Kurier ein Angebot macht." /></>
        : <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={19} color={C.navy}>{list.length} Angebot{list.length > 1 ? 'e' : ''}</T><T size={13} color={C.muted}>Günstigstes zuerst</T></View>
          {list.map((f, i) => (
            <Card key={f.id} style={{ padding: 14, gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Avatar initials={f.driver.initials} uri={f.driver.avatarUrl} />
                <View style={{ flex: 1, gap: 3 }}><T w="bold" size={18} color={C.navy}>{f.driver.name}</T>
                  {f.driver.company && <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icon name="truck" size={15} color={C.blue} /><T w="semibold" size={13} color={C.blue}>{f.driver.company}</T></View>}
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/reviews/${f.driver.id}`)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={f.driver.rating ?? 0} size={15} /><T size={14}>{f.driver.rating ? rating(f.driver.rating) : 'Neu'} · {f.driver.rides} Lieferungen</T></Pressable>
                  <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icon name={MODE_ICON[f.mode ?? 'car']} size={15} color={C.muted} /><T size={13} color={C.muted}>{vehicleText(f.driver, f.mode)}</T>{i === 0 && list.length > 1 && <T w="bold" size={13} color={C.green}> · Günstigstes Angebot</T>}</View></View>
                <View style={{ alignItems: 'flex-end' }}><T w="extrabold" size={24} color={C.navy}>{money(f.deliveryPrice ?? f.price)}</T>
                  {f.kind && <T w="semibold" size={12.5} color={f.kind === 'counter' ? C.muted : C.green}>{f.kind === 'accept' ? 'Zu deinem Wunschpreis' : 'Gegenangebot'}</T>}
                  {!!f.helpers && <T w="semibold" size={13} color={C.navy}>{helpersIncl(f.helpers)}</T>}</View>
              </View>
              {f.driver.bio ? <Pressable accessibilityRole="button" accessibilityLabel={`Profil von ${f.driver.name}`} onPress={() => router.push(`/reviews/${f.driver.id}`)}><T size={14} color={C.ink} numberOfLines={2}>„{f.driver.bio}“</T></Pressable> : null}
              {f.helpers < f.requestedHelpers && <Info tone="grey" icon="alert">{f.helpers ? `Nur ${f.helpers} statt ${f.requestedHelpers} gewünschter Helfer.` : `Ohne Helfer – du hattest ${f.requestedHelpers} gewünscht.`}</Info>}
              <Button label="Angebot wählen" onPress={() => setPick(f)} />
            </Card>
          ))}
          <Info>{`Das sind die Lieferpreise, die Kuriere selbst festlegen. Dazu kommen einmalig ${money(fees.serviceFee)} Servicegebühr. Du zahlst beides zusammen über BringMove. ${CHECKED_TEXT}`}</Info>
        </>}
      {order.status === 'open' && <LinkBtn label="Anfrage zurückziehen" color={C.red} onPress={() => setCancel(true)} />}
      <Sheet visible={!!pick} onClose={() => { setPick(null); setConsent(false); setError(null); }} title="Buchung abschließen" actions={<>
        {locked ? <ContactCheck me={me} what="zu buchen" onOpen={() => setPick(null)} /> : <WithdrawalCheck on={consent} onChange={setConsent} />}
        <ErrorText>{error}</ErrorText>
        <Button label="Zahlungspflichtig buchen" onPress={accept} loading={busy} disabled={!consent || locked} /><Button label="Abbrechen" kind="link" onPress={() => { setPick(null); setConsent(false); }} /></>}>
        {pick && <><T>{pick.driver.name} holt deinen Gegenstand <T w="bold">{order.window.label}</T> ab.</T>
          {!!pick.helpers && <T w="semibold" center color={C.navy}>{helpersIncl(pick.helpers)}</T>}
          <PriceBreakdown total={pick.price} partner={pick.driver.company ?? pick.driver.name} />
          <T size={13} color={C.muted}>{`Du bezahlst den Gesamtpreis beim Buchen. Der Anteil des Kuriers wird erst freigegeben, wenn die Übergabe mit deinem PIN bestätigt ist. Mit der bezahlten Buchung werden Adresse und Kontakt freigegeben. Andere Angebote werden automatisch abgelehnt. Stornierst du vor der Abholung, bekommst du den vollen Betrag zurück. `}{termsLive ? 'Mit „Zahlungspflichtig buchen“ akzeptierst du die AGB.' : ''}</T>
          </>}
      </Sheet>
      <Sheet visible={cancel} onClose={() => setCancel(false)} title="Anfrage zurückziehen?" actions={<><Button label="Zurückziehen" kind="danger" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${id}/cancel`), { title: 'Anfrage zurückgezogen' })) router.dismissTo('/customer'); setCancel(false); }} /><Button label="Abbrechen" kind="link" onPress={() => setCancel(false)} /></>}>
        <T>Alle Kurierangebote verfallen.</T>
      </Sheet>
    </Screen>
  );
}
