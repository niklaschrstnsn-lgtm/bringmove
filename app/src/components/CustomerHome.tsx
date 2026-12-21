/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (kein Menüpunkt unten aktiv).
 * Kopf (Logo, Postfach, Profilbild) · Darmstadt-Bild mit Gruß und Welle · die zwei Bereiche Transport und Marktplatz
 * · nächste Aufgabe · laufende Aufträge · Fahrer mit Festpreis.
 */
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Bell, Button, Card, Icon, IconFill, Sheet, T, Task, ToastView, MAX_W } from './ui';
import { FadeIn } from './anim';
import { Logo, RunningOrders } from './Start';
import { ListingCard } from './ListingCard';
import { C } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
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

/** Fahrer mit Festpreis: Vorschau der ersten Angebote, sonst nur der Einstieg */
export function ListingsPreview() {
  const q = useQuery({ queryKey: ['listings', ''], queryFn: () => get<Listing[]>('/listings') });
  const list = q.data ?? [];
  const entry = (
    <Card onPress={() => router.push('/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Fahrer mit Festpreis</T><T size={13.5} color={C.muted}>{list.length ? `${list.length} Angebot${list.length === 1 ? '' : 'e'} – fester Preis, direkt buchen` : 'Fester Preis – direkt buchen, ohne auf Angebote zu warten'}</T></View>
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

/** Begrüßung: Darmstadt-Bild über die ganze Breite, links heller Verlauf für den Gruß, unten eine Welle in den Seitenhintergrund */
const WELCOME = require('@/assets/images/brand/welcome-darmstadt.jpg');
function Welcome({ title }: { title: string }) {
  return (
    <View accessibilityRole="header" style={{ marginHorizontal: -18, marginTop: -18, height: 250, overflow: 'hidden' }}>
      <Image source={WELCOME} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none" viewBox="0 0 100 100" accessible={false}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#F5F8FE" stopOpacity={0.92} />
            <Stop offset="0.45" stopColor="#F5F8FE" stopOpacity={0.55} />
            <Stop offset="0.7" stopColor="#F5F8FE" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill="url(#fade)" />
        <Path d="M0 86 C 25 76, 55 98, 100 82 L 100 101 L 0 101 Z" fill={BG} />
      </Svg>
      <View style={{ paddingHorizontal: 20, paddingTop: 26, maxWidth: 260 }}>
        <T w="extrabold" size={27} color={C.navy} style={{ letterSpacing: -0.5, lineHeight: 32 }}>{title}</T>
        <T w="medium" size={15.5} color={C.navy} style={{ marginTop: 6 }}>Was dürfen wir für dich tun?</T>
      </View>
    </View>
  );
}

/** Einer der zwei Bereiche: großer Einstieg mit Symbol */
function Area({ icon, title, text, onPress }: { icon: 'truck' | 'store'; title: string; text: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
      <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={32} color={C.blue} /></View>
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17.5} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T></View>
      <Icon name="right" size={22} color={C.blue} />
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
        <FadeIn><Welcome title={greeting(now, me.firstName)} /></FadeIn>
        <FadeIn delay={60} style={{ gap: 12 }}>
          <Area icon="truck" title="Transport anfragen" text="Geprüfte Kuriere holen ab und liefern – auch deine Einkäufe." onPress={book} />
          <Area icon="store" title="Marktplatz entdecken" text="Gebrauchte Dinge kaufen oder verkaufen – mit Lieferung." onPress={() => router.navigate(marketPath(me) as any)} />
        </FadeIn>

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
