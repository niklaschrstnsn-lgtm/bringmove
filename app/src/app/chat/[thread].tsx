import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CopyBtn, ErrorText, Field, Icon, MAX_W, Radio, Sheet, T, ToastView, Photo, PhotoBusy } from '@/components/ui';
import { LoadState } from '@/components/LoadState';
import { C, F, ground, isGlass, line, pen } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { ApiError, get, post, type Message, type Replies, type Thread } from '@/lib/api';
import { useAction, useOrder } from '@/lib/hooks';
import { ping } from '@/lib/sound';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { PersonBubble, PersonHead, RoundButton, Smileys } from '@/components/PersonChat';
import { dayKey, dayTitle, hm } from '@/lib/format';
import { Bubble, ChatHead, FloatButton, onlyEmoji } from '@/components/Bubbles';

/** Gründe zum Melden eines Gesprächspartners (Schlüssel wie REPORT_REASONS im Backend) */
const CHAT_REPORT: [string, string][] = [['fraud', 'Betrugsversuch (z. B. Vorkasse, fremder Bezahllink)'], ['offensive', 'Beleidigend oder belästigend'], ['duplicate', 'Spam oder Werbung'], ['contact', 'Will außerhalb von BringMove abwickeln'], ['other', 'Sonstiges']];

/** Worum geht es? Öffnet den Auftrag, das Angebot oder das Inserat zum Chat */
function aboutPath(thread: string, driver: boolean) {
  const [kind, id] = thread.split(':');
  if (kind === 'order') return driver ? `/driver/job/${id}` : `/customer/order/${id}`;
  if (kind === 'listing') return driver ? '/driver/listings' : `/listings/${id}`;
  if (kind === 'service') return `/helfer/${id}`;
  return kind === 'item' ? `/market/item/${id}` : null;
}
/** Kurier: Abholcode aus dem Chat kopieren oder gleich eintragen (Wunsch Eigentümer 31.12.2026) */
function CodeFromChat({ orderId, body }: { orderId: string; body: string }) {
  const { showToast } = useSession(), o = useOrder(orderId).data, code = o?.sharedPickupCode;
  if (!o || !code || !body.includes(code)) return null;
  const here = o.status === 'at_pickup';
  return <View style={{ alignSelf: 'flex-start', maxWidth: '90%', gap: 4 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <Button small label={here ? 'Code eintragen' : 'Zur Abholung'} onPress={() => router.push(here ? { pathname: '/driver/pickup/[id]', params: { id: orderId, chat: '1' } } : `/driver/nav/${orderId}`)} />
      <CopyBtn text={code} label="Code kopieren" what="Abholcode" onFail={() => showToast({ title: 'Kopieren nicht möglich', text: `Abholcode: ${code}` })} /></View>
    {!here && <T size={13} color={C.muted}>Eintragen geht, sobald du am Abholort bist.</T>}
  </View>;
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
  // Festpreis-Angebot: nur fertige Nachrichten vom Server (backend/src/chatreplies.ts). Auftrag: fertige Nachrichten und freier Text; ist der gesperrt, bleiben die Knöpfe
  const rq = useQuery({ queryKey: ['replies', key], queryFn: () => get<Replies>(`/threads/${encodeURIComponent(key)}/replies`), refetchInterval: key.startsWith('support:') ? 6000 : key.startsWith('person:') ? 10_000 : false });
  const isPerson = key.startsWith('person:'), person = rq.data?.person; // privater Chat aus der Community (components/PersonChat.tsx)
  const fixed = rq.data?.replies ?? null, isOrder = key.startsWith('order:'), locked = !!rq.data?.locked, transport = /^(order|listing):/.test(key) && (!rq.data?.free || locked);
  const [text, setText] = useState(draft ?? '');
  // Kontaktfilter (backend/src/contact.ts): Telefonnummern, E-Mails, Links und Umgehungsversuche werden nicht zugestellt
  const [blocked, setBlocked] = useState<string | null>(null);
  const [smileys, setSmileys] = useState(false), [photo, setPhoto] = useState<{ id: string; uri: string } | null>(null), [loadingPhoto, setLoadingPhoto] = useState(false);
  const addPhoto = async () => { setBlocked(null); try { const [p] = await pickPhotos(1); if (!p) return; setLoadingPhoto(true); setPhoto(await preparePhoto(p)); } catch { setBlocked('Das Foto konnte nicht hochgeladen werden. Bitte versuche es erneut.'); } finally { setLoadingPhoto(false); } };
  const scroll = useRef<any>(null);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [msgs.data?.length, rq.data?.assistant?.links.length]);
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
    if ((!body.trim() && !photo) || lock.current) return;
    lock.current = true; setSending(true); setBlocked(null);
    // Ein angefangener Text bleibt stehen, wenn man zwischendurch eine Schnellantwort schickt
    try { await post(`/threads/${encodeURIComponent(key)}/messages`, photo ? { body, photoId: photo.id } : { body }); setPhoto(null); setSmileys(false); setText(now => now === body ? '' : now); refreshAll(); }
    catch (e) { setText(now => now || body); setBlocked(e instanceof ApiError ? e.message : 'Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.'); }
    finally { lock.current = false; setSending(false); }
  };
  const aboutListing = key.startsWith('listing:'); // Fragen zu einem Festpreis-Angebot, vor der Buchung
  const isSupport = key.startsWith('support:');
  const aboutItem = key.startsWith('item:'), itemBuyer = aboutItem && key.endsWith(':' + me?.id);
  const quick = aboutItem
    ? (itemBuyer ? ['Ist das noch aktuell?', 'Wann passt es dir?', 'Danke!'] : ['Ja, ist noch aktuell.', 'Wann passt es dir?', 'Danke!']) // passt für Angebote und Gesuche
    : isOrder && !transport ? fixed ?? [] : [];
  const canWrite = person ? person.canWrite : t?.canWrite ?? true;
  const about = t?.subtitle ? aboutPath(key, me?.role === 'driver') : null;
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [reported, setReported] = useState(false);
  const { run, busy, error, setError } = useAction();
  const canReport = !isSupport;
  const helper = isSupport ? rq.data?.assistant : undefined; // Support-Assistent: antwortet, bis ein Mitarbeiter übernimmt
  const sendReport = async () => { if (await run(() => post(`/threads/${encodeURIComponent(key)}/report`, { reason, details }), { title: 'Danke – wir prüfen den Chat' })) { setReport(false); setReason(''); setDetails(''); setReported(true); } };
  return (
    <KeyboardAvoidingView style={[{ flex: 1, backgroundColor: C.card }, isGlass() && ground()]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top }}>{person ? <PersonHead p={person} onReport={() => { setError(null); setReport(true); }} onChanged={() => void rq.refetch()} />
        : <ChatHead name={t?.title ?? (aboutListing ? 'Frage zum Angebot' : 'Chat')} avatarUrl={t?.person?.avatarUrl} face={isSupport ? <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft }}><Icon name="headset" size={28} color={C.blue} /></View> : undefined}
          sub={t?.subtitle && t.subtitle !== t.title ? t.subtitle : undefined} onName={t && about ? () => router.push(about as any) : undefined} nameLabel={t?.subtitle ? `${t.subtitle} ansehen` : undefined}
          right={canReport ? <FloatButton label="Gesprächspartner melden" onPress={() => { setError(null); setReport(true); }}><Icon name="flag" size={21} color={C.navy} /></FloatButton> : undefined} />}
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 4, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <LoadState q={msgs} what="Chat" />
        {(msgs.data ?? []).map((m, i, all) => {
          const next = all[i + 1], fresh = !i || dayKey(all[i - 1].at) !== dayKey(m.at), gap = fresh || m.at - all[i - 1].at > 15 * 60_000;
          const tail = !next || next.mine !== m.mine || !!next.system !== !!m.system || onlyEmoji(next.body) || next.at - m.at > 15 * 60_000 || dayKey(next.at) !== dayKey(m.at);
          const big = !m.bot && !m.photo && onlyEmoji(m.body);
          return <Fragment key={m.id}>
          {gap && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: i ? 12 : 0, marginBottom: 2 }}>{fresh && <T w="bold" size={12} color={C.muted}>{dayTitle(m.at)}</T>}<T size={12} color={C.muted}>{hm(m.at)}</T></View>}
          {m.system && !m.bot
          ? <T size={12.5} color={C.muted} center style={{ paddingHorizontal: 24, paddingVertical: 4 }}>{m.body}</T>
          : isPerson ? <PersonBubble m={m} tail={tail} />
          : <View style={{ gap: 2, marginBottom: tail ? 6 : 0 }}>
              {m.bot && <T w="medium" size={12} color={C.muted} style={{ marginLeft: 14 }}>BringMove-Assistent</T>}
              {big ? <T raw size={52} style={{ lineHeight: 66, alignSelf: m.mine ? 'flex-end' : 'flex-start' }}>{m.body}</T>
                : <Bubble mine={m.mine} tail={tail}><T raw={m.mine || !m.bot && !(isSupport && m.body.startsWith('Willkommen bei BringMove!'))} size={17} color={m.mine ? '#fff' : C.ink}>{m.body}</T></Bubble>}</View>}
          {m.mine && !m.system && i === all.map(x => x.mine && !x.system).lastIndexOf(true) && !isPerson && <T w="medium" size={12} color={C.muted} style={{ alignSelf: 'flex-end', marginTop: -4, marginRight: 4 }}>{m.read ? 'Gelesen' : 'Zugestellt'}</T>}
          {isOrder && me?.role === 'driver' && !m.mine && !m.system && /\d{6}/.test(m.body) && <CodeFromChat orderId={key.slice(6)} body={m.body} />}
        </Fragment>; })}
        {!!helper?.links.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{helper.links.map(l => <Button key={l.to + l.label} small kind="outline" label={l.label} onPress={() => router.push(l.to as any)} />)}</View>}
        {msgs.data && !msgs.data.length && <T size={13} color={C.muted} center>{transport ? 'Wähle unten eine Nachricht aus.' : 'Schreib die erste Nachricht.'}</T>}
        {reported && <View accessibilityRole="alert" style={{ alignSelf: 'center', backgroundColor: C.soft, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 }}><T size={13} color={C.navy} center>Gemeldet – danke! Unser Team prüft den Chat. Antworte nicht auf Bitten um Vorkasse oder fremde Bezahllinks.</T></View>}
      </ScrollView>
      <ToastView footer />
      <View style={{ padding: 12, paddingBottom: 12 + insets.bottom, gap: 8, }}>
        {!canWrite ? <T size={isPerson ? 14 : 13} color={C.muted} center>{!isPerson ? 'Dieser Chat ist abgeschlossen.' : person?.blocked ? `Du hast ${person.name} blockiert. Über die drei Punkte oben kannst du das ändern.` : 'Du kannst dieser Person gerade nicht schreiben.'}</T>
        : locked && !isOrder ? <T size={13.5} color={C.muted} center>Dieser Chat ist für dich gesperrt, weil mehrmals Kontaktdaten oder Absprachen außerhalb von BringMove erkannt wurden. Unser Team sieht sich das an.</T>
        : transport ? <>
          {locked && <T size={13.5} color={C.muted} center>Eigene Nachrichten sind für dich gesperrt, weil mehrmals Bankdaten oder Absprachen außerhalb von BringMove erkannt wurden. Unser Team sieht sich das an. Diese Nachrichten gehen weiter:</T>}
          {!!blocked && <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, backgroundColor: C.orangeBg, borderRadius: 13, padding: 10 }}><Icon name="warn" size={18} color={C.orange} /><T size={13} color={C.ink} style={{ flex: 1 }}>{blocked}</T></View>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>{(fixed ?? []).map(q => <Pressable key={q} disabled={sending} onPress={() => send(q)} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: C.field, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10, opacity: sending ? 0.6 : 1 }}><T w="semibold" size={14} color={C.navy}>{q}</T></Pressable>)}
            {isOrder && <Pressable onPress={() => router.push('/help')} accessibilityRole="button" style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 11 }}><Icon name="headset" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Ich brauche Hilfe</T></Pressable>}</View>
          {rq.isError && <T size={13} color={C.muted} center>Die Nachrichten konnten nicht geladen werden. Bitte öffne den Chat noch einmal.</T>}
        </> : <>
          {!!helper?.quick.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{helper.quick.map((q, i) => <Pressable key={q} disabled={sending} onPress={() => send(q)} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: i ? C.field : C.blue, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10, opacity: sending ? 0.6 : 1 }}><T w="semibold" size={13.5} color={i ? C.navy : C.blue}>{q}</T></Pressable>)}</ScrollView>}
          {helper?.state === 'waiting' && <T size={13} color={C.muted} center>Unser Team hat deine Nachricht. Du kannst noch etwas dazuschreiben.</T>}
          {quick.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{quick.map(q => <Pressable key={q} disabled={sending} onPress={() => send(q)} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: C.field, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 7 }}><T w="semibold" size={13} color={C.navy}>{q}</T></Pressable>)}{isOrder && <Pressable onPress={() => router.push('/help')} accessibilityRole="button" style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 7 }}><Icon name="headset" size={17} color={C.blue} /><T w="semibold" size={13} color={C.blue}>Ich brauche Hilfe</T></Pressable>}</ScrollView>}
          {!!blocked && <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, backgroundColor: C.orangeBg, borderRadius: 13, padding: 10 }}>
            <Icon name="warn" size={18} color={C.orange} /><T size={13} color={C.ink} style={{ flex: 1 }}>{blocked}</T></View>}
          {loadingPhoto ? <PhotoBusy style={{ alignSelf: 'flex-start', marginLeft: 44, width: 84, height: 84, borderRadius: 12 }} /> : photo && <View style={{ alignSelf: 'flex-start', marginLeft: 44 }}><Photo source={{ uri: photo.uri }} resizeMode="cover" style={{ width: 84, height: 84, borderRadius: 12 }} accessibilityLabel="Ausgewähltes Foto" /><Pressable onPress={() => setPhoto(null)} accessibilityRole="button" accessibilityLabel="Foto entfernen" hitSlop={10} style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(4,11,46,.72)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={16} color="#fff" /></Pressable></View>}
          {isPerson && smileys && <Smileys onPick={s => setText(x => x + s)} />}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
            {isPerson && <RoundButton icon="clip" label="Foto anhängen" busy={loadingPhoto} onPress={() => void addPhoto()} />}
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 24, borderWidth: 1, borderColor: line('#D9DFEC'), backgroundColor: C.card, paddingRight: 4 }}>
              <TextInput ref={input} multiline rows={1} submitBehavior="submit" value={text} onChangeText={setText} placeholder="Nachricht schreiben …" accessibilityLabel="Nachricht schreiben" placeholderTextColor={pen('#9AA3BA')} onSubmitEditing={() => send()}
                onKeyPress={e => { const k = e.nativeEvent as any; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); void send(); } }} returnKeyType="send"
                style={[{ flex: 1, minWidth: 0, borderWidth: 0, borderRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 11, minHeight: 46, maxHeight: INPUT_MAX, fontFamily: F.regular, fontSize: 16, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
              {isPerson && <RoundButton icon="smile" label={smileys ? 'Smileys schließen' : 'Smiley einfügen'} onPress={() => setSmileys(!smileys)} />}
              <Pressable onPress={() => send()} disabled={sending || loadingPhoto} accessibilityRole="button" accessibilityLabel="Senden" style={({ pressed }) => ({ width: 36, height: 36, margin: 5, marginRight: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.fillDark : C.bubble || C.fill, opacity: text.trim() || photo ? 1 : 0.45 })}>
                {sending || loadingPhoto ? <ActivityIndicator color="#fff" /> : <Icon name="send" size={18} color="#fff" />}</Pressable>
            </View>
          </View>
        </>}
      </View>
      <Sheet visible={report} onClose={() => setReport(false)} title="Gesprächspartner melden"
        actions={<><Button label="Melden" kind="danger" why="Wähle zuerst einen Grund." disabled={!reason} loading={busy} onPress={sendReport} /><Button label="Abbrechen" kind="link" onPress={() => setReport(false)} /></>}>
        <T size={14} color={C.muted}>Unser Team sieht sich den Chat an. Die Person erfährt nicht, wer gemeldet hat.</T>
        <View>{CHAT_REPORT.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
        <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline />
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </KeyboardAvoidingView>
  );
}
