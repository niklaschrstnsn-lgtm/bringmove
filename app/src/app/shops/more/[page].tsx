/* Mein Laden, „Mehr“: Statistik, QR-Code, Aktionen, Werbeplätze, Artikelliste, Mitarbeiter, Filialen, Regeln, Beitritt mit Code */
import { useState, type ReactNode } from 'react';
import { Platform, Share, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ChoiceChips, Empty, ErrorText, Field, HeaderSub, LinkBtn, Loading, Screen, Select, Sheet, T } from '@/components/ui';
import { Count, Left, Locked, ShopsSoon } from '@/components/ShopParts';
import { HoursEditor } from '@/components/HoursEditor';
import { C, R } from '@/lib/theme';
import { del, get, post, put } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy } from '@/lib/format';
import { dayShort, shopsLive, shopUrl, type Branch, type Hours, type ImportResult, type MyShop, type ShopStats } from '@/lib/shops';

type P = { d: MyShop };
const Head = ({ children }: { children: ReactNode }) => <T w="bold" size={17} color={C.navy}>{children}</T>;
const Entry = ({ i, title, sub, children }: { i: number; title: string; sub?: string | null; children?: ReactNode }) => <View style={{ gap: 2, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}><T w="medium" color={C.navy}>{title}</T>{sub ? <T size={14} color={C.muted}>{sub}</T> : null}{children}</View>;

/* ---------- Statistik ---------- */
const MONTH = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function Stats() {
  const q = useQuery({ queryKey: ['shop-stats'], queryFn: () => get<ShopStats>('/shop/stats') }), s = q.data;
  if (!s) return q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />;
  const rows = [['Besuche deines Profils', s.views], ['Artikel angesehen', s.articles], ['Route geöffnet', s.routes], ['Neue Follower', s.followers], ['Reservierungen', s.reservations], ['Davon abgeholt', s.picked], ['Anzeige gesehen', s.ads]] as const;
  const table = (cells: string[], head = false, key = '') => <View key={key} style={{ flexDirection: 'row', gap: 8, paddingVertical: 9, borderTopWidth: head ? 0 : 1, borderTopColor: C.line }}>{cells.map((c, i) => <T key={i} size={head ? 13 : 15} w={!head && i === 1 ? 'bold' : 'regular'} color={head || i > 1 ? C.muted : C.navy} style={{ flex: i ? 1 : 2, textAlign: i ? 'right' : 'left' }}>{c}</T>)}</View>;
  return <>
    <View>{table(['Letzte 30 Tage', 'Jetzt', 'Davor'], true, 'h')}{rows.map(([l, v]) => v && table([l, String(v.now), String(v.before)], false, l))}</View>
    {s.top && <View style={{ gap: 4 }}><Head>Beliebteste Artikel</Head>{s.top.length ? s.top.map(t => table([t.name, `${t.n}×`], false, t.name)) : <T color={C.muted}>Noch keine Aufrufe in den letzten 30 Tagen.</T>}</View>}
    {s.branches && <View><Head>Je Standort, 30 Tage</Head>{table(['', 'Routen', 'Reserviert'], true, 'b')}{s.branches.map((b, i) => table([b.name, String(b.routes), String(b.reservations)], false, String(i)))}</View>}
    {s.months && <View><Head>Letzte 12 Monate</Head>{table(['', 'Besuche', 'Routen'], true, 'm')}{s.months.map(m => table([`${MONTH[Number(m.month.slice(5)) - 1]} ${m.month.slice(0, 4)}`, String(m.views), String(m.routes)], false, m.month))}</View>}
    <T size={13} color={C.muted}>Jedes Gerät zählt je Laden höchstens einmal am Tag. Wer dich besucht hat, speichern wir nicht.</T>
    {s.level === 'basic' && <Locked what="Routen, Artikel, Follower und Reservierungen im Vergleich" plan="Plus" />}
  </>;
}

/* ---------- QR-Code ---------- */
function Qr({ d }: P) {
  const { showToast } = useSession(), url = shopUrl(d.shop!.id), m = toQR(url), n = Math.sqrt(m.length), pad = 4, size = n + pad * 2;
  let path = ''; m.forEach((on, i) => { if (on) path += `M${i % n + pad} ${Math.floor(i / n) + pad}h1v1h-1z`; });
  const save = () => {
    const w = globalThis as any, c = w.document.createElement('canvas'), k = Math.floor(1200 / size); c.width = c.height = size * k;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; m.forEach((on, i) => { if (on) g.fillRect((i % n + pad) * k, (Math.floor(i / n) + pad) * k, k, k); });
    const a = w.document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'BringMove-QR-Code.png'; a.click(); showToast({ title: 'QR-Code gespeichert' });
  };
  return <>
    <T color={C.muted}>Häng den Code an die Tür oder leg ihn an die Kasse. Wer ihn scannt, landet direkt bei deinem Laden.</T>
    <View accessible accessibilityRole="image" accessibilityLabel="QR-Code zu deinem Laden" style={{ alignSelf: 'center', width: 260, height: 260, borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.field, overflow: 'hidden' }}><Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}><Rect width={size} height={size} fill="#fff" /><Path d={path} fill="#000" /></Svg></View>
    <T center w="bold" size={17} color={C.navy}>{d.shop!.name}</T>
    <Button label={Platform.OS === 'web' ? 'Als Bild speichern' : 'Link teilen'} onPress={() => { if (Platform.OS === 'web') save(); else void Share.share({ message: url }); }} />
    {!d.visible && <T size={13.5} color={C.muted}>Der Code funktioniert, sobald dein Laden sichtbar ist.</T>}
  </>;
}

/* ---------- Aktionen ---------- */
const inDays = (n: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(Date.now() + n * 86400_000);
function Offers({ d }: P) {
  const { run, busy, error } = useAction(), list = d.extras!.offers, [title, setTitle] = useState(''), [text, setText] = useState(''), [days, setDays] = useState(7);
  if (!d.limits.offers) return <Locked what="Aktionen" plan="Plus" />;
  const add = async () => { if (await run(() => post('/shop/offers', { title, text, lastDay: inDays(days) }), { title: 'Aktion ist sichtbar' })) { setTitle(''); setText(''); } };
  return <>
    {list.map((o, i) => <Entry key={o.id} i={i} title={o.title} sub={[`bis ${dayShort(o.lastDay)}`, o.text].filter(Boolean).join(' · ')}><Left><LinkBtn label="Beenden" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/offers/${o.id}`), { title: 'Aktion beendet' })} /></Left></Entry>)}
    <Head>Neue Aktion</Head>
    <Field label="Titel" value={title} onChangeText={setTitle} placeholder="z. B. Rosenwoche: 10 % auf alle Rosen" />
    <Field label="Beschreibung (freiwillig)" value={text} onChangeText={setText} multiline />
    <T>Wie lange?</T><ChoiceChips options={[3, 7, 14, 30].map(value => ({ value, label: `${value} Tage` }))} value={days} onChange={setDays} />
    <T size={13} color={C.muted}>Wirbst du mit einem alten, höheren Preis, musst du den niedrigsten Preis der letzten 30 Tage nennen.</T>
    <ErrorText>{error}</ErrorText><Button label="Aktion zeigen" loading={busy} why={list.length >= d.limits.offers ? 'Mehr Aktionen gleichzeitig gehen in deinem Tarif nicht.' : 'Gib der Aktion einen Titel.'} disabled={title.trim().length < 3 || list.length >= d.limits.offers} onPress={add} />
  </>;
}

/* ---------- Werbeplätze ---------- */
function Ads({ d }: P) {
  const { run, busy, error } = useAction(), a = d.extras!.ads, [item, setItem] = useState('');
  if (!d.limits.ads) return <Locked what="Werbeplätze" plan="Plus" />;
  return <>
    <T color={C.muted}>Dein Laden steht {a.days} Tage oben in der Ladenliste, sichtbar als „Anzeige“ markiert. Gibt es mehr als drei Anzeigen, wechseln sie sich stündlich ab.</T>
    <T w="semibold" color={C.navy}>{a.until ? `Deine Anzeige läuft bis zum ${dmy(a.until)}.` : `Noch ${a.left} von ${d.limits.ads} Werbeplätzen in 30 Tagen.`}</T>
    {!a.until && a.left > 0 && <><Select label="Artikel dazu zeigen (freiwillig)" value={item} onChange={setItem} options={[{ value: '', label: 'Nur den Laden' }, ...d.shop!.articles.filter(x => !x.paused).map(x => ({ value: x.id, label: x.name }))]} />
      <ErrorText>{error}</ErrorText><Button label="Werbeplatz jetzt einsetzen" loading={busy} why="Dein Laden ist gerade nicht sichtbar." disabled={!d.visible} onPress={() => void run(() => post('/shop/ads', { articleId: item || undefined }), { title: 'Deine Anzeige läuft' })} />
      {!d.visible && <T size={13.5} color={C.muted}>Geht, sobald dein Laden sichtbar ist.</T>}</>}
  </>;
}

/* ---------- Artikelliste ---------- */
/** Datei im Browser wählen. Ältere Excel-Dateien sind nicht in UTF-8 gespeichert, sonst wären Umlaute kaputt */
function pickText(done: (t: string) => void) {
  const input = (globalThis as any).document.createElement('input'); input.type = 'file'; input.accept = '.csv,.txt,.tsv,text/csv,text/plain';
  input.onchange = async () => { const f = input.files?.[0]; if (!f) return; const b = await f.arrayBuffer(); let t: string; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } done(t); };
  input.click();
}
function Import({ d }: P) {
  const { run, busy, error, setError } = useAction(), [text, setText] = useState(''), [r, setR] = useState<ImportResult | null>(null);
  if (!d.limits.import) return <Locked what="Das Hochladen einer Artikelliste" plan="Plus" />;
  const change = (t: string) => { setText(t); setR(null); setError(null); };
  const check = async () => { const x = await run(() => post<ImportResult>('/shop/import', { text })); if (x) setR(x); };
  const apply = async () => { if (await run(() => post<ImportResult>('/shop/import', { text, apply: true }), { title: 'Artikelliste übernommen' })) router.back(); };
  return <>
    <T color={C.muted}>Eine Zeile je Artikel, Spalten mit Strichpunkt getrennt: Name; Preis; Abteilung; Beschreibung. Aus Excel speicherst du die Tabelle als CSV. Gibt es einen Namen schon, wird der Artikel aktualisiert.</T>
    {Platform.OS === 'web' && <Button label="Datei auswählen" kind="outline" icon="doc" onPress={() => pickText(change)} />}
    <Field label="Oder hier einfügen" value={text} onChangeText={change} multiline placeholder={'Rosenstrauß; 24,90; Sträuße; Von Hand gebunden'} />
    <ErrorText>{error}</ErrorText>
    {r && <View style={{ gap: 6 }}><T w="semibold" color={C.navy}>{r.added} neue Artikel, {r.updated} werden aktualisiert.</T>{r.errors.slice(0, 20).map(e => <T key={e.line} size={14} color={C.red}>Zeile {e.line}{e.name ? ` (${e.name})` : ''}: {e.error}</T>)}
      {r.errors.length > 0 && <T size={13.5} color={C.muted}>{r.errors.length === 1 ? 'Diese Zeile wird' : `Diese ${r.errors.length} Zeilen werden`} übersprungen.</T>}</View>}
    {r && r.added + r.updated > 0 ? <Button label="Übernehmen" loading={busy} onPress={apply} /> : <Button label="Liste prüfen" loading={busy} why="Füge zuerst deine Liste ein." disabled={!text.trim()} onPress={check} />}
  </>;
}

/* ---------- Mitarbeiter ---------- */
function Staff({ d }: P) {
  const { run, busy, error } = useAction(), x = d.extras!, [name, setName] = useState('');
  if (!d.limits.staff && !x.staff.length) return <Locked what="Mitarbeiterzugänge" plan="Plus" />;
  return <>
    <T color={C.muted}>Mitarbeiter pflegen Artikel, Aktionen, Neuigkeiten und Reservierungen. Abo, Profil und Zugänge siehst und änderst nur du.</T>
    {x.staff.map((s, i) => <Entry key={s.id} i={i} title={s.name} sub={s.active ? null : 'Ruht mit deinem aktuellen Tarif'}><Left><LinkBtn label="Zugang entfernen" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/staff/${s.id}`), { title: 'Zugang entfernt' })} /></Left></Entry>)}
    {x.invites.map((s, i) => <Entry key={s.code} i={i + x.staff.length} title={`${s.name}: ${s.code}`} sub="Offene Einladung, gilt 14 Tage"><Left><LinkBtn label="Zurückziehen" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/invites/${s.code}`), { title: 'Einladung zurückgezogen' })} /></Left></Entry>)}
    {x.staff.length + x.invites.length < d.limits.staff ? <><Head>Jemanden einladen</Head><Field label="Name" value={name} onChangeText={setName} /><ErrorText>{error}</ErrorText>
      <Button label="Code erstellen" loading={busy} why="Gib zuerst den Namen ein." disabled={name.trim().length < 2} onPress={async () => { if (await run(() => post('/shop/invites', { name }), { title: 'Code erstellt' })) setName(''); }} />
      <T size={13.5} color={C.muted}>Die Person meldet sich mit ihrem normalen Konto an, öffnet „Läden aus der Region“, tippt unten auf „Du hast ein Geschäft?“ und gibt den Code ein.</T></> : d.limits.staff > 0 && <T size={13.5} color={C.muted}>Alle {d.limits.staff} Zugänge sind vergeben.</T>}
  </>;
}
function Join() {
  const { run, busy, error } = useAction(), [code, setCode] = useState('');
  return <><T color={C.muted}>Den Code bekommst du vom Inhaber des Ladens.</T><Field label="Code" value={code} onChangeText={setCode} autoCapitalize="none" /><ErrorText>{error}</ErrorText>
    <Button label="Beitreten" loading={busy} why="Gib den ganzen Code ein." disabled={code.trim().length < 6} onPress={async () => { if (await run(() => post('/shop/join', { code }), { title: 'Du gehörst jetzt zum Laden' })) router.replace('/shops/mine' as any); }} /></>;
}

/* ---------- Filialen ---------- */
const EMPTY = { name: '', street: '', zip: '', city: '' };
function Branches({ d }: P) {
  const { run, busy, error, setError } = useAction(), list = d.extras!.branches, [edit, setEdit] = useState<Branch | 'new' | null>(null), [f, setF] = useState(EMPTY), [hours, setHours] = useState<Hours>({});
  if (!d.limits.branches) return <Locked what="Mehrere Filialen" plan="Business" />;
  const open = (b: Branch | 'new') => { setError(null); setEdit(b); setF(b === 'new' ? EMPTY : { name: b.name, street: b.street, zip: b.zip, city: b.city }); setHours(b === 'new' ? d.shop!.hours : b.hours); };
  const save = async () => { const body = { ...f, hours }; if (await run(() => edit === 'new' ? post('/shop/branches', body) : put(`/shop/branches/${(edit as Branch).id}`, body), { title: 'Filiale gespeichert' })) setEdit(null); };
  return <>
    <T color={C.muted}>Alle Standorte zeigen dasselbe Sortiment. Kunden sehen Adresse und Öffnungszeiten je Filiale und wählen beim Reservieren, wo sie abholen.</T>
    {list.map((b, i) => <Entry key={b.id} i={i} title={b.name} sub={`${b.street}, ${b.zip} ${b.city}`}><Left><LinkBtn label={`${b.name} bearbeiten`} size={14} onPress={() => open(b)} /></Left></Entry>)}
    {list.length < d.limits.branches && <Button label="Filiale hinzufügen" icon="plus" onPress={() => open('new')} />}
    <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Neue Filiale' : 'Filiale bearbeiten'} actions={<><Button label="Filiale speichern" loading={busy} why="Gib Name und Postleitzahl ein." disabled={f.name.trim().length < 2 || f.zip.length !== 5} onPress={save} />
      {edit && edit !== 'new' && <Button label="Filiale löschen" kind="link" onPress={async () => { if (await run(() => del(`/shop/branches/${edit.id}`), { title: 'Filiale gelöscht' })) setEdit(null); }} />}</>}>
      <Field label="Name der Filiale" value={f.name} onChangeText={name => setF({ ...f, name })} placeholder="z. B. Filiale Bessungen" /><Field label="Straße und Hausnummer" value={f.street} onChangeText={street => setF({ ...f, street })} />
      <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label="PLZ" value={f.zip} onChangeText={zip => setF({ ...f, zip: zip.replace(/\D/g, '').slice(0, 5) })} keyboardType="number-pad" /></View><View style={{ flex: 2 }}><Field label="Ort" value={f.city} onChangeText={city => setF({ ...f, city })} /></View></View>
      <ErrorText>{error}</ErrorText><Head>Öffnungszeiten</Head><HoursEditor value={hours} onChange={setHours} />
    </Sheet>
  </>;
}

/* ---------- Regeln ---------- */
function Rules({ d }: P) {
  const { run, busy, error } = useAction(), r = d.extras!.rules, [days, setDays] = useState(r.holdDays), [note, setNote] = useState(r.pickupNote ?? ''), [from, setFrom] = useState(r.deliveryFrom == null ? '' : String(r.deliveryFrom).replace('.', ','));
  if (!d.limits.rules) return <><T color={C.muted}>Reservierungen liegen bis Ladenschluss am nächsten offenen Tag bereit.</T><Locked what="Eigene Regeln für Abholung und Lieferung" plan="Business" /></>;
  return <>
    <Count label="Tage zurücklegen" value={days} onChange={setDays} max={7} />
    <T size={13.5} color={C.muted}>Reservierungen liegen mindestens so lange bereit, immer bis Ladenschluss an einem offenen Tag.</T>
    <Field label="Hinweis zur Abholung (freiwillig)" value={note} onChangeText={setNote} multiline placeholder="z. B. Abholung am Eingang im Hof" />
    <Field label="Lieferung erst ab (freiwillig)" value={from} onChangeText={setFrom} keyboardType="decimal-pad" suffix="€" />
    <ErrorText>{error}</ErrorText><Button label="Speichern" loading={busy} onPress={() => void run(() => put('/shop/rules', { holdDays: days, pickupNote: note, deliveryFrom: from }), { title: 'Gespeichert' })} />
  </>;
}

const PAGES: Record<string, { title: string; owner?: boolean; view: (p: P) => ReactNode }> = {
  stats: { title: 'Statistik', view: () => <Stats /> }, qr: { title: 'QR-Code', view: p => <Qr {...p} /> }, offers: { title: 'Aktionen', view: p => <Offers {...p} /> }, ads: { title: 'Werbeplätze', view: p => <Ads {...p} /> },
  import: { title: 'Artikelliste', view: p => <Import {...p} /> }, staff: { title: 'Mitarbeiter', owner: true, view: p => <Staff {...p} /> }, branches: { title: 'Filialen', owner: true, view: p => <Branches {...p} /> }, rules: { title: 'Abholung und Lieferung', owner: true, view: p => <Rules {...p} /> },
};
function More() {
  const { page } = useLocalSearchParams<{ page: string }>(), { token } = useSession(), x = PAGES[page];
  const q = useQuery({ queryKey: ['shop-mine'], queryFn: () => get<MyShop>('/shop/mine'), enabled: !!token });
  const header = <HeaderSub title={page === 'join' ? 'Einem Laden beitreten' : x?.title ?? 'Mein Laden'} />;
  if (token && page === 'join') return <Screen header={header}><Join /></Screen>;
  if (token && !q.data && !q.isError) return <Screen header={header}><Loading /></Screen>;
  if (!x || !q.data?.shop || (x.owner && !q.data.owner)) return <Screen header={header}><Empty icon="store" title="Nicht verfügbar" text="Das geht nur im eigenen Laden."><Button label="Zu „Mein Laden“" onPress={() => router.replace('/shops/mine' as any)} /></Empty></Screen>;
  return <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>{x.view({ d: q.data })}</Screen>;
}
export default function MoreGate() { return shopsLive() ? <More /> : <ShopsSoon />; }
