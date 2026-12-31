/* Werbung für das eigene Geschäft: Platz wählen, Anzeige gestalten, bestellen, bezahlen, Zahlen ansehen (Backend: bizads.ts).
 * Erst nach der Freigabe durch das Team gibt es die Bankverbindung, erst nach dem Geldeingang läuft die Anzeige. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Empty, ErrorText, Field, HeaderSub, LinkBtn, Loading, Screen, Sheet, T, PhotoBusy } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AdCard } from '@/components/AdSlot';
import { C, R, live } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useDesk } from '@/lib/desk';
import { queryClient, useSession } from '@/lib/session';
import { dmy, money } from '@/lib/format';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { useAdsLive, type AdPlace, type AdPlaceInfo, type AdSize, type MyAd, type MyAds } from '@/lib/ads';

const save = (d: MyAds) => queryClient.setQueryData(['biz-ads'], d);
const STATE: Record<MyAd['status'], { label: string; tone: 'blue' | 'green' | 'orange' | 'grey' }> = {
  review: { label: 'Wird geprüft', tone: 'orange' }, accepted: { label: 'Bitte bezahlen', tone: 'blue' }, running: { label: 'Läuft', tone: 'green' }, ended: { label: 'Beendet', tone: 'grey' }, rejected: { label: 'Bitte ändern', tone: 'orange' }, cancelled: { label: 'Geschlossen', tone: 'grey' },
};
const Line = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T color={C.navySoft}>{k}</T><T w={bold ? 'bold' : 'medium'} color={C.navy} selectable style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></View>;
const box = live(() => ({ borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 16, gap: 10, backgroundColor: C.card }));

function Mine({ a, onAgain }: { a: MyAd; onAgain: (a: MyAd) => void }) {
  const { run, busy, error } = useAction(), [ask, setAsk] = useState(false), st = STATE[a.status];
  const cancel = async () => { const r = await run(() => post<MyAds>(`/biz-ads/${a.id}/cancel`, {}), { title: 'Anzeige zurückgezogen' }); if (r) { setAsk(false); save(r); } };
  return <View style={box}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}><View style={{ flex: 1 }}><T w="semibold" size={16.5} color={C.navy}>{a.title}</T><T size={14} color={C.muted}>{`${a.placeName}, ${a.sizeName.toLowerCase()}, ${money(a.amount)}`}</T></View><Chip dot label={st.label} tone={st.tone} /></View>
    {a.status === 'review' && <T color={C.navySoft}>Wir sehen uns die Anzeige an und melden uns. Vorher zahlst du nichts.</T>}
    {a.pay && <View accessibilityLabel="Offene Überweisung" style={{ gap: 7 }}><T color={C.navySoft}>Freigegeben. Sobald dein Geld da ist, läuft die Anzeige 7 Tage.</T>
      <Line k="Betrag" v={money(a.amount)} bold /><Line k="Empfänger" v={a.pay.name} /><Line k="IBAN" v={a.pay.iban} /><Line k="Verwendungszweck" v={a.pay.code} bold /><Line k="Bitte bis" v={dmy(a.pay.dueAt)} /></View>}
    {a.status === 'running' && a.endsAt && <T color={C.navySoft}>{`Läuft bis zum ${dmy(a.endsAt)}.`}</T>}
    {!!a.startsAt && <View style={{ flexDirection: 'row', gap: 14 }}>{[['Gesehen', a.seen], ['Angetippt', a.taps]].map(([k, n], i) => <View key={k} style={{ flex: 1, paddingLeft: i ? 14 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}><T size={14} color={C.muted}>{k}</T><T w="bold" size={24} color={C.navy}>{n}</T></View>)}</View>}
    {a.reason && <T color={a.status === 'rejected' ? C.red : C.muted}>{a.reason}</T>}
    <ErrorText>{error}</ErrorText>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
      {a.invoice && <LinkBtn label="Rechnung ansehen" size={14.5} onPress={() => router.push(`/shops/rechnung/${a.id}?art=anzeige` as any)} />}
      {['rejected', 'ended', 'cancelled'].includes(a.status) && <LinkBtn label="Noch einmal bestellen" size={14.5} onPress={() => onAgain(a)} />}
      {['review', 'accepted'].includes(a.status) && <LinkBtn label="Zurückziehen" size={14.5} color={C.muted} onPress={() => setAsk(true)} />}
    </View>
    <Sheet visible={ask} onClose={() => setAsk(false)} title="Anzeige zurückziehen?" actions={<><Button label="Anzeige zurückziehen" kind="danger" loading={busy} onPress={cancel} /><Button label="Behalten" kind="outline" onPress={() => setAsk(false)} /></>}><T>Du zahlst dann nichts. Hast du schon überwiesen, zieh sie bitte nicht zurück, sondern schreib uns.</T></Sheet>
  </View>;
}

function Option({ name, text, right, sub, icon, on, off, onPress }: { name: string; text: string; right: string; sub?: string; icon?: 'home' | 'team' | 'store'; on: boolean; off: boolean; onPress: () => void }) {
  return <Pressable disabled={off} onPress={onPress} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={`${name}, ${right}`}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: R.card, borderWidth: on ? 2 : 1, borderColor: on ? C.blue : C.line, margin: on ? 0 : 1, backgroundColor: on ? C.soft2 : C.card, opacity: off ? 0.6 : 1 }}>
    {icon && <Icon name={icon} size={24} color={C.blue} />}
    <View style={{ flex: 1 }}><T w="semibold" size={16} color={C.navy}>{name}</T><T size={14} color={C.muted}>{text}</T></View>
    <View style={{ alignItems: 'flex-end' }}><T w="bold" size={17} color={C.navy}>{right}</T>{sub && <T size={13} color={C.muted}>{sub}</T>}</View>
  </Pressable>;
}
const from = (p: AdPlaceInfo) => { const l = p.sizes.flatMap(s => s.price ?? []); return l.length ? `ab ${money(Math.min(...l))}` : 'offen'; };

function Ads({ d }: { d: MyAds }) {
  const desk = useDesk(), { run, busy, error, setError } = useAction(), [place, setPlace] = useState<AdPlace>('home'), [size, setSize] = useState<AdSize>('medium'), [title, setTitle] = useState(''), [text, setText] = useState(''), [photo, setPhoto] = useState<{ id: string; uri: string } | null>(null), [ask, setAsk] = useState(false), [loading, setLoading] = useState(false), [bad, setBad] = useState(false);
  const p = d.places.find(x => x.id === place)!, z = p.sizes.find(x => x.id === size)!, body = text.slice(0, z.maxText), taken = d.ads.some(a => a.place === place && ['review', 'accepted', 'running'].includes(a.status)), short = title.trim().length < 3 || body.trim().length < 3;
  const pick = async () => { if (loading) return; setError(null); try { const [x] = await pickPhotos(1); if (x) { setLoading(true); const u = await preparePhoto(x); setPhoto({ id: u.id, uri: u.uri }); } } catch { setError('Das Foto konnte nicht hochgeladen werden.'); } setLoading(false); };
  const go = () => { setError(null); if (short) { setBad(true); return; } setAsk(true); };
  const order = async () => { const r = await run(() => post<MyAds>('/biz-ads', { place, title: title.trim(), text: body.trim(), size, imageId: photo?.id, amount: z.price, confirm: true }), { title: 'Bestellt', text: 'Wir prüfen deine Anzeige und melden uns.' }); if (r) { setAsk(false); setTitle(''); setText(''); setPhoto(null); setBad(false); save(r); } };
  const again = (a: MyAd) => { setPlace(a.place); setSize(a.size); setTitle(a.title); setText(a.text); };
  const list = d.ads.length > 0 && <View style={{ gap: 12 }}><T w="bold" size={18} color={C.navy} accessibilityRole="header">Deine Anzeigen</T>{d.ads.map(a => <Mine key={a.id} a={a} onAgain={again} />)}</View>;
  const form = !d.site ? <Empty icon="megaphone" title="Zuerst deine Webseite" text="Anzeigen führen auf deine Seite. Sobald sie geprüft und online ist, kannst du hier werben."><Button label="Zu meiner Webseite" onPress={() => router.navigate('/local' as any)} /></Empty>
    : !d.open ? <Empty icon="megaphone" title="Bald verfügbar" text="Anzeigen lassen sich noch nicht bestellen. Wir sagen dir Bescheid, sobald es losgeht." />
    : <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><T w="bold" size={20} color={C.navy} accessibilityRole="header">Neue Anzeige</T><T color={C.muted}>Kunden aus Darmstadt und Umgebung sehen dein Geschäft direkt in der App. Ein Tipp führt auf deine Seite.</T></View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Platz" style={{ gap: 8 }}>{d.places.map(x => <Option key={x.id} icon={x.id === 'home' ? 'home' : x.id === 'market' ? 'store' : 'team'} name={x.name} text={x.fullUntil === null ? x.text : x.fullUntil ? `Ausgebucht, frei ab ${dmy(x.fullUntil)}` : 'Zurzeit ausgebucht'} right={from(x)} sub={`${x.days} Tage`} off={x.fullUntil !== null} on={place === x.id} onPress={() => { setError(null); setPlace(x.id); }} />)}</View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Größe" style={{ gap: 8 }}><T w="medium" color={C.navy}>Größe</T>{p.sizes.map(x => <Option key={x.id} name={x.name} text={x.text} right={x.price === null ? 'offen' : money(x.price)} off={x.price === null} on={size === x.id} onPress={() => { setError(null); setSize(x.id); }} />)}</View>
      <Field label="Überschrift" value={title} onChangeText={v => setTitle(v.slice(0, 50))} error={bad && title.trim().length < 3 ? 'Bitte schreib eine kurze Überschrift.' : null} placeholder="Zum Beispiel: Frische Tulpen" />
      <Field label="Text" value={body} onChangeText={v => setText(v.slice(0, z.maxText))} error={bad && body.trim().length < 3 ? 'Bitte schreib einen kurzen Text.' : null} placeholder="Was gibt es bei dir?" multiline />
      <T size={13} color={C.muted}>{`Noch ${z.maxText - body.length} Zeichen. Bitte nur Angebote, die es wirklich gibt.`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>{loading ? <PhotoBusy style={{ width: 96, height: 72 }} /> : <LinkBtn label={photo ? 'Anderes Foto' : 'Eigenes Foto wählen'} icon="camera" size={14.5} onPress={() => void pick()} />}{photo && !loading && <LinkBtn label="Bild meiner Seite nehmen" size={14.5} color={C.muted} onPress={() => setPhoto(null)} />}</View>
      <View style={{ gap: 8 }}><T w="medium" color={C.navy}>So sieht sie aus</T><View style={{ maxWidth: 420, width: '100%' }}><AdCard ad={{ title: title || 'Deine Überschrift', size, text: body || 'Dein Text', image: photo?.uri ?? d.site.image, name: d.site.name }} /></View></View>
      {!ask && <ErrorText>{error}</ErrorText>}
      {taken ? <T color={C.muted}>Für diesen Platz hast du schon eine Anzeige.</T> : <Button label={`Weiter, ${z.price === null ? '' : money(z.price)}`} disabled={z.price === null || p.fullUntil !== null || loading} onPress={go} />}
      <T size={13} color={C.muted}>Je Platz wechseln sich höchstens vier Anzeigen stündlich ab. Wir versprechen keine bestimmte Zahl an Besuchern.</T>
    </View>;
  return <>
    {desk ? <View style={{ flexDirection: 'row', gap: 40, alignItems: 'flex-start' }}><View style={{ flex: 1 }}>{form}</View>{list && <View style={{ width: 400 }}>{list}</View>}</View> : <>{list}{form}</>}
    <Sheet visible={ask} onClose={() => setAsk(false)} title="Anzeige bestellen" actions={<><Button label="Zahlungspflichtig bestellen" loading={busy} onPress={order} /><Button label="Abbrechen" kind="link" onPress={() => setAsk(false)} /></>}>
      <Line k="Platz" v={p.name} /><Line k="Größe" v={z.name} /><Line k="Laufzeit" v={`${p.days} Tage ab Geldeingang`} /><Line k="Gesamtpreis" v={z.price === null ? '' : money(z.price)} bold />
      <T color={C.navySoft}>Wir prüfen die Anzeige zuerst. Passt alles, bekommst du unsere Bankverbindung und zahlst per Überweisung. Lehnen wir ab, zahlst du nichts. Sie verlängert sich nicht von selbst.</T>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}

export default function AdsPage() {
  const live = useAdsLive(), { token } = useSession(), q = useQuery({ queryKey: ['biz-ads'], queryFn: () => get<MyAds>('/biz-ads'), enabled: live && !!token, staleTime: 0, refetchOnMount: 'always', refetchInterval: 60_000 });
  return <Screen wide header={<HeaderSub title="Werbung" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading}>
    {!live || !token ? <Empty icon="megaphone" title="Werbung" text="Diesen Bereich gibt es noch nicht." /> : q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : q.data ? <Ads d={q.data} /> : <Loading />}
  </Screen>;
}
