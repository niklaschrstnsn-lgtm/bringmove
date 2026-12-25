/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (Punkt „Start“).
 * Vorlage des Eigentümers (23.12.2026): Kopfzeile mit Menü, Logo und Glocke, schmales Darmstadt-Foto, weiße Fläche mit
 * nächster Aufgabe, laufenden Aufträgen und der Liste „Transport anfragen“ (öffnet immer dieselbe Anfrage), dann Suchfeld, Sicherheit, Kurier-Angebote,
 * „Bald“-Bereiche und Start-Region als ruhige Listen.
 */
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Icon, IconFill, Screen, Sheet, T, Task } from './ui';
import { Glyph, type IconName } from './Icon';
import { Soon } from './Soon';
import { DraftCard } from './DraftCard';
import { SavedDrafts } from './SavedDrafts';
import { PickupCodeReminder, useCodeToSend } from './PickupCode';
import { RunningOrders } from './Start';
import { HOME_BG, HomeHero, HomeSheet, TrustCard } from './HomeHero';
import { ListingCard } from './ListingCard';
import { splitAd } from '@/lib/adfill';
import { C, F, R } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import { sitesLive } from '@/lib/local';
import { useNow, useOrders } from '@/lib/hooks';
import { firstName } from '@/lib/format';
import { get, type Listing, type Order } from '@/lib/api';

/** Einstieg Marktplatz (Kaufen & Verkaufen) */
export function MarketEntry() {
  const { me } = useSession();
  return (
    <Card onPress={() => router.navigate(marketPath(me) as any)} accessibilityLabel="Marktplatz" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <Icon name="tag" size={22} color={C.blue} />
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Marktplatz</T><T size={13.5} color={C.muted}>Gebrauchtes kaufen und verkaufen – auf Wunsch mit Lieferung</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
}

/** Kurier-Angebote durchstöbern: Vorschau der ersten Angebote, sonst nur der Einstieg */
export function ListingsPreview() {
  const q = useQuery({ queryKey: ['listings', ''], queryFn: () => get<Listing[]>('/listings') });
  const list = q.data ?? [];
  const entry = (
    <Card onPress={() => router.push('/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <Icon name="truck" size={22} color={C.blue} />
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Kurier-Angebote durchstöbern</T><T size={13.5} color={C.muted}>{`${list.length ? `${list.length} Angebot${list.length === 1 ? '' : 'e'} – ` : ''}Preise von Kurieren direkt buchen oder anschreiben`}</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
  if (!list.length) return entry;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={17} color={C.navy}>Kurier-Angebote durchstöbern</T>
        {list.length > 2 && <T w="semibold" size={14} color={C.blue} onPress={() => router.push('/listings')}>Alle {list.length} anzeigen</T>}
      </View>
      {list.slice(0, 2).map(l => <ListingCard key={l.id} l={l} onPress={() => router.push(`/listings/${l.id}`)} />)}
    </View>
  );
}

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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, minHeight: 52, paddingLeft: 12, paddingRight: 4 }}>
      <Icon name="search" size={20} color={C.iconGrey} />
      <TextInput value={text} onChangeText={setText} onSubmitEditing={go} returnKeyType="go" maxLength={600} placeholder="Gegenstand oder Link einfügen" placeholderTextColor={C.muted} accessibilityLabel="Was soll transportiert werden?"
        style={[{ flex: 1, minWidth: 0, fontFamily: F.regular, fontSize: 16, color: C.ink, paddingVertical: 14 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="Anfrage starten"
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 6, backgroundColor: pressed ? C.blueDark : C.blue, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="arrow" size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

/** Einstieg in die Transportanfrage: jede Zeile öffnet dieselbe Anfrage, passend vorausgewählt (?art=…, siehe request.tsx) */
const KINDS: { art: string; label: string; icon: IconName }[] = [
  { art: 'einzeln', label: 'Einzelnen Gegenstand', icon: 'box' },
  { art: 'moebel', label: 'Möbel transportieren', icon: 'sofa' },
  { art: 'mehrere', label: 'Mehrere Gegenstände', icon: 'boxes' },
  { art: 'waren', label: 'Waren abholen lassen', icon: 'store' },
  { art: 'privat', label: 'Zwischen Privatpersonen', icon: 'users' },
  { art: 'sonstiges', label: 'Sonstiger Transport', icon: 'more' },
];
function RequestList({ onOpen }: { onOpen: (art?: string) => void }) {
  return <View style={{ gap: 12 }}>
    <Pressable onPress={() => onOpen()} accessibilityRole="button" accessibilityLabel="Transport anfragen" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 12, opacity: pressed ? 0.7 : 1 })}>
      <Glyph name="truck" size={46} />
      <View style={{ flex: 1 }}><T w="bold" size={20} color={C.navy}>Transport anfragen</T><T size={14.5} color={C.navySoft}>Was möchtest du transportieren?</T></View>
    </Pressable>
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' }}>{KINDS.map((k, i) => (
      <Pressable key={k.art} onPress={() => onOpen(k.art)} accessibilityRole="button" accessibilityLabel={k.label}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 20, minHeight: 48, paddingLeft: 18, paddingRight: 12, backgroundColor: pressed ? C.soft2 : '#fff', borderTopWidth: i ? 1 : 0, borderTopColor: C.line })}>
        <Glyph name={k.icon} size={28} /><T size={15.5} color={C.navy} style={{ flex: 1 }}>{k.label}</T><Icon name="right" size={20} color={C.navySoft} />
      </Pressable>))}</View>
  </View>;
}

/** Weitere Bereiche: „Bald“ ist nicht antippbar – der Marktplatz ist mit marketLive() nutzbar */
function Tile({ icon, label, onPress, first }: { icon: IconName; label: string; onPress?: () => void; first?: boolean }) {
  const box = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, minHeight: 48, paddingHorizontal: 14, borderTopWidth: first ? 0 : 1, borderTopColor: C.line };
  const body = <><Icon name={icon} size={20} color={onPress ? C.blue : C.greyText} /><T w="medium" size={15} color={onPress ? C.navy : C.greyText} style={{ flex: 1 }}>{label}</T>{onPress ? <Icon name="right" size={18} color={C.navySoft} /> : <Soon />}</>;
  if (!onPress) return <View accessibilityLabel={`${label} – bald verfügbar`} style={box}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [box, pressed && { backgroundColor: C.soft2 }]}>{body}</Pressable>;
}

function Tiles() {
  const { me } = useSession();
  return (
    <View style={{ gap: 8 }}>
      <T w="bold" size={17} color={C.navy}>Mehr bei BringMove</T>
      <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' }}>
        <Tile first icon="store" label="Marktplatz" onPress={marketLive() ? () => router.navigate(marketPath(me) as any) : undefined} />
        <Tile icon="tag" label={shopsLive() || sitesLive() ? 'Läden in deiner Nähe' : 'Shops'} onPress={shopsLive() || sitesLive() ? () => router.push('/shops' as any) : undefined} />
        <Tile icon="wrench" label="Montage" />
        <Tile icon="star" label="Services" />
      </View>
      <T size={13} color={C.muted}>Ab- und Aufbau von Möbeln kannst du heute schon beim Transport dazubuchen.</T>
    </View>
  );
}

/** Start-Region: Pilot in Darmstadt, Warteliste bundesweit */
function Region() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <Icon name="pin" size={20} color={C.blue} />
      <View style={{ flex: 1 }}><T size={13} color={C.muted}>Start-Region</T><T w="semibold" size={15} color={C.navy}>Darmstadt</T><T size={13} color={C.muted}>Hier starten wir zuerst. Weitere Städte folgen.</T></View>
    </View>
  );
}

export function CustomerHome() {
  const { me, logout } = useSession();
  const active = useOrders('active', true);
  const past = useOrders('past', true);
  const now = useNow(60_000);
  // kurier=1: im Kurierbereich angemeldet, die E-Mail gehört aber zu einem Kundenkonto (login.tsx, register.tsx)
  const { kurier } = useLocalSearchParams<{ kurier?: string }>();
  const [driverInfo, setDriverInfo] = useState(kurier === '1');
  const closeInfo = () => { setDriverInfo(false); if (kurier) router.setParams({ kurier: undefined }); };
  if (!me) return null;
  const open = (params?: { title?: string; art?: string; ad?: string }) => {
    const pathname = me.registration.done < me.registration.steps ? '/customer/verify' as const : '/customer/request' as const;
    router.push(params ? { pathname, params } : pathname);
  };
  const book = (title = '') => { const ad = splitAd(title); open(ad ? { ad: ad.url } : title ? { title: title.slice(0, 80) } : undefined); };
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const running = active.data ?? [];

  return (
    <Screen bleed padded={false} gap={0} bg={HOME_BG} onRefresh={refreshAll}>
      <HomeHero greeting={`Hallo ${me.firstName}!`} title={'Transport einfach.\nSicher. Schnell.'} sub="In Darmstadt und Umgebung" role="customer" />
      <HomeSheet>
        <DraftCard />

        {me.registration.done < me.registration.steps && (
          <Card onPress={() => router.push('/customer/verify')} accessibilityLabel="Registrierung abschließen" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: C.soft, borderColor: '#D6E2FB' }}>
            <IconFill name="info" size={24} />
            <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>Registrierung abschließen</T><T size={13.5} color={C.muted}>Handynummer bestätigen · {me.registration.done} von {me.registration.steps} erledigt</T></View>
            <T w="semibold" size={14} color={C.blue}>Weiter</T><Icon name="right" size={18} color={C.blue} />
          </Card>
        )}

        <NextTask active={running} unrated={unrated} />
        {!!running.length && <RunningOrders orders={running} />}
        <SavedDrafts />

        <RequestList onOpen={art => open(art ? { art } : undefined)} />
        <RequestSearch onBook={book} />
        <TrustCard title="Deine Daten sind sicher" />
        <ListingsPreview />
        <Tiles />
        <Region />

        <Pressable onPress={() => setDriverInfo(true)} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
          <Icon name="car" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Selbst Kurier werden?</T>
        </Pressable>
      </HomeSheet>
      <Sheet visible={driverInfo} onClose={closeInfo} title={kurier ? 'Das ist dein Kundenkonto' : 'Als Kurier loslegen'}
        actions={<><Button label="Kurierkonto anlegen" onPress={async () => { setDriverInfo(false); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label={kurier ? 'Als Kunde weiter' : 'Abbrechen'} kind="link" onPress={closeInfo} /></>}>
        {!!kurier && <T>Zu dieser E-Mail-Adresse gibt es schon ein Kundenkonto, deshalb bist du jetzt als Kunde angemeldet. Für dein Kurierkonto brauchst du eine andere E-Mail-Adresse.</T>}
        <T>Kuriere nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
    </Screen>
  );
}
