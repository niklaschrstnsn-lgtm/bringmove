/*
 * Startseite für angemeldete Kunden (mit Tab-Leiste).
 * Kompakter Kopf (Logo, Benachrichtigungen, Profilbild) statt der Landingpage für Gäste:
 * Begrüßung · Hauptaktion · nächste Aufgabe · laufende Aufträge · Fahrer mit Festpreis · Hilfe.
 */
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Icon, IconFill, NumSteps, Sheet, T, Task, ToastView, MAX_W } from './ui';
import { FadeIn } from './anim';
import { BookButton, Logo, RunningOrders } from './Start';
import { ListingCard } from './ListingCard';
import { C, shadow } from '@/lib/theme';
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

/** Kopfzeile für Angemeldete: Logo links, Glocke und Profilbild rechts */
function Header() {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 14 }}>
        <Logo height={30} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.push('/notifications')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Benachrichtigungen">
          <Icon name="bell" size={26} />
          {!!me?.unreadNotifications && <View style={{ position: 'absolute', top: -1, right: -1, width: 12, height: 12, borderRadius: 6, backgroundColor: '#E5322D', borderWidth: 2, borderColor: '#fff' }} />}
        </Pressable>
        <Pressable onPress={() => router.push('/customer/profile')} hitSlop={6} accessibilityLabel="Profil">
          <Avatar initials={me?.initials ?? ''} uri={me?.avatarUrl} size={36} />
        </Pressable>
      </View>
    </View>
  );
}

function Shortcut({ icon, label, onPress }: { icon: 'doc' | 'msg' | 'headset' | 'box'; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, ...shadow }, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={26} color={C.blue} /><T w="semibold" size={13.5} color={C.navy} center>{label}</T>
    </Pressable>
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
        <FadeIn>
          <T w="extrabold" size={26} color={C.navy} style={{ letterSpacing: -0.5 }}>{greeting(now, me.firstName)}</T>
          <T size={15} color={C.muted} style={{ marginTop: 2 }}>{running.length ? `${running.length} laufende${running.length === 1 ? 'r Auftrag' : ' Aufträge'}` : 'Was dürfen wir für dich transportieren?'}</T>
        </FadeIn>

        {me.registration.done < me.registration.steps && (
          <Card padded style={{ alignItems: 'center', gap: 10, backgroundColor: C.soft, borderColor: '#D6E2FB' }}>
            <IconFill name="info" size={26} /><T w="bold" size={18} color={C.navy}>Registrierung abschließen</T>
            <T center>Bestätige noch deine Handynummer,{'\n'}damit du Transporte anfragen kannst.</T>
            <View style={{ width: '80%' }}><NumSteps labels={Array.from({ length: me.registration.steps }, () => '')} done={me.registration.done - 1} /></View>
            <T size={13} color={C.muted}>{me.registration.done} von {me.registration.steps} Schritten erledigt</T>
            <Button label="Jetzt abschließen" onPress={() => router.push('/customer/verify')} style={{ alignSelf: 'stretch' }} />
          </Card>
        )}

        <FadeIn delay={80}><BookButton onPress={book} /></FadeIn>
        <NextTask active={running} unrated={unrated} />
        {running.length ? <RunningOrders orders={running} /> : (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={24} color={C.blue} /></View>
            <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Keine laufenden Aufträge</T><T size={13.5} color={C.muted}>Deine Anfragen und Lieferungen erscheinen hier.</T></View>
          </Card>
        )}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Shortcut icon="doc" label="Verlauf" onPress={() => router.push('/customer/past')} />
          <Shortcut icon="msg" label="Nachrichten" onPress={() => router.push('/customer/messages')} />
          <Shortcut icon="headset" label="Hilfe" onPress={() => router.push('/help')} />
        </View>

        <FadeIn delay={140}><MarketEntry /></FadeIn>
        <FadeIn delay={160}><ListingsPreview /></FadeIn>

        <Pressable onPress={() => setDriverInfo(true)} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
          <Icon name="car" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Selbst Fahrer werden?</T>
        </Pressable>
      </ScrollView>
      <Sheet visible={driverInfo} onClose={() => setDriverInfo(false)} title="Als Fahrer loslegen"
        actions={<><Button label="Fahrerkonto anlegen" onPress={async () => { setDriverInfo(false); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label="Abbrechen" kind="link" onPress={() => setDriverInfo(false)} /></>}>
        <T>Fahrer nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
      <ToastView />
    </View>
  );
}
