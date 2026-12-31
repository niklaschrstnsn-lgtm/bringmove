/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (Punkt „Start“).
 * Vorlage des Eigentümers (23.12.2026): Kopfzeile mit Menü, Logo und Glocke, schmales Darmstadt-Foto, weiße Fläche mit
 * Suchfeld. Seit 26.12.2026 (Vorschlag A) auf allen drei Startseiten gleich: nächste Aufgabe, vier Kacheln (öffnen dieselbe Anfrage),
 * laufende Aufträge, Neues in der Nähe, „Entdecken“. Sicherheit, Start-Region und „Selbst Kurier werden“ stehen im Menü.
 */
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, Icon, IconFill, LinkBtn, Screen, Sheet, T, Task } from './ui';
import { type IconName } from './Icon';
import { DraftCard } from './DraftCard';
import { WishBox } from './WishBox';
import { SavedDrafts } from './SavedDrafts';
import { PickupCodeReminder, useCodeToSend } from './PickupCode';
import { runningInfo } from './Start';
import { HomeHero, HomeSheet, homeCard } from './HomeHero';
import { HomeHead, HomeNow, HomeRows, HomeTiles } from './HomeParts';
import { splitAd } from '@/lib/adfill';
import { useGroupsLive } from '@/lib/groups';
import { C, F, line } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
import { useMarketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import { sitesLive } from '@/lib/local';
import { NearbySection } from '@/components/Nearby';
import { ServiceNow } from '@/components/ServiceParts';
import { useServicesLive } from '@/lib/services';
import { AdSlot } from '@/components/AdSlot';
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

/** Suchfeld: Bezeichnung eintippen → Transportanfrage öffnet sich mit diesem Gegenstand */
function RequestSearch({ onBook }: { onBook: (title: string) => void }) { // nimmt auch einen Anzeigen-Link
  const [text, setText] = useState('');
  const go = () => { onBook(text.trim()); setText(''); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, ...homeCard, backgroundColor: C.float, borderRadius: 28, minHeight: 56, paddingLeft: 18, paddingRight: 6 }}>
      <Icon name="search" size={22} color={C.blue} />
      <TextInput value={text} onChangeText={setText} onSubmitEditing={go} returnKeyType="go" maxLength={600} placeholder="Gegenstand oder Link einfügen" placeholderTextColor={C.muted} accessibilityLabel="Was soll transportiert werden?"
        style={[{ flex: 1, minWidth: 0, fontFamily: F.regular, fontSize: 16, color: C.ink, paddingVertical: 14 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="Anfrage starten"
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? C.fillDark : C.fill, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="arrow" size={20} color="#fff" />
      </Pressable>
    </View>
  );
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
  const book = (title = '') => { const ad = splitAd(title); open(ad ? { ad: ad.url } : title ? { title: title.slice(0, 80) } : undefined); };
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const running = active.data ?? [];

  return (
    <Screen bleed padded={false} gap={0} onRefresh={refreshAll}>
      <HomeHero greeting={`Hallo ${me.firstName}!`} title="Was soll transportiert werden?" role="customer" />
      <HomeSheet>
        <RequestSearch onBook={book} />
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
        <WishBox />
        <Running orders={running} /><ServiceNow role="customer" />
        <SavedDrafts />
        <AdSlot place="home" />
        <NearbySection />
        <Discover />
      </HomeSheet>
      <Sheet visible={driverInfo} onClose={closeInfo} title={own ? 'Das ist dein Kundenkonto' : 'Als Kurier loslegen'}
        actions={<><Button label="Kurierkonto anlegen" onPress={async () => { closeInfo(); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label={own ? 'Als Kunde weiter' : 'Abbrechen'} kind="link" onPress={closeInfo} /></>}>
        {own && <T>Zu dieser E-Mail-Adresse gibt es schon ein Kundenkonto, deshalb bist du jetzt als Kunde angemeldet. Für dein Kurierkonto brauchst du eine andere E-Mail-Adresse.</T>}
        <T>Kuriere nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
    </Screen>
  );
}
