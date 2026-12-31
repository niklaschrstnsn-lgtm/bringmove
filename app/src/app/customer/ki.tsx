/* KI-Assistent: Die KI führt das Gespräch selbst (docs/KI_GESPRAECH.md, Wunsch Eigentümer 31.12.2026). Sprechen oder schreiben.
 * Die App prüft vorher Notfall und Verbotenes und liest Adressen selbst aus (lib/kigespraech.ts), die KI versteht und fragt nach (backend /api/ai/chat).
 * Sie bucht und bezahlt nie: Am Ende öffnet sich die Übersicht der Anfrage (request.tsx, Schritt 4), abgeschickt wird nur dort mit dem Knopf.
 * Fällt die KI aus, geht es mit dem Formular weiter, mit allem, was schon gesagt wurde. */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { AlarmNote } from '@/components/AiFill';
import { Robot } from '@/components/Easy';
import { MicButton } from '@/components/MicButton';
import { Button, Icon, LinkBtn, Screen, T } from '@/components/ui';
import { askChat, keepWish, wishOf, type ChatFields } from '@/lib/ai';
import { canCall, useCall } from '@/lib/call';
import { keepSpoken } from '@/lib/gespraech';
import { dataOf, haveOf, readPlaces, searchFor, stopFor, type Places } from '@/lib/kigespraech';
import { Bubble, ChatHead } from '@/components/Bubbles';
import { useMarketLive } from '@/lib/market';
import { marketPath, useSession } from '@/lib/session';
import { useDictation } from '@/lib/speech';
import { C, F } from '@/lib/theme';

type Line = { me?: boolean; text: string };
type Stop = { alarm?: 'emergency' | 'fraud'; links: { label: string; to: string }[] };
const EMPTY: Places = { pickup: {}, drop: {} };

export default function AiChat() {
  const { me } = useSession(), [first] = useState(() => wishOf(me?.id)), mic = useDictation(), end = useRef<any>(null);
  const [lines, setLines] = useState<Line[]>([]), [fields, setFields] = useState<ChatFields>({}), [places, setPlaces] = useState<Places>(EMPTY), [asking, setAsking] = useState<string | null>(null);
  const [priceWanted, setPriceWanted] = useState(false), [done, setDone] = useState(false), [down, setDown] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), [stop, setStop] = useState<Stop | null>(null);
  const on = !!me?.ai?.available && me.ai.on, market = useMarketLive();
  const [wanted, setWanted] = useState<string | null>(null); // Suche erkannt: Gegenstand ('' = unbekannt)

  const heard = useRef<(words: string) => void>(() => {});
  const call = useCall(words => heard.current(words));
  /** Antwort zeigen; im Gespräch auch vorlesen und, wenn es weitergeht, wieder zuhören */
  const reply = (shown: Line[], text: string, listen = true) => { setLines([...shown, { text }]); if (call.active.current) call.say(text, listen); };

  const answer = async (words: string) => {
    mic.cancel(); call.hush(); setText(''); setStop(null); setDown(''); setWanted(null);
    const shown = [...lines, { me: true, text: words }]; setLines(shown);
    const halt = stopFor(words);
    if (halt) { // nichts geht an die KI
      reply(shown, halt.say, false);
      setStop(halt.alarm ? { alarm: halt.kind === 'fraud' ? 'fraud' : 'emergency', links: [] } : { links: halt.buttons.filter(b => !b.to.startsWith('/customer/anfrage')) }); return;
    }
    const search = searchFor(words);
    if (search) { // suchen und kaufen ist kein Transport: nichts geht an die KI
      const item = search.item || (wanted ?? '');
      setWanted(item);
      reply(shown, market && !search.item && wanted !== null ? 'Alles klar. Mit dem Knopf unten kommst du direkt zur Suche.' : market
        ? `${item ? `Du suchst „${item}“?` : 'Du suchst etwas?'} Dann schau zuerst im Marktplatz. Wenn du etwas gefunden hast, kannst du den Transport direkt dazu buchen.`
        : `${item ? `Du suchst „${item}“?` : 'Du suchst etwas?'} Suchen geht hier noch nicht, der Marktplatz ist noch nicht offen. Ich helfe dir, sobald etwas transportiert werden soll.`, false);
      return;
    }
    const nextPlaces = readPlaces(words, places, asking, me?.homeAddress); setPlaces(nextPlaces); setBusy(true);
    const r = await askChat({ lines: shown.map(l => ({ me: !!l.me, text: l.text })), fields, have: haveOf(nextPlaces), priceWanted });
    setBusy(false);
    if (!r.reply) { const why = r.message ?? 'Die KI-Hilfe ist gerade nicht verfügbar.'; setDown(why); if (call.active.current) { call.say(why, false); } return; }
    if (r.clear?.length) setPlaces(p => ({ pickup: r.clear!.includes('pickupAddress') ? {} : p.pickup, drop: r.clear!.includes('dropAddress') ? {} : p.drop }));
    setFields(r.fields ?? fields); setAsking(r.asking ?? null); setPriceWanted(!!r.priceWanted); setDone(!!r.done); reply(shown, r.reply, !r.done);
  };
  useEffect(() => { heard.current = words => void answer(words); });
  const begin = useEffectEvent(() => {
    if (!me) return;
    keepWish(me.id, null); keepSpoken(me.id, null);
    setLines([{ text: `Hallo ${me.firstName}! Ich bin der KI-Assistent von BringMove, ein Computer. Sag mir einfach, was transportiert werden soll.` }]);
    if (first) setTimeout(() => void answer(first), 0);
  });
  useEffect(() => { const t = setTimeout(() => begin(), 0); return () => clearTimeout(t); }, []);
  useEffect(() => { if (Platform.OS === 'web' && lines.length > 1) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); }, [lines.length, busy, stop, down]);
  if (!me) return <Redirect href="/" />;
  if (!on) return <Redirect href={me.ai?.available ? '/ki-hilfe' : '/customer' as any} />;

  /** Zur Übersicht, auch ohne KI: mit allem, was schon bekannt ist. Fehlendes zeigt die Übersicht an */
  const finish = (self = false) => {
    if (me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    call.end(); keepSpoken(me.id, dataOf(fields, places)); router.replace(`/customer/request?step=${self ? 1 : 4}&ki=1` as any);
  };
  const restart = () => { mic.cancel(); call.end(); setFields({}); setPlaces(EMPTY); setAsking(null); setPriceWanted(false); setDone(false); setDown(''); setStop(null); setText(''); setWanted(null); setLines([{ text: 'Gern, von vorn. Was soll transportiert werden?' }]); };
  const send = () => { const t = text.trim(); if (t && !busy) void answer(t); };
  return <Screen gap={12} header={<ChatHead name="KI-Assistent" sub="Füllt die Anfrage mit dir aus" fallback="/customer" face={<Robot size={58} />} />}
    footer={done ? <Button label="Übersicht öffnen" arrow onPress={() => finish()} /> : call.phase !== 'off' ? <View style={{ gap: 10, alignItems: 'center' }}>
      <T w="bold" size={16} color={C.navy} accessibilityLiveRegion="polite">{busy || call.phase === 'think' ? 'Einen Moment …' : call.phase === 'speak' ? 'Ich spreche …' : call.phase === 'listen' ? 'Ich höre dir zu …' : 'Tippen und antworten'}</T>
      {!!call.said && <T raw size={15} color={C.muted} center>{call.said}</T>}
      {!!call.problem && call.phase === 'wait' && <T size={14} color={C.red} center accessibilityLiveRegion="polite">{call.problem}</T>}
      <Pressable disabled={busy} onPress={call.phase === 'listen' ? call.stop : call.listen} accessibilityRole="button" accessibilityLabel={call.phase === 'listen' ? 'Fertig gesprochen' : 'Jetzt antworten'} style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: call.phase === 'listen' ? C.red : C.bubble || C.fill, opacity: busy ? 0.45 : pressed ? 0.8 : 1 })}><Icon name="mic" size={34} color="#fff" /></Pressable>
      <Button small kind="danger" icon="phone" label="Auflegen" onPress={call.end} style={{ alignSelf: 'stretch' }} />
      <T size={12.5} color={C.muted} center>Hier spricht ein Computer. Vorlesen und Zuhören macht dein Browser, zum Beispiel über Google oder Apple.</T>
    </View> : <View style={{ gap: 8 }}>
      {canCall() && !stop?.alarm && <Button small kind="outline" icon="phone" label="Mit der KI sprechen" disabled={busy || !lines.length} onPress={() => { mic.cancel(); call.start([...lines].reverse().find(l => !l.me)?.text ?? 'Was soll transportiert werden?'); }} />}
      {!!mic.problem && <T size={14} color={C.red} accessibilityLiveRegion="polite">{mic.problem}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput value={text} onChangeText={t => { if (mic.listening) mic.cancel(); setText(t); }} onSubmitEditing={send} returnKeyType="send" maxLength={600} accessibilityLabel="Deine Nachricht" placeholder={mic.listening ? 'Ich höre zu …' : 'Schreib oder sprich …'} placeholderTextColor={C.muted}
          style={[{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: mic.listening ? C.red : C.line, backgroundColor: C.card, paddingHorizontal: 18, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <MicButton mic={mic} before={text} onText={setText} />
        <Pressable onPress={send} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel="Senden" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.fillDark : C.bubble || C.fill, opacity: busy || !text.trim() ? 0.45 : 1 })}><Icon name="send" size={21} color="#fff" /></Pressable>
      </View></View>}>
    <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>{lines.map((l, i) => <Bubble key={i} mine={l.me} tail={!lines[i + 1] || !!lines[i + 1].me !== !!l.me}><T raw size={17} color={l.me ? '#fff' : C.ink}>{l.text}</T></Bubble>)}
      {busy && <T size={14.5} color={C.muted} style={{ marginLeft: 8 }}>Einen Moment …</T>}</View>
    {wanted !== null && !busy && <View style={{ gap: 8 }}>
      {market && <Button small label={wanted ? `Im Marktplatz nach „${wanted}“ suchen` : 'Zum Marktplatz'} icon="search" onPress={() => router.push((wanted ? `${marketPath(me)}?q=${encodeURIComponent(wanted)}` : marketPath(me)) as any)} />}
      <Button small kind="outline" label="Ich will etwas transportieren" onPress={() => void answer(wanted ? `Ich will etwas transportieren: ${wanted}` : 'Ich will etwas transportieren')} />
    </View>}
    {stop?.alarm && <AlarmNote kind={stop.alarm} />}
    {!!stop?.links.length && <View style={{ gap: 8 }}>{stop.links.map(b => <Button key={b.to} small kind="outline" label={b.label} onPress={() => router.push(b.to as any)} />)}</View>}
    {!!down && <View style={{ gap: 8 }} accessibilityLiveRegion="polite"><T size={15} color={C.navy}>{down}</T><Button small label="Selbst weiter ausfüllen" onPress={() => finish(true)} /></View>}
    {lines.length > 1 && !busy && !done && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}><LinkBtn label="Selbst ausfüllen" size={14.5} onPress={() => finish(true)} /><LinkBtn label="Von vorn beginnen" size={14.5} onPress={restart} /></View>}
    <View ref={end} />
  </Screen>;
}
