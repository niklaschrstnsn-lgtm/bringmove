/* Kurier-Startseite (Entwurf des Eigentümers 21.12.2026): Kopf mit Bild, Online-Schalter, neue Aufträge, Sicherheit, Übersicht –
 * dazu Prüfstatus, Direktbuchungen, geplante und aktive Fahrt, Verdienst, Festpreis-Angebote */
import { useOtherJobs } from '@/components/MarketState';
import { type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Svg, { Circle, Path } from 'react-native-svg';
import { Button, Card, Chip, HeaderMain, Icon, IconFill, Info, LinkBtn, Screen, SectionHeader, Soft, Split, T, Task, Thumb, Toggle } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { HOME_BG, HomeHero, HomeSheet, PromoCard, TrustCard } from '@/components/HomeHero';
import { C, F, R } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { useAction, useNow } from '@/lib/hooks';
import { LiveShareCard } from '@/components/LiveShare';
import { get, post, type Earnings, type Listing, type Order } from '@/lib/api';
import { CountUp, FadeIn } from '@/components/anim';
import { IdentityNotice } from '@/components/IdentityNotice';
import { PlateNotice } from '@/components/PlateNotice';
import { LimitNotice } from '@/components/PrivateLimit';
import { ContactCheck } from '@/components/ContactCheck';
import { JobFacts } from '@/components/JobFacts';
import { TradeUploadCard } from '@/components/TradeInfo';
import { PushCard } from '@/components/PushCard';
import { ago, dmy, money, carryShort, isoDate, sizeName } from '@/lib/format';

export function JobCard({ o }: { o: Order }) {
  const now = useNow();
  const isNew = now - o.createdAt < 20 * 60_000 && !o.myOffer;
  return (
    <Card onPress={() => router.push(`/driver/job/${o.id}`)} style={{ flexDirection: 'row', gap: 12, padding: 10 }}>
      <View><Thumb uri={o.image} size={92} />{isNew && <View style={{ position: 'absolute', top: 0, left: 0, backgroundColor: C.orangeBg, paddingHorizontal: 8, paddingVertical: 3, borderTopLeftRadius: 12, borderBottomRightRadius: 10 }}><T w="bold" size={13} color={C.orange}>Neu</T></View>}</View>
      <View style={{ flex: 1, gap: 3 }}>
        {o.direct?.waiting && <T w="bold" size={13} color={C.blue}>Direktbuchung · Festpreis {money(o.direct.price)}</T>}
        <T w="bold" size={17} color={C.navy}>{o.title}</T><T size={13} color={C.muted}>Größe {sizeName(o.size)} • {ago(o.createdAt)} eingestellt</T>
        <View style={{ flexDirection: 'row', gap: 6 }}><Icon name="pin" size={15} /><T size={13.5} style={{ flex: 1 }}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
        <View style={{ flexDirection: 'row', gap: 6 }}><Icon name="clock" size={15} /><T size={13.5}>{o.window.label.replace(' Uhr', '')}</T></View>
        <JobFacts o={o} />
        {!!carryShort(o.carry) && <T w="semibold" size={13} color={C.orange}>{carryShort(o.carry)}</T>}
        {o.assembly && <T w="semibold" size={13} color={C.orange}>{o.assembly.label}</T>}
        {o.items && <T w="semibold" size={13} color={C.navy}>{`${o.items.pieces} Teile`}</T>}
        {o.vehicleNeed && <T w="semibold" size={13} color={C.navy}>{o.vehicleNeed.label}</T>}
        {!!o.detailTags?.length && <T size={13} color={C.navy}>{o.detailTags.join(' · ')}</T>}
        {o.express && <T w="semibold" size={13} color={C.orange}>{o.express.offersOpen ? `Sofort · ${o.express.offerLabel}` : o.express.label}</T>}
        {(o.weight === 'heavy' || !!o.ad) && <T w="semibold" size={13} color={C.navy}>{[o.weight === 'heavy' ? 'Schwer' : null, o.ad ? `Anzeige: ${o.ad.site ?? 'Link'}` : null].filter(Boolean).join(' · ')}</T>}
        <View style={{ flexDirection: 'row', gap: 6 }}><Icon name="users" size={15} /><T size={13.5} style={{ flex: 1 }}>{o.offerCount} Angebot{o.offerCount === 1 ? '' : 'e'}{o.myOffer?.status === 'pending' && <T w="bold" size={13.5} color={C.green}>{' · '}Dein Angebot: {money(o.myOffer.price)}</T>}</T></View>
      </View>
      <View style={{ justifyContent: 'center' }}><Icon name="right" size={20} /></View>
    </Card>
  );
}
/** Bestätigte Fahrt an einem späteren Termin */
function PlannedRide({ o }: { o: Order }) {
  return <Card onPress={() => router.push(`/driver/job/${o.id}`)} accessibilityLabel={`Geplante Lieferfahrt ${o.title}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10 }}><Thumb uri={o.image} size={72} />
    <View style={{ flex: 1, gap: 2 }}><Chip label="Bestätigt" /><T w="bold" size={16} color={C.navy}>{o.title}</T><T size={13.5}>{o.window.label}</T><T size={13} color={C.muted}>{o.pickup.district} → {o.drop.district}</T>{o.assignedTo && <T w="semibold" size={13} color={C.blue}>{`Fährt: ${o.assignedTo.name}`}</T>}</View><Icon name="right" size={20} /></Card>;
}
export function OfferRow({ f }: { f: any }) {
  const chip = { pending: <Chip label="Angebot abgegeben" dot />, rejected: <Chip label="Nicht ausgewählt" tone="grey" />, expired: <Chip label="Abgelaufen" tone="grey" />, withdrawn: <Chip label="Zurückgezogen" tone="grey" />, accepted: <Chip label="Angenommen" />, outdated: <Chip label="Anfrage geändert" tone="orange" /> }[f.status as string];
  return <Card onPress={() => router.push(`/driver/job/${f.order.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10 }}><Thumb uri={f.order.image} size={72} />
    <View style={{ flex: 1 }}><T w="bold" size={15} color={C.navy}>{f.order.title}</T><T w="bold" size={16} color={C.navy}>{money(f.price)}</T></View>{chip}</Card>;
}
export function Overview({ count }: { count: number }) {
  const e = useQuery({ queryKey: ['earnings', 0], queryFn: () => get<Earnings>('/driver/earnings'), refetchInterval: 20000 });
  const w = e.data?.week; const up = w && w.lastWeek > 0 ? w.total >= w.lastWeek : null;
  return (
    <Card onPress={() => router.push('/driver/earnings')} style={{ padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M4 20V14M9.3 20V9M14.6 20v-8M20 20V4" stroke={C.blue} strokeWidth={3} strokeLinecap="round" /></Svg>
        <T w="semibold" size={16} color={C.navy} style={{ flex: 1 }}>Deine Einnahmen (diese Woche)</T><Icon name="right" size={20} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 36 }}>
        {e.data ? <CountUp value={w!.total} format={money} style={{ fontFamily: F.bold, fontSize: 24, color: C.navy }} /> : <T w="bold" size={24} color={C.navy}>…</T>}
        {up != null && <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: up ? C.greenBg : C.orangeBg, alignItems: 'center', justifyContent: 'center' }}><Icon name={up ? 'up' : 'down'} size={16} color={up ? C.green : C.orange} strokeWidth={3} /></View>}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 36 }}>
        <T size={13} color={C.muted}>Abgeschlossene Lieferfahrten: {count}</T>
        {e.data && (!e.data.direct || e.data.platform) && <T w="semibold" size={13} color={C.blue}>{money(e.data.available)} verfügbar</T>}
      </View>
    </Card>
  );
}
function BoxSearch() {
  return <Svg width={150} height={96} viewBox="0 0 150 96"><Path d="M20 40 50 26l30 14v30L50 84 20 70z" fill="#5B8CFF" /><Path d="M20 40l30 14 30-14" fill="none" stroke="#fff" strokeWidth={2} />
    <Path d="M52 22 76 11l24 11v24L76 57 52 46z" fill="#8FB0FF" /><Path d="M52 22l24 11 24-11M76 33v24" fill="none" stroke="#fff" strokeWidth={2} />
    <Circle cx={104} cy={52} r={20} fill="#EAF0FF" stroke={C.navy} strokeWidth={6} /><Path d="m118 66 16 16" stroke={C.navy} strokeWidth={8} strokeLinecap="round" /></Svg>;
}
export { BoxSearch };

/** Einstieg „Biete dich zum Festpreis an“ bzw. Übersicht der eigenen Angebote */
function ListingPromo({ listings }: { listings: Listing[] }) {
  const active = listings.filter(l => l.active).length;
  if (!listings.length) return (
    <Card padded style={{ gap: 10, borderColor: '#D6E2FB', backgroundColor: C.soft }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
        <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>Biete dich zum Festpreis an</T><T size={14}>Mit dem Auto, dem Rad oder zu Fuß: Kunden sehen dein Foto und deinen Preis und buchen dich direkt.</T></View>
      </View>
      <Button label="Angebot erstellen" onPress={() => router.push('/driver/listing')} />
    </Card>
  );
  return (
    <Card onPress={() => router.push('/driver/listings')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="truck" size={24} color={C.blue} /></View>
      <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>Meine Festpreis-Angebote</T><T size={13.5} color={C.muted}>{listings.some(l => l.pausedReason) ? 'Bitte ein Angebot prüfen – es ist pausiert' : active ? `${active} aktiv – Kunden können dich direkt buchen` : 'Alle pausiert – für Kunden unsichtbar'}</T></View>
      <Icon name="right" size={20} />
    </Card>
  );
}

/** Startseite des Kuriers: Kopf mit Bild, Inhalt schiebt sich darüber */
function Home({ children, side }: { children: ReactNode; side?: ReactNode }) {
  const { me } = useSession();
  return (
    <Screen bleed padded={false} gap={0} bg={HOME_BG} onRefresh={refreshAll}>
      <HomeHero title={`Hallo ${me?.firstName ?? ''}!`} sub="Bereit für deine nächsten Transportaufträge?" role="driver" />
      <HomeSheet gap={16}>{side ? <Split gap={16} side={side}>{children}</Split> : children}</HomeSheet>
    </Screen>
  );
}

/** Schwebende Karte mit Online-Schalter; `locked` = noch nicht möglich (Prüfung läuft) */
function OnlineCard({ online, onChange, locked, notifyOffline }: { online: boolean; notifyOffline?: boolean; onChange?: (v: boolean) => void; locked?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, borderWidth: 1, borderColor: C.lineStrong, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 }}>
      {locked ? <Icon name="lock" size={20} color={C.muted} /> : <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: online ? C.greenBright : '#8E98B0' }} />}
      <View style={{ flex: 1 }}><T w="bold" size={17} color={online ? C.green : C.navy}>{online ? 'Online' : 'Offline'}</T>
        <T size={14} color={C.muted}>{locked ?? (online ? 'Du bist für Aufträge verfügbar' : notifyOffline ? 'Neue Aufträge melden wir dir wie gewünscht' : 'Neue Aufträge melden wir dir nicht')}</T></View>
      <Toggle value={online} onChange={onChange} locked={!!locked} label="Für Aufträge verfügbar" />
    </View>
  );
}

/** „Deine Übersicht“: nur echte Zahlen, ohne Bewertung steht dort „–“ */
function Stats({ active, done, rating }: { active: number; done: number; rating: number | null }) {
  const cell = (icon: IconName, label: string, value: string, line: boolean) => (
    <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 4, borderLeftWidth: line ? 1 : 0, borderLeftColor: C.line }}>
      <Icon name={icon} size={23} color={C.navy} />
      <View style={{ minHeight: 34, justifyContent: 'center' }}><T w="medium" size={13} color={C.navySoft} center style={{ lineHeight: 17 }}>{label}</T></View>
      <T w="extrabold" size={21} color={C.navy}>{value}</T>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <T w="bold" size={17} color={C.navy}>Deine Übersicht</T>
      <View style={{ flexDirection: 'row' }}>
        {cell('doc', 'Aktive Aufträge', String(active), false)}
        {cell('check', 'Abgeschlossene Aufträge', String(done), true)}
        {cell('star', 'Ø Bewertung', rating == null ? '–' : rating.toFixed(1).replace('.', ','), true)}
      </View>
    </View>
  );
}

export default function DriverHome() {
  const { token, me } = useSession();
  const d = me?.driver;
  const ok = d?.verification === 'verified' && d.checks.selfie === 'ok';
  const ride = useQuery({ queryKey: ['ride'], queryFn: () => get<{ ride: Order | null; upcoming?: Order[] }>('/driver/ride'), enabled: !!ok, refetchInterval: 5000 });
  // Bestätigte Fahrt an einem späteren Tag: geplant – Startseite bleibt normal (online gehen, neue Aufträge)
  const nextRide = ride.data?.ride;
  const planned = !!nextRide && nextRide.status === 'confirmed' && nextRide.window.date > isoDate();
  const current = planned ? null : nextRide;
  const market = useQuery({ queryKey: ['market'], queryFn: () => get<Order[]>('/driver/market'), enabled: !!ok && !current, refetchInterval: 8000 });
  const offers = useQuery({ queryKey: ['myOffers'], queryFn: () => get<any[]>('/driver/offers'), enabled: !!ok });
  // Direktbuchungen über eigene Festpreis-Angebote: auch offline und während einer Fahrt sichtbar
  const direct = useQuery({ queryKey: ['market', 'direct'], queryFn: () => get<Order[]>('/driver/market'), enabled: !!ok, refetchInterval: 8000, select: list => list.filter(o => o.direct?.waiting) });
  // Festpreis-Angebote: gut sichtbar auf der Startseite (nicht nur im Profil)
  const myListings = useQuery({ queryKey: ['my-listings'], queryFn: () => get<Listing[]>('/driver/listings'), enabled: !!ok && !me?.employer });
  const listingCard = !!ok && myListings.data && <ListingPromo listings={myListings.data} />;
  const directList = !!direct.data?.length && <><SectionHeader title="Direktbuchungen – bitte bestätigen" />{direct.data.map(o => <JobCard key={o.id} o={o} />)}</>;
  const later = [...(planned && nextRide ? [nextRide] : []), ...(ride.data?.upcoming ?? [])];
  const plannedList = !!later.length && <><SectionHeader title={later.length === 1 ? 'Geplante Lieferfahrt' : `Geplante Lieferfahrten (${later.length})`} />{later.map(o => <PlannedRide key={o.id} o={o} />)}</>;
  const stats = <Stats active={(current ? 1 : 0) + later.length} done={d?.completedRides ?? 0} rating={d?.rating ?? null} />;
  const others = useOtherJobs(false, !!ok && !current && !me?.employer);
  const { run } = useAction();
  const header = <HeaderMain role="driver" />;
  const pushPrompt = <>
    {me && <PlateNotice me={me} />}{me && <LimitNotice me={me} />}{me && <IdentityNotice me={me} />}
    {me && !me.employer && <ContactCheck me={me} what="Angebote abzugeben und Geld zu bekommen" />}
    <PushCard variant="prompt" text="Erfahre sofort von neuen Aufträgen in deiner Nähe – auch wenn BringMove geschlossen ist." />
  </>;
  const locked = (t: string) => <OnlineCard online={false} locked={t} />;
  const setOnline = (v: boolean) => run(() => post('/driver/online', { online: v }), { title: v ? 'Du bist online' : 'Du bist offline', text: v ? 'Du erhältst jetzt neue Anfragen.' : d?.workArea?.notifyOffline ? 'Neue Aufträge melden wir dir weiter, weil du das eingeschaltet hast.' : 'Neue Aufträge melden wir dir nicht. Ansehen kannst du sie weiter.' });

  if (!token || me?.role !== 'driver') return (
    <Screen header={header}>
      <View style={{ gap: 8, paddingTop: 6 }}><T w="bold" size={22} color={C.navy}>Willkommen bei{'\n'}BringMove!</T><T w="bold" size={19} color={C.navy}>Nimm etwas mit{'\n'}oder liefere als Kurier.</T><T size={16}>Kunden aus deiner Region suchen Hilfe beim Transport. Du entscheidest selbst, welche Aufträge du zu welchem Preis übernimmst.</T></View>
      <Button label="Jetzt Kurier werden" onPress={() => router.push({ pathname: '/register', params: { role: 'driver' } })} />
      <LinkBtn label="Ich habe schon ein Konto" onPress={() => router.push({ pathname: '/login', params: { role: 'driver' } })} />
      <LinkBtn label="Spedition, Kurier oder Umzugsfirma? Als Unternehmen registrieren" size={14} onPress={() => router.push({ pathname: '/register', params: { role: 'company' } })} />
      <Soft style={{ flexDirection: 'row' }}>{([['shield', 'Ausweis\nwird\ngeprüft', C.blue], ['car', 'Preis\nselbst\nbestimmen', C.navy], ['pin', 'Aufträge\nin deiner\nNähe', C.navy]] as const).map(([i, t, c]) => <View key={t} style={{ flex: 1, alignItems: 'center', gap: 6 }}><Icon name={i} size={30} color={c} /><T w="medium" size={13.5} color={C.navy} center>{t}</T></View>)}</Soft>
    </Screen>
  );
  if (!d) return <Screen header={header}><View /></Screen>;
  if (d.verification === 'incomplete') return <Home>{locked('Online gehen ist nach erfolgreicher Prüfung möglich.')}<Task icon="id" title="Unterlagen einreichen" text={me?.accountType === 'company' ? 'Reiche Firmendaten, Gewerbenachweis, Ausweis des Ansprechpartners und Fahrzeugdaten ein, um dein Unternehmen prüfen zu lassen.' : 'Lade Ausweis und Live-Selfie hoch und gib bei Auto dein Fahrzeug an. Danach prüft unser Team deine Angaben.'}><Button label="Jetzt starten" onPress={() => router.push('/driver/onboarding')} style={{ marginTop: 8 }} /></Task><TrustCard title="Sicher & zuverlässig" /></Home>;
  if (d.verification === 'rejected') return (
    <Screen header={header}><View style={{ alignItems: 'center', gap: 18, paddingTop: 16 }}><IconFill name="info" size={104} color={C.slate} /><T w="bold" size={25} color={C.navy} center>Deine Kurierprüfung{'\n'}wurde nicht bestätigt</T>
      <Soft style={{ alignSelf: 'stretch' }}><T center size={16}>Grund: {d.rejectReason}</T></Soft><T center size={17}>Du kannst deine Unterlagen{'\n'}einmal erneut einreichen.</T>
      <Button label="Unterlagen erneut einreichen" onPress={() => router.push('/driver/onboarding')} /><LinkBtn label="Hilfe kontaktieren" onPress={() => router.push('/help')} /></View></Screen>
  );
  if (d.verification === 'suspended') return (
    <Screen header={header}><View style={{ alignItems: 'center', gap: 18, paddingTop: 16 }}><Icon name="lock" size={96} color={C.slate} /><T w="bold" size={25} color={C.navy} center>Dein Kurierkonto ist{'\n'}vorübergehend gesperrt</T>
      <T center size={17}>Wegen einer offenen Klärung kannst du aktuell keine neuen Aufträge annehmen.</T>
      {d.caseId && <View style={{ alignSelf: 'stretch' }}><Info><T w="bold" size={17}>Fall-Nr. {d.caseId}</T><T>Status: In Prüfung durch den Support</T></Info></View>}
      {d.caseId && <Button label="Fall ansehen" onPress={() => router.push(`/case/${d.caseId}`)} />}<LinkBtn label="Hilfe kontaktieren" onPress={() => router.push('/help')} /></View></Screen>
  );
  if (d.verification === 'pending') return (
    <Home>{locked('Online gehen ist nach erfolgreicher Prüfung möglich.')}
      <Card padded style={{ borderWidth: 2, borderColor: C.blue, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="clock" size={30} color={C.blue} /><T w="bold" size={18} color={C.navy}>Deine Prüfung läuft</T></View>
        <T>{`Wir prüfen gerade deinen Ausweis${d.checks.vehicle ? ',' : ' und'} dein Selfie${d.checks.vehicle ? ' und deine Fahrzeugdaten' : ''}.`} Das dauert meist <T w="bold">1–2 Werktage</T>.</T>
        <View style={{ height: 1, backgroundColor: C.line }} />
        {[['pending', 'Ausweis eingereicht'], ['pending', 'Live-Selfie eingereicht'], ...(d.checks.vehicle ? [['pending', 'Fahrzeugdaten eingereicht']] : []), ...(d.trade ? [d.trade.proofUploaded ? ['ok', 'Gewerbeanmeldung hochgeladen'] : d.trade.status === 'none' ? ['ok', 'Privat ohne Gewerbe, bis 250 € im Jahr'] : ['pending', 'Gewerbeanmeldung fehlt noch']] : [])].map(([i, t]) => <View key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><IconFill name={i as any} size={24} color={i === 'ok' ? C.green : C.slate} /><T size={16}>{t}</T></View>)}
      </Card>{me && <TradeUploadCard me={me} />}<TrustCard title="Sicher & zuverlässig" /></Home>
  );
  if (d.checks.selfie !== 'ok') return (
    <Screen header={header}>
      {d.checks.selfie === 'checking'
        ? <Task icon="shieldFace" inline kicker="Status" title="Selfie wird geprüft" text="Wir gleichen dein Selfie mit deinem Ausweis ab. Du bekommst eine Benachrichtigung, sobald du wieder online gehen kannst." />
        : <Task icon="shieldFace" inline title="Live-Selfie erforderlich" text="Bevor du online gehst, bestätige bitte kurz, dass du es bist."><Button label="Selfie aufnehmen" onPress={() => router.push('/driver/selfie')} style={{ marginTop: 8 }} /></Task>}
      {locked('Online gehen ist nach der Prüfung wieder möglich.')}
      <SectionHeader title="Verifizierung" />
      <Card padded style={{ gap: 10 }}><View style={{ flexDirection: 'row', gap: 12 }}><IconFill name="ok" size={24} color={C.green} /><T size={16}>Ausweis – <T w="bold" color={C.green}>Geprüft</T></T></View>
        <View style={{ flexDirection: 'row', gap: 12 }}><IconFill name="pending" size={24} color={C.disabled} /><T size={16}>Live-Selfie – {d.checks.selfie === 'checking' ? 'Wird geprüft' : 'Prüfung ausstehend'}</T></View>
        {d.lastSelfieAt && <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="cal" size={22} color={C.muted} /><T size={16}>Letzte Selfie-Prüfung: {dmy(d.lastSelfieAt)}</T></View>}</Card>
    </Screen>
  );

  const r = current;
  if (r) {
    const toDrop = ['in_transit', 'at_dropoff'].includes(r.status);
    const a = toDrop ? r.drop : r.pickup;
    const lbl = { confirmed: `Heute abholen · ${r.window.slot} Uhr`, at_pickup: 'Am Abholort', in_transit: 'Auf dem Weg zum Lieferort', at_dropoff: 'Am Lieferort' }[r.status as string] ?? '';
    return (
      <Home side={!me?.employer && stats}>{!me?.employer && <OnlineCard online={d.online} onChange={setOnline} notifyOffline={d.workArea?.notifyOffline} />}{pushPrompt}
        {r.status === 'at_pickup' && <Task title="Abholung bestätigen" text="Du bist am Abholort. Lass dir den Code des Verkäufers geben und mache die Pflichtfotos."><Button label="Abholung starten" onPress={() => router.push(`/driver/pickup/${r.id}`)} style={{ marginTop: 8 }} /><LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: r.id } })} /></Task>}
        {r.status === 'at_dropoff' && <Task title="Übergabe bestätigen" text="Du bist am Lieferort. Lass dir den 4-stelligen Übergabe-Code geben und mache die Pflichtfotos."><Button label="Übergabe starten" onPress={() => router.push(`/driver/drop/${r.id}`)} style={{ marginTop: 8 }} /><LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: r.id } })} /></Task>}
        {directList}
        {r.delay?.status === 'pending' && <Info>{`Neue Ankunftszeit ${r.delay.time} Uhr gesendet – wartet auf Bestätigung des Kunden.`}</Info>}
        <LiveShareCard o={r} onlyActive />
        <SectionHeader title="Meine aktive Lieferfahrt" />
        <Card style={{ overflow: 'hidden' }}>
          <View style={{ padding: 14, paddingBottom: 6 }}><Chip label={lbl} tone="blue" dot /></View>
          <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: 14, paddingBottom: 14, alignItems: 'center' }}><Thumb uri={r.image} size={108} h={96} />
            <View style={{ flex: 1, gap: 4 }}><T w="bold" size={19} color={C.navy}>{r.title}</T><View style={{ flexDirection: 'row', gap: 6 }}><Icon name="pin" size={15} color={C.blue} /><T size={13.5} style={{ flex: 1 }}>{a.street ?? a.district},{'\n'}{a.district}</T></View></View></View>
          <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><Button label="Lieferfahrt öffnen  ›" onPress={() => router.push('/driver/ride')} /></View>
        </Card>
        {!!offers.data?.filter(f => f.order.id !== r.id).length && <><SectionHeader title="Meine Angebote" action="Alle anzeigen" onAction={() => router.push({ pathname: '/driver/orders', params: { seg: 'offers' } })} />
          {offers.data.filter(f => f.order.id !== r.id).slice(0, 3).map(f => <OfferRow key={f.id} f={f} />)}</>}
        {!!ride.data?.upcoming?.length && <><SectionHeader title="Danach geplant" />{ride.data.upcoming.map(o => <PlannedRide key={o.id} o={o} />)}</>}
      </Home>
    );
  }
  // Teamfahrer: keine Angebote, kein Online-Schalter, kein Verdienst – das Unternehmen teilt Fahrten zu
  if (me?.employer) return (
    <Home>
      <Card padded style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="truck" size={24} color={C.blue} /><T w="bold" size={17} color={C.navy}>{`Du fährst für ${me.employer.name}`}</T></View>
        <T size={14}>Dein Unternehmen teilt dir Lieferfahrten zu. Du bekommst eine Benachrichtigung, sobald eine neue Lieferfahrt für dich da ist.</T>
      </Card>
      {pushPrompt}
      {plannedList || <Card padded style={{ alignItems: 'center', gap: 8 }}><BoxSearch /><T w="bold" size={18} color={C.navy}>Keine Lieferfahrt eingeteilt</T><T color={C.muted} center>Sobald dir dein Unternehmen eine Lieferfahrt gibt, erscheint sie hier.</T></Card>}
    </Home>
  );
  // Aufträge sieht man immer, auch offline – der Regler gilt nur für die eigene Verfügbarkeit. Direktbuchungen stehen schon oben
  const jobs = (market.data ?? []).filter(o => !o.direct?.waiting);
  const none = !!market.data && !jobs.length;
  return (
    <Home side={<><TrustCard title="Sicher & zuverlässig" />{stats}<Overview count={d.completedRides} />{listingCard}</>}>
      <OnlineCard online={d.online} onChange={setOnline} notifyOffline={d.workArea?.notifyOffline} />
      {pushPrompt}{directList}{plannedList}
      <PromoCard title={none ? 'Aktuell keine neuen Anfragen' : 'Neue Aufträge in deiner Nähe'}
        text={!d.online ? 'Ansehen kannst du Aufträge auch offline. Um Angebote abzugeben, schalte oben auf „Online“.' : none ? 'Wir benachrichtigen dich, sobald neue Aufträge in deiner Nähe eingehen.' : 'Sei schnell und sichere dir einen Transportauftrag.'}>
        {none && !!others.data?.length && <T size={14} color={C.navySoft}>{others.data.length === 1 ? 'Ein weiterer Auftrag passt gerade nicht zu deinem Profil. Ansehen kannst du ihn.' : `${others.data.length} weitere Aufträge passen gerade nicht zu deinem Profil. Ansehen kannst du sie.`}</T>}
        <Button label="Aufträge ansehen" icon="box" onPress={() => router.push('/driver/orders')} />
      </PromoCard>
      {jobs.slice(0, 3).map((o, i) => <FadeIn key={o.id} delay={i * 80}><JobCard o={o} /></FadeIn>)}
    </Home>
  );
}
