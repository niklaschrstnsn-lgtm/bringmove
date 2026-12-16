/*
 * KI-Assistent: Der Kunde beschreibt sein Anliegen, BringMove erkennt die Absicht, fragt fehlende Angaben nach
 * und stellt eine passende Lösung zusammen (Geschäft + Produkt + Fahrer bzw. Dienstleister). Alles simuliert (adapter.ts).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Chip, Info, Row, Sheet, T, MAX_W } from '@/components/ui';
import { FadeIn } from '@/components/anim';
import { C, F } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { backend } from '../adapter';
import { intentById, recipientLabel, type Intent, type Question, type Slots } from '../ai/intents';
import { MODES, SLOTS, providerById } from '../data/providers';
import { shopById, type Product, type Shop } from '../data/shops';
import { listingOffer, type Offer } from '../ai/proposals';
import { LISTINGS } from '../data/listings';
import { AREAS } from '../data/categories';
import { IconBubble, ProtoBanner, SubHeader } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { Kicker, OfferCard, Pill, PriceBreakdown, ProviderRow, ShopCard, eta, km } from '../components/Cards';
import { useProto } from '../store';
import { EXAMPLES } from './Home';

type Msg =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'ai'; kind: 'text'; text: string }
  | { id: number; from: 'ai'; kind: 'understood'; chips: string[]; plan: string }
  | { id: number; from: 'ai'; kind: 'question'; q: Question }
  | { id: number; from: 'ai'; kind: 'shops'; shops: (Shop & { km: number })[] }
  | { id: number; from: 'ai'; kind: 'products'; products: (Product & { shop: Shop })[]; budget: number | null }
  | { id: number; from: 'ai'; kind: 'drivers'; drivers: ReturnType<typeof backend.flowers>['drivers'] }
  | { id: number; from: 'ai'; kind: 'offers'; offers: Offer[]; budget: number | null; request?: boolean }
  | { id: number; from: 'ai'; kind: 'fallback' };
type AiMsg = Exclude<Msg, { from: 'user' }>;
type NewAi = AiMsg extends infer M ? (M extends AiMsg ? Omit<M, 'id'> : never) : never;

const SAMPLE_ADDRESS: Record<string, string> = { flowers: 'Lindenweg 8, 64285 Darmstadt', courier_from: 'Rheinstraße 40, 64283 Darmstadt', default: 'Musterweg 12, 64283 Darmstadt' };

/** Zeitfenster, die heute noch möglich sind (sonst morgen) */
function slotOptions(now: number, day?: string) {
  const h = Number(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(now));
  if (day === 'morgen') return SLOTS.map(s => `Morgen ${s}`);
  const today = SLOTS.filter(s => Number(s.slice(0, 2)) + 1 > h);
  return today.length ? ['So schnell wie möglich', ...today] : SLOTS.map(s => `Morgen ${s}`);
}

let mid = 0;

export function Assistant() {
  const { q: initial } = useLocalSearchParams<{ q?: string }>();
  const insets = useSafeAreaInsets();
  const { placeOrder, postRequest } = useProto();
  const [now] = useState(() => Date.now());
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conv, setConv] = useState<{ intent: Intent; slots: Slots; stage: 'ask' | 'done' } | null>(null);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [pick, setPick] = useState<{ offer: Offer; budget: number | null } | null>(null);
  const [sent, setSent] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scroll = useRef<any>(null);
  const started = useRef(false);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** KI-Nachrichten nacheinander mit Tipp-Animation einblenden */
  const say = (list: NewAi[], gap = 650) => {
    list.forEach((m, i) => {
      timers.current.push(setTimeout(() => setTyping(true), i * gap));
      timers.current.push(setTimeout(() => { setMsgs(prev => [...prev, { ...m, id: ++mid } as Msg]); if (i === list.length - 1) setTyping(false); }, i * gap + gap * 0.8));
    });
  };

  const proceed = (intent: Intent, slots: Slots, pre: NewAi[] = []) => {
    const missing = backend.missing(intent, slots);
    if (missing.length) {
      let q = missing[0];
      // Abends gibt es heute keine Zeitfenster mehr: ehrlich sagen statt „heute“ fragen und „morgen“ anbieten
      if (q.kind === 'slot' && slotOptions(Date.now(), slots.day)[0]?.startsWith('Morgen')) q = { ...q, ask: q.ask.includes('heute') ? 'Heute liefert leider niemand mehr. Wann sollen sie morgen ankommen?' : `${q.ask} Heute ist kein Zeitfenster mehr frei.` };
      setConv({ intent, slots, stage: 'ask' }); say([...pre, { from: 'ai', kind: 'question', q }]); return;
    }
    setConv({ intent, slots, stage: 'done' });
    if (intent.proposal === 'flowers') {
      const fp = backend.flowers(slots);
      say([...pre,
        { from: 'ai', kind: 'text', text: `Ich habe ${fp.shops.length} Blumenläden in der Nähe der Lieferadresse gefunden.` },
        { from: 'ai', kind: 'shops', shops: fp.shops },
        { from: 'ai', kind: 'products', products: fp.products, budget: fp.budget },
        { from: 'ai', kind: 'drivers', drivers: fp.drivers },
        { from: 'ai', kind: 'offers', offers: fp.bundles, budget: fp.budget },
      ], 900);
      return;
    }
    const offers = backend.propose(intent, slots);
    say([...pre,
      { from: 'ai', kind: 'text', text: offers.length ? `Ich habe ${offers.length} passende ${offers.length === 1 ? 'Lösung' : 'Lösungen'} für dich zusammengestellt.` : 'Für diese Angaben habe ich gerade niemanden gefunden – schick eine Anfrage, dann melden sich Anbieter bei dir.' },
      { from: 'ai', kind: 'offers', offers, budget: slots.budget && /^\d/.test(slots.budget) ? Number(slots.budget) : null, request: intent.proposal === 'service' || intent.proposal === 'delivery' },
    ], 800);
  };

  const userSays = (text: string) => {
    const t = text.trim(); if (!t) return;
    setMsgs(prev => [...prev, { id: ++mid, from: 'user', text: t }]);
    setInput('');
    if (conv && conv.stage === 'ask') {
      const q = backend.missing(conv.intent, conv.slots)[0];
      if (q) { proceed(conv.intent, backend.answer(conv.intent, conv.slots, q.key, t)); return; }
    }
    const it = backend.interpret(t);
    if (!it) { setConv(null); say([{ from: 'ai', kind: 'fallback' }]); return; }
    setSent(false);
    proceed(it.intent, it.slots, [{ from: 'ai', kind: 'understood', chips: it.chips, plan: it.intent.plan }]);
  };

  useEffect(() => {
    if (started.current) return; started.current = true;
    if (initial) { timers.current.push(setTimeout(() => userSays(String(initial)), 0)); return; }
    else say([{ from: 'ai', kind: 'text', text: 'Hallo Sophie! Beschreib mir einfach, was du erledigen möchtest – ich finde die passende Lösung: Geschäft, Fahrer, Handwerker oder Helfer.' }], 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim ersten Öffnen
  }, []);

  const active = conv?.stage === 'ask' ? backend.missing(conv.intent, conv.slots)[0] : undefined;
  const lastQ = [...msgs].reverse().find(m => m.from === 'ai' && 'kind' in m && m.kind === 'question') as Extract<Msg, { kind: 'question' }> | undefined;
  const showReplies = !!active && !typing && lastQ?.q.key === active.key && msgs[msgs.length - 1]?.id === lastQ?.id;

  const order = () => {
    if (!pick || !conv) return;
    const s = conv.slots;
    const details = [s.list ? `Einkaufsliste: ${s.list}` : '', s.what ? `Möbel: ${s.what}` : '', s.job ? `Auftrag: ${s.job}` : '', s.floor ? `Stockwerk: ${s.floor}` : '', s.from ? `Abholung: ${s.from}` : '', s.freq ? `Häufigkeit: ${s.freq}` : ''].filter(Boolean);
    const o = placeOrder(pick.offer, { intentId: conv.intent.id, slots: s, slot: s.slot ?? s.when ?? pick.offer.slot, details });
    setPick(null);
    router.replace(p(`/order/${o.id}?neu=1`));
  };

  const sendRequest = () => {
    if (!conv) return;
    const s = conv.slots;
    postRequest({ title: conv.intent.label + (s.job ? `: ${s.job}` : ''), text: [s.what, s.list, s.freq, s.gsize, s.rooms, s.floor, s.when].filter(Boolean).join(' · ') || 'Anfrage aus dem BringMove-Assistenten', skill: conv.intent.skill, customer: 'Sophie (du)', district: 'Innenstadt', x: 0, y: 0, slot: (s.slot?.replace(/^Morgen /, '') as any) || '14–16 Uhr', hours: 2, budget: undefined, icon: conv.intent.icon, size: s.size === 'Passt in eine Tasche' ? 'XS' : s.size === 'Karton bis 15 kg' ? 'S' : undefined });
    setSent(true);
    say([{ from: 'ai', kind: 'text', text: 'Deine Anfrage ist raus. Passende Anbieter sehen sie jetzt in ihrem Anbieterbereich und können dir ein eigenes Angebot machen. Du findest die Antworten unter „Aufträge“.' }]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.soft2 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top, backgroundColor: '#fff' }}>
        <ProtoBanner />
        <View style={{ width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
          <SubHeader title="BringMove-Assistent" sub={conv ? conv.intent.label : 'Beschreib dein Anliegen'} right={<IconBubble name="sparkles" size={38} />} />
        </View>
      </View>
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        {msgs.map(m => m.from === 'user' ? <UserBubble key={m.id} text={m.text} /> : <AiMessage key={m.id} m={m} conv={conv} onPick={(offer, budget) => setPick({ offer, budget })} onAsk={userSays} onRequest={sendRequest} sent={sent} />)}
        {typing && <Typing />}
        {showReplies && active && <Replies q={active} intentId={conv!.intent.id} slots={conv!.slots} now={now} onPick={userSays} />}
      </ScrollView>
      <View style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line, paddingBottom: Math.max(insets.bottom, 10) }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end', padding: 10, paddingHorizontal: 14, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
          <TextInput value={input} onChangeText={setInput} placeholder={active?.placeholder ?? (active ? 'Antwort schreiben' : 'Was möchtest du erledigen?')} placeholderTextColor="#8E98B3"
            accessibilityLabel="Nachricht an den Assistenten" onSubmitEditing={() => userSays(input)} returnKeyType="send" blurOnSubmit={false}
            style={[{ flex: 1, minHeight: 46, maxHeight: 120, borderRadius: 14, borderWidth: 1.5, borderColor: C.field, paddingHorizontal: 14, paddingVertical: 10, fontFamily: F.medium, fontSize: 16, color: C.ink, backgroundColor: '#fff' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          <Pressable onPress={() => userSays(input)} disabled={!input.trim()} accessibilityRole="button" accessibilityLabel="Senden" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: input.trim() ? C.blue : C.grey, alignItems: 'center', justifyContent: 'center' }}>
            <PIcon name="send" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>
      {pick && conv && <ConfirmSheet pick={pick} intent={conv.intent} slots={conv.slots} onClose={() => setPick(null)} onOrder={order} />}
    </KeyboardAvoidingView>
  );
}

/* ---------- Nachrichten ---------- */
function UserBubble({ text }: { text: string }) {
  return <FadeIn distance={6} style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: C.blue, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}><T size={15.5} color="#fff">{text}</T></FadeIn>;
}
function AiBubble({ children }: { children: ReactNode }) {
  return (
    <FadeIn distance={6} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', maxWidth: '94%' }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}><PIcon name="sparkles" size={16} color="#fff" /></View>
      <View style={{ flex: 1, gap: 8 }}>{children}</View>
    </FadeIn>
  );
}
const Bubble = ({ text }: { text: string }) => <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 18, borderTopLeftRadius: 6, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 10 }}><T size={15.5}>{text}</T></View>;

function Typing() {
  return <AiBubble><View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', gap: 5 }} accessibilityLabel="Assistent schreibt">
    {[0, 1, 2].map(i => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === 1 ? '#9DB3EE' : '#C6D3F4' }} />)}
  </View></AiBubble>;
}

function AiMessage({ m, conv, onPick, onAsk, onRequest, sent }: { m: AiMsg; conv: { intent: Intent; slots: Slots } | null; onPick: (o: Offer, budget: number | null) => void; onAsk: (t: string) => void; onRequest: () => void; sent: boolean }) {
  switch (m.kind) {
    case 'text': return <AiBubble><Bubble text={m.text} /></AiBubble>;
    case 'question': return <AiBubble><Bubble text={m.q.ask} /></AiBubble>;
    case 'understood': return (
      <AiBubble>
        <Card style={{ padding: 14, gap: 10 }}>
          <Kicker>Ich habe verstanden</Kicker>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{m.chips.map((c, i) => <Chip key={c} label={c} tone={i === 0 ? 'blue' : 'green'} dot={i === 0} />)}</View>
          <T size={14.5} color={C.muted}>{m.plan}</T>
        </Card>
      </AiBubble>
    );
    case 'shops': return (
      <AiBubble>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 10, paddingVertical: 2 }}>
          {m.shops.map(s => <ShopCard key={s.id} s={s} km={s.km} compact />)}
        </ScrollView>
      </AiBubble>
    );
    case 'products': return (
      <AiBubble>
        <Bubble text={m.products.length ? `Diese Sträuße passen zu deinem Wunsch:` : 'Genau diesen Strauß hat gerade niemand – ich zeige dir Alternativen.'} />
        <Card style={{ paddingVertical: 4 }}>
          {m.products.map((x, i) => (
            <View key={x.id} style={[{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
              <IconBubble name={x.icon} size={40} color="#fff" bg={x.shop.color} />
              <View style={{ flex: 1 }}><T w="semibold" size={14.5} color={C.navy}>{x.title}</T><T size={12.5} color={C.muted}>{x.shop.name}</T></View>
              <View style={{ alignItems: 'flex-end' }}><T w="bold" size={15} color={C.navy}>{money(x.price)}</T>{m.budget != null && x.price > m.budget && <T size={12} color={C.orange}>über Budget</T>}</View>
            </View>
          ))}
        </Card>
      </AiBubble>
    );
    case 'drivers': return (
      <AiBubble>
        <Bubble text={`${m.drivers.length} Fahrer können heute liefern:`} />
        <Card style={{ padding: 12, gap: 12 }}>
          {m.drivers.slice(0, 3).map(d => <ProviderRow key={d.p.id} pr={d.p} sub={`${MODES[d.q.mode].label} · ${eta(d.q.minutes)} Fahrzeit · ${km(d.q.km)}`} right={<T w="bold" size={14.5} color={C.navy}>ab {money(d.q.price)}</T>} />)}
        </Card>
      </AiBubble>
    );
    case 'offers': return (
      <AiBubble>
        {m.offers.length > 0 && <Bubble text={conv?.intent.proposal === 'flowers' ? 'Meine Vorschläge – Strauß und Lieferung zusammen, inklusive aller Kosten:' : 'Wähle ein Angebot aus:'} />}
        {m.offers.map(o => <OfferCard key={o.id} o={o} onPress={() => onPick(o, m.budget)} />)}
        {m.request && (sent ? <Info>Anfrage gesendet – Antworten findest du unter „Aufträge“.</Info>
          : <Button label="Anfrage an alle passenden Anbieter senden" kind="outline" onPress={onRequest} />)}
      </AiBubble>
    );
    case 'fallback': return (
      <AiBubble>
        <Bubble text="Das habe ich noch nicht ganz verstanden. Worum geht es ungefähr? Du kannst auch eines dieser Beispiele antippen:" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {AREAS.map(a => <Pill key={a.id} label={a.short} icon={a.icon} onPress={() => router.push(p(a.route))} />)}
        </View>
        <View style={{ gap: 6 }}>{EXAMPLES.slice(0, 3).map(e => <Pill key={e} label={e} onPress={() => onAsk(e)} />)}</View>
      </AiBubble>
    );
  }
}

/** Schnellantworten zur aktuellen Rückfrage */
function Replies({ q, intentId, slots, now, onPick }: { q: Question; intentId: string; slots: Slots; now: number; onPick: (t: string) => void }) {
  let opts: string[] = [];
  if (q.kind === 'slot') opts = slotOptions(now, slots.day);
  else if (q.kind === 'choice') opts = q.options ?? [];
  else if (q.kind === 'address') opts = [q.key === 'from' ? SAMPLE_ADDRESS.courier_from : SAMPLE_ADDRESS[intentId] ?? SAMPLE_ADDRESS.default];
  else { if (q.suggest) opts.push(q.suggest); if (q.skip) opts.push(q.skip); }
  return (
    <FadeIn distance={6} style={{ paddingLeft: 38, gap: 8 }}>
      {q.kind === 'address' && <T size={12.5} color={C.muted}>Beispieladresse antippen oder eigene eintippen:</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{opts.map(o => <Pill key={o} label={o} icon={q.kind === 'address' ? 'pin' : q.kind === 'slot' ? 'clock' : undefined} onPress={() => onPick(o)} />)}</View>
    </FadeIn>
  );
}

/* ---------- Bestellung prüfen ---------- */
function ConfirmSheet({ pick, intent, slots, onClose, onOrder }: { pick: { offer: Offer; budget: number | null }; intent: Intent; slots: Slots; onClose: () => void; onOrder: () => void }) {
  const o = pick.offer;
  const shop = shopById(o.shopId), driver = providerById(o.driverId), pro = providerById(o.providerId), helper = providerById(o.helperId);
  const listing = o.listingId ? LISTINGS.find(l => l.id === o.listingId) : undefined;
  return (
    <Sheet visible onClose={onClose} title="Bestellung prüfen"
      actions={<><Button label="Testbestellung abschließen" onPress={onOrder} /><Button label="Zurück zu den Angeboten" kind="link" onPress={onClose} /></>}>
      <Card style={{ paddingVertical: 2 }}>
        <Row icon="box" label={o.title} />
        {shop && <Row icon="store" label="Geschäft" value={shop.name} />}
        {listing && <Row icon="tag" label="Verkäufer" value={listing.seller} />}
        {pro && <Row icon="wrench" label="Anbieter" value={pro.name} />}
        {driver && <Row icon="truck" label={o.kind === 'service' ? 'Transporter' : 'Lieferung'} value={`${driver.name}${o.mode ? ` · ${MODES[o.mode].label}` : ''}`} />}
        {helper && <Row icon="users" label="Tragehilfe" value={helper.name} />}
        {slots.address && <Row icon="pin" label={intent.id === 'flowers' ? `An ${recipientLabel(slots.recipient) ?? 'Empfänger'}` : 'Adresse'} value={slots.address} />}
        {(slots.slot || slots.when || o.slot) && <Row icon="clock" label="Zeit" value={slots.slot ?? slots.when ?? o.slot} />}
        {intent.id === 'flowers' && <Row icon="doc" label="Grußkarte" value={slots.card && slots.card !== 'Ohne Grußkarte' ? `„${slots.card}“` : 'Keine'} />}
      </Card>
      <Card padded><PriceBreakdown lines={o.lines} total={o.total} budget={pick.budget} /></Card>
      <Info icon="info">Testbestellung im Prototyp: Es wird nichts bestellt und nichts bezahlt. Geschäft und Fahrer sehen den Auftrag nur hier im Prototyp.</Info>
    </Sheet>
  );
}

/** Für den Marktplatz: Kauf mit Lieferung ohne Chat (gleiche Bestätigung) */
export const marketOfferFor = (id: string) => { const l = LISTINGS.find(x => x.id === id); return l ? listingOffer(l) : null; };
export const intentLabel = (id?: string) => intentById(id)?.label;
