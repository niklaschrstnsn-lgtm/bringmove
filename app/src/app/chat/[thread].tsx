import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorText, Field, HeaderSub, Icon, MAX_W, Radio, Sheet, T, ToastView } from '@/components/ui';
import { C, F } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { get, post, type Message, type Thread } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { hm, contactHint, CONTACT_WARNING } from '@/lib/format';

/** Gründe zum Melden eines Gesprächspartners (Schlüssel wie REPORT_REASONS im Backend) */
const CHAT_REPORT: [string, string][] = [['fraud', 'Betrugsversuch (z. B. Vorkasse, fremder Bezahllink)'], ['offensive', 'Beleidigend oder belästigend'], ['duplicate', 'Spam oder Werbung'], ['contact', 'Will außerhalb von BringMove abwickeln'], ['other', 'Sonstiges']];

export default function Chat() {
  const { thread, draft } = useLocalSearchParams<{ thread: string; draft?: string }>();
  const key = decodeURIComponent(thread);
  const { me, showToast } = useSession();
  const insets = useSafeAreaInsets();
  const msgs = useQuery({ queryKey: ['messages', key], queryFn: () => get<Message[]>(`/threads/${encodeURIComponent(key)}/messages`), refetchInterval: 3000 });
  const threads = useQuery({ queryKey: ['threads'], queryFn: () => get<Thread[]>('/threads') });
  const t = threads.data?.find(x => x.thread === key);
  const [text, setText] = useState(draft ?? '');
  const scroll = useRef<any>(null);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [msgs.data?.length]);
  const send = async (body = text) => {
    if (!body.trim()) return; setText('');
    const r = await post<{ ok: boolean; warning?: { found: string[]; text: string } }>(`/threads/${encodeURIComponent(key)}/messages`, { body });
    if (r?.warning) showToast({ title: `${r.warning.found.join(', ')} erkannt`, text: r.warning.text });
    refreshAll();
  };
  // Vor Kauf/Buchung: Hinweis, sobald Telefonnummer, E-Mail, IBAN o. Ä. im Entwurf steht (backend/src/contact.ts)
  const warns = key.startsWith('item:') || key.startsWith('listing:');
  const hint = warns ? contactHint(text) : [];
  const aboutListing = key.startsWith('listing:'); // Fragen zu einem Festpreis-Angebot, vor der Buchung
  const isSupport = key.startsWith('support:');
  const aboutItem = key.startsWith('item:'), itemBuyer = aboutItem && key.endsWith(':' + me?.id);
  const quick = isSupport ? [] : aboutItem
    ? (itemBuyer ? ['Ist das noch aktuell?', 'Wann passt es dir?', 'Danke!'] : ['Ja, ist noch aktuell.', 'Wann passt es dir?', 'Danke!']) // passt für Angebote und Gesuche
    : aboutListing
    ? (me?.role === 'driver' ? ['Ja, das passt.', 'Buch mich gern direkt.', 'Welcher Tag passt dir?'] : ['Ist morgen noch frei?', 'Passt mein Gegenstand?', 'Danke!'])
    : me?.role === 'driver' ? ['Bin in 10 Min. da.', 'Stehe vor der Tür.', 'Bin am Lieferort.'] : ['Bin zu Hause.', 'Bitte klingeln.', 'Danke!'];
  const canWrite = t?.canWrite ?? true;
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [reported, setReported] = useState(false);
  const { run, busy, error, setError } = useAction();
  const canReport = !isSupport;
  const sendReport = async () => { if (await run(() => post(`/threads/${encodeURIComponent(key)}/report`, { reason, details }), { title: 'Danke – wir prüfen den Chat' })) { setReport(false); setReason(''); setDetails(''); setReported(true); } };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#fff' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top }}><HeaderSub title={t?.title ?? (aboutListing ? 'Frage zum Angebot' : 'Chat')} sub={t?.subtitle || undefined}
        right={canReport ? <Pressable onPress={() => { setError(null); setReport(true); }} accessibilityRole="button" accessibilityLabel="Gesprächspartner melden" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="flag" size={21} color={C.muted} /></Pressable> : undefined} /></View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 8, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        {(msgs.data ?? []).map(m => m.system
          ? <View key={m.id} style={{ alignSelf: 'center', backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 }}><T size={12.5} color={C.muted} center>{m.body}</T></View>
          : <View key={m.id} style={{ maxWidth: '80%', alignSelf: m.mine ? 'flex-end' : 'flex-start', backgroundColor: m.mine ? C.blue : '#F0F2F7', borderRadius: 18, borderBottomRightRadius: m.mine ? 6 : 18, borderBottomLeftRadius: m.mine ? 18 : 6, paddingHorizontal: 13, paddingVertical: 9 }}>
              <T color={m.mine ? '#fff' : C.ink}>{m.body}</T><T size={11} color={m.mine ? '#CDDAFC' : C.muted} style={{ textAlign: 'right' }}>{hm(m.at)}</T></View>)}
        {msgs.data && !msgs.data.length && <T size={13} color={C.muted} center>Schreib die erste Nachricht.</T>}
        {reported && <View accessibilityRole="alert" style={{ alignSelf: 'center', backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}><T size={13} color={C.navy} center>Gemeldet – danke! Unser Team prüft den Chat. Antworte nicht auf Bitten um Vorkasse oder fremde Bezahllinks.</T></View>}
      </ScrollView>
      <View style={{ padding: 12, paddingBottom: 12 + insets.bottom, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>
        {canWrite ? <>
          {quick.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{quick.map(q => <Pressable key={q} onPress={() => send(q)} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: C.field, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 }}><T w="semibold" size={13} color={C.navy}>{q}</T></Pressable>)}</ScrollView>}
          {hint.length > 0 && <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, backgroundColor: C.orangeBg, borderRadius: 12, padding: 10 }}>
            <Icon name="warn" size={18} color={C.orange} /><T size={13} color={C.ink} style={{ flex: 1 }}><T w="bold" size={13}>{hint.join(', ')} erkannt. </T>{CONTACT_WARNING}</T></View>}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput value={text} onChangeText={setText} placeholder="Nachricht schreiben …" accessibilityLabel="Nachricht schreiben" placeholderTextColor="#9AA3BA" onSubmitEditing={() => send()} returnKeyType="send"
              style={[{ flex: 1, borderWidth: 1.5, borderColor: C.field, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
            <Pressable onPress={() => send()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Senden"><Icon name="send" size={20} color="#fff" /></Pressable>
          </View>
        </> : <T size={13} color={C.muted} center>Dieser Chat ist abgeschlossen.</T>}
      </View>
      <Sheet visible={report} onClose={() => setReport(false)} title="Gesprächspartner melden"
        actions={<><Button label="Melden" kind="danger" disabled={!reason} loading={busy} onPress={sendReport} /><Button label="Abbrechen" kind="link" onPress={() => setReport(false)} /></>}>
        <T size={14} color={C.muted}>Unser Team sieht sich den Chat an. Die Person erfährt nicht, wer gemeldet hat.</T>
        <View>{CHAT_REPORT.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
        <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline />
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <ToastView />
    </KeyboardAvoidingView>
  );
}
