/* „Ein Vorgang – drei Perspektiven“: dieselbe Bestellung aus Sicht von Kundin, Geschäft und Fahrer – mit Schritt-Knöpfen je Rolle. */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Chip, Info, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { backend } from '../adapter';
import { providerById, type Provider } from '../data/providers';
import { shopById } from '../data/shops';
import { customerStatus, earningFor, finished, nextAny, nextFor, participantId, useProto, type Order, type Who } from '../store';
import { AutoSwitch, ChatFeed, ProtoScreen, SubHeader } from '../components/Proto';
import { Kicker, Timeline } from '../components/Cards';
import { ROSE_PROMPT } from './Home';
import { cardLabel } from '../persist';


const SEES: Record<Who, string> = {
  shop: 'Sieht: Strauß, Grußkarte, Abholzeit und ggf. den Fahrer. Keine Zahlungsdaten der Kundin.',
  driver: 'Sieht: Abholung im Laden, Lieferadresse und Zeitfenster – die Adresse nur während des Auftrags.',
  provider: 'Sieht: Auftrag, Termin und Adresse – nur seinen eigenen Teil.',
  seller: 'Sieht: Verkauf und Abholzeit.',
};

function RoleCard({ o, who, pr }: { o: Order; who: Who; pr: Provider }) {
  const { advance, orders } = useProto();
  const n = nextFor(o, who, orders);
  return (
    <Card padded style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar initials={pr.initials} color={pr.color} size={42} />
        <View style={{ flex: 1 }}>
          <Kicker>{who === 'shop' ? 'Blumenladen' : who === 'driver' ? 'Fahrerin / Fahrer' : 'Anbieter'}</Kicker>
          <T w="bold" size={16} color={C.navy}>{pr.name}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}><T w="extrabold" size={17} color={C.navy}>{money(earningFor(o, who))}</T><T size={11.5} color={C.muted}>Verdienst (Test)</T></View>
      </View>
      <T size={13.5} color={C.muted}>{SEES[who]}</T>
      <Timeline o={o} highlight={who} />
      {n ? <Button small label={`Als ${pr.name.split(' ')[0]}: ${n.label}`} onPress={() => advance(o.id, n.key)} /> : <Chip label={o.steps.filter(s => s.who === who).every(s => s.done) ? 'Alles erledigt' : 'Wartet auf andere'} tone={o.steps.filter(s => s.who === who).every(s => s.done) ? 'green' : 'grey'} />}
    </Card>
  );
}

export function Flow() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const { orders, placeOrder, simulateNext } = useProto();
  const o = orders.find(x => x.id === order) ?? orders.find(x => x.intentId === 'flowers') ?? orders[0];

  const createDemo = () => {
    const it = backend.interpret(ROSE_PROMPT);
    if (!it) return;
    const slots = { ...it.slots, address: 'Lindenweg 8, 64285 Darmstadt', slot: '16–18 Uhr', card: 'Alles Liebe, Mama!' };
    const fp = backend.flowers(slots);
    const offer = fp.bundles[0];
    if (!offer) return;
    const created = placeOrder(offer, { intentId: 'flowers', slots, slot: 'Heute, 16–18 Uhr' });
    router.setParams({ order: created.id });
  };

  if (!o) return (
    <ProtoScreen header={<SubHeader title="Drei Perspektiven" sub="Ein Vorgang, alle Beteiligten" />}>
      <T>Lege eine Beispiel-Bestellung an: 20 rote Rosen für die Mutter, Budget 40 €. Danach siehst du, wie Kundin, Blumenladen und Fahrerin denselben Auftrag erleben.</T>
      <Button label="Rosen-Beispiel anlegen" onPress={createDemo} />
      <Info tone="grey">Nur im Prototyp. Es wird nichts bestellt und niemand benachrichtigt.</Info>
    </ProtoScreen>
  );

  const roles = (['shop', 'provider', 'driver'] as Who[]).map(who => ({ who, pr: providerById(participantId(o, who)) })).filter((x): x is { who: Who; pr: Provider } => !!x.pr);
  const next = nextAny(o, orders);
  const pickup = !o.offer.driverId && o.kind === 'shop';
  return (
    <ProtoScreen header={<SubHeader title="Drei Perspektiven" sub={o.title} />}
      footer={!finished(o) && next ? <Button label={`Nächsten Schritt simulieren: ${next.label}`} kind="outline" onPress={() => simulateNext(o.id)} /> : <Button label="Neues Rosen-Beispiel" kind="outline" onPress={createDemo} />}>
      <Card padded style={{ gap: 8, borderColor: C.blue, borderWidth: 2 }}>
        <Kicker>Kundin · Sophie</Kicker>
        <T w="extrabold" size={20} color={finished(o) ? C.green : C.navy}>{customerStatus(o)}</T>
        <T size={14}>{o.title}{shopById(o.offer.shopId) ? ` · ${shopById(o.offer.shopId)!.name}` : ''}</T>
        <T size={14}>{pickup ? `Holt selbst ab · ${o.slot}` : `An: ${o.address} · ${o.slot}`}</T>
        {o.card ? <T size={14}>{`Grußkarte: ${cardLabel(o.card)}`}</T> : null}
        <View style={{ flexDirection: 'row' }}><T w="bold" style={{ flex: 1 }}>Bezahlt (Test)</T><T w="extrabold" size={18} color={C.navy}>{money(o.offer.total)}</T></View>
        <Button small kind="outline" label="Kundenansicht öffnen" onPress={() => router.push(p(`/order/${o.id}`))} />
      </Card>
      <AutoSwitch />
      {roles.map(r => <RoleCard key={r.who} o={o} who={r.who} pr={r.pr} />)}
      <Kicker>Nachrichten an die Kundin</Kicker>
      <ChatFeed chat={o.chat} />
      <Info tone="grey">Jeder Beteiligte sieht nur seinen Teil. Verträge und Zahlungen bleiben je Leistung getrennt (Geschäft ↔ Kundin, Fahrerin ↔ Kundin). Alle Beträge sind Beispielwerte.</Info>
    </ProtoScreen>
  );
}
