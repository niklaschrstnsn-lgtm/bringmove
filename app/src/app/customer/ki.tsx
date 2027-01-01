/* KI-Assistent: Die KI führt das Gespräch selbst (docs/KI_GESPRAECH.md, Wunsch Eigentümer 31.12.2026). Sprechen oder schreiben.
 * Die App prüft vorher Notfall und Verbotenes und liest Adressen selbst aus (lib/kigespraech.ts), die KI versteht und fragt nach (backend /api/ai/chat).
 * Sie bucht und bezahlt nie: Am Ende öffnet sich die Übersicht der Anfrage (request.tsx, Schritt 4), abgeschickt wird nur dort mit dem Knopf.
 * Fällt die KI aus, geht es mit dem Formular weiter, mit allem, was schon gesagt wurde. */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get, post, type Listing } from '@/lib/api';
import { dayText } from '@/lib/draft';
import { Redirect, router } from 'expo-router';
import { AlarmNote } from '@/components/AiFill';
import { ChatPhoto, type ItemIdea } from '@/components/ChatPhoto';
import { HitList } from '@/components/HitList';
import { ListingCard } from '@/components/ListingCard';
import { Robot } from '@/components/Easy';
import { MicButton } from '@/components/MicButton';
import { Button, Icon, LinkBtn, Photo, Screen, T } from '@/components/ui';
import { askChat, keepWish, wishOf, type ChatFields } from '@/lib/ai';
import { canCall, useCall } from '@/lib/call';
import { keepSpoken } from '@/lib/gespraech';
import { pointerFor, type Pointer } from '@/lib/pointer';
import { EasySheet } from '@/components/EasySwitch';
import { dataOf, haveOf, readPlaces, searchFor, stopFor, type Places, type Wanted } from '@/lib/kigespraech';
import { Bubble, ChatHead } from '@/components/Bubbles';
import { useMarketLive } from '@/lib/market';
import { findIn, type Hit } from '@/lib/find';
import { useGroupsLive } from '@/lib/groups';
import { sitesLive } from '@/lib/local';
import { useServicesLive } from '@/lib/services';
import { shopsLive } from '@/lib/shops';
import { marketPath, useSession } from '@/lib/session';
import { useDictation } from '@/lib/speech';
import { C, F, R } from '@/lib/theme';

type Line = { me?: boolean; text: string; photo?: string; /** nur auf dem Gerät, geht nie an die KI (die Begrüßung nennt den Vornamen) */ local?: boolean };
const SIZE_WORD: Record<string, string> = { XS: 'sehr klein, passt in einen Rucksack', S: 'klein, wie ein Karton', M: 'mittel, wie ein Stuhl', L: 'groß, wie ein Sofa oder Schrank' };
type Stop = { alarm?: 'emergency' | 'fraud'; links: { label: string; to: string }[] };
const EMPTY: Places = { pickup: {}, drop: {} };

export default function AiChat() {
  const { me } = useSession(), [first] = useState(() => wishOf(me?.id)), mic = useDictation(), end = useRef<any>(null);
  const [lines, setLines] = useState<Line[]>([]), [fields, setFields] = useState<ChatFields>({}), [places, setPlaces] = useState<Places>(EMPTY), [asking, setAsking] = useState<string | null>(null);
  const [priceWanted, setPriceWanted] = useState(false), [done, setDone] = useState(false), [down, setDown] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), [stop, setStop] = useState<Stop | null>(null);
  const on = !!me?.ai?.available && me.ai.on, market = useMarketLive(), groups = useGroupsLive(), services = useServicesLive();
  const [pointer, setPointer] = useState<Pointer | null>(null), [look, setLook] = useState(false); // vorhandene Funktion, die zum Satz passt
  const [wanted, setWanted] = useState<Wanted | null>(null), [hits, setHits] = useState<Hit[]>([]); // Suche erkannt und ihre Treffer

  const heard = useRef<(words: string) => void>(() => {});
  const call = useCall(words => heard.current(words));
  /** Antwort zeigen; im Gespräch auch vorlesen und, wenn es weitergeht, wieder zuhören */
  const reply = (shown: Line[], text: string, listen = true) => { setLines([...shown, { text }]); if (call.active.current) call.say(text, listen); };

  const answer = async (words: string) => {
    mic.cancel(); call.hush(); setText(''); setStop(null); setDown(''); setWanted(null); setHits([]); setPointer(null);
    const shown = [...lines, { me: true, text: words }]; setLines(shown);
    const halt = stopFor(words);
    if (halt) { // nichts geht an die KI
      reply(shown, halt.say, false);
      setStop(halt.alarm ? { alarm: halt.kind === 'fraud' ? 'fraud' : 'emergency', links: [] } : { links: halt.buttons.filter(b => !b.to.startsWith('/customer/anfrage')) }); return;
    }
    const search = searchFor(words);
    if (search) { // suchen ist kein Transport: nichts geht an die KI, die App sucht selbst
      // „Ich suche nur eins“ meint das, wonach schon gesucht wurde
      const looked: Wanted = search.kind === 'thing' && !search.item && wanted?.kind === 'thing' ? wanted : search;
      setWanted(looked);
      if (looked.kind === 'helper') { reply(shown, services ? 'Helfer findest du über eine Anfrage: Du beschreibst kurz, wobei du Hilfe brauchst, und sie melden sich mit ihrem Preis.' : 'Helfer und Handwerker kann ich hier noch nicht vermitteln, der Bereich ist noch nicht offen.', false); return; }
      if (looked.kind === 'thing' && !looked.item) { reply(shown, 'Wonach suchst du genau?', true); return; }
      setBusy(true);
      const found = await findIn(looked, { market, shops: shopsLive(), sites: sitesLive(), groups });
      setBusy(false); setHits(found ?? []);
      const what = looked.kind === 'group' ? 'Gruppen' : `„${looked.item}“`;
      reply(shown, !found ? 'Die Suche klappt gerade nicht. Versuch es bitte gleich noch einmal.' : found.length ? `Das habe ich zu ${what} in BringMove gefunden.` : `Zu ${what} finde ich gerade nichts in BringMove.`, false);
      return;
    }
    // Mitten in einer Anfrage ist „bitte aufbauen“ eine Antwort, kein neuer Wunsch. Ansicht und Vorlesen gehen immer
    const point = pointerFor(words, { services, market, talk: canCall(), easy: true });
    if (point && (point.action || (!fields.title && !asking))) { setPointer(point); reply(shown, point.say, false); return; }
    const nextPlaces = readPlaces(words, places, asking, me?.homeAddress); setPlaces(nextPlaces);
    if (nextPlaces.open && nextPlaces.open !== places.open) { setDone(false); reply(shown, `Ist ${nextPlaces.open.street} die neue Abholadresse oder die neue Lieferadresse?`); return; }
    setBusy(true);
    const r = await askChat({ lines: shown.filter(l => !l.local).map(l => ({ me: !!l.me, text: l.text })), fields, have: haveOf(nextPlaces), priceWanted });
    setBusy(false);
    if (!r.reply) { const why = r.message ?? 'Die KI-Hilfe ist gerade nicht verfügbar.'; setDown(why); if (call.active.current) { call.say(why, false); } return; }
    if (r.clear?.length) setPlaces(p => ({ pickup: r.clear!.includes('pickupAddress') ? {} : p.pickup, drop: r.clear!.includes('dropAddress') ? {} : p.drop }));
    setFields(r.fields ?? fields); setAsking(r.asking ?? null); setPriceWanted(!!r.priceWanted); setDone(!!r.done);
    // Sobald klar ist, worum es geht, fragt der Chat einmal nach Fotos (nur wo Fotos für die KI möglich sind)
    const askPhoto = !!me?.ai?.photo && Platform.OS === 'web' && !fields.title && !!r.fields?.title && !r.done && !shown.some(l => l.photo);
    reply(shown, askPhoto ? `${r.reply} Hast du auch ein Foto davon? Dann schick es mir über die Kamera, das ist freiwillig.` : r.reply, !r.done);
  };
  useEffect(() => { heard.current = words => void answer(words); });
  const begin = useEffectEvent(() => {
    if (!me) return;
    keepWish(me.id, null); keepSpoken(me.id, null);
    setLines([{ local: true, text: `Hallo ${me.firstName}! Ich bin der KI-Assistent von BringMove, ein Computer. Sag mir einfach, was du suchst oder was transportiert werden soll.` }]);
    if (first) setTimeout(() => void answer(first), 0);
  });
  useEffect(() => { const t = setTimeout(() => begin(), 0); return () => clearTimeout(t); }, []);
  useEffect(() => { if (Platform.OS === 'web' && lines.length > 1) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); }, [lines.length, busy, stop, down]);
  // Wie viele Kuriere würden wir fragen? Dieselbe echte Zahl wie in der Übersicht (cargo.ts)
  const size = fields.size, helpers = fields.helpers ?? (size === 'L' || fields.weight === 'heavy' ? 1 : 0);
  const fit = useQuery({ queryKey: ['kifit', size, helpers, fields.weight, places.pickup.zip, places.drop.zip, fields.assembly, fields.day, fields.slot], enabled: done && !!size && !!places.pickup.zip, staleTime: 30_000,
    queryFn: () => post<{ couriers: number | null }>('/orders/fit', { size, helpers, weight: fields.weight ?? 'unknown', category: fields.assembly && fields.assembly !== 'none' ? 'Möbel' : '', assembly: fields.assembly ?? 'none',
      pickupFloor: fields.pickupFloor ?? 0, pickupElevator: !!fields.pickupLift, dropFloor: fields.dropFloor ?? 0, dropElevator: !!fields.dropLift, pickupZip: places.pickup.zip, dropZip: places.drop.zip, ...(fields.day && fields.slot ? { date: fields.day, slot: fields.slot } : {}) }) });
  const couriers = done ? fit.data?.couriers ?? null : null;
  // Kuriere mit eigenem Festpreis, die zu Größe, Helfern und beiden Orten passen: echte, veröffentlichte Angebote, nie erfundene
  const offers = useQuery({ queryKey: ['kioffers', size, places.pickup.zip], enabled: done && !!size && !!places.pickup.zip, staleTime: 30_000, queryFn: () => get<Listing[]>(`/listings?size=${size}&zip=${places.pickup.zip}`) });
  const picks = done ? (offers.data ?? []).filter(l => l.bookable && !l.mine && !!l.driver && helpers <= l.helpers && (l.area === 'all' || l.area.some(a => a.zip === places.drop.zip))).slice(0, 3) : [];
  const where = (x: Places['pickup']) => [x.street, x.zip].filter(Boolean).join(', ');
  // Die Karte mit den Angaben ganz zeigen, sobald sie da ist
  useEffect(() => { if (Platform.OS === 'web' && done) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); }, [done, couriers, picks.length]);
  if (!me) return <Redirect href="/" />;
  if (!on) return <Redirect href={me.ai?.available ? '/ki-hilfe' : '/customer' as any} />;

  /** Zur Übersicht, auch ohne KI: mit allem, was schon bekannt ist. Fehlendes zeigt die Übersicht an */
  const finish = (self = false) => {
    if (me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    call.end(); keepSpoken(me.id, dataOf(fields, places)); router.replace(`/customer/request?step=${self ? 1 : 4}&ki=1` as any);
  };
  const restart = () => { mic.cancel(); call.end(); setFields({}); setPlaces(EMPTY); setAsking(null); setPriceWanted(false); setDone(false); setDown(''); setStop(null); setText(''); setWanted(null); setHits([]); setPointer(null); setLines([{ text: 'Gern, von vorn. Was soll transportiert werden?' }]); };
  /** Foto geschickt: Die KI nennt Gegenstand und Größe, eigene Angaben bleiben stehen */
  const photo = (uri: string) => { mic.cancel(); setStop(null); setDown(''); setWanted(null); setHits([]); setPointer(null); setBusy(true); setLines(x => [...x, { me: true, text: '(Foto geschickt)', photo: uri }]); };
  const seen = (idea: ItemIdea | null, message: string | null) => {
    setBusy(false);
    const say = (text: string) => setLines(x => [...x, { text }]);
    if (!idea?.title) { say(message ?? 'Sag mir bitte, was es ist.'); return; }
    const halt = stopFor(idea.title);
    if (halt) { say(halt.say); setStop(halt.alarm ? { alarm: halt.kind === 'fraud' ? 'fraud' : 'emergency', links: [] } : { links: halt.buttons.filter(b => !b.to.startsWith('/customer/anfrage')) }); return; }
    const size = fields.size ?? idea.size ?? undefined, ask = !places.pickup.street && !fields.pickupTown;
    setFields(f => ({ ...f, title: f.title ?? idea.title!, size: (f.size ?? idea.size ?? undefined) as ChatFields['size'] })); if (ask) setAsking('pickupTown');
    say(`Auf dem Foto sehe ich: ${idea.title}${size ? `, ${SIZE_WORD[size]}` : ''}. Stimmt das nicht, sag es mir einfach. ${ask ? 'Wo holen wir es ab?' : 'Wie geht es weiter?'}`);
  };
  const send = () => { const t = text.trim(); if (t && !busy) void answer(t); };
  return <Screen gap={12} header={<ChatHead name="KI-Assistent" sub="Sucht und plant mit dir" fallback="/customer" face={<Robot size={58} />} />}
    footer={call.phase !== 'off' ? <View style={{ gap: 10, alignItems: 'center' }}>
      <T w="bold" size={16} color={C.navy} accessibilityLiveRegion="polite">{busy || call.phase === 'think' ? 'Einen Moment …' : call.phase === 'speak' ? 'Ich spreche …' : call.phase === 'listen' ? 'Ich höre dir zu …' : 'Tippen und antworten'}</T>
      {!!call.said && <T raw size={15} color={C.muted} center>{call.said}</T>}
      {!!call.problem && call.phase === 'wait' && <T size={14} color={C.red} center accessibilityLiveRegion="polite">{call.problem}</T>}
      {done && <Button label="Ja, Kuriere fragen" arrow onPress={() => finish()} style={{ alignSelf: 'stretch' }} />}
      <Pressable disabled={busy} onPress={call.phase === 'listen' ? call.stop : call.listen} accessibilityRole="button" accessibilityLabel={call.phase === 'listen' ? 'Fertig gesprochen' : 'Jetzt antworten'} style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: call.phase === 'listen' ? C.red : C.bubble || C.fill, opacity: busy ? 0.45 : pressed ? 0.8 : 1 })}><Icon name="mic" size={34} color="#fff" /></Pressable>
      <Button small kind="danger" icon="phone" label="Auflegen" onPress={call.end} style={{ alignSelf: 'stretch' }} />
      <T size={12.5} color={C.muted} center>Hier spricht ein Computer. Vorlesen und Zuhören macht dein Browser, zum Beispiel über Google oder Apple.</T>
    </View> : <View style={{ gap: 8 }}>
      {done && <Button label="Ja, Kuriere fragen" arrow onPress={() => finish()} />}
      {canCall() && !stop?.alarm && !done && <Button small kind="outline" icon="phone" label="Mit der KI sprechen" disabled={busy || !lines.length} onPress={() => { mic.cancel(); call.start([...lines].reverse().find(l => !l.me)?.text ?? 'Was soll transportiert werden?'); }} />}
      {!!mic.problem && <T size={14} color={C.red} accessibilityLiveRegion="polite">{mic.problem}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ChatPhoto disabled={busy} onPhoto={photo} onIdea={seen} />
        <TextInput value={text} onChangeText={t => { if (mic.listening) mic.cancel(); setText(t); }} onSubmitEditing={send} returnKeyType="send" maxLength={600} accessibilityLabel="Deine Nachricht" placeholder={mic.listening ? 'Ich höre zu …' : 'Schreib oder sprich …'} placeholderTextColor={C.muted}
          style={[{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: mic.listening ? C.red : C.line, backgroundColor: C.card, paddingHorizontal: 18, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <MicButton mic={mic} before={text} onText={setText} />
        <Pressable onPress={send} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel="Senden" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.fillDark : C.bubble || C.fill, opacity: busy || !text.trim() ? 0.45 : 1 })}><Icon name="send" size={21} color="#fff" /></Pressable>
      </View></View>}>
    <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>{lines.map((l, i) => <Bubble key={i} mine={l.me} tail={!lines[i + 1] || !!lines[i + 1].me !== !!l.me}>{l.photo ? <Photo source={{ uri: l.photo }} accessibilityLabel="Dein Foto" style={{ width: 180, height: 135, borderRadius: 12 }} /> : <T raw size={17} color={l.me ? '#fff' : C.ink}>{l.text}</T>}</Bubble>)}
      {busy && <T size={14.5} color={C.muted} style={{ marginLeft: 8 }}>Einen Moment …</T>}</View>
    {done && !busy && <View accessibilityLabel="Deine Angaben" style={{ gap: 6, borderWidth: 1, borderColor: C.line, borderRadius: R.card, backgroundColor: C.card, padding: 14 }}>
      <T raw w="bold" size={16} color={C.navy}>{fields.title}</T>
      <T raw size={14.5} color={C.ink}>Abholung: {where(places.pickup)}</T>
      <T raw size={14.5} color={C.ink}>Lieferung: {where(places.drop)}</T>
      {!!fields.day && <T size={14.5} color={C.ink}>Wann: {dayText(fields.day)}{fields.slot ? `, ${fields.slot} Uhr` : ''}</T>}
      {couriers != null && <T w="semibold" size={14.5} color={C.navy}>{couriers ? `${couriers} ${couriers === 1 ? 'Kurier' : 'Kuriere'} mit passendem Fahrzeug in der Gegend. Zugesagt hat noch niemand.` : picks.length ? 'Für eine Anfrage ist gerade kein Kurier gemeldet. Unten stehen Festpreise, abschicken kannst du trotzdem.' : 'Gerade ist kein passender Kurier gemeldet. Du kannst trotzdem abschicken.'}</T>}
      <T size={13} color={C.muted}>Stimmt etwas nicht? Schreib es einfach.</T>
    </View>}
    {!busy && picks.length > 0 && <View style={{ gap: 8 }}>
      <T w="bold" size={15} color={C.navy}>Diese Kuriere passen und haben einen Festpreis</T>
      {picks.map(l => <ListingCard key={l.id} l={l} onPress={() => { call.end(); router.push(`/listings/${l.id}` as any); }} />)}
    </View>}
    {!busy && <HitList hits={hits} onOpen={to => { call.end(); router.push(to as any); }} />}
    {wanted && !busy && <View style={{ gap: 8 }}>
      {wanted.kind === 'helper' && services && <Button small label="Helfer anfragen" onPress={() => { call.end(); router.push('/helfer/neu' as any); }} />}
      {wanted.kind === 'thing' && !!wanted.item && market && <Button small label={`Im Marktplatz nach „${wanted.item}“ suchen`} icon="search" onPress={() => { call.end(); router.push(`${marketPath(me)}?q=${encodeURIComponent(wanted.item)}` as any); }} />}
      {wanted.kind === 'group' && groups && <Button small label="Alle Gruppen ansehen" onPress={() => { call.end(); router.push('/groups' as any); }} />}
      <Button small kind="outline" label="Ich will etwas transportieren" onPress={() => void answer(wanted.item ? `Ich will etwas transportieren: ${wanted.item}` : 'Ich will etwas transportieren')} />
    </View>}
    {pointer && !busy && <View style={{ gap: 8 }}>
      {!!pointer.label && <Button small label={pointer.label} onPress={() => {
        if (pointer.action === 'easy') { setLook(true); return; }
        if (pointer.action === 'talk') { setPointer(null); mic.cancel(); call.start(pointer.say); return; }
        call.end(); router.push(pointer.to as any);
      }} />}
      <Button small kind="outline" label="Ich will etwas transportieren" onPress={() => void answer('Ich will etwas transportieren')} />
    </View>}
    <EasySheet visible={look} onClose={() => setLook(false)} />
    {stop?.alarm && <AlarmNote kind={stop.alarm} />}
    {!!stop?.links.length && <View style={{ gap: 8 }}>{stop.links.map(b => <Button key={b.to} small kind="outline" label={b.label} onPress={() => router.push(b.to as any)} />)}</View>}
    {!!down && <View style={{ gap: 8 }} accessibilityLiveRegion="polite"><T size={15} color={C.navy}>{down}</T><Button small label="Selbst weiter ausfüllen" onPress={() => finish(true)} /></View>}
    {lines.length > 1 && !busy && !done && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}><LinkBtn label="Selbst ausfüllen" size={14.5} onPress={() => finish(true)} /><LinkBtn label="Von vorn beginnen" size={14.5} onPress={restart} /></View>}
    <View ref={end} />
  </Screen>;
}
