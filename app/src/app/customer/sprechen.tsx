/* „Sprechen wie am Telefon“ (Ansicht „Einfach & groß“): Die App liest eine Frage vor, hört zu und fragt weiter. Feste Fragen und Regeln
 * (lib/gespraech.ts), kein Sprachmodell. Vorlesen und Zuhören macht der Browser. Am Ende öffnet sich die Übersicht der Anfrage;
 * abgeschickt wird nur dort mit dem Knopf. Ohne Mikrofon oder ohne Ton geht dasselbe Gespräch mit Tippen. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { Button, Field, Icon, Info, Screen, T } from '@/components/ui';
import { EasyHead, Robot } from '@/components/Easy';
import { C, R, easy } from '@/lib/theme';
import { get } from '@/lib/api';
import { MAX_DAYS } from '@/lib/draft';
import { DISTRICTS, addDays, availableSlots, isoDate } from '@/lib/format';
import { zipOk, zipProblem, type Place } from '@/lib/places';
import { askAi } from '@/lib/ai';
import { aloud, hear, keepSpoken, newTalk, question, stepOf, withAi, type Env, type Heard, type Talk } from '@/lib/gespraech';
import type { Way } from '@/lib/wegweiser';
import { useSession } from '@/lib/session';

const web = Platform.OS === 'web', recognition = () => web ? (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition : undefined;
const synth = () => web && typeof SpeechSynthesisUtterance !== 'undefined' ? globalThis.speechSynthesis : undefined;
/** start: Erklärung · speak: liest vor · listen: hört zu · think: prüft · wait: wartet auf Tippen · way: Hinweis (z. B. Notfall) · end: aufgelegt */
type Phase = 'start' | 'speak' | 'listen' | 'think' | 'wait' | 'way' | 'end';
const STATUS: Partial<Record<Phase, string>> = { speak: 'Ich spreche …', listen: 'Ich höre Ihnen zu …', think: 'Einen Moment …', wait: 'Tippen und antworten' };

export default function Talking() {
  const { me } = useSession(), can = !!recognition(), home = me?.homeAddress;
  const [talk, setTalk] = useState<Talk>(newTalk), [phase, setPhase] = useState<Phase>('start'), [lead, setLead] = useState(''), [said, setSaid] = useState(''), [text, setText] = useState(''), [problem, setProblem] = useState(''), [way, setWay] = useState<Way | null>(null);
  const now = useRef(talk), rec = useRef<any>(null), run = useRef(0), silent = useRef(0), denied = useRef(0), [places] = useState(() => new Map<string, ReturnType<Env['place']>>()), keep = useRef<SpeechSynthesisUtterance[]>([]);

  /** Alles anhalten; Antworten des Browsers aus einer früheren Runde zählen danach nicht mehr */
  const hush = useCallback(() => { run.current++; synth()?.cancel(); const r = rec.current; rec.current = null; r?.abort?.(); return run.current; }, []);
  useFocusEffect(useCallback(() => () => { hush(); setPhase(p => p === 'speak' || p === 'listen' || p === 'think' ? 'wait' : p); }, [hush]));
  useEffect(() => { if (!web) return; const away = () => { if (document.hidden) { hush(); setPhase(p => p === 'speak' || p === 'listen' || p === 'think' ? 'wait' : p); } }; document.addEventListener('visibilitychange', away); return () => document.removeEventListener('visibilitychange', away); }, [hush]);
  if (!me) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/customer" />;

  const env: Env = {
    home, days: Array.from({ length: MAX_DAYS + 1 }, (_, i) => addDays(isoDate(), i)).filter(d => availableSlots(d).length), slots: availableSlots,
    place: zip => DISTRICTS[zip] ? { ok: true, name: DISTRICTS[zip], problem: null } : places.get(zip),
  };
  const ask = question(talk, env), step = stepOf(talk, env);

  const speak = (what: string, then: () => void) => {
    const id = hush(), s = synth(); setPhase('speak');
    let over = false; const done = () => { if (over || id !== run.current) return; over = true; then(); };
    if (!s) { done(); return; }
    // satzweise, weil manche Browser lange Texte mittendrin abbrechen; Punkte nach Zahlen („12. Januar“) trennen nicht
    const parts = aloud(what).split(/(?<=[^\d][.?!])\s+(?=[A-ZÄÖÜ])/), voices = s.getVoices().filter(v => v.lang.replace('_', '-').startsWith('de')), voice = voices.find(v => v.localService) ?? voices[0];
    keep.current = parts.map((p, i) => { const u = new SpeechSynthesisUtterance(p); u.lang = 'de-DE'; if (voice) u.voice = voice; u.rate = 0.92; if (i === parts.length - 1) { u.onend = done; u.onerror = done; } return u; });
    keep.current.forEach(u => s.speak(u));
    setTimeout(done, 3000 + what.length * 110); // falls der Browser das Ende nicht meldet
  };
  const listen = (tapped = false) => {
    if (!can) { hush(); setPhase('wait'); return; }
    const id = hush(), r = new (recognition())(); rec.current = r; r.lang = 'de-DE'; r.interimResults = true;
    let heard = '', failed = '';
    r.onresult = (e: any) => { if (id !== run.current) return; heard = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(' ').trim(); setSaid(heard); };
    r.onerror = (e: any) => { failed = e.error; };
    r.onend = () => {
      if (id !== run.current) return;
      rec.current = null;
      if (heard) { silent.current = 0; void answer(heard); return; }
      if (failed === 'not-allowed' || failed === 'service-not-allowed') { // iPhone verlangt manchmal ein Tippen; erst wenn auch das nicht hilft, fehlt die Erlaubnis
        denied.current += 1; if (tapped || denied.current > 1) setProblem('Das Mikrofon ist nicht freigegeben. Sie können unten tippen.');
        setPhase('wait'); return;
      }
      if (failed && failed !== 'no-speech' && failed !== 'aborted') { setProblem('Das Zuhören klappt gerade nicht. Sie können unten tippen.'); setPhase('wait'); return; }
      silent.current += 1; // nicht „silent.current++ === 0“: Der React-Compiler rechnet dann mit dem neuen Wert
      if (silent.current === 1) speak(`Ich habe nichts gehört. ${question(now.current, env).text}`, () => listen()); else setPhase('wait');
    };
    try { r.start(); setProblem(''); setSaid(''); setPhase('listen'); setTimeout(() => { if (id === run.current) r.stop?.(); }, 25_000); } catch { rec.current = null; setPhase('wait'); }
  };
  const finish = () => { hush(); keepSpoken(me.id, now.current.d); router.replace('/customer/anfrage?gesprochen=1' as any); };
  const next = (t: Talk, first: string) => { now.current = t; setTalk(t); setLead(first); setWay(null); setText(''); speak(`${first} ${question(t, env).text}`.trim(), () => stepOf(t, env) === 'fertig' ? finish() : listen()); };
  const answer = async (words: string, shown = words) => {
    const id = hush(); setSaid(shown); setProblem(''); setPhase('think');
    const wanted = new Set<string>(), look = (): Heard => hear(now.current, words, { ...env, place: z => { const p = env.place(z); if (!p && zipOk(z)) wanted.add(z); return p; } });
    let h = look();
    if (wanted.size) { // Postleitzahl nachschlagen: Fahren unsere Kuriere dort? Ohne Netz prüft es später die Übersicht
      await Promise.all([...wanted].map(z => get<Place>(`/places/${z}?source=order`).then(p => { const bad = zipProblem(z, p); places.set(z, { ok: !bad, name: p.name, problem: bad }); }).catch(() => undefined)));
      if (id !== run.current) return;
      h = look();
    }
    // KI-Hilfe (nur mit Zustimmung): versteht den ganzen ersten Satz. Notfall, Betrug und Verbotenes hat hear() vorher schon erkannt
    const before = now.current;
    if (me.ai?.available && me.ai.on && stepOf(before, env) === 'was' && !h.way && !h.bye && (h.talk.d.title || h.talk.misses > before.misses)) {
      const ai = await askAi(words, 8000); if (id !== run.current) return;
      if (ai.suggestion) h = withAi(before, h, ai.suggestion, env);
    }
    if (h.bye) { setPhase('end'); return; }
    if (h.way) { setWay(h.way); speak(h.way.say, () => setPhase('way')); return; }
    next(h.talk, h.lead);
  };
  const begin = () => {
    if (me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    keepSpoken(me.id, null); silent.current = 0; denied.current = 0; setSaid(''); setProblem(''); next(newTalk(), 'Guten Tag, hier ist BringMove.');
  };
  const hangUp = () => { hush(); setWay(null); setPhase('end'); };
  const open = (to: string) => { hush(); if (to.startsWith('tel:')) { setPhase('way'); void Linking.openURL(to); } else router.push(to as any); };

  if (phase === 'start' || phase === 'end') return <Screen gap={18} header={<EasyHead title="Sprechen" />}>
    <View style={{ alignItems: 'center', gap: 12, padding: 20, borderRadius: R.card, backgroundColor: C.soft }}><Robot size={96} />
      <T accessibilityRole="header" w="bold" size={21} color={C.navy} center>{phase === 'end' ? 'Auf Wiederhören!' : 'Wie am Telefon'}</T>
      <T size={17} center>{phase === 'end' ? 'Das Gespräch ist beendet. Es wurde nichts abgeschickt.' : 'Ich stelle Ihnen Fragen, und Sie antworten einfach. Am Ende sehen Sie alles noch einmal.'}</T></View>
    <Button icon="phone" label={phase === 'end' ? 'Neues Gespräch beginnen' : 'Gespräch beginnen'} onPress={begin} />
    <Button kind="outline" icon="keyboard" label="Lieber schreiben" onPress={() => router.replace('/customer/anfrage?art=wunsch' as any)} />
    {me.ai?.available && !me.ai.on && <Button kind="outline" icon="chat" label="KI-Hilfe ansehen" onPress={() => router.push('/ki-hilfe' as any)} />}
    <Info>{me.ai?.available && me.ai.on ? 'Hier antwortet ein Computer, kein Mensch. Eine KI hilft, Ihren ersten Satz zu verstehen. Es ist kein Telefonanruf.' : 'Hier antwortet ein Computer mit festen Fragen, kein Mensch. Es ist kein Telefonanruf.'}</Info>
    <T size={15} color={C.muted}>{can ? 'Ihre Stimme wird vom Sprachdienst Ihres Browsers in Text umgewandelt, zum Beispiel von Google oder Apple. BringMove speichert keine Aufnahme.' : 'Zuhören geht mit diesem Browser leider nicht. Sie können Ihre Antworten antippen oder schreiben.'}</T>
  </Screen>;

  const listening = phase === 'listen', busy = phase === 'think', alarm = way?.alarm, status = phase === 'wait' && !can ? 'Bitte tippen Sie Ihre Antwort' : STATUS[phase];
  return <Screen gap={16} header={<EasyHead title="Gespräch" />} footer={<Button kind="danger" icon="phone" label="Gespräch beenden" onPress={hangUp} />}>
    {way ? <View accessibilityRole={alarm ? 'alert' : undefined} style={{ gap: 14, padding: 16, borderRadius: R.card, borderWidth: alarm ? 2 : 1, borderColor: alarm ? C.red : C.stepLine, backgroundColor: C.card }}>
      <T w={alarm ? 'bold' : 'regular'} size={18} color={C.navy}>{way.say}</T>
      {way.buttons.map((b, i) => <Button key={b.to} icon={b.to.startsWith('tel:') ? 'phone' : undefined} kind={alarm && !i ? 'danger' : i ? 'outline' : 'primary'} label={b.label} onPress={() => open(b.to)} />)}
      <Button kind="outline" label="Gespräch fortsetzen" onPress={() => next(now.current, '')} /></View>
    : <>
      <View style={{ gap: 8, padding: 18, borderRadius: R.card, backgroundColor: C.soft }}>{!!lead && <T size={17}>{lead}</T>}<T accessibilityRole="header" accessibilityLiveRegion={synth() ? 'none' : 'polite'} w="bold" size={21} color={C.navy}>{ask.text}</T></View>
      {can && step !== 'fertig' && <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable disabled={busy} onPress={() => { if (listening) rec.current?.stop?.(); else { silent.current = 0; listen(true); } }} accessibilityRole="button" accessibilityLabel={listening ? 'Fertig gesprochen' : 'Jetzt antworten'} style={({ pressed }) => ({ width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? C.greenFill : C.deep, opacity: pressed || busy ? 0.75 : 1 })}><Icon name="mic" size={50} color="#fff" /></Pressable></View>}
      <T w="bold" size={17} color={C.navy} center accessibilityLiveRegion="polite">{status}</T>
      {!!said && <View style={{ gap: 2 }}><T size={15} color={C.muted} center>Sie haben gesagt</T><T raw size={18} color={C.navy} center>{said}</T></View>}
      {!!problem && <T size={16} color={C.red} center accessibilityLiveRegion="polite">{problem}</T>}
      {step === 'fertig' ? <Button label="Übersicht öffnen" arrow onPress={finish} /> : <>
        {ask.options.map(o => <Button key={o.label} kind="outline" label={o.label} disabled={busy} onPress={() => void answer(o.said, o.label)} />)}
        {(ask.free || !can) && <View style={{ gap: 10 }}><Field label="Oder hier schreiben" value={text} onChangeText={v => { if (phase === 'listen' || phase === 'speak') { hush(); setPhase('wait'); } setText(v); }} keyboardType={ask.digits ? 'number-pad' : undefined} />
          {!!text.trim() && <Button label="Antwort senden" onPress={() => void answer(text)} />}</View>}
        {!!talk.past.length && <Button kind="outline" icon="back" label="Eine Frage zurück" disabled={busy} onPress={() => void answer('zurück', 'Zurück')} />}</>}
    </>}
  </Screen>;
}
