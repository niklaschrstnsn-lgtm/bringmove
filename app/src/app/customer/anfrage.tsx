/* „Ihre Anfrage“ (Ansicht „Einfach & groß“): eine Frage pro Seite, nichts doppelt (Nachtest 25.12.2026). Gleiche Prüfungen, gleiche Hinweise und
 * derselbe Weg zum Server wie im normalen Formular (customer/request.tsx, lib/draft.ts publishDraft). Vor dem letzten Knopf wird nichts abgeschickt. */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, Field, Icon, Info, LinkBtn, RadioList, Screen, Select, Sheet, T, Photo, PhotoBusy } from '@/components/ui';
import { BigPick, EasyHead, Fill, MintNote, PHOTO } from '@/components/Easy';
import { ContractNotice } from '@/components/ContractNotice';
import type { IconName } from '@/components/Icon';
import { C, R, easy } from '@/lib/theme';
import { ApiError, post } from '@/lib/api';
import { dateToDay, dayToDate, MAX_DAYS, publishDraft, type Req } from '@/lib/draft';
import { ASSEMBLY_LABEL, DISTRICTS, FLOORS, addDays, availableSlots, isoDate, money, sizeName, textGuess } from '@/lib/format';
import { useFees } from '@/lib/fees';
import { pickAndUpload, useUpload } from '@/lib/hooks';
import { usePlace, zipOk, zipProblem, type Place } from '@/lib/places';
import { keepSpoken, spokenFor, type Data } from '@/lib/gespraech';
import { ASK_ITEM, FORBIDDEN_TEXT, itemRule } from '@/lib/regeln';
import { refreshAll, useSession } from '@/lib/session';

const ARTS = {
  abholung: { title: 'Abholung', text: 'Ein Kurier holt etwas für Sie ab und bringt es zu Ihnen.', ask: 'Was soll abgeholt werden?', example: 'Zum Beispiel: Paket, Lampe', photo: PHOTO.abholung },
  wunsch: { title: 'Ihr Wunsch', text: 'Ein Kurier holt oder bringt etwas für Sie.', ask: 'Was soll geholt oder gebracht werden?', example: 'Zum Beispiel: Karton, Koffer', photo: PHOTO.wunsch },
  transport: { title: 'Transport und Montage', text: 'Möbel und große Dinge. Abbau und Aufbau können Sie dazu wählen.', ask: 'Was soll transportiert werden?', example: 'Zum Beispiel: Sofa, Schrank', photo: PHOTO.transport },
};
const longDay = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return `${new Intl.DateTimeFormat('de-DE', { weekday: 'long' }).format(d)}, ${new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)}`; };
const SIZE_LIST = [{ value: 'XS', label: 'Sehr klein', hint: 'Passt in einen Rucksack' }, { value: 'S', label: 'Klein', hint: 'Zum Beispiel ein Karton' }, { value: 'M', label: 'Mittel', hint: 'Zum Beispiel ein Stuhl' }, { value: 'L', label: 'Groß', hint: 'Zum Beispiel eine Waschmaschine' }];
const HELP_LIST = [{ value: '0', label: 'Nein, der Kurier schafft es allein' }, { value: '1', label: 'Ja, ein Helfer' }, { value: '2', label: 'Ja, zwei Helfer' }];
const BUILD_LIST = [{ value: 'none', label: 'Nein' }, { value: 'disassemble', label: 'Nur Abbau beim Abholen' }, { value: 'assemble', label: 'Nur Aufbau beim Liefern' }, { value: 'both', label: 'Abbau und Aufbau' }];
type Page = 'was' | 'groesse' | 'montage' | 'abholort' | 'person' | 'ziel' | 'tragen' | 'wann' | 'hinweis' | 'pruefen';
type Err = Partial<Record<'title' | 'itemOk' | 'size' | 'street' | 'zip' | 'phone' | 'slot', string>>;
const digits = (s: string) => s.replace(/\D/g, '');
const same = (a: { street: string; zip: string } | null | undefined, street: string, zip: string) => !!a && a.street.trim() === street.trim() && a.zip === zip;

/** Pflichtangaben je Seite, gleiche Regeln wie errorsFor im normalen Formular */
function errorsOn(page: Page, r: Req, ask: string | null, place: Place | undefined): Err {
  const e: Err = {}, address = (street: string, zip: string) => {
    if (street.trim().length < 5 || !/\d/.test(street)) e.street = 'Bitte geben Sie Straße und Hausnummer an.';
    if (!DISTRICTS[zip] && !place?.serviced) e.zip = !zipOk(zip) ? 'Bitte geben Sie eine gültige Postleitzahl an.' : zipProblem(zip, place) ?? (place ? 'Dort fahren unsere Kuriere noch nicht.' : 'Die Postleitzahl wird geprüft …');
  };
  if (page === 'was') { if (r.title.trim().length < 3) e.title = 'Bitte schreiben Sie kurz, worum es geht.'; else if (itemRule(r.title)?.kind === 'block') e.title = FORBIDDEN_TEXT; else if (ask && r.itemOk !== ask) e.itemOk = 'Bitte bestätigen Sie das, damit wir weitermachen können.'; }
  if (page === 'groesse' && !r.size) e.size = 'Bitte wählen Sie eine Größe.';
  if (page === 'abholort') address(r.pickupStreet, r.pickupZip);
  if (page === 'ziel') address(r.dropStreet, r.dropZip);
  if (page === 'person' && !r.noSellerPhone && digits(r.sellerPhone).length < 9) e.phone = 'Bitte geben Sie die Nummer an oder wählen Sie „Keine Handynummer“.';
  if (page === 'wann' && !availableSlots(dayToDate(r.day)).includes(r.slot)) e.slot = 'Bitte wählen Sie eine Uhrzeit.';
  return e;
}
const Question = ({ t, s }: { t: string; s?: string }) => <View style={{ gap: 4 }}><T accessibilityRole="header" w="bold" size={21} color={C.navy}>{t}</T>{s ? <T size={15.5} color={C.muted}>{s}</T> : null}</View>;
const Wrong = ({ children }: { children?: string }) => children ? <T size={15} color={C.red} accessibilityLiveRegion="polite">{children}</T> : null;
function Line({ icon, label, value, onPress, action = 'Ändern' }: { icon: IconName; label: string; value: string; onPress: () => void; action?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. ${action}`} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 14, minHeight: 60, borderTopWidth: 1, borderTopColor: C.line, opacity: pressed ? 0.7 : 1 })}>
    <Icon name={icon} size={24} color={C.green} /><View style={{ flex: 1, gap: 2 }}><T w="bold" size={16} color={C.navy}>{label}</T><T raw size={15.5}>{value}</T></View><T w="semibold" size={15} color={C.blue}>{action}</T></Pressable>;
}

/** Angaben aus „Sprechen wie am Telefon“ (customer/sprechen.tsx) */
const fromTalk = (d: Data): Partial<Req> => ({ title: d.title ?? '', itemOk: d.itemOk, size: d.size ?? '', assembly: d.assembly as Req['assembly'], helpers: d.helpers,
  pickupStreet: d.pickup.street ?? '', pickupZip: d.pickup.zip ?? '', pickupFloor: d.pickup.floor, pickupElevator: d.pickup.lift, sellerName: d.person ?? '', sellerPhone: d.phone ?? '', noSellerPhone: !d.phone,
  dropStreet: d.drop.street ?? '', dropZip: d.drop.zip ?? '', dropFloor: d.drop.floor, dropElevator: d.drop.lift, ...(d.day ? { day: dateToDay(d.day), slot: d.slot ?? '' } : {}) });

export default function EasyRequest() {
  const { upload, uploading } = useUpload();
  const { me, showToast } = useSession(), fees = useFees(), p = useLocalSearchParams<{ art?: string; text?: string; gesprochen?: string }>(), art = (p.art && p.art in ARTS ? p.art : 'wunsch') as keyof typeof ARTS, a = ARTS[art];
  const [spoken] = useState(() => p.gesprochen ? spokenFor(me?.id) : null), home = me?.homeAddress, days = Array.from({ length: MAX_DAYS + 1 }, (_, i) => dateToDay(addDays(isoDate(), i))).filter(d => availableSlots(dayToDate(d)).length);
  const [r, setR] = useState<Req>(() => { const day = days.find(d => d !== 'Heute') ?? days[0], slots = availableSlots(dayToDate(day));
    return { title: (p.text ?? '').slice(0, 80), category: '', size: '', value: '', photos: [], pickupStreet: '', pickupZip: '', sellerName: '', sellerPhone: '', dropStreet: home?.street ?? '', dropZip: home?.zip ?? '', dropFloor: home?.floor, dropElevator: home?.elevator, notes: '', day, slot: slots.includes('10:00–12:00') ? '10:00–12:00' : slots[0] ?? '', ...(spoken ? fromTalk(spoken) : {}) }; });
  const [page, setPage] = useState<Page>(spoken ? 'pruefen' : 'was'), [check, setCheck] = useState(!!spoken), [showErr, setShowErr] = useState(false), [tick, setTick] = useState(0), [busy, setBusy] = useState(false), [offline, setOffline] = useState(false), [leave, setLeave] = useState(false);
  const pickupPlace = usePlace(r.pickupZip, 'order').data, dropPlace = usePlace(r.dropZip, 'order').data;
  const guess = textGuess(r.title), category = r.assembly && r.assembly !== 'none' ? 'Möbel' : guess?.category ?? 'Sonstiges', rule = itemRule(r.title), ask = rule?.kind === 'ask' ? ASK_ITEM[rule.group] : null;
  const body = { size: r.size, weight: 'unknown', category, helpers: r.helpers ?? 0, pickupFloor: r.pickupFloor ?? 0, pickupElevator: !!r.pickupElevator, dropFloor: r.dropFloor ?? 0, dropElevator: !!r.dropElevator, pickupZip: r.pickupZip, dropZip: r.dropZip, assembly: r.assembly ?? 'none' };
  const estimate = useQuery({ queryKey: ['estimate', JSON.stringify(body)], queryFn: () => post<{ min: number; max: number }>('/orders/estimate', body), enabled: page === 'pruefen', staleTime: 60_000 });
  if (!me) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/customer/request" />;

  const set = (x: Partial<Req>) => setR(old => ({ ...old, ...x }));
  const atHome = same(home, r.pickupStreet, r.pickupZip); // Abholung zu Hause: Dort ist der Kunde selbst
  const furniture = art === 'transport' || guess?.category === 'Möbel', big = r.size === 'M' || r.size === 'L';
  const carry = big || !r.size; // vor der Größe mitgezählt, damit „Frage 1 von …“ nicht nach oben springt
  const pages: Page[] = ['was', 'groesse', ...(furniture ? ['montage' as const] : []), 'abholort', ...(atHome ? [] : ['person' as const]), 'ziel', ...(carry ? ['tragen' as const] : []), 'wann', 'pruefen'];
  const placeOf = (x: Page) => x === 'abholort' ? (zipOk(r.pickupZip) ? pickupPlace : undefined) : zipOk(r.dropZip) ? dropPlace : undefined;
  const errsOf = (x: Page) => errorsOn(x, r, ask, placeOf(x)), e: Err = showErr ? errsOf(page) : {}, at = pages.indexOf(page);
  const go = (x: Page) => { setPage(x); setShowErr(false); };
  const out = () => router.canGoBack() ? router.back() : router.replace('/customer');
  const back = () => { if (page === 'was' && !check) out(); else if (check && page !== 'pruefen') go('pruefen'); else go(pages[Math.max(0, at - 1)]); };
  const edit = (x: Page) => { setCheck(true); go(x); };

  const next = () => {
    if (Object.keys(errsOf(page)).length) { setShowErr(true); setTick(n => n + 1); return; }
    if (page === 'was' && me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    if (page === 'was' && !r.size && guess?.size) set({ size: guess.size }); // nur ein Vorschlag, die Frage kommt trotzdem
    if (page === 'abholort' && !check) { if (atHome && same(home, r.dropStreet, r.dropZip)) set({ dropStreet: '', dropZip: '', dropFloor: undefined, dropElevator: undefined }); }
    if (check) { const open = pages.find(x => x !== 'pruefen' && Object.keys(errsOf(x)).length); go(open ?? 'pruefen'); return; } // z. B. neuer Abholort: Person vor Ort fehlt noch
    go(pages[at + 1]);
  };
  const send = async () => {
    const open = pages.find(x => x !== 'pruefen' && Object.keys(errsOf(x)).length);
    if (open) { edit(open); setShowErr(true); return; }
    setBusy(true); setOffline(false);
    try {
      const o = await publishDraft({ ...r, title: r.title.trim(), category, ...(atHome ? { sellerName: r.sellerName || (me.lastName ?? ''), sellerPhone: '', noSellerPhone: true } : {}), helpers: big ? r.helpers : 0, assembly: furniture ? r.assembly : undefined, ...(art === 'abholung' && !atHome ? {} : { kind: 'einzeln' as const }) });
      keepSpoken(me.id, null); await refreshAll();
      router.dismissTo('/customer'); router.push({ pathname: '/customer/requested', params: { id: o.id, n: String(o.notified ?? '') } });
    } catch (x) {
      if (x instanceof ApiError && x.status === 0) setOffline(true); else showToast({ title: x instanceof ApiError ? x.message : 'Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal.' });
    } finally { setBusy(false); }
  };
  const addPhoto = () => upload('photo', async picked => { try { const up = await pickAndUpload('library', false, false, false, picked); if (up) setR(x => ({ ...x, photos: [...x.photos, { id: up.id, url: up.url ?? up.local, local: up.local }] })); } catch (x) { showToast({ title: x instanceof ApiError ? x.message : 'Das Foto konnte nicht hinzugefügt werden.' }); } });

  const address = (k: 'pickup' | 'drop'): ReactNode => {
    const street = k === 'pickup' ? r.pickupStreet : r.dropStreet, zip = k === 'pickup' ? r.pickupZip : r.dropZip, floor = (k === 'pickup' ? r.pickupFloor : r.dropFloor) ?? 0, lift = !!(k === 'pickup' ? r.pickupElevator : r.dropElevator), place = k === 'pickup' ? pickupPlace : dropPlace;
    const name = DISTRICTS[zip] ?? (zipOk(zip) && place?.serviced ? place.name : null), put = (s: string, z: string, f?: number, l?: boolean) => set(k === 'pickup' ? { pickupStreet: s, pickupZip: z, pickupFloor: f, pickupElevator: l } : { dropStreet: s, dropZip: z, dropFloor: f, dropElevator: l });
    return <>
      {home && !same(home, street, zip) && <Button kind="outline" icon="home" label="Meine Adresse einsetzen" onPress={() => put(home.street, home.zip, home.floor, home.elevator)} />}
      <Field label="Straße und Hausnummer" value={street} onChangeText={v => put(v, zip, floor, lift)} error={e.street} />
      <Field label="Postleitzahl" value={zip} onChangeText={v => put(street, digits(v).slice(0, 5), floor, lift)} keyboardType="number-pad" error={e.zip} />
      {name && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="check" size={22} color={C.green} /><T size={15.5} color={C.green}>{name}</T></View>}
      <Select label="Stockwerk" value={String(floor)} onChange={(v: string) => put(street, zip, Number(v), lift)} options={FLOORS} />
      {floor > 0 && <Check on={lift} onPress={() => put(street, zip, floor, !lift)} label="Es gibt einen Aufzug, der groß genug ist" />}
    </>;
  };
  const floorText = (f?: number, l?: boolean) => f ? `, ${FLOORS.find(x => x.value === String(f))?.label}${f > 0 ? (l ? ' mit Aufzug' : ' ohne Aufzug') : ''}` : '';
  const where = (street: string, zip: string, place?: Place) => `${street.trim()}, ${zip} ${DISTRICTS[zip] ?? place?.name ?? ''}`.trim();

  return <Screen gap={18} errorTick={tick} header={<EasyHead title="Ihre Anfrage" onBack={back} onHome={() => r.title.trim() ? setLeave(true) : router.navigate('/customer')} />}
    footer={page === 'pruefen' ? <Button icon="check" label="Anfrage abschicken" loading={busy || uploading()} onPress={() => void send()} /> : <Button label={check ? 'Übernehmen' : 'Weiter'} arrow={!check} onPress={next} />}>
    {page !== 'pruefen' && !check && <View style={{ gap: 6 }} accessibilityLabel={`Frage ${at + 1} von ${pages.length - 1}`}><T size={14.5} color={C.muted}>{`Frage ${at + 1} von ${pages.length - 1}`}</T>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: C.stepLine }}><View style={{ height: 6, borderRadius: 3, backgroundColor: C.greenFill, width: `${Math.round(((at + 1) / (pages.length - 1)) * 100)}%` }} /></View></View>}
    {page === 'was' && <>
      {!check && <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: R.card, backgroundColor: C.card, overflow: 'hidden', minHeight: 116 }}><Fill photo={a.photo} width="36%" />
        <View style={{ flex: 1, padding: 14, gap: 4, justifyContent: 'center' }}><T w="bold" size={18} color={C.navy}>{a.title}</T><T size={15}>{a.text}</T></View></View>}
      <Question t={a.ask} />
      <Field value={r.title} onChangeText={v => set({ title: v.slice(0, 80) })} placeholder={a.example} error={e.title} />
      {ask && <><Check on={r.itemOk === ask} onPress={() => set({ itemOk: r.itemOk === ask ? undefined : ask })} label={ask} /><Wrong>{e.itemOk}</Wrong></>}
      <T size={15} color={C.muted}>Nicht erlaubt sind Lebensmittel, Tiere, Medikamente, Waffen und gefährliche Stoffe.</T></>}
    {page === 'groesse' && <><Question t="Wie groß ist es?" /><RadioList options={SIZE_LIST} value={r.size} onChange={v => set({ size: v })} /><Wrong>{e.size}</Wrong></>}
    {page === 'montage' && <><Question t="Soll etwas abgebaut oder aufgebaut werden?" s="Nur bei Möbeln möglich." /><RadioList options={BUILD_LIST} value={r.assembly ?? 'none'} onChange={v => set({ assembly: v })} /></>}
    {page === 'abholort' && <><Question t="Wo soll es abgeholt werden?" />{address('pickup')}</>}
    {page === 'person' && <><Question t="Wer ist dort vor Ort?" s="Diese Person gibt dem Kurier die Sachen." />
      <Field label="Name an der Klingel (wenn bekannt)" value={r.sellerName} onChangeText={v => set({ sellerName: v })} autoCapitalize="words" />
      {!r.noSellerPhone && <Field label="Handynummer der Person" value={r.sellerPhone} onChangeText={v => set({ sellerPhone: v })} keyboardType="phone-pad" error={e.phone} />}
      <Check on={!!r.noSellerPhone} onPress={() => set({ noSellerPhone: !r.noSellerPhone })} label="Keine Handynummer" />
      <T size={15} color={C.muted}>{r.noSellerPhone ? 'Sie bekommen später einen Abholcode. Geben Sie ihn der Person, bei der abgeholt wird.' : 'Die Person bekommt den Abholcode per SMS, sobald Sie einen Kurier gebucht haben. Wir nutzen die Nummer nur für diesen Auftrag.'}</T></>}
    {page === 'ziel' && <><Question t="Wohin soll es gebracht werden?" />{address('drop')}</>}
    {page === 'tragen' && <><Question t="Braucht der Kurier Hilfe beim Tragen?" /><RadioList options={HELP_LIST} value={String(r.helpers ?? 0)} onChange={v => set({ helpers: Number(v) })} /></>}
    {page === 'wann' && <><Question t="Wann soll es sein?" />
      <BigPick line icon="cal" label="Datum" value={r.day} onChange={v => { const s = availableSlots(dayToDate(v)); set({ day: v, slot: s.includes(r.slot) ? r.slot : s[0] ?? '' }); }} options={days.map(d => ({ value: d, label: longDay(dayToDate(d)) }))} />
      <BigPick icon="clock" label="Uhrzeit" value={r.slot} onChange={v => set({ slot: v })} options={availableSlots(dayToDate(r.day)).map(s => ({ value: s, label: `${s.replace('–', ' – ')} Uhr` }))} /><Wrong>{e.slot}</Wrong></>}
    {page === 'hinweis' && <><Question t="Was soll der Kurier noch wissen?" s="Zum Beispiel: Bitte zweimal klingeln." /><Field value={r.notes} onChangeText={v => set({ notes: v.slice(0, 500) })} multiline placeholder="Ihr Hinweis" /></>}
    {page === 'pruefen' && <><Question t="Ist alles richtig?" s="Erst mit dem Knopf unten schicken Sie die Anfrage ab." />
      <View style={{ borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Line icon="box" label="Gegenstand" value={r.title.trim()} onPress={() => edit('was')} />
        <Line icon="grid" label="Größe" value={sizeName(r.size)} onPress={() => edit('groesse')} />
        {furniture && <Line icon="wrench" label="Abbau und Aufbau" value={(r.assembly ?? 'none') === 'none' ? 'Nein' : ASSEMBLY_LABEL[r.assembly!]} onPress={() => edit('montage')} />}
        <Line icon="pin" label="Abholen" value={where(r.pickupStreet, r.pickupZip, pickupPlace) + floorText(r.pickupFloor, r.pickupElevator)} onPress={() => edit('abholort')} />
        {!atHome && <Line icon="user" label="Person vor Ort" value={[r.sellerName.trim(), r.noSellerPhone ? 'ohne Handynummer' : r.sellerPhone.trim()].filter(Boolean).join(', ')} onPress={() => edit('person')} />}
        <Line icon="flag" label="Hinbringen" value={where(r.dropStreet, r.dropZip, dropPlace) + floorText(r.dropFloor, r.dropElevator)} onPress={() => edit('ziel')} />
        {big && <Line icon="users" label="Hilfe beim Tragen" value={r.helpers ? (r.helpers === 1 ? 'Ein Helfer' : 'Zwei Helfer') : 'Nein'} onPress={() => edit('tragen')} />}
        <Line icon="cal" label="Wann" value={`${longDay(dayToDate(r.day))}\n${r.slot.replace('–', ' – ')} Uhr`} onPress={() => edit('wann')} />
        <Line icon="msg" label="Hinweis für den Kurier" value={r.notes.trim() || 'Keiner'} action={r.notes.trim() ? 'Ändern' : 'Hinzufügen'} onPress={() => edit('hinweis')} />
      </View>
      {(!!r.photos.length || uploading()) && <View style={{ flexDirection: 'row', gap: 10 }}>{r.photos.map((f, i) => <View key={f.id ?? i} style={{ width: 96, gap: 4 }}><Photo source={{ uri: f.local ?? f.url }} style={{ width: 96, height: 84, borderRadius: 13 }} accessibilityLabel={`Foto ${i + 1}`} /><LinkBtn label="Löschen" size={14} onPress={() => set({ photos: r.photos.filter((_, k) => k !== i) })} /></View>)}{uploading() && <PhotoBusy style={{ width: 96, height: 84 }} />}</View>}
      {r.photos.length < 3 && !uploading() && <Button kind="outline" icon="camera" label={r.photos.length ? 'Noch ein Foto hinzufügen' : 'Foto hinzufügen (freiwillig)'} onPress={() => void addPhoto()} />}
      <MintNote title={estimate.data ? `Richtwert: etwa ${money(estimate.data.min / 100)} bis ${money(estimate.data.max / 100)}` : 'Kosten vor Bestätigung'} text={`${estimate.data ? (fees.direct ? 'Nur zur Orientierung, ohne Gebühren. ' : 'Nur zur Orientierung, mit Servicegebühr. ') : ''}Die Kuriere nennen Ihnen ihren Preis. Sie sehen ihn, bevor Sie verbindlich zusagen.`} />
      <Info>Kuriere sehen vorerst nur den Stadtteil. Die genaue Adresse wird erst nach Ihrer Bestätigung freigegeben.</Info>
      <Info>BringMove vermittelt nur – für den Gegenstand und seinen Wert sind Sie selbst verantwortlich.</Info>
      <ContractNotice variant="request" />
      {offline && <Wrong>Keine Verbindung zum Internet. Ihre Eingaben sind noch da. Bitte versuchen Sie es noch einmal.</Wrong>}</>}
    <Sheet visible={leave} onClose={() => setLeave(false)} title="Anfrage verlassen?" actions={<><Button label="Weiter ausfüllen" onPress={() => setLeave(false)} /><Button kind="outline" label="Verlassen" onPress={() => { setLeave(false); router.navigate('/customer'); }} /></>}><T>Ihre Eingaben gehen dann verloren.</T></Sheet>
  </Screen>;
}
