/* Kundensicht: Aufträge (laufend, Anfragen mit Angeboten, abgeschlossen) und Bestellzusammenfassung mit Live-Status */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, HeaderTitle, Info, MapSvg, Row, SectionHeader, T } from '@/prototype/kit/ui';
import { FadeIn, SuccessCheck } from '@/components/anim';
import { C } from '@/lib/theme';
import { money, hm } from '@/lib/format';
import { p } from '../config';
import { MODES, providerById, type Provider } from '../data/providers';
import { shopById } from '../data/shops';
import { LISTINGS } from '../data/listings';
import { AutoSwitch, ChatFeed, IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { Kicker, PriceBreakdown, StatusChip, Timeline } from '../components/Cards';
import { customerStatus, finished, isDone, nextAny, participantId, useProto, type Order, type Who } from '../store';
import { ask } from './Home';
import { cardLabel } from '../persist';
import { AiMessages } from '../components/AiMessages';


export function OrderRow({ o }: { o: Order }) {
  return (
    <Card onPress={() => router.push(p(`/order/${o.id}`))} accessibilityLabel={`${o.title}: ${customerStatus(o)}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
      <IconBubble name={o.icon} size={48} />
      <View style={{ flex: 1, gap: 4 }}>
        <T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{o.title}</T>
        <T size={13} color={C.muted} numberOfLines={1}>{o.offer.subtitle}</T>
        <StatusChip o={o} />
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}><T w="bold" size={15} color={C.navy}>{money(o.offer.total)}</T><T size={12} color={C.muted}>{hm(o.createdAt)} Uhr</T></View>
    </Card>
  );
}

export function Orders() {
  const { orders, requests, offers, projects, acceptProviderOffer } = useProto();
  const running = orders.filter(o => !finished(o)), done = orders.filter(finished);
  const mine = requests.filter(r => r.own);
  return (
    <ProtoScreen header={<HeaderTitle title="Aufträge" sub="Bestellungen, Buchungen und Anfragen" />}>
      {!orders.length && !mine.length && !projects.length && (
        <Empty icon="box" title="Noch keine Aufträge" text="Beschreib dein Anliegen – BringMove stellt dir die passende Lösung zusammen.">
          <Button label="Anliegen beschreiben" onPress={() => ask('')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
        </Empty>
      )}
      {projects.length > 0 && <SectionHeader title="Projekte" />}
      {projects.map(pr => (
        <Card key={pr.id} onPress={() => router.push(p(`/project/${pr.id}`))} accessibilityLabel={`Projekt ${pr.title} öffnen`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
          <IconBubble name="layers" />
          <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{pr.title}</T>
            <T size={13} color={C.muted}>{pr.bookedAt ? `Gebucht (Test) · ${pr.parts.length} Verträge` : `${pr.parts.reduce((n, x) => n + x.offers.length, 0)} Angebote · BringMove sucht noch`}</T></View>
          <PIcon name="right" size={18} />
        </Card>
      ))}
      {running.length > 0 && <SectionHeader title="Laufend" />}
      {running.map(o => <OrderRow key={o.id} o={o} />)}
      {mine.length > 0 && <SectionHeader title="Deine Anfragen" />}
      {mine.map(r => {
        const got = offers.filter(o => o.requestId === r.id && o.status === 'sent');
        return (
          <Card key={r.id} style={{ padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconBubble name={r.icon} />
              <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>{r.title}</T><T size={13} color={C.muted}>{got.length ? `${got.length} Angebot${got.length === 1 ? '' : 'e'} erhalten` : 'Wartet auf Angebote von Anbietern'}</T></View>
            </View>
            {got.map(o => {
              const pr = providerById(o.providerId)!;
              return (
                <View key={o.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <Avatar initials={pr.initials} color={pr.color} size={38} />
                    <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{pr.name}</T><T size={13} color={C.muted} numberOfLines={2}>{o.note || pr.title}</T></View>
                    <T w="bold" size={16} color={C.navy}>{money(o.price + 2)}</T>
                  </View>
                  <Button small label="Angebot annehmen (Test)" onPress={() => { const ord = acceptProviderOffer(o.id); if (ord) router.push(p(`/order/${ord.id}?neu=1`)); }} />
                </View>
              );
            })}
            {!got.length && <Info tone="grey">Tipp: Wechsle in den Anbieterbereich und mach als passender Anbieter ein Angebot.</Info>}
          </Card>
        );
      })}
      {done.length > 0 && <SectionHeader title="Abgeschlossen" />}
      {done.map(o => <OrderRow key={o.id} o={o} />)}
    </ProtoScreen>
  );
}

/* ---------- Bestellzusammenfassung ---------- */
const WHO_TEXT: Record<Who, string> = { shop: 'Geschäft', driver: 'Fahrer', provider: 'Anbieter', seller: 'Verkäufer' };
const progressOf = (o: Order) => (finished(o) ? 1 : isDone(o, 'pickup') || isDone(o, 'start') ? 0.6 : isDone(o, 'driver_accept') || isDone(o, 'provider_accept') ? 0.2 : 0.05);

export function OrderDetail() {
  const { id, neu } = useLocalSearchParams<{ id: string; neu?: string }>();
  const { orders, simulateNext, setProvider } = useProto();
  const o = orders.find(x => x.id === id);
  if (!o) return <ProtoScreen header={<SubHeader title="Bestellung" />}><Empty icon="box" title="Nicht gefunden" text="Diese Testbestellung gibt es nicht mehr (Demo zurückgesetzt?)." /></ProtoScreen>;
  const shop = shopById(o.offer.shopId);
  const listing = o.offer.listingId ? LISTINGS.find(l => l.id === o.offer.listingId) : undefined;
  const people: { who: Who; pr: Provider }[] = (['shop', 'provider', 'driver'] as Who[]).map(who => ({ who, pr: providerById(participantId(o, who))! })).filter(x => !!x.pr);
  const next = nextAny(o, orders);
  const pickup = !!shop && !o.offer.driverId && o.kind === 'shop';
  const done = finished(o);
  const openAs = (pr: Provider) => { setProvider(pr.id); router.push(p(`/provider/job/${o.id}`)); };

  return (
    <ProtoScreen header={<SubHeader title={neu ? 'Testbestellung aufgegeben' : 'Deine Bestellung'} sub={o.title} />}
      footer={<>{!done && next && <Button label={`Nächsten Schritt simulieren: ${next.label}`} kind="outline" onPress={() => simulateNext(o.id)} />}<Button label="Alle Perspektiven ansehen" kind="link" onPress={() => router.push(p(`/flow?order=${o.id}`))} /></>}>
      {neu && (
        <FadeIn style={{ alignItems: 'center', gap: 4 }}>
          <SuccessCheck size={84} />
          <T w="extrabold" size={22} color={C.navy} center>{o.intentId === 'flowers' ? 'Deine Test-Bestellung der Rosen ist angelegt' : 'Test-Bestellung angelegt'}</T>
          <T color={C.muted} center>{`Die Beispiel-Anbieter ${people.map(x => x.pr.name).join(' und ')} sehen den Auftrag jetzt im simulierten Anbieterbereich. Es wurde niemand benachrichtigt, nichts bestellt und nichts bezahlt.${pickup ? ' Du holst selbst ab – kein Fahrer nötig.' : ''}`}</T>
        </FadeIn>
      )}
      <Card style={{ overflow: 'hidden' }}>
        {o.kind !== 'service' && !pickup && <MapSvg progress={progressOf(o)} car={!done && isDone(o, 'pickup')} height={150} seed={o.title.length} />}
        <View style={{ padding: 14, gap: 6 }}>
          <Kicker>Status</Kicker>
          <T w="extrabold" size={21} color={done ? C.green : C.navy}>{customerStatus(o)}</T>
          <T size={14} color={C.muted}>{o.slot}{o.offer.mode ? ` · ${MODES[o.offer.mode].label}` : ''}</T>
        </View>
      </Card>

      <SectionHeader title="Übersicht" />
      <Card style={{ paddingVertical: 2 }}>
        <Row icon="box" label={o.title} />
        {shop && <Row icon="store" label="Geschäft" value={shop.name} />}
        {listing && <Row icon="tag" label="Verkäufer" value={listing.seller} />}
        {pickup ? <Row icon="pin" label="Übergabe" value={`Du holst bei ${shop!.name} ab`} /> : <Row icon="pin" label={o.recipient ? 'Lieferung an' : 'Adresse'} value={o.address} />}
        {o.card && <Row icon="doc" label="Grußkarte" value={cardLabel(o.card)} />}
        {o.details.map(d => <Row key={d} icon="task" label={d} />)}
      </Card>
      <Card padded style={{ gap: 8 }}><T size={13} w="semibold" color={C.orange}>Testbeleg – keine Zahlung, kein Vertrag</T><PriceBreakdown lines={o.offer.lines} total={o.offer.total} /></Card>

      <SectionHeader title="Ablauf" />
      <Card padded><Timeline o={o} /></Card>

      <SectionHeader title="Nachrichten" />
      <AutoSwitch />
      <ChatFeed chat={o.chat} />
      <AiMessages o={o} />

      <SectionHeader title="Beteiligte" />
      <T size={14} color={C.muted}>Ein Vorgang, mehrere Anbieter: Jeder sieht genau seinen Teil. Tippe, um die Ansicht des Anbieters zu öffnen.</T>
      {people.map(({ who, pr }) => (
        <Card key={who} onPress={() => openAs(pr)} accessibilityLabel={`Ansicht von ${pr.name} öffnen`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
          <Avatar initials={pr.initials} color={pr.color} size={42} />
          <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>{pr.name}</T><T size={13} color={C.muted}>{WHO_TEXT[who]} · Ansicht öffnen</T></View>
          <PIcon name="right" size={18} />
        </Card>
      ))}
      <Info tone="grey">Prototyp: keine echte Bestellung, keine Zahlung, keine Benachrichtigung an echte Personen.</Info>
    </ProtoScreen>
  );
}
