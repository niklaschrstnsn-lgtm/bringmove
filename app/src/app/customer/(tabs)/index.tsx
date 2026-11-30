/* Kunden-Startseite – zeigt je nach Auftragsstatus die passende nächste Aufgabe */
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chip, H1, HeaderMain, Icon, IconFill, Info, LinkBtn, MapSvg, NumSteps, Screen, SectionHeader, Sheet, Soft, Stars, StatusSteps, T, Task, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { useNow, useOrders } from '@/lib/hooks';
import { FadeIn } from '@/components/anim';
import { useQuery } from '@tanstack/react-query';
import { get, type Order, type Track } from '@/lib/api';
import { ago, dmy, firstName, hm, money, rating, theItem, DISTRICTS } from '@/lib/format';

export function HowItWorks({ collapsible }: { collapsible?: boolean }) {
  const [open, setOpen] = useState(!collapsible);
  return (
    <Soft style={{ paddingVertical: 14, gap: 14 }}>
      <Pressable disabled={!collapsible} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconFill name="info" size={22} /><T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>So funktioniert BringMove</T>{collapsible && <Icon name={open ? 'up' : 'down'} size={20} />}
      </Pressable>
      {open && <NumSteps small labels={['Fahrer machen\nAngebote', 'Du\nvergleichst', 'Du\nentscheidest']} done={2} />}
    </Soft>
  );
}
export function HeroCard({ onPress }: { onPress: () => void }) {
  return (
    <Card style={{ overflow: 'hidden' }}>
      <Image source={require('@/assets/images/products/hero.jpg')} style={{ width: '100%', height: 172 }} resizeMode="cover" />
      <View style={{ padding: 16, gap: 6 }}>
        <T w="bold" size={21} color={C.navy}>Neuen Transport anfragen</T><T color={C.muted}>Dein Gegenstand soll abgeholt werden?</T>
        <Button label="Transport anfragen" onPress={onPress} style={{ marginTop: 12 }} />
        <T size={13} color={C.muted} center style={{ marginTop: 4 }}>Unverbindlich anfragen und{'\n'}Fahrerangebote vergleichen.</T>
      </View>
    </Card>
  );
}
function CompactNew({ withImage }: { withImage?: boolean }) {
  const go = () => router.push('/customer/request');
  if (withImage) return (
    <Card style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}>
      <Thumb local="sesselbig" size={110} h={112} />
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={16} color={C.navy}>Neuen Transport anfragen</T><T size={13.5} style={{ marginBottom: 8 }}>Dein Gegenstand soll abgeholt werden?</T><Button small label="Transport anfragen" onPress={go} /></View>
    </Card>
  );
  return <Card padded style={{ alignItems: 'center', gap: 4 }}><T w="bold" size={18} color={C.navy}>Neuen Transport anfragen</T><T color={C.muted}>Dein Gegenstand soll abgeholt werden?</T><Button label="Transport anfragen" onPress={go} style={{ marginTop: 10, alignSelf: 'stretch' }} /></Card>;
}
export function PastCard({ o, again }: { o: Order; again?: boolean }) {
  return (
    <Card onPress={() => router.push(`/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 16, padding: 12 }}>
      <Thumb uri={o.image} size={104} />
      <View style={{ flex: 1, gap: 4 }}>
        <T w="bold" size={18} color={C.navy}>{o.title}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="cal" size={16} /><T size={14}>{dmy(o.times.delivered ?? o.times.cancelled ?? o.createdAt)}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="route" size={16} /><T size={14} style={{ flex: 1 }}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
        {o.driver && <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="users" size={16} /><T size={14}>{o.driver.name}</T></View>}
        <Chip label={o.status === 'delivered' ? 'Abgeschlossen' : o.status === 'expired' ? 'Abgelaufen' : 'Storniert'} tone={o.status === 'delivered' ? 'green' : 'grey'} />
        {o.myRating && <Stars value={o.myRating.stars} size={17} />}
        {again && <Pressable onPress={() => router.push({ pathname: '/customer/request', params: { from: o.id } })}><T w="semibold" size={13.5} color={C.blue} style={{ textDecorationLine: 'underline' }}>Ähnlichen Transport erneut anfragen</T></Pressable>}
      </View>
    </Card>
  );
}
function ProtectInfo({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)}><Info onClose={onClose}><T w="semibold" size={16} color={C.navy}>So schützt BringMove{'\n'}deine Übergabe</T></Info></Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="So schützt BringMove deine Übergabe" actions={<Button label="Verstanden" onPress={() => setOpen(false)} />}>
        {([['shield', 'Geprüfte Fahrer', 'Ausweis, Live-Selfie und Fahrzeug werden geprüft.'], ['lock', 'Abholcode', 'Der Verkäufer bestätigt die Abholung mit seinem 6-stelligen Code.'], ['camera', 'Pflichtfotos', 'Bei Abholung und Lieferung dokumentiert der Fahrer den Zustand.'], ['check', 'Übergabecode', 'Du zeigst deinen Code erst, wenn du den Gegenstand geprüft hast.'], ['headset', 'Support', 'Bei Problemen meldest du den Fall direkt in der App.']] as const).map(([i, t, x]) => (
          <View key={t} style={{ flexDirection: 'row', gap: 12, paddingVertical: 4 }}><Icon name={i} size={24} color={C.blue} /><View style={{ flex: 1 }}><T w="bold" color={C.navy}>{t}</T><T>{x}</T></View></View>
        ))}
      </Sheet>
    </>
  );
}

function ActiveBlock({ o }: { o: Order }) {
  const d = o.driver;
  const delayTask = o.delay?.status === 'pending' && d ? (
    <Task icon="clock" title={`${d.name} verspätet sich`} text={`Neue Ankunftszeit: ${o.delay.time} Uhr statt ${o.window.slot} Uhr${o.delay.reason ? `\nGrund: ${o.delay.reason}` : ''}`}>
      <Button label="Antworten" onPress={() => router.push(`/customer/delay/${o.id}`)} style={{ marginTop: 8 }} />
    </Task>) : null;
  if (o.status === 'open' && o.reopened) return <>
    <Task title={'Fahrer hat storniert –\ndeine Anfrage ist wieder offen'} text={o.offerCount ? `Für deinen ${theItem(o.title)} ist noch ${o.offerCount} gültiges Angebot verfügbar.` : 'Fahrer in deiner Nähe wurden erneut informiert. Neue Angebote erscheinen hier.'}>
      {o.offerCount > 0 && <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${o.id}`)} style={{ marginTop: 8 }} />}
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
    </Task>
    <Card onPress={() => router.push(`/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 14, padding: 12 }}>
      <Thumb uri={o.image} size={104} /><View style={{ flex: 1, gap: 6 }}><T w="bold" size={19} color={C.navy}>{o.title}</T><Chip label="Wieder offen" tone="blue" dot /><T size={14.5}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
    </Card>
  </>;
  if (o.status === 'open' && o.offerCount > 0) return <>
    <Task icon="alert" title={'Vergleiche deine\nFahrerangebote'} text={`Für deinen ${theItem(o.title)} ${o.offerCount === 1 ? 'ist 1 Angebot' : `sind ${o.offerCount} Angebote`} eingegangen.`}>
      <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${o.id}`)} style={{ marginTop: 8 }} />
    </Task>
    <CompactNew withImage />
    <T size={13} color={C.muted} center>Unverbindlich anfragen und{'\n'}Fahrerangebote vergleichen.</T>
  </>;
  if (o.status === 'open') return <>
    <CompactNew />
    <Card onPress={() => router.push(`/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}>
      <Thumb uri={o.image} size={104} />
      <View style={{ flex: 1, gap: 6 }}><Chip label="Warte auf Angebote" tone="blue" dot /><T w="bold" size={19} color={C.navy}>{o.title}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="clock" size={17} /><T>Anfrage {ago(o.createdAt)}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="users" size={17} /><T>0 Fahrerangebote bisher</T></View></View>
      <Icon name="right" size={20} />
    </Card>
    <HowItWorks collapsible />
  </>;
  if (o.status === 'confirmed' && d) return <>{delayTask}
    <Card padded style={{ gap: 12 }}>
      <View style={{ alignItems: 'center' }}><Chip label="Auftrag bestätigt" big /></View>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}><Thumb uri={o.image} size={108} h={96} />
        <View style={{ gap: 2 }}><T w="bold" size={21} color={C.navy}>{d.name}</T><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={d.rating ?? 0} size={17} /><T>{rating(d.rating)}</T></View><T w="bold" size={22} color={C.navy}>{money(o.price)}</T></View></View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <View style={{ flexDirection: 'row', gap: 14 }}><Icon name="clock" size={24} /><View><T w="medium" size={16}>Abholzeitfenster</T><T size={16}>{o.window.label}</T></View></View>
      <View style={{ flexDirection: 'row', gap: 14 }}><Icon name="pin" size={24} /><T size={16}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
      <Button label="Auftrag ansehen" onPress={() => router.push(`/customer/order/${o.id}`)} />
      <LinkBtn icon="chat" label={`Nachricht an ${firstName(d.name)}`} onPress={() => router.push(`/chat/${encodeURIComponent(o.thread!)}`)} />
    </Card>
  </>;
  if (o.status === 'at_pickup' && d) return <>{delayTask}
    <Card padded><StatusSteps labels={['Bestätigt', 'Abholung', 'Unterwegs', 'Zustellung']} current={1} /></Card>
    <Soft style={{ flexDirection: 'row', gap: 14 }}><Icon name="car" size={30} /><View style={{ flex: 1, gap: 4 }}><T w="bold" size={18} color={C.navy}>{d.name} ist am Abholort</T><T>Der Verkäufer bestätigt die Abholung mit seinem Code, {firstName(d.name)} macht Pflichtfotos.</T></View></Soft>
    <Card onPress={() => router.push(`/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 14, padding: 12 }}><Thumb uri={o.image} size={104} />
      <View style={{ flex: 1, gap: 6 }}><T w="bold" size={19} color={C.navy}>{o.title}</T><T>{o.pickup.district} →{'\n'}{o.drop.district}</T><T w="bold" size={19} color={C.navy}>{money(o.price)}</T></View></Card>
  </>;
  if (o.status === 'in_transit') return <TransitCard o={o} />;
  if (o.status === 'at_dropoff' && d) return (
    <Task title="Übergabe bestätigen" text={`${d.name} ist am Lieferort.`}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 8 }}>{Array.from({ length: 6 }).map((_, i) => <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.navy }} />)}</View>
      <Button label="Code anzeigen" onPress={() => router.push(`/customer/code/${o.id}`)} />
      <Info plain><T size={14}>Zeige den Code erst, wenn du deinen Gegenstand geprüft hast.</T></Info>
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
    </Task>
  );
  return null;
}
function TransitCard({ o }: { o: Order }) {
  const t = useQuery({ queryKey: ['track', o.id], queryFn: () => get<Track>(`/orders/${o.id}/track`), refetchInterval: 10000 });
  return (
    <View style={{ backgroundColor: C.soft, borderRadius: 18, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center', paddingTop: 16 }}><Icon name="truck" size={34} color={C.blue} /><T w="bold" size={21} color={C.navy}>Lieferung unterwegs</T></View>
      <T center style={{ marginTop: 6 }}>Ankunft voraussichtlich</T>
      <T w="extrabold" size={34} color={C.navy} center style={{ lineHeight: 40 }}>{t.data?.eta ? `${hm(t.data.eta)} Uhr` : '…'}</T>
      <Pressable onPress={() => router.push(`/customer/track/${o.id}`)} style={{ marginVertical: 12 }}><MapSvg progress={t.data?.progress ?? 0.3} /></Pressable>
      <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><Button label="Live-Standort anzeigen" onPress={() => router.push(`/customer/track/${o.id}`)} /></View>
    </View>
  );
}

export default function CustomerHome() {
  const { token, me, draft } = useSession();
  const active = useOrders('active', !!token && me?.role === 'customer');
  const past = useOrders('past', !!token && me?.role === 'customer');
  const [hideInfo, setHideInfo] = useState(false);
  const now = useNow();
  const request = () => {
    if (token && me && me.registration.done < 3) { router.push('/customer/verify'); return; }
    router.push('/customer/request');
  };

  if (!token) return (
    <Screen header={<HeaderMain role="customer" />}>
      <View style={{ gap: 10, paddingTop: 6 }}><H1>Willkommen bei{'\n'}BringMove!</H1><T size={16}>Dein Gegenstand. Ein Fahrer aus Darmstadt.{'\n'}Fahrer machen dir Angebote, du wählst aus.</T></View>
      {draft ? <>
        <Card style={{ overflow: 'hidden' }}>
          <View style={{ backgroundColor: C.greenBg, flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, paddingHorizontal: 16 }}><IconFill name="ok" size={24} color={C.green} /><T w="bold" size={17} color={C.green}>Deine Anfrage ist gespeichert</T></View>
          <View style={{ flexDirection: 'row', gap: 16, padding: 16, alignItems: 'center' }}><Thumb uri={draft.photos?.[0]?.url} size={108} h={96} />
            <View style={{ flex: 1 }}><T w="bold" size={21} color={C.navy}>{draft.title}</T><T>{DISTRICTS[draft.pickupZip] ?? 'Darmstadt'} →{'\n'}{DISTRICTS[draft.dropZip] ?? 'Darmstadt'}</T></View></View>
          <T center style={{ paddingHorizontal: 16 }}>Zum Veröffentlichen melde dich an.{'\n'}Deine Angaben bleiben erhalten.</T>
          <View style={{ padding: 14 }}><Button label="Anmelden und veröffentlichen" onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} /></View>
        </Card>
        <LinkBtn label="Anfrage weiter bearbeiten" onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} />
      </> : <HeroCard onPress={request} />}
      <HowItWorks />
      <LinkBtn icon="wheel" label="Du möchtest fahren? Zum Fahrerbereich" onPress={() => router.push('/driver/welcome')} size={15} />
    </Screen>
  );
  if (!me) return <Screen header={<HeaderMain role="customer" />}><View /></Screen>;

  const o = active.data?.[0];
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const lastPast = past.data?.[0];
  const greeting = (
    <View style={{ gap: 6, paddingTop: 6 }}><H1>Hallo, {me.firstName}!</H1><T w="medium" size={20} color={C.navy} style={{ lineHeight: 25 }}>Was möchtest du heute transportieren lassen?</T>
      <T size={16} color={C.muted} style={{ marginTop: 4 }}>Geprüfte Fahrer aus Darmstadt bringen deine Sachen zu dir.</T></View>
  );
  const infoBox = !hideInfo ? <ProtectInfo onClose={() => setHideInfo(true)} /> : null;

  return (
    <Screen header={<HeaderMain role="customer" />} onRefresh={refreshAll}>
      {greeting}
      {me.registration.done < 3 ? <>
        <Soft style={{ alignItems: 'center', gap: 10 }}>
          <IconFill name="info" size={26} /><T w="bold" size={18} color={C.navy}>Registrierung abschließen</T>
          <T center>Bestätige noch deine Identität,{'\n'}damit du Transporte anfragen kannst.</T>
          <View style={{ width: '80%' }}><NumSteps labels={['', '', '']} done={me.registration.done - 1} /></View>
          <T size={13} color={C.muted}>{me.registration.done} von 3 Schritten erledigt</T>
          <Button label="Jetzt abschließen" onPress={() => router.push('/customer/verify')} />
        </Soft>
        <Card padded style={{ gap: 12 }}><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="truck" size={34} color={C.blue} /><View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Neuen Transport anfragen</T><T size={13.5}>Dein Gegenstand soll abgeholt werden?</T></View></View>
          <Button label="Transport anfragen" onPress={request} /></Card>
        <HowItWorks />
      </> : o ? <>
        {o.status === 'at_dropoff' && infoBox}
        <FadeIn key={o.status + (o.offerCount > 0 ? 'o' : '') + (o.delay?.status ?? '')} style={{ gap: 14 }}><ActiveBlock o={o} /></FadeIn>
        {o.status === 'at_dropoff' && lastPast && <><SectionHeader title="Vergangene Aufträge" action="Alle anzeigen" onAction={() => router.push('/customer/past')} /><PastCard o={lastPast} /></>}
      </> : unrated ? <>
        <Task title={`Wie war dein Transport\nmit ${unrated.driver?.name}?`} text={`${unrated.title} wurde zugestellt. Deine Bewertung hilft anderen Kunden.`}>
          <Button label="Jetzt bewerten" onPress={() => router.push(`/customer/rate/${unrated.id}`)} style={{ marginTop: 8 }} />
        </Task>
        <CompactNew />
        {lastPast && <><SectionHeader title="Vergangene Aufträge" action="Alle anzeigen" onAction={() => router.push('/customer/past')} /><PastCard o={lastPast} /></>}
      </> : <>
        <HeroCard onPress={request} />
        {lastPast ? <>{infoBox}<SectionHeader title="Vergangene Aufträge" action="Alle anzeigen" onAction={() => router.push('/customer/past')} /><PastCard o={lastPast} /></>
          : <Soft style={{ alignItems: 'center', gap: 6 }}><Icon name="box" size={44} color="#3C4D80" /><T w="bold" size={18} color={C.navy}>Noch keine aktiven Aufträge</T><T color={C.muted} center>Sobald du einen Transport anfragst,{'\n'}siehst du ihn hier.</T></Soft>}
      </>}
    </Screen>
  );
}
