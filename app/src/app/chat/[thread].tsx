import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorText, Field, HeaderSub, Icon, MAX_W, Radio, Sheet, T, Thumb, ToastView } from '@/components/ui';
import { LoadState } from '@/components/LoadState';
import { C, F } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { ApiError, get, post, type Message, type Thread } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { ping } from '@/lib/sound';
import { dayKey, dayTitle, hm } from '@/lib/format';

/** Gründe zum Melden eines Gesprächspartners (Schlüssel wie REPORT_REASONS im Backend) */
const CHAT_REPORT: [string, string][] = [['fraud', 'Betrugsversuch (z. B. Vorkasse, fremder Bezahllink)'], ['offensive', 'Beleidigend oder belästigend'], ['duplicate', 'Spam oder Werbung'], ['contact', 'Will außerhalb von BringMove abwickeln'], ['other', 'Sonstiges']];

/** Worum geht es? Öffnet den Auftrag, das Angebot oder das Inserat zum Chat */
function aboutPath(thread: string, driver: boolean) {
  const [kind, id] = thread.split(':');
  if (kind === 'order') return driver ? `/driver/job/${id}` : `/customer/order/${id}`;
  if (kind === 'listing') return driver ? '/driver/listings' : `/listings/${id}`;
  return kind === 'item' ? `/market/item/${id}` : null;
}
const INPUT_MAX = 120; // etwa fünf Zeilen, danach wird im Feld gescrollt

export default function Chat() {
  const { thread, draft } = useLocalSearchParams<{ thread: string; draft?: string }>();
  const key = decodeURIComponent(thread);
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const msgs = useQuery({ queryKey: ['messages', key], queryFn: () => get<Message[]>(`/threads/${encodeURIComponent(key)}/messages`), refetchInterval: 3000 });
  const threads = useQuery({ queryKey: ['threads'], queryFn: () => get<Thread[]>('/threads') });
  const t = threads.data?.find(x => x.thread === key);
  const [text, setText] = useState(draft ?? '');
  // Kontaktfilter (backend/src/contact.ts): Telefonnummern, E-Mails, Links und Umgehungsversuche werden nicht zugestellt
  const [blocked, setBlocked] = useState<string | null>(null);
  const scroll = useRef<any>(null);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [msgs.data?.length]);
  // Neue Nachricht im offenen Chat: kurzer Ton
  const incoming = msgs.data?.filter(m => !m.mine && !m.system).length;
  const heard = useRef<number | undefined>(undefined);
  useEffect(() => { if (heard.current != null && incoming != null && incoming > heard.current) void ping(); heard.current = incoming; }, [incoming]);
  // Eingabe wächst mit dem Text (im Browser von Hand, nativ macht es das Feld selbst)
  const input = useRef<any>(null);
  useLayoutEffect(() => { const el = input.current; if (Platform.OS === 'web' && el?.style) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + 3, INPUT_MAX)}px`; } }, [text]);
  // Sperre gegen doppeltes Tippen: solange gesendet wird, geht nichts Zweites raus
  const lock = useRef(false);
  const [sending, setSending] = useState(false);
  const send = async (quickReply?: string) => {
    const body = quickReply ?? text;
    if (!body.trim() || lock.current) return;
    lock.current = true; setSending(true); setBlocked(null);
    // Ein angefangener Text bleibt stehen, wenn man zwischendurch eine Schnellantwort schickt
    try { await post(`/threads/${encodeURIComponent(key)}/messages`, { body }); setText(now => now === body ? '' : now); refreshAll(); }
    catch (e) { setText(now => now || body); setBlocked(e instanceof ApiError ? e.message : 'Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.'); }
    finally { lock.current = false; setSending(false); }
  };
  const aboutListing = key.startsWith('listing:'); // Fragen zu einem Festpreis-Angebot, vor der Buchung
  const isSupport = key.startsWith('support:');
  const aboutItem = key.startsWith('item:'), itemBuyer = aboutItem && key.endsWith(':' + me?.id);
  const quick = isSupport ? [] : aboutItem
    ? (itemBuyer ? ['Ist das noch aktuell?', 'Wann passt es dir?', 'Danke!'] : ['Ja, ist noch aktuell.', 'Wann passt es dir?', 'Danke!']) // passt für Angebote und Gesuche
    : aboutListing
    ? (me?.role === 'driver' ? ['Ja, das passt.', 'Buch mich gern direkt.', 'Welcher Tag passt dir?'] : ['Ist morgen noch frei?', 'Passt mein Gegenstand?', 'Danke!'])
    : me?.role === 'driver' ? ['Bin in 10 Min. da.', 'Stehe vor der Tür.', 'Bin am Lieferort.'] : ['Bin zu Hause.', 'Bitte klingeln.', 'Danke!'];
  const canWrite = t?.canWrite ?? true;
  const about = t?.subtitle ? aboutPath(key, me?.role === 'driver') : null;
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [reported, setReported] = useState(false);
  const { run, busy, error, setError } = useAction();
  const canReport = !isSupport;
  const sendReport = async () => { if (await run(() => post(`/threads/${encodeURIComponent(key)}/report`, { reason, details }), { title: 'Danke – wir prüfen den Chat' })) { setReport(false); setReason(''); setDetails(''); setReported(true); } };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#fff' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top }}><HeaderSub title={t?.title ?? (aboutListing ? 'Frage zum Angebot' : 'Chat')}
        right={canReport ? <Pressable onPress={() => { setError(null); setReport(true); }} accessibilityRole="button" accessibilityLabel="Gesprächspartner melden" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="flag" size={21} color={C.muted} /></Pressable> : undefined} />
        {t && about && <Pressable accessibilityRole="button" accessibilityLabel={`${t.subtitle} ansehen`} onPress={() => router.push(about as any)} style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
            {t.image && <Thumb uri={t.image} size={36} radius={8} />}<T w="medium" size={14.5} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>{t.subtitle}</T><Icon name="right" size={18} color={C.muted} /></View></Pressable>}
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 8, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <LoadState q={msgs} what="Chat" />
        {(msgs.data ?? []).map((m, i, all) => <Fragment key={m.id}>
          {(!i || dayKey(all[i - 1].at) !== dayKey(m.at)) && <T w="medium" size={12.5} color={C.muted} center style={{ marginTop: i ? 10 : 0 }}>{dayTitle(m.at)}</T>}
          {m.system
          ? <T size={12.5} color={C.muted} center style={{ paddingHorizontal: 24, paddingVertical: 4 }}>{m.body}</T>
          : <View style={{ maxWidth: '80%', alignSelf: m.mine ? 'flex-end' : 'flex-start', backgroundColor: m.mine ? C.blue : '#F0F2F7', borderRadius: 12, borderBottomRightRadius: m.mine ? 4 : 12, borderBottomLeftRadius: m.mine ? 12 : 4, paddingHorizontal: 13, paddingVertical: 9 }}>
              <T color={m.mine ? '#fff' : C.ink}>{m.body}</T><T size={11} color={m.mine ? '#CDDAFC' : C.muted} style={{ textAlign: 'right' }}>{hm(m.at)}</T></View>}
        </Fragment>)}
        {msgs.data && !msgs.data.length && <T size={13} color={C.muted} center>Schreib die erste Nachricht.</T>}
        {reported && <View accessibilityRole="alert" style={{ alignSelf: 'center', backgroundColor: C.soft, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }}><T size={13} color={C.navy} center>Gemeldet – danke! Unser Team prüft den Chat. Antworte nicht auf Bitten um Vorkasse oder fremde Bezahllinks.</T></View>}
      </ScrollView>
      <ToastView footer />
      <View style={{ padding: 12, paddingBottom: 12 + insets.bottom, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>
        {canWrite ? <>
          {quick.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{quick.map(q => <Pressable key={q} disabled={sending} onPress={() => send(q)} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: C.field, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 }}><T w="semibold" size={13} color={C.navy}>{q}</T></Pressable>)}</ScrollView>}
          {!!blocked && <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, backgroundColor: C.orangeBg, borderRadius: 8, padding: 10 }}>
            <Icon name="warn" size={18} color={C.orange} /><T size={13} color={C.ink} style={{ flex: 1 }}>{blocked}</T></View>}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <TextInput ref={input} multiline rows={1} submitBehavior="submit" value={text} onChangeText={setText} placeholder="Nachricht schreiben …" accessibilityLabel="Nachricht schreiben" placeholderTextColor="#9AA3BA" onSubmitEditing={() => send()}
              onKeyPress={e => { const k = e.nativeEvent as any; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); void send(); } }} returnKeyType="send"
              style={[{ flex: 1, borderWidth: 1.5, borderColor: C.field, borderRadius: 8, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, minHeight: 46, maxHeight: INPUT_MAX, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
            <Pressable onPress={() => send()} disabled={sending} style={{ width: 46, height: 46, borderRadius: 10, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Senden">{sending ? <ActivityIndicator color="#fff" /> : <Icon name="send" size={20} color="#fff" />}</Pressable>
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
    </KeyboardAvoidingView>
  );
}
