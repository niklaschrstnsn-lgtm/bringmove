/* KI-Assistent (normale Ansicht, Wunsch Eigentümer 31.12.2026): ein Chat, der nachfragt, bis die Anfrage fertig ist. Sprechen oder schreiben.
 * Verstehen und Fragen: lib/gespraech.ts + lib/kichat.ts. Er bucht und bezahlt nie; am Ende öffnet sich die Übersicht der Anfrage (request.tsx, Schritt 4),
 * abgeschickt wird nur dort mit dem Knopf. „Einfach & groß“ hat dafür customer/sprechen.tsx. */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { AlarmNote } from '@/components/AiFill';
import { Robot } from '@/components/Easy';
import { MicButton } from '@/components/MicButton';
import { Button, HeaderSub, Icon, LinkBtn, Screen, T } from '@/components/ui';
import { askAi, keepWish, wishOf } from '@/lib/ai';
import { get } from '@/lib/api';
import { MAX_DAYS } from '@/lib/draft';
import { DISTRICTS, addDays, availableSlots, isoDate } from '@/lib/format';
import { hear, keepSpoken, newTalk, stepOf, withAi, type Env, type Heard, type Option, type Talk } from '@/lib/gespraech';
import { aiMay, ask, du, measureIn, routeIn, withAiLater, type Towns } from '@/lib/kichat';
import { zipOk, zipProblem, type Place } from '@/lib/places';
import { useServicesLive } from '@/lib/services';
import { useSession } from '@/lib/session';
import { useDictation } from '@/lib/speech';
import { C, F, R } from '@/lib/theme';

type Line = { me?: boolean; text: string };
type Stop = { alarm?: 'emergency' | 'fraud'; links: { label: string; to: string }[] };

export default function AiChat() {
  const { me } = useSession(), helpers = useServicesLive(), [first] = useState(() => wishOf(me?.id));
  const [talk, setTalk] = useState<Talk>(newTalk), [towns, setTowns] = useState<Towns>({}), [note, setNote] = useState(''), [lines, setLines] = useState<Line[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [stop, setStop] = useState<Stop | null>(null);
  const [places] = useState(() => new Map<string, NonNullable<ReturnType<Env['place']>>>()), mic = useDictation(), end = useRef<any>(null);
  const on = !!me?.ai?.available && me.ai.on;
  const env: Env = { home: me?.homeAddress, days: Array.from({ length: MAX_DAYS + 1 }, (_, i) => addDays(isoDate(), i)).filter(d => availableSlots(d).length), slots: availableSlots,
    place: zip => DISTRICTS[zip] ? { ok: true, name: DISTRICTS[zip], problem: null } : places.get(zip) };
  const q = ask(talk, env, towns), step = stepOf(talk, env);

  /** Ort aus dem Satz: Gibt es ihn, und fahren dort schon Kuriere? */
  const townOf = async (name?: string): Promise<{ name: string; problem: string | null } | null> => {
    if (!name) return null;
    try {
      const hit = (await get<{ name: string; zip: string }[]>(`/places?q=${encodeURIComponent(name)}`)).find(p => p.name === name || p.name.startsWith(name + ' '));
      if (!hit) return null;
      return { name: hit.name, problem: zipProblem(hit.zip, await get<Place>(`/places/${hit.zip}?source=order`)) };
    } catch { return null; }
  };
  const say = (...x: string[]) => setLines(l => [...l, ...x.filter(Boolean).map(t => ({ text: t }))]);
  const answer = async (words: string, shown = words) => {
    mic.cancel(); setText(''); setStop(null); setBusy(true); setLines(l => [...l, { me: true, text: shown }]);
    const wanted = new Set<string>(), look = (): Heard => hear(talk, words, { ...env, place: z => { const p = env.place(z); if (!p && zipOk(z)) wanted.add(z); return p; } });
    let h = look(), route = towns; const heardLines: string[] = [];
    if (wanted.size) { // ohne Netz prüft es später die Übersicht
      await Promise.all([...wanted].map(z => get<Place>(`/places/${z}?source=order`).then(p => { const bad = zipProblem(z, p); places.set(z, { ok: !bad, name: p.name, problem: bad }); }).catch(() => undefined)));
      h = look();
    }
    // Maße merkt sich der Assistent bei jeder Antwort zum Gegenstand, als Hinweis für den Kurier
    const size = aiMay(step) || step === 'wasOk' ? measureIn(words) : null; if (size && !h.way) setNote(size);
    if (on && !h.way && !h.bye && aiMay(step) && (step === 'was' ? h.talk.d.title || h.talk.misses > talk.misses : h.talk.misses > talk.misses)) {
      const ai = await askAi(words, 8000);
      if (ai.suggestion) h = step === 'was' ? withAi(talk, h, ai.suggestion, env, true) : withAiLater(talk, h, ai.suggestion, env);
    }
    if (step === 'was' && !h.way && h.talk.d.title) {
      const said = routeIn(words), [from, to] = await Promise.all([townOf(said.from), townOf(said.to)]);
      route = { from: from && !from.problem ? from.name : undefined, to: to && !to.problem ? to.name : undefined }; setTowns(route);
      const bad = [...new Set([from?.problem, to?.problem].filter(Boolean))];
      if (bad.length) heardLines.push(`${bad.join(' ')} Abholung und Lieferung müssen dort liegen, wo wir schon fahren. Diese Strecke geht deshalb leider noch nicht. Mit anderen Adressen kann ich weitermachen.`);
      else if (route.from && route.to) heardLines.push(`Alles klar, von ${route.from} nach ${route.to}.`);
    }
    if (size && !h.way) heardLines.push(`${size} schreibe ich dem Kurier als Hinweis dazu.`);
    setBusy(false);
    if (h.bye) { say('Alles klar. Es wurde nichts abgeschickt.'); return; }
    if (h.way) {
      if (h.way.alarm) { setStop({ alarm: h.way.kind === 'fraud' ? 'fraud' : 'emergency', links: [] }); return; }
      // Wege der einfachen Ansicht auf die Seiten der normalen App übersetzen
      const links = h.way.buttons.flatMap(b => b.to.startsWith('/customer/discover') ? [{ label: b.label, to: '/shops' }] : b.to === '/customer/alltag' ? (helpers ? [{ label: 'Helfer & Handwerker', to: '/helfer' }] : []) : b.to.startsWith('/customer/anfrage') ? [] : [b]);
      say(du(h.way.say)); setStop({ links }); return;
    }
    setTalk(h.talk); say(...heardLines, du(h.lead), ask(h.talk, env, route).text);
  };
  const begin = useEffectEvent(() => {
    if (!me) return;
    keepWish(me.id, null); keepSpoken(me.id, null); setLines([{ text: `Hallo ${me.firstName}! Ich bin der KI-Assistent von BringMove, ein Computer. Sag mir, was du brauchst, ich frage nach, was noch fehlt.` }]);
    if (first) void answer(first);
  });
  useEffect(() => { const t = setTimeout(() => begin(), 0); return () => clearTimeout(t); }, []);
  useEffect(() => { if (Platform.OS === 'web' && lines.length > 1) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); }, [lines.length, busy, stop]);
  if (!me) return <Redirect href="/" />;
  if (!on) return <Redirect href={me.ai?.available ? '/ki-hilfe' : '/customer' as any} />;

  const finish = () => {
    if (me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    keepSpoken(me.id, { ...talk.d, note: note || undefined }); router.replace('/customer/request?step=4&ki=1' as any);
  };
  const restart = () => { mic.cancel(); setTalk(newTalk()); setTowns({}); setNote(''); setStop(null); setText(''); setLines([{ text: 'Gern, von vorn. Was brauchst du?' }]); };
  const send = () => { const t = text.trim(); if (t && !busy) void answer(t); };
  const options: Option[] = busy || stop?.alarm || step === 'fertig' ? [] : q.options;
  return <Screen gap={12} header={<HeaderSub title="KI-Assistent" sub="Füllt die Anfrage für dich aus" />}
    footer={step === 'fertig' ? <Button label="Übersicht öffnen" arrow onPress={finish} /> : <View style={{ gap: 8 }}>
      {!!mic.problem && <T size={14} color={C.red} accessibilityLiveRegion="polite">{mic.problem}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput value={text} onChangeText={t => { if (mic.listening) mic.cancel(); setText(t); }} onSubmitEditing={send} returnKeyType="send" maxLength={600} accessibilityLabel="Deine Antwort" placeholder={mic.listening ? 'Ich höre zu …' : 'Schreib oder sprich …'} placeholderTextColor={C.muted}
          style={[{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: mic.listening ? C.red : C.line, backgroundColor: C.card, paddingHorizontal: 18, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <MicButton mic={mic} before={text} onText={setText} />
        <Pressable onPress={send} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel="Senden" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.fillDark : C.fill, opacity: busy || !text.trim() ? 0.45 : 1 })}><Icon name="send" size={21} color="#fff" /></Pressable>
      </View></View>}>
    <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>{lines.map((l, i) => <View key={i} style={{ flexDirection: 'row', gap: 8, justifyContent: l.me ? 'flex-end' : 'flex-start', alignItems: 'flex-end' }}>
      {!l.me && <View style={{ width: 34 }}>{!lines[i + 1] || lines[i + 1].me ? <Robot size={34} /> : null}</View>}
      <View style={{ maxWidth: '80%', borderRadius: R.card, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: l.me ? C.fill : C.soft }}><T raw={l.me} size={16} color={l.me ? '#fff' : C.ink}>{l.text}</T></View></View>)}
      {busy && <T size={14.5} color={C.muted} style={{ marginLeft: 42 }}>Einen Moment …</T>}</View>
    {stop?.alarm && <AlarmNote kind={stop.alarm} />}
    {!!stop && <View style={{ gap: 8 }}>{stop.links.map(b => <Button key={b.to} small label={b.label} onPress={() => router.push(b.to as any)} />)}</View>}
    {!!options.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 42 }}>{options.map(o => <Pressable key={o.label} onPress={() => void answer(o.said, o.label)} accessibilityRole="button" accessibilityLabel={o.label}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1.5, borderColor: C.blue, paddingHorizontal: 16, backgroundColor: pressed ? C.soft : C.card })}><T w="semibold" size={15} color={C.blue}>{o.label}</T></Pressable>)}</View>}
    {(!!talk.past.length || !!stop) && !busy && step !== 'fertig' && <View style={{ flexDirection: 'row', gap: 18, marginLeft: 42 }}>{!!talk.past.length && <LinkBtn label="Eine Frage zurück" size={14.5} onPress={() => void answer('zurück', 'Zurück')} />}<LinkBtn label="Von vorn beginnen" size={14.5} onPress={restart} /></View>}
    <View ref={end} />
  </Screen>;
}
