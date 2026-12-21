/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (kein Menüpunkt unten aktiv).
 * Neues Design (21.12.2026): Kopf (Logo, Glocke, Profilbild) · Suchfeld · Begrüßungskarte mit „Transport anfragen“
 * · Kacheln (Transport, Marktplatz – vorerst „Bald“, Festpreis; Shops/Montage/Services „Bald“), Suchfeld nur mit Marktplatz
 * · nächste Aufgabe · laufende Aufträge · Auto-Kurier zum Festpreis · Start-Region.
 */
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Bell, Button, Card, Icon, IconFill, Sheet, T, Task, ToastView, MAX_W } from './ui';
import type { IconName } from './Icon';
import { Soon } from './Soon';
import { FadeIn } from './anim';
import { Logo, RunningOrders } from './Start';
import { ListingCard } from './ListingCard';
import { C } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { useNow, useOrders } from '@/lib/hooks';
import { firstName, greeting } from '@/lib/format';
import { get, type Listing, type Order } from '@/lib/api';

const BG = '#F5F8FE';

/** Einstieg Marktplatz (Kaufen & Verkaufen) */
export function MarketEntry() {
  const { me } = useSession();
  return (
    <Card onPress={() => router.navigate(marketPath(me) as any)} accessibilityLabel="Marktplatz" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="tag" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Marktplatz</T><T size={13.5} color={C.muted}>Gebrauchtes kaufen und verkaufen – auf Wunsch mit Lieferung</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
}

/** Auto-Kurier zum Festpreis: Vorschau der ersten Angebote, sonst nur der Einstieg */
export function ListingsPreview() {
  const q = useQuery({ queryKey: ['listings', ''], queryFn: () => get<Listing[]>('/listings') });
  const list = q.data ?? [];
  const entry = (
    <Card onPress={() => router.push('/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Auto-Kurier zum Festpreis</T><T size={13.5} color={C.muted}>{list.length ? `${list.length} Angebot${list.length === 1 ? '' : 'e'} – direkt buchen oder anschreiben` : 'Direkt buchen oder vorher anschreiben'}</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
  if (!list.length) return entry;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={19} color={C.navy}>Auto-Kurier zum Festpreis</T>
        {list.length > 2 && <T w="semibold" size={14} color={C.blue} onPress={() => router.push('/listings')}>Alle {list.length} anzeigen</T>}
      </View>
      {list.slice(0, 2).map(l => <ListingCard key={l.id} l={l} onPress={() => router.push(`/listings/${l.id}`)} />)}
    </View>
  );
}

/** Die eine Aufgabe, die der Kunde gerade erledigen sollte (falls vorhanden) */
function NextTask({ active, unrated }: { active: Order[]; unrated?: Order }) {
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

/** Kopfzeile für Angemeldete: Logo links, Glocke und Profilbild rechts */
function Header() {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 14 }}>
        <Logo height={30} />
        <View style={{ flex: 1 }} />
        <Bell />
        <Pressable accessibilityRole="button" onPress={() => router.push('/customer/profile')} hitSlop={6} accessibilityLabel="Profil">
          <Avatar initials={me?.initials ?? ''} uri={me?.avatarUrl} size={36} />
        </Pressable>
      </View>
    </View>
  );
}

/** Suchfeld oben: führt in den Marktplatz (dort Live-Suche) */
function SearchBar() {
  const { me } = useSession();
  return (
    <Pressable onPress={() => router.navigate(marketPath(me) as any)} accessibilityRole="search" accessibilityLabel="Im Marktplatz suchen"
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.field, paddingHorizontal: 16 }, pressed && { opacity: 0.85 }]}>
      <Icon name="search" size={21} color={C.muted} /><T size={15.5} color={C.muted}>Artikel im Marktplatz suchen</T>
    </Pressable>
  );
}

/** Begrüßung als dunkelblaue Karte mit Bild und Hauptknopf „Transport anfragen“ */
const PROMO = require('@/assets/images/brand/promo-car.jpg');
function Welcome({ title, onBook }: { title: string; onBook: () => void }) {
  return (
    <View accessibilityRole="header" style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: C.navy, minHeight: 196 }}>
      <Image source={PROMO} resizeMode="cover" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '42%', height: '100%' }} />
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none" viewBox="0 0 100 100" accessible={false}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.5" stopColor={C.navy} stopOpacity={1} />
            <Stop offset="0.72" stopColor={C.navy} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill="url(#fade)" />
      </Svg>
      <View style={{ padding: 18, gap: 6, maxWidth: '68%' }}>
        <T w="extrabold" size={23} color="#fff" style={{ letterSpacing: -0.4, lineHeight: 28 }}>{title}</T>
        <T w="medium" size={14.5} color="#DCE3F5">Was dürfen wir für dich tun?</T>
        <Pressable onPress={onBook} accessibilityRole="button" style={({ pressed }) => [{ alignSelf: 'flex-start', marginTop: 8, backgroundColor: pressed ? C.blueDark : C.blue, borderRadius: 14, minHeight: 46, paddingHorizontal: 16, justifyContent: 'center' }]}>
          <T w="bold" size={15.5} color="#fff">Transport anfragen</T>
        </Pressable>
      </View>
    </View>
  );
}

/** Kachel der Startseite – nutzbar oder „Bald verfügbar“ (grau, nicht antippbar) */
function Tile({ icon, label, onPress, soon }: { icon: IconName; label: string; onPress?: () => void; soon?: boolean }) {
  const body = (
    <>
      <Icon name={icon} size={28} color={soon ? C.greyText : C.blue} />
      <T w="bold" size={13.5} color={soon ? C.greyText : C.navy} center>{label}</T>
      {soon && <Soon />}
    </>
  );
  const box = { flex: 1, minHeight: 96, borderRadius: 18, borderWidth: 1, borderColor: C.line, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, padding: 8 };
  if (soon) return <View accessibilityLabel={`${label} – bald verfügbar`} style={[box, { backgroundColor: C.greyBg }]}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [box, { backgroundColor: '#fff' }, pressed && { opacity: 0.8 }]}>{body}</Pressable>;
}

function Tiles({ onBook }: { onBook: () => void }) {
  const { me } = useSession();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile icon="truck" label="Transport" onPress={onBook} />
        {marketLive() ? <Tile icon="store" label="Marktplatz" onPress={() => router.navigate(marketPath(me) as any)} /> : <Tile icon="store" label="Marktplatz" soon />}
        <Tile icon="car" label="Festpreis" onPress={() => router.push('/listings')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile icon="store" label="Shops" soon />
        <Tile icon="wrench" label="Montage" soon />
        <Tile icon="star" label="Services" soon />
      </View>
      <T size={12.5} color={C.muted}>Ab- und Aufbau von Möbeln kannst du heute schon beim Transport dazubuchen.</T>
    </View>
  );
}

/** Start-Region: Pilot in Darmstadt, Warteliste bundesweit */
function Region() {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <Icon name="pin" size={24} color={C.blue} />
      <View style={{ flex: 1 }}><T size={12.5} w="semibold" color={C.muted}>Start-Region</T><T w="bold" size={16} color={C.navy}>Darmstadt</T><T size={13} color={C.muted}>Hier starten wir zuerst. Weitere Städte folgen.</T></View>
    </Card>
  );
}

export function CustomerHome() {
  const { me, logout } = useSession();
  const active = useOrders('active', true);
  const past = useOrders('past', true);
  const now = useNow(60_000);
  const [driverInfo, setDriverInfo] = useState(false);
  if (!me) return null;
  const book = () => router.push(me.registration.done < me.registration.steps ? '/customer/verify' : '/customer/request');
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const running = active.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 16, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
        {marketLive() && <SearchBar />}
        <FadeIn><Welcome title={greeting(now, me.firstName)} onBook={book} /></FadeIn>
        <FadeIn delay={60}><Tiles onBook={book} /></FadeIn>

        {me.registration.done < me.registration.steps && (
          <Card onPress={() => router.push('/customer/verify')} accessibilityLabel="Registrierung abschließen" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: C.soft, borderColor: '#D6E2FB' }}>
            <IconFill name="info" size={24} />
            <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>Registrierung abschließen</T><T size={13.5} color={C.muted}>Handynummer bestätigen · {me.registration.done} von {me.registration.steps} erledigt</T></View>
            <T w="semibold" size={14} color={C.blue}>Weiter</T><Icon name="right" size={18} color={C.blue} />
          </Card>
        )}

        <NextTask active={running} unrated={unrated} />
        {running.length ? <RunningOrders orders={running} /> : (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={24} color={C.blue} /></View>
            <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Keine laufenden Aufträge</T><T size={13.5} color={C.muted}>Deine Anfragen und Lieferungen erscheinen hier.</T></View>
          </Card>
        )}


        <FadeIn delay={160}><ListingsPreview /></FadeIn>
        <Region />

        <Pressable onPress={() => setDriverInfo(true)} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
          <Icon name="car" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Selbst Kurier werden?</T>
        </Pressable>
      </ScrollView>
      <Sheet visible={driverInfo} onClose={() => setDriverInfo(false)} title="Als Kurier loslegen"
        actions={<><Button label="Kurierkonto anlegen" onPress={async () => { setDriverInfo(false); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label="Abbrechen" kind="link" onPress={() => setDriverInfo(false)} /></>}>
        <T>Kuriere nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
      <ToastView />
    </View>
  );
}
