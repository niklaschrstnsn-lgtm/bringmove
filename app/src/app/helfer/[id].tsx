/* Eine Anfrage bei „Helfer & Handwerker“, für beide Seiten: Angebote vergleichen und buchen, Angebot abgeben, Termin, Abschluss, Bewertung */
import { useState, type ReactNode } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, Chip, ErrorText, Field, HeaderSub, Icon, Info, LinkBtn, Loading, Photo, Radio, Screen, SectionHeader, Sheet, Stars, T } from '@/components/ui';
import { WithdrawalCheck } from '@/components/Legal';
import { LoadState } from '@/components/LoadState';
import { StarPicker } from '@/components/RatingTags';
import { HelperHead, ServiceGate } from '@/components/ServiceParts';
import { C } from '@/lib/theme';
import { del, post } from '@/lib/api';
import { dmy, hm, isoDate, money } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { jobState, useJob, type Helper, type ServiceJob, type ServiceOffer } from '@/lib/services';

type Offer = ServiceOffer & { helper: Helper; thread: string };
const chat = (thread: string) => router.push(`/chat/${encodeURIComponent(thread)}`);
const Line = ({ icon, children }: { icon: 'cal' | 'pin' | 'users' | 'phone'; children: ReactNode }) => <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name={icon} size={18} color={C.blue} /><View style={{ flex: 1 }}>{children}</View></View>;
const Call = ({ phone }: { phone?: string | null }) => phone ? <Line icon="phone"><View style={{ flexDirection: 'row', marginLeft: -8 }}><LinkBtn label={phone} size={15} onPress={() => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)} /></View></Line> : null;

function Facts({ j }: { j: ServiceJob }) {
  const s = jobState(j);
  return <Card padded style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><T size={13.5} color={C.muted}>{j.kindLabel}</T><Chip label={s.label} tone={s.tone} /></View>
    <T raw w="bold" size={20} color={C.navy}>{j.title}</T>
    {!!j.details && <T raw>{j.details}</T>}
    {!!j.photos.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{j.photos.map((p, i) => <Photo key={p} source={{ uri: p }} style={{ width: 150, height: 112, borderRadius: 12 }} accessibilityLabel={`Foto ${i + 1}`} />)}</ScrollView>}
    <Line icon="cal"><T color={C.navy}>{j.when}</T></Line>
    <Line icon="pin"><T color={C.navy}>{j.street ? `${j.street}, ${j.zip} ${j.place}` : `${j.place}${j.km != null ? ` · ${String(j.km).replace('.', ',')} km entfernt` : ''}`}</T></Line>
    <Line icon="users"><T color={C.navy}>{j.people === 1 ? '1 Person gewünscht' : `${j.people} Personen gewünscht`}</T></Line>
  </Card>;
}
const Ended = ({ j }: { j: ServiceJob }) => <Info>{j.status === 'expired' ? 'Der Termin ist vorbei, ohne dass jemand gebucht wurde.' : `${j.cancelledBy === 'team' ? 'Unser Team hat die Anfrage beendet.' : j.cancelledBy === 'helper' ? 'Der Helfer hat abgesagt.' : 'Die Anfrage wurde abgesagt.'}${j.reason ? ` Grund: ${j.reason}` : ''}`}</Info>;

function CancelJob({ j }: { j: ServiceJob }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), { run, busy, error } = useAction(), booked = j.status === 'booked', helper = j.role === 'driver';
  const go = async () => { if (await run(() => post(`/services/jobs/${j.id}/cancel`, { reason: reason.trim() }), { title: booked ? 'Termin abgesagt' : 'Anfrage zurückgezogen' })) { setOpen(false); if (helper) router.dismissTo('/helfer' as any); } };
  return <><LinkBtn label={booked ? 'Termin absagen' : 'Anfrage zurückziehen'} color={C.red} size={15} onPress={() => setOpen(true)} />
    <Sheet visible={open} onClose={() => setOpen(false)} title={booked ? 'Termin absagen?' : 'Anfrage zurückziehen?'} actions={<><Button kind="danger" label={booked ? 'Ja, absagen' : 'Ja, zurückziehen'} why="Schreib kurz, warum du absagst." disabled={booked && reason.trim().length < 3} loading={busy} onPress={go} /><Button kind="link" label="Abbrechen" onPress={() => setOpen(false)} /></>}>
      <T>{booked ? 'Die andere Seite bekommt sofort Bescheid. Sag bitte so früh wie möglich ab.' : 'Helfer sehen die Anfrage dann nicht mehr.'}</T>
      {booked && <Field label="Grund" value={reason} onChangeText={setReason} multiline />}<ErrorText>{error}</ErrorText></Sheet></>;
}

function CustomerPart({ j }: { j: ServiceJob }) {
  const [pick, setPick] = useState<Offer | null>(null), [ok, setOk] = useState(false), [stars, setStars] = useState(0), [comment, setComment] = useState(''), [sure, setSure] = useState(false), book = useAction(), act = useAction();
  const accept = async () => { if (pick && await book.run(() => post(`/services/jobs/${j.id}/accept`, { offerId: pick.id, price: pick.price, withdrawalConsent: true }), { title: 'Helfer gebucht', text: 'Adresse und Handynummer seht ihr jetzt beide.' })) setPick(null); };
  const done = async () => { if (await act.run(() => post(`/services/jobs/${j.id}/done`), { title: 'Danke, die Arbeit ist abgeschlossen' })) setSure(false); };
  const canDone = j.status === 'booked' && (!!j.finishedAt || j.date <= isoDate()), h = j.helper;
  return <>
    {j.status === 'booked' && !!j.finishedAt && <Info icon="alert">{`${h?.name} meldet die Arbeit als fertig. Schau es dir an und bestätige.${j.autoDoneAt ? ` Ohne Antwort gilt sie am ${dmy(j.autoDoneAt)} um ${hm(j.autoDoneAt)} Uhr als erledigt.` : ''}`}</Info>}
    {j.status === 'open' && <><SectionHeader title="Angebote" />
      {!j.offers?.length && <T color={C.muted}>Helfer aus der Nähe sind informiert. Sobald jemand einen Preis nennt, bekommst du Bescheid.</T>}
      {j.offers?.map(f => <Card key={f.id} padded style={{ gap: 10 }}><HelperHead h={f.helper}><T w="bold" size={20} color={C.navy}>{money(f.price)}</T></HelperHead>
        {!!f.note && <T raw>{f.note}</T>}{!!f.helper.about && <T raw size={14} color={C.muted}>{f.helper.about}</T>}
        <Button label={`${f.helper.name} auswählen`} onPress={() => { setOk(false); book.setError(null); setPick(f); }} /><Button kind="outline" label="Nachricht schreiben" onPress={() => chat(f.thread)} /></Card>)}</>}
    {h && ['booked', 'done'].includes(j.status) && <><SectionHeader title={j.status === 'done' ? 'Erledigt von' : 'Dein Helfer'} /><Card padded style={{ gap: 12 }}><HelperHead h={h}><T w="bold" size={18} color={C.navy}>{money(j.price)}</T></HelperHead><Call phone={h.phone} />
      {j.status === 'booked' && <><T size={14} color={C.muted}>{`Du zahlst ${money(j.price)} direkt an den Helfer, wenn die Arbeit erledigt ist.`}</T>{!!j.thread && <Button kind="outline" label="Nachricht schreiben" onPress={() => chat(j.thread!)} />}
        {canDone && <Button label="Arbeit ist erledigt" onPress={() => setSure(true)} />}<LinkBtn label="Problem melden" size={15} onPress={() => router.push('/help/kontakt')} /></>}</Card></>}
    {j.status === 'done' && (j.rating ? <Card padded style={{ gap: 6 }}><T w="bold" color={C.navy}>Deine Bewertung</T><Stars value={j.rating.stars} />{!!j.rating.comment && <T raw>{j.rating.comment}</T>}</Card>
      : <Card padded style={{ gap: 12 }}><T w="bold" size={17} color={C.navy}>Wie war die Arbeit?</T><StarPicker value={stars} onChange={setStars} /><Field label="Kommentar (freiwillig)" value={comment} onChangeText={v => setComment(v.slice(0, 500))} multiline /><ErrorText>{act.error}</ErrorText>
        <Button label="Bewertung abgeben" why="Wähle zuerst die Sterne." disabled={!stars} loading={act.busy} onPress={() => void act.run(() => post(`/services/jobs/${j.id}/rate`, { stars, comment: comment.trim() }), { title: 'Danke für deine Bewertung!' })} /></Card>)}
    {(j.status === 'open' || (j.status === 'booked' && !j.finishedAt)) && <CancelJob j={j} />}
    <Sheet visible={!!pick} onClose={() => setPick(null)} title="Buchung abschließen" actions={<><Button label="Zahlungspflichtig buchen" why="Bitte bestätige zuerst den Hinweis." disabled={!ok} loading={book.busy} onPress={accept} /><Button kind="link" label="Abbrechen" onPress={() => setPick(null)} /></>}>
      {pick && <><HelperHead h={pick.helper} /><T w="bold" size={18} color={C.navy}>{`${money(pick.price)} Festpreis`}</T><T>{`${j.when}. Du zahlst direkt an ${pick.helper.name}, BringMove berechnet nichts.`}</T>
        <WithdrawalCheck on={ok} onChange={setOk} contract={`Der Vertrag über die Arbeit kommt direkt zwischen dir und ${pick.helper.company ?? pick.helper.name} zustande. BringMove vermittelt nur den Kontakt.`} /></>}<ErrorText>{book.error}</ErrorText></Sheet>
    <Sheet visible={sure} onClose={() => setSure(false)} title="Ist alles erledigt?" actions={<><Button label="Ja, alles erledigt" loading={act.busy} onPress={done} /><Button kind="link" label="Noch nicht" onPress={() => setSure(false)} /></>}><T>Bestätige erst, wenn die Arbeit fertig ist. Danach kannst du den Helfer bewerten.</T><ErrorText>{act.error}</ErrorText></Sheet>
  </>;
}

const REASONS: [string, string][] = [['illegal', 'Unzulässige Arbeit oder Inhalt'], ['fraud', 'Missbrauch oder Betrug'], ['rules', 'Verstoß gegen Plattformregeln'], ['other', 'Sonstiges']];
function ReportJob({ id }: { id: string }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [details, setDetails] = useState(''), { run, busy, error } = useAction();
  return <><LinkBtn label="Anfrage melden" icon="flag" size={14} color={C.muted} onPress={() => setOpen(true)} /><Sheet visible={open} onClose={() => setOpen(false)} title="Anfrage melden" actions={<><Button kind="danger" label="Melden" why="Wähle zuerst einen Grund." disabled={!reason} loading={busy} onPress={async () => { if (await run(() => post(`/services/jobs/${id}/report`, { reason, details }), { title: 'Meldung eingegangen' })) setOpen(false); }} /><Button kind="link" label="Abbrechen" onPress={() => setOpen(false)} /></>}>
    <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View><Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline /><ErrorText>{error}</ErrorText></Sheet></>;
}
function ProviderPart({ j }: { j: ServiceJob }) {
  const f = j.myOffer?.status === 'pending' ? j.myOffer : null, [edit, setEdit] = useState(false), [price, setPrice] = useState(f ? String(f.price).replace('.', ',') : ''), [note, setNote] = useState(f?.note ?? ''), { run, busy, error } = useAction();
  const value = Number(price.replace(',', '.')), send = async () => { if (await run(() => post(`/services/jobs/${j.id}/offer`, { price: value, note: note.trim() }), { title: 'Angebot gesendet' })) setEdit(false); };
  if (j.booked) return <>
    <SectionHeader title="Kunde" /><Card padded style={{ gap: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T raw w="bold" size={17} color={C.navy} style={{ flex: 1 }}>{j.customer?.name}</T><T w="bold" size={18} color={C.navy}>{money(j.price)}</T></View><Call phone={j.customer?.phone} />
      {j.status === 'booked' && <><T size={14} color={C.muted}>Der Kunde zahlt dich direkt vor Ort.</T>{!!j.thread && <Button kind="outline" label="Nachricht schreiben" onPress={() => chat(j.thread!)} />}
        {j.finishedAt ? <T w="semibold" color={C.orange}>Als fertig gemeldet. Der Kunde bestätigt noch.</T> : <Button label="Arbeit ist fertig" why="Das geht erst am vereinbarten Tag." disabled={j.date > isoDate()} loading={busy} onPress={() => void run(() => post(`/services/jobs/${j.id}/finished`), { title: 'Der Kunde bekommt Bescheid' })} />}<ErrorText>{error}</ErrorText>
        <LinkBtn label="Problem melden" size={15} onPress={() => router.push('/help/kontakt')} /></>}</Card>
    {j.rating && <Card padded style={{ gap: 6 }}><T w="bold" color={C.navy}>Bewertung des Kunden</T><Stars value={j.rating.stars} />{!!j.rating.comment && <T raw>{j.rating.comment}</T>}</Card>}
    {j.status === 'booked' && !j.finishedAt && <CancelJob j={j} />}</>;
  if (j.status !== 'open') return <Info>Diese Anfrage ist schon vergeben oder beendet.</Info>;
  return <>
    {f && !edit ? <Card padded style={{ gap: 10 }}><T w="bold" size={17} color={C.navy}>{`Dein Angebot: ${money(f.price)}`}</T>{!!f.note && <T raw>{f.note}</T>}<T size={14} color={C.muted}>Der Kunde entscheidet. Du bekommst Bescheid.</T>
      <Button kind="outline" label="Angebot ändern" onPress={() => setEdit(true)} />{!!j.thread && <Button kind="outline" label="Nachricht schreiben" onPress={() => chat(j.thread!)} />}<LinkBtn label="Angebot zurückziehen" size={15} color={C.red} onPress={() => void run(() => del(`/services/jobs/${j.id}/offer`), { title: 'Angebot zurückgezogen' })} /></Card>
      : <Card padded style={{ gap: 12 }}><T w="bold" size={17} color={C.navy}>Dein Angebot</T><Field label="Festpreis für alles" suffix="€" keyboardType="decimal-pad" value={price} onChangeText={v => setPrice(v.replace(/[^\d,.]/g, ''))} hint={j.people > 1 ? `Für ${j.people} Personen zusammen. BringMove behält nichts davon.` : 'BringMove behält nichts davon.'} />
        <Field label="Nachricht (freiwillig)" value={note} onChangeText={v => setNote(v.slice(0, 300))} multiline placeholder="z. B. Werkzeug bringe ich mit." /><ErrorText>{error}</ErrorText><Button label="Angebot senden" why="Bitte nenne deinen Preis." disabled={!(value >= 1)} loading={busy} onPress={send} /></Card>}
    <ReportJob id={j.id} /></>;
}

function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useJob(id), { me } = useSession(), j = q.data, head = <HeaderSub title="Anfrage" />;
  if (!j || !me) return <Screen header={head}>{q.isError ? <LoadState q={q} what="Anfrage" /> : <Loading />}</Screen>;
  return <Screen header={head}><Facts j={j} />{['cancelled', 'expired'].includes(j.status) && <Ended j={j} />}{j.role === 'customer' ? <CustomerPart j={j} /> : !['cancelled', 'expired'].includes(j.status) && <ProviderPart key={j.myOffer?.id ?? 'neu'} j={j} />}</Screen>;
}
export default function JobPage() { return <ServiceGate title="Anfrage" always><Detail /></ServiceGate>; }
