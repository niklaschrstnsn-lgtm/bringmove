/*
 * Übersicht für angemeldete Kunden – hier landet man beim Öffnen der App (Punkt „Start“).
 * Entwurf des Eigentümers (21.12.2026): Kopf mit Darmstadt-Bild (Logo, Glocke, Profil, „Hallo …!“) · Suchfeld „Was soll
 * transportiert werden?“ (öffnet die Anfrage mit dieser Bezeichnung) · nächste Aufgabe · laufende Aufträge ·
 * „Schnell. Sicher. Lokal.“ · Sicherheit · Kurier-Angebote durchstöbern · „Bald“-Bereiche · Start-Region.
 */
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Icon, IconFill, Screen, Sheet, T, Task } from './ui';
import type { IconName } from './Icon';
import { Soon } from './Soon';
import { FadeIn } from './anim';
import { DraftCard } from './DraftCard';
import { RunningOrders } from './Start';
import { CARD_KUNDE, HOME_BG, HOME_SHADOW, HomeHero, PromoCard, TrustCard } from './HomeHero';
import { ListingCard } from './ListingCard';
import { C, F } from '@/lib/theme';
import { useSession, refreshAll, marketPath } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { useNow, useOrders } from '@/lib/hooks';
import { firstName } from '@/lib/format';
import { get, type Listing, type Order } from '@/lib/api';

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

/** Kurier-Angebote durchstöbern: Vorschau der ersten Angebote, sonst nur der Einstieg */
export function ListingsPreview() {
  const q = useQuery({ queryKey: ['listings', ''], queryFn: () => get<Listing[]>('/listings') });
  const list = q.data ?? [];
  const entry = (
    <Card onPress={() => router.push('/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Kurier-Angebote durchstöbern</T><T size={13.5} color={C.muted}>{`${list.length ? `${list.length} Angebot${list.length === 1 ? '' : 'e'} – ` : ''}Preise von Kurieren direkt buchen oder anschreiben`}</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
  if (!list.length) return entry;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={19} color={C.navy}>Kurier-Angebote durchstöbern</T>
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

/** Suchfeld: Bezeichnung eintippen → Transportanfrage öffnet sich mit diesem Gegenstand */
function RequestSearch({ onBook }: { onBook: (title: string) => void }) {
  const [text, setText] = useState('');
  const go = () => { onBook(text.trim()); setText(''); };
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 24, minHeight: 72, paddingLeft: 18, paddingRight: 12 }, HOME_SHADOW]}>
      <Icon name="search" size={26} color={C.blue} />
      <TextInput value={text} onChangeText={setText} onSubmitEditing={go} returnKeyType="go" maxLength={80} placeholder="Was soll transportiert werden?" placeholderTextColor={C.muted} accessibilityLabel="Was soll transportiert werden?"
        style={[{ flex: 1, minWidth: 0, fontFamily: F.regular, fontSize: 16, color: C.ink, paddingVertical: 14 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="Anfrage starten"
        style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: pressed ? C.blueDark : C.blue, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="arrow" size={24} color="#fff" />
      </Pressable>
    </View>
  );
}

/** Kachel „Bald verfügbar“ (grau, nicht antippbar) – der Marktplatz ist mit marketLive() nutzbar */
function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress?: () => void }) {
  const box = { flex: 1, minWidth: 0, minHeight: 92, borderRadius: 18, borderWidth: 1, borderColor: C.line, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 5, paddingVertical: 8, paddingHorizontal: 2 };
  const body = <><Icon name={icon} size={25} color={onPress ? C.blue : C.greyText} /><T w="bold" size={12.5} color={onPress ? C.navy : C.greyText} center numberOfLines={1} style={{ letterSpacing: -0.2 }}>{label}</T>{!onPress && <Soon />}</>;
  if (!onPress) return <View accessibilityLabel={`${label} – bald verfügbar`} style={[box, { backgroundColor: C.greyBg }]}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [box, { backgroundColor: '#fff' }, pressed && { opacity: 0.8 }]}>{body}</Pressable>;
}

function Tiles() {
  const { me } = useSession();
  return (
    <View style={{ gap: 10 }}>
      <T w="bold" size={19} color={C.navy}>Mehr bei BringMove</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile icon="store" label="Marktplatz" onPress={marketLive() ? () => router.navigate(marketPath(me) as any) : undefined} />
        <Tile icon="tag" label="Shops" />
        <Tile icon="wrench" label="Montage" />
        <Tile icon="star" label="Services" />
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
  const book = (title = '') => {
    const pathname = me.registration.done < me.registration.steps ? '/customer/verify' as const : '/customer/request' as const;
    router.push(title ? { pathname, params: { title } } : pathname);
  };
  const unrated = past.data?.find(x => x.status === 'delivered' && !x.myRating && x.times.delivered && now - x.times.delivered < 14 * 86400_000);
  const running = active.data ?? [];

  return (
    <Screen bleed padded={false} gap={0} bg={HOME_BG} onRefresh={refreshAll}>
      <HomeHero title={`Hallo ${me.firstName}!`} sub="Was möchtest du transportieren lassen?" profile="/customer/profile" />
      <View style={{ marginTop: -40, paddingHorizontal: 18, gap: 18 }}>
        <RequestSearch onBook={book} />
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

        <FadeIn delay={60}>
          <PromoCard image={CARD_KUNDE} ratio={900 / 211} title="Schnell. Sicher. Lokal." text="Finde den passenden Kurier in deiner Nähe.">
            <Button label="Transport anfragen" onPress={() => book()} />
          </PromoCard>
        </FadeIn>
        <TrustCard title="Deine Daten sind sicher" />
        <ListingsPreview />
        <Tiles />
        <Region />

        <Pressable onPress={() => setDriverInfo(true)} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
          <Icon name="car" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Selbst Kurier werden?</T>
        </Pressable>
      </View>
      <Sheet visible={driverInfo} onClose={() => setDriverInfo(false)} title="Als Kurier loslegen"
        actions={<><Button label="Kurierkonto anlegen" onPress={async () => { setDriverInfo(false); await logout(); await refreshAll(); router.push({ pathname: '/register', params: { role: 'driver' } }); }} /><Button label="Abbrechen" kind="link" onPress={() => setDriverInfo(false)} /></>}>
        <T>Kuriere nutzen bei BringMove ein eigenes Konto mit Ausweis-, Selfie- und Fahrzeugprüfung. Du wirst dafür als {firstName(me.firstName)} abgemeldet und kannst dich jederzeit wieder als Kunde anmelden.</T>
      </Sheet>
    </Screen>
  );
}
