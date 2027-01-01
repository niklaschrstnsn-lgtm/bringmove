/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (Punkt „Start“).
 * Vorlage des Eigentümers (31.12.2026): weißer Kopf, „Wie können wir dir helfen?“, eine Leiste (OneBar) und Beispiele. Darunter wie bisher
 * Aufgabe, vier Kacheln, laufende Aufträge, Neues in der Nähe und „Entdecken“ (Wunsch Eigentümer: sonst ist die Seite zu leer).
 */
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Bell, Button, Card, Icon, IconFill, LinkBtn, Screen, Sheet, T, Task } from './ui';
import { HomeMenu } from './HomeMenu';
import { MeButton } from './MeButton';
import { OneBar } from './OneBar';
import { DraftCard } from './DraftCard';
import { SavedDrafts } from './SavedDrafts';
import { PickupCodeReminder, useCodeToSend } from './PickupCode';
import { Logo, runningInfo } from './Start';
import { HomeHead, HomeNow, HomeRows, HomeTiles } from './HomeParts';
import { type IconName } from './Icon';
import { useGroupsLive } from '@/lib/groups';
import { useMarketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import { sitesLive } from '@/lib/local';
import { useServicesLive } from '@/lib/services';
import { C, line } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
import { NearbySection } from '@/components/Nearby';
import { ServiceNow } from '@/components/ServiceParts';
import { AdSlot } from '@/components/AdSlot';
import { InstallCard } from '@/components/InstallCard';
import { useNow, useOrders } from '@/lib/hooks';
import { firstName } from '@/lib/format';
import { type Order } from '@/lib/api';

/** Die eine Aufgabe, die der Kunde gerade erledigen sollte (falls vorhanden) */
export function NextTask({ active, unrated }: { active: Order[]; unrated?: Order }) {
  const codeToSend = useCodeToSend();
  const issue = active.find(o => o.issue && !o.issue.resolved);
  if (issue) return (
    <Task icon="alert" title={issue.issue!.stage === 'pickup' ? 'Abholung war nicht möglich' : 'Übergabe war nicht möglich'} text={`${issue.title}: ${issue.issue!.label}. Wähle einen neuen Termin.`}>
      <Button label="Ansehen" onPress={() => router.push(`/customer/order/${issue.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
  const delay = active.find(o => o.delay?.status === 'pending' && o.driver);
  if (delay) return <Task icon="clock" title={`${delay.driver!.name} verspätet sich`} text={`Neue Ankunftszeit: ${delay.delay!.time} Uhr statt ${delay.window.slot} Uhr`}><Button label="Antworten" onPress={() => router.push(`/customer/delay/${delay.id}`)} style={{ marginTop: 8 }} /></Task>;
  const drop = active.find(o => o.status === 'at_dropoff' && o.driver);
  if (drop) return (
    <Task title="Übergabe bestätigen" text={`${drop.driver!.name} ist am Lieferort. Zeige den Code erst, wenn du deinen Gegenstand geprüft hast.`}>
      <Button label="Code anzeigen" onPress={() => router.push(`/customer/code/${drop.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
  const code = active.find(codeToSend);
  if (code) return <PickupCodeReminder o={code} />;
  const reopened = active.find(o => o.status === 'open' && o.reopened);
  if (reopened) return (
    <Task title={'Kurier hat storniert –\ndeine Anfrage ist wieder offen'} text={reopened.offerCount ? `Für „${reopened.title}“ ${reopened.offerCount === 1 ? 'ist noch 1 gültiges Angebot' : `sind noch ${reopened.offerCount} gültige Angebote`} verfügbar.` : 'Kuriere in deiner Nähe wurden erneut informiert.'}>
      {reopened.offerCount > 0 && <Button label="Angebote vergleichen" onPress={() => router.push(`/customer/offers/${reopened.id}`)} style={{ marginTop: 8 }} />}
    </Task>
  );
  const offers = active.find(o => o.status === 'open' && o.offerCount > 0);
  if (offers) return (
    <Task icon="alert" title={'Vergleiche deine\nKurierangebote'} text={`Für „${offers.title}“ ${offers.offerCount === 1 ? 'ist 1 Angebot' : `sind ${offers.offerCount} Angebote`} eingegangen.`}>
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

/** Einstieg in die Transportanfrage: jede Kachel öffnet dieselbe Anfrage, passend vorausgewählt (?art=…, siehe request.tsx) */
const KINDS: { art: string; label: string; icon: IconName }[] = [
  { art: 'einzeln', label: 'Einzelner Gegenstand', icon: 'box' },
  { art: 'moebel', label: 'Möbel', icon: 'sofa' },
  { art: 'mehrere', label: 'Mehrere Sachen', icon: 'boxes' },
  { art: 'waren', label: 'Waren abholen', icon: 'store' },
];

/** Laufende Aufträge als ruhige Karten: Stand, Gegenstand, nächster Schritt */
function Running({ orders }: { orders: Order[] }) {
  if (!orders.length) return null;
  return <View style={{ gap: 10 }}>
    {orders.slice(0, 3).map(o => { const r = runningInfo(o); return <HomeNow key={o.id} icon={o.status === 'open' ? 'search' : 'truck'} kicker={r.label} title={o.title} text={r.info} action="Ansehen" onPress={() => router.push(r.to as any)} />; })}
    {orders.length > 3 && <LinkBtn label={`Alle ${orders.length} laufenden Aufträge`} size={15} onPress={() => router.push('/customer/orders')} />}
  </View>;
}

/** Weitere Bereiche: nur, was man schon nutzen kann (App-Test 25.12.2026: kein „Bald“ mehr vor dem Start) */
function Discover() {
  const { me } = useSession();
  const helpers = useServicesLive(), market = useMarketLive(), shops = shopsLive() || sitesLive(), groups = useGroupsLive() && !!me;
  const go = (to: string) => () => router.navigate(to as any);
  return <View><HomeHead title="Entdecken" /><HomeRows rows={[
    ...(helpers ? [{ icon: 'wrench' as const, label: 'Helfer & Handwerker', text: 'Möbelaufbau, Tragen, Garten', onPress: go('/helfer') }] : []),
    ...(groups ? [{ icon: 'box' as const, label: 'Meine Aufträge', onPress: go('/customer/orders') }] : []), // „Aufträge“ steht dann nicht in der Leiste (TabBar)
    ...(market ? [{ icon: 'store' as const, label: 'Marktplatz', onPress: go(marketPath(me)) }] : []),
    ...(shops ? [{ icon: 'tag' as const, label: 'Läden in deiner Nähe', onPress: go('/shops') }] : []),
    ...(groups ? [{ icon: 'team' as const, label: 'Gruppen aus deinem Ort', onPress: go('/customer/community') }] : []),
    { icon: 'truck' as const, label: 'Kurier-Angebote durchstöbern', onPress: () => router.push('/listings') },
  ]} /></View>;
}

/** Weißer Kopf wie in der Vorlage: Menü, Logo, Glocke, eigenes Bild; ohne Foto, damit die Leiste die Seite trägt */
function Top({ name }: { name: string }) {
  const insets = useSafeAreaInsets();
  return <View>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 6, paddingHorizontal: 10 }}>
      <HomeMenu role="customer" />
      <View style={{ flex: 1, alignItems: 'center' }}><Logo height={32} /></View>
      <Bell /><MeButton />
    </View>
    <View style={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 16, gap: 4 }}>
      <T w="medium" size={20} color={C.navy}>Hallo {name}!</T>
      <T accessibilityRole="header" w="bold" size={32} color={C.navy} style={{ lineHeight: 38, letterSpacing: -0.6 }}>Wie können wir dir helfen?</T>
      <T size={16} color={C.muted} style={{ marginTop: 4 }}>Schreib, sprich oder füge den Link einer Anzeige ein.</T>
    </View>
  </View>;
}

export function CustomerHome() {
  const { me, logout } = useSession();
  const active = useOrders('active', true);
  const past = useOrders('past', true);
  const now = useNow(60_000);
  // kurier=neu: aus dem Menü. kurier=1: im Kurierbereich angemeldet, die E-Mail gehört aber zu einem Kundenkonto (login.tsx, register.tsx)
  const { kurier } = useLocalSearchParams<{ kurier?: string }>();
  const driverInfo = !!kurier, own = kurier === '1', closeInfo = () => router.setParams({ kurier: undefined });
  if (!me) return null;
  const open = (params?: { title?: string; art?: string; ad?: string }) => {
    const pathname = me.registration.done < me.registration.steps ? '/customer/verify' as const : '/customer/request' as const;
    router.push(params ? { pathname, params } : pathname);
  };
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const running = active.data ?? [];

  return (
    <Screen bleed padded={false} gap={0} onRefresh={refreshAll}>
      <Top name={me.firstName} />
      <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 18 }}>
        <OneBar onRequest={open} />
        <DraftCard />

        {me.registration.done < me.registration.steps && (
          <Card onPress={() => router.push('/customer/verify')} accessibilityLabel="Registrierung abschließen" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: C.soft, borderColor: line('#D6E2FB') }}>
            <IconFill name="info" size={24} />
            <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>Registrierung abschließen</T><T size={13.5} color={C.muted}>Handynummer bestätigen · {me.registration.done} von {me.registration.steps} erledigt</T></View>
            <T w="semibold" size={14} color={C.blue}>Weiter</T><Icon name="right" size={18} color={C.blue} />
          </Card>
        )}

        <NextTask active={running} unrated={unrated} />
        <HomeTiles items={KINDS.map(k => ({ icon: k.icon, label: k.label, onPress: () => open({ art: k.art }) }))} />
        <Running orders={running} /><ServiceNow role="customer" />
        <InstallCard />
        <SavedDrafts />
        <AdSlot place="home" />
        <NearbySection />
        <Discover />
      </View>
      <Sheet visible={driverInfo} onClose={closeInfo} title={own ? 'Das ist dein Kundenkonto' : 'Als Kurier loslegen'}
        actions={<><Button label="Kurierkonto anlegen" onPress={async () => { closeInfo(); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label={own ? 'Als Kunde weiter' : 'Abbrechen'} kind="link" onPress={closeInfo} /></>}>
        {own && <T>Zu dieser E-Mail-Adresse gibt es schon ein Kundenkonto, deshalb bist du jetzt als Kunde angemeldet. Für dein Kurierkonto brauchst du eine andere E-Mail-Adresse.</T>}
        <T>Kuriere nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
    </Screen>
  );
}
