/** Support-Assistent ohne KI (backend/src/supportbot.ts): Thema antippen oder kurz schreiben → Antwort mit echten Daten
 *  aus dem eigenen Auftrag und Knöpfen in die App. „Mit einem Mitarbeiter sprechen“ geht immer; nach zweimal
 *  „Hilft mir nicht“ und bei Schaden, Zahlungsproblem oder Gefahr bietet der Assistent die Übergabe von selbst an.
 *  Der Assistent ändert nie etwas – Knöpfe öffnen nur Seiten der App. */
import { useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorText, Icon, T, say } from '@/components/ui';
import { HelpNote, HelpScreen } from '@/components/Help';
import { C, F, line, paint, pen } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { post } from '@/lib/api';

type Action = { label: string; kind: 'open' | 'topic' | 'human'; to?: string; topic?: string };
type Reply = { topic: string; text: string[]; actions: Action[]; orders?: { id: string; title: string; label: string }[]; handover?: boolean; urgent?: boolean; done?: boolean };
type Entry = { id: number; me?: string; bot?: Reply; feedback?: boolean };

const Bubble = ({ mine, children }: { mine?: boolean; children: React.ReactNode }) => (
  <View style={{ maxWidth: '88%', alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? C.fill : C.card, borderRadius: 18, borderBottomRightRadius: mine ? 6 : 18, borderBottomLeftRadius: mine ? 18 : 6, paddingHorizontal: 14, paddingVertical: 10, gap: 6, borderWidth: mine ? 0 : 1, borderColor: line('#E4EAF6') }}>{children}</View>
);
const Chip = ({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: strong ? C.blue : line('#C9D5EE'), backgroundColor: strong ? paint('#E8EFFD') : C.card, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9, minHeight: 40, justifyContent: 'center' }}>
    <T w="semibold" size={14} color={C.navy}>{label}</T>
  </Pressable>
);

export default function SupportAssistant() {
  const { token, me } = useSession();
  const [log, setLog] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [notHelpful, setNotHelpful] = useState(0);
  const [ho, setHo] = useState<{ topic: string; orderId?: string; urgent?: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [orderId, setOrderId] = useState<string | undefined>();
  const steps = useRef<string[]>([]);
  const seq = useRef(0);
  const { run, busy, error } = useAction();

  const ask = async (body: { topic?: string; text?: string; orderId?: string }, mine?: string) => {
    const r = await run(() => post<Reply>('/support/assistant', body));
    if (!r) return;
    if (mine) steps.current.push(mine.slice(0, 80));
    if (body.orderId) setOrderId(body.orderId);
    setLog(l => [...l.map(e => ({ ...e, feedback: false })), ...(mine ? [{ id: ++seq.current, me: mine }] : []), { id: ++seq.current, bot: r, feedback: !!r.done }]);
    if (r.handover) setHo({ topic: r.topic, orderId: body.orderId ?? orderId, urgent: r.urgent });
  };
  // Begrüßung mit den Themen der eigenen Rolle (wird bei jedem Öffnen neu geholt)
  const start = useQuery({ queryKey: ['assistant-start'], queryFn: () => post<Reply>('/support/assistant', {}), enabled: !!token, staleTime: 0, gcTime: 0 });

  if (!token) return (
    <HelpScreen title="Support-Assistent" sub="Schnelle Antworten rund um deine Aufträge.">
      <HelpNote icon="user" title="Bitte melde dich an" text="Der Assistent schaut in deine Aufträge. Dafür brauchst du ein BringMove-Konto. Du erreichst uns auch per E-Mail an bringmove.de@gmail.com." />
      <Button label="Anmelden" onPress={() => router.push('/login')} />
    </HelpScreen>
  );

  const human = (topic = 'other') => {
    setLog(l => [...l.map(e => ({ ...e, feedback: false })), { id: ++seq.current, bot: { topic, text: ['Gern verbinde ich dich mit einem Mitarbeiter.', 'Schreib kurz, worum es geht – unser Team antwortet dir im Support-Chat.'], actions: [], handover: true } }]);
    setHo({ topic, orderId });
  };
  const onAction = (a: Action) => {
    if (a.kind === 'open' && a.to) router.push(a.to as any);
    else if (a.kind === 'topic' && a.topic) void ask({ topic: a.topic }, a.label);
    else if (a.kind === 'human') human(log.at(-1)?.bot?.topic && log.at(-1)!.bot!.topic !== 'start' && log.at(-1)!.bot!.topic !== 'unknown' ? log.at(-1)!.bot!.topic : 'other');
  };
  const lastTopic = [...log].reverse().find(e => e.bot && !['start', 'unknown'].includes(e.bot.topic))?.bot?.topic;
  const feedback = (helped: boolean) => {
    if (helped) { setLog(l => [...l.map(e => ({ ...e, feedback: false })), { id: ++seq.current, me: 'Hat geholfen' }, { id: ++seq.current, bot: { topic: 'start', text: ['Schön, dass ich helfen konnte! Kann ich sonst noch etwas für dich tun?'], actions: [] } }]); return; }
    const n = notHelpful + 1; setNotHelpful(n);
    setLog(l => [...l.map(e => ({ ...e, feedback: false })), { id: ++seq.current, me: 'Hilft mir nicht' }]);
    if (n >= 2) human(lastTopic ?? 'other'); // zweimal nicht geholfen → Mitarbeiter
    else void ask({ topic: 'start' });
  };
  const send = () => { const t = text.trim(); if (!t) return; setText(''); void ask({ text: t }, t); };
  const handover = async () => {
    const r = await run(() => post<{ thread: string }>('/support/handover', { topic: ho?.topic, orderId: ho?.orderId, note: note.trim() || undefined, steps: steps.current }));
    if (r) router.replace(`/chat/${encodeURIComponent(r.thread)}`);
  };

  return (
    <HelpScreen title="Support-Assistent" sub={`Hallo${me?.firstName ? ` ${me.firstName}` : ''}! Ich helfe dir sofort – oder hole einen Mitarbeiter dazu.`}>
      <View style={{ gap: 10 }} accessibilityLiveRegion="polite">
        {[...(start.data ? [{ id: 0, bot: start.data } as Entry] : []), ...log].map(e => e.me ? <Bubble key={e.id} mine><T color="#fff">{e.me}</T></Bubble> : <View key={e.id} style={{ gap: 8 }}>
          <Bubble>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="headset" size={15} color={C.blue} /><T w="bold" size={12.5} color={C.blue}>BringMove-Assistent</T></View>
            {e.bot!.text.map((t, i) => <T key={i} size={15.5} color={C.ink}>{t}</T>)}
          </Bubble>
          {!!e.bot!.orders?.length && <View style={{ gap: 6 }}>{e.bot!.orders.map(o => <Chip key={o.id} label={o.label} onPress={() => void ask({ topic: e.bot!.topic, orderId: o.id }, o.title)} />)}</View>}
          {!!e.bot!.actions.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{e.bot!.actions.map(a => <Chip key={a.label} label={a.label} strong={a.kind === 'open'} onPress={() => onAction(a)} />)}</View>}
          {e.feedback && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <T size={13} color={C.muted}>War das hilfreich?</T>
            <Chip label="Hat geholfen" onPress={() => feedback(true)} /><Chip label="Hilft mir nicht" onPress={() => feedback(false)} />
          </View>}
        </View>)}
      </View>

      {ho ? <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1.5, borderColor: ho.urgent ? C.red : line('#C9D5EE'), padding: 14, gap: 10 }}>
        <T w="bold" size={16} color={C.navy}>An einen Mitarbeiter übergeben</T>
        {ho.urgent && <T w="bold" size={14} color={C.red}>Bei Gefahr sofort 110 oder 112 wählen.</T>}
        <TextInput value={note} onChangeText={t => setNote(t.slice(0, 1000))} multiline maxLength={1000} accessibilityLabel="Was ist passiert?" placeholder="Was ist passiert? (optional)" placeholderTextColor={C.muted}
          style={[{ minHeight: 90, fontFamily: F.regular, fontSize: 16, color: C.ink, textAlignVertical: 'top', borderWidth: 1, borderColor: line('#E4EAF6'), borderRadius: 12, padding: 10 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <T size={13} color={C.muted}>Unser Team sieht, was du hier angesehen hast, und antwortet dir im Support-Chat. Du bekommst eine Benachrichtigung.</T>
        <ErrorText>{error}</ErrorText>
        <Button label="An Mitarbeiter übergeben" loading={busy} onPress={handover} />
        <Button label="Doch nicht" kind="link" onPress={() => { setHo(null); void ask({ topic: 'start' }); }} />
      </View> : <>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput value={text} onChangeText={t => setText(t.slice(0, 500))} placeholder="Oder kurz schreiben, worum es geht …" accessibilityLabel={say('Dein Anliegen')} placeholderTextColor={pen('#9AA3BA')} onSubmitEditing={send} returnKeyType="send"
            style={[{ flex: 1, backgroundColor: C.card, borderWidth: 1.5, borderColor: line('#C9D5EE'), borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          <Pressable onPress={send} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Senden"><Icon name="send" size={20} color="#fff" /></Pressable>
        </View>
        <ErrorText>{error}</ErrorText>
        <Button label="Mit einem Mitarbeiter sprechen" kind="outline" onPress={() => human(lastTopic ?? 'other')} />
      </>}
      <T size={12.5} color={C.muted} center>Der Assistent arbeitet mit festen Regeln, ohne KI. Er ändert nichts an deinen Aufträgen.</T>
    </HelpScreen>
  );
}
