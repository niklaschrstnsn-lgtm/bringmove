/*
 * BringMove-Startseite: Landingpage und zentraler Einstieg.
 * Gäste: Lieferung buchen · Als Kunde / Fahrer registrieren · Anmelden · Fahrerwerbung · Hilfe
 * Angemeldete Kunden: Lieferung buchen · nächste Aufgabe · laufende Aufträge · Fahrerwerbung · Hilfe
 * Alle Aktionen nutzen die bestehenden Abläufe (/customer/request, /register, /login, /help).
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Icon, IconFill, NumSteps, Sheet, T, Task, Thumb, ToastView } from './ui';
import { FadeIn } from './anim';
import { BookButton, DriverPromo, HelpCard, Hero, LoginBlock, MenuSheet, RegisterCards, RunningOrders, Section, Steps, useMenu } from './Start';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { useNow, useOrders } from '@/lib/hooks';
import { DISTRICTS, firstName, greeting } from '@/lib/format';
import { get, type Listing, type Order } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { ListingCard } from './ListingCard';

/** Fahrer mit Festpreis: Vorschau der ersten Angebote, sonst nur der Einstieg */
function ListingsPreview() {
  const q = useQuery({ queryKey: ['listings', ''], queryFn: () => get<Listing[]>('/listings') });
  const list = q.data ?? [];
  const entry = (
    <Card onPress={() => router.push('/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Fahrer mit Festpreis</T><T size={13.5} color={C.muted}>{list.length ? `${list.length} Angebot${list.length === 1 ? '' : 'e'} – direkt buchen oder anschreiben` : 'Direkt buchen oder vorher anschreiben'}</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
  if (!list.length) return entry;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={19} color={C.navy}>Fahrer mit Festpreis</T>
        {list.length > 2 && <T w="semibold" size={14} color={C.blue} onPress={() => router.push('/listings')}>Alle {list.length} anzeigen</T>}
      </View>
      {list.slice(0, 2).map(l => <ListingCard key={l.id} l={l} onPress={() => router.push(`/listings/${l.id}`)} />)}
    </View>
  );
}

const BG = '#F5F8FE';

/** Die eine Aufgabe, die der Kunde gerade erledigen sollte (falls vorhanden) */
function NextTask({ active, unrated }: { active: Order[]; unrated?: Order }) {
  const delay = active.find(o => o.delay?.status === 'pending' && o.driver);
  if (delay) return <Task icon="clock" title={`${delay.driver!.name} verspätet sich`} text={`Neue Ankunftszeit: ${delay.delay!.time} Uhr statt ${delay.window.slot} Uhr`}><Button label="Antworten" onPress={() => router.push(`/customer/delay/${delay.id}`)} style={{ marginTop: 8 }} /></Task>;
  const drop = active.find(o => o.status === 'at_dropoff' && o.driver);
  if (drop) return (
    <Task title="Übergabe bestätigen" text={`${drop.driver!.name} ist am Lieferort. Zeige den Code erst, wenn du deinen Gegenstand geprüft hast.`}>
      <Button label="Code anzeigen" onPress={() => router.push(`/customer/code/${drop.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
  const reopened = active.find(o => o.status === 'open' && o.reopened);
  if (reopened) return (
    <Task title={'Fahrer hat storniert –\ndeine Anfrage ist wieder offen'} text={reopened.offerCount ? `Für „${reopened.title}“ ${reopened.offerCount === 1 ? 'ist noch 1 gültiges Angebot' : `sind noch ${reopened.offerCount} gültige Angebote`} verfügbar.` : 'Fahrer in deiner Nähe wurden erneut informiert.'}>
      {reopened.offerCount > 0 && <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${reopened.id}`)} style={{ marginTop: 8 }} />}
    </Task>
  );
  const offers = active.find(o => o.status === 'open' && o.offerCount > 0);
  if (offers) return (
    <Task icon="alert" title={'Vergleiche deine\nFahrerangebote'} text={`Für „${offers.title}“ ${offers.offerCount === 1 ? 'ist 1 Angebot' : `sind ${offers.offerCount} Angebote`} eingegangen.`}>
      <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${offers.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
  if (unrated?.driver) return (
    <Task title={`Wie war dein Transport\nmit ${unrated.driver.name}?`} text={`${unrated.title} wurde zugestellt. Deine Bewertung hilft anderen Kunden.`}>
      <Button label="Jetzt bewerten" onPress={() => router.push(`/customer/rate/${unrated.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
  return null;
}

export function StartPage() {
  const { token, me, draft, logout } = useSession();
  const insets = useSafeAreaInsets();
  const menu = useMenu();
  const loggedIn = !!token && me?.role === 'customer';
  const active = useOrders('active', loggedIn);
  const past = useOrders('past', loggedIn);
  const now = useNow();
  const [driverInfo, setDriverInfo] = useState(false);

  const book = () => {
    if (loggedIn && me!.registration.done < 3) { router.push('/customer/verify'); return; }
    router.push('/customer/request'); // Gäste: bestehender Buchungsablauf mit Anmeldung am Ende
  };
  const becomeDriver = () => (loggedIn ? setDriverInfo(true) : router.push({ pathname: '/register', params: { role: 'driver' } }));
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 + (loggedIn ? 0 : insets.bottom) }} showsVerticalScrollIndicator={false}>
        <Hero onMenu={menu.show} greeting={loggedIn ? greeting(now, me!.firstName) : undefined} />
        <Steps />
        <Section>
          <View style={{ height: 6 }} />
          <FadeIn delay={250}><BookButton onPress={book} /></FadeIn>
          <FadeIn delay={290}><ListingsPreview /></FadeIn>

          {/* Gast: gespeicherter Entwurf aus dem Buchungsablauf */}
          {!loggedIn && draft && (
            <Card style={{ overflow: 'hidden' }}>
              <View style={{ backgroundColor: C.greenBg, flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, paddingHorizontal: 16 }}><IconFill name="ok" size={22} color={C.green} /><T w="bold" size={16} color={C.green}>Deine Anfrage ist gespeichert</T></View>
              <View style={{ flexDirection: 'row', gap: 14, padding: 14, alignItems: 'center' }}>
                <Thumb uri={draft.photos?.[0]?.local ?? draft.photos?.[0]?.url} size={72} />
                <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{draft.title || 'Dein Gegenstand'}</T><T size={13.5}>{DISTRICTS[draft.pickupZip] ?? 'Darmstadt'} → {DISTRICTS[draft.dropZip] ?? 'Darmstadt'}</T></View>
              </View>
              <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 4 }}>
                <Button label="Anmelden und veröffentlichen" onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} />
                <Button label="Anfrage weiter bearbeiten" kind="link" onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} />
              </View>
            </Card>
          )}

          {!loggedIn ? <>
            <FadeIn delay={330}><RegisterCards /></FadeIn>
            <FadeIn delay={400}><LoginBlock /></FadeIn>
          </> : <>
            {me!.registration.done < 3 && (
              <Card padded style={{ alignItems: 'center', gap: 10, backgroundColor: C.soft, borderColor: '#D6E2FB' }}>
                <IconFill name="info" size={26} /><T w="bold" size={18} color={C.navy}>Registrierung abschließen</T>
                <T center>Bestätige noch deine Identität,{'\n'}damit du Transporte anfragen kannst.</T>
                <View style={{ width: '80%' }}><NumSteps labels={['', '', '']} done={me!.registration.done - 1} /></View>
                <T size={13} color={C.muted}>{me!.registration.done} von 3 Schritten erledigt</T>
                <Button label="Jetzt abschließen" onPress={() => router.push('/customer/verify')} style={{ alignSelf: 'stretch' }} />
              </Card>
            )}
            <NextTask active={active.data ?? []} unrated={unrated} />
            <RunningOrders orders={active.data ?? []} />
          </>}

          <FadeIn delay={470}><DriverPromo onPress={becomeDriver} /></FadeIn>
          <HelpCard />
          {!loggedIn && <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', marginTop: 4 }}><Icon name="shield" size={16} color={C.muted} /><T size={13} color={C.muted}>Geprüfte Fahrer · Codes bei Abholung und Übergabe</T></View>}
        </Section>
      </ScrollView>
      <MenuSheet open={menu.open} onClose={menu.hide} onBook={book} />
      <Sheet visible={driverInfo} onClose={() => setDriverInfo(false)} title="Als Fahrer loslegen"
        actions={<><Button label="Fahrerkonto anlegen" onPress={async () => { setDriverInfo(false); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label="Abbrechen" kind="link" onPress={() => setDriverInfo(false)} /></>}>
        <T>Fahrer nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me?.firstName ?? '')} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
      <ToastView />
    </View>
  );
}
