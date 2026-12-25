/* Marktplatz: eine Kaufanfrage (private Zahlung) – für Käufer und Verkäufer */
import { withAccount } from '@/components/NeedAccount';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Check, Empty, ErrorText, Field, HeaderSub, Info, LinkBtn, Loading, Screen, Select, Sheet, StatusSteps, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Badge, PURCHASE_LABEL, priceLabel } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, post, type Purchase } from '@/lib/api';
import { DISTRICTS, FLOORS, dmy, hm, money } from '@/lib/format';

const STEP: Record<string, number> = { requested: 0, accepted: 1, paid: 1, disputed: 1, completed: 2 };

function StarPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map(n => <Pressable key={n} onPress={() => onChange(n)} accessibilityRole="button" accessibilityLabel={n === 1 ? '1 Stern' : `${n} Sterne`} hitSlop={4}>
    <T size={34} color={n <= value ? C.star : C.starOff}>★</T></Pressable>)}</View>;
}

function PurchaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const { run, busy, error, setError } = useAction();
  const q = useQuery({ queryKey: ['market-purchase', id], queryFn: () => get<Purchase>(`/market/purchases/${id}`), refetchInterval: 15_000 });
  const [sheet, setSheet] = useState<'decline' | 'cancel' | 'complete' | 'received' | 'problem' | 'pay' | null>(null);
  const [problem, setProblem] = useState('');
  const [reason, setReason] = useState('');
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  // Abholadresse für den BringMove-Transport (Verkäufer)
  const [addr, setAddr] = useState<{ street: string; floor: number; elevator: boolean } | null>(null);
  if (q.isError) return <Screen header={<HeaderSub title="Kaufanfrage" />}><Empty icon="alert" title="Nicht verfügbar" text={q.error instanceof Error ? q.error.message : 'Diese Kaufanfrage gibt es nicht (mehr).'}><Button label="Erneut versuchen" kind="outline" onPress={() => q.refetch()} /></Empty></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Kaufanfrage" />}><Loading /></Screen>;
  const p = q.data, seller = p.role === 'seller';
  const act = async (action: string, body: object, title: string) => { if (await run(() => post(`/market/purchases/${p.id}/${action}`, body), { title })) { setSheet(null); setReason(''); setProblem(''); void q.refetch(); } };
  const openSheet = (k: 'decline' | 'cancel' | 'complete' | 'received' | 'problem' | 'pay') => { setError(null); setSheet(k); };
  const chat = () => router.push(`/chat/${encodeURIComponent(p.thread)}`);
  const bookTransport = () => router.push({ pathname: '/customer/request', params: { purchase: p.id } });
  const sharePickup = async () => { if (addr && await run(() => post(`/market/purchases/${p.id}/pickup`, addr), { title: p.pickup ? 'Abholadresse geändert' : 'Abholadresse freigegeben' })) { setAddr(null); void q.refetch(); } };
  const t = p.transportOrder, activeT = t && !['cancelled', 'expired'].includes(t.status);
  const open = ['requested', 'accepted'].includes(p.status);
  const until = (ts: number | null) => ts ? `${dmy(ts)}, ${hm(ts)} Uhr` : '';
  const platform = p.paymentMode === 'platform', pay = p.payment;
  const confirmLabel = seller ? (platform ? 'Artikel übergeben' : 'Übergeben und bezahlt') : 'Artikel erhalten';
  const transportBtn = !seller && p.canBookTransport && me?.role === 'customer' && !p.iConfirmed;

  const footer = seller && p.status === 'requested'
    ? <View style={{ gap: 4 }}><Button label="Kaufanfrage annehmen" loading={busy} onPress={() => act('accept', {}, 'Angenommen – Artikel ist reserviert')} /><LinkBtn label="Ablehnen" color={C.red} onPress={() => openSheet('decline')} /></View>
    : p.mustPay ? <Button label={`Jetzt bezahlen · ${money(pay?.itemTotal)}${pay?.test ? ' (Test)' : ''}`} onPress={() => openSheet('pay')} />
    : p.canConfirm ? <View style={{ gap: 6 }}>{transportBtn && <Button label="Transport buchen" kind="outline" onPress={bookTransport} />}<Button label={confirmLabel} onPress={() => openSheet(seller ? 'complete' : 'received')} /></View>
      : transportBtn ? <Button label="Transport buchen" onPress={bookTransport} /> : undefined;

  return (
    <Screen header={<HeaderSub title={seller ? 'Verkauf' : 'Kauf'} sub={PURCHASE_LABEL[p.status]} />} footer={footer} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Card onPress={() => router.push(`/market/item/${p.item.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
        <View style={{ width: 64, height: 64, borderRadius: 13, overflow: 'hidden', backgroundColor: C.soft2 }}>{p.item.image ? <Avatar initials="" size={64} uri={p.item.image} /> : null}</View>
        <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy} numberOfLines={2}>{p.item.title}</T><T size={13.5} color={C.muted}>{p.item.district} · Inseratspreis {priceLabel(p.item)}</T></View>
        <Icon name="right" size={20} />
      </Card>
      {['requested', 'accepted', 'completed'].includes(p.status)
        ? <Card padded><StatusSteps labels={['Angefragt', 'Reserviert', 'Verkauft']} current={STEP[p.status]} /></Card>
        : p.status === 'disputed' ? <Info icon="alert">Problem gemeldet{p.dispute?.byMe ? ' (von dir)' : ''}: Unser Team prüft den Kauf und meldet sich bei euch beiden. Bis dahin bleibt der Artikel reserviert.{p.dispute?.reason ? `\n„${p.dispute.reason}“` : ''}</Info>
        : <Info tone="grey">{p.status === 'declined' ? 'Der Verkäufer hat abgelehnt' : 'Storniert'}{p.cancelReason ? `: ${p.cancelReason}` : '.'}</Info>}
      {p.status === 'accepted' && (p.iConfirmed || p.otherConfirmed)
        ? <Info>{p.iConfirmed
          ? `Du hast bestätigt. Wir warten auf ${seller ? 'den Käufer' : 'den Verkäufer'}. Ohne Einspruch gilt der Kauf am ${until(p.autoCompleteAt)} als abgeschlossen.`
          : `${seller ? 'Der Käufer hat den Erhalt' : platform ? 'Der Verkäufer hat die Übergabe' : 'Der Verkäufer hat Übergabe und Bezahlung'} bestätigt. Bitte bestätige auch – oder melde ein Problem. Ohne Rückmeldung gilt der Kauf am ${until(p.autoCompleteAt)} als abgeschlossen.`}</Info>
        : p.payUntil ? <Info>{seller ? `Der Käufer bezahlt jetzt über BringMove. Zahlt er nicht bis ${until(p.payUntil)}, wird die Reservierung aufgehoben und dein Inserat ist wieder sichtbar.` : `Bitte bezahle bis ${until(p.payUntil)}. Danach wird die Reservierung aufgehoben.`}</Info>
        : p.status === 'accepted' && p.reservedUntil ? <T size={13.5} color={C.muted}>Reserviert bis {until(p.reservedUntil)}. Bestätigt ihr die Übergabe bis dahin nicht, wird die Reservierung aufgehoben.</T> : null}
      {p.status === 'completed' && p.completedBy === 'auto' && <T size={13.5} color={C.muted}>Automatisch abgeschlossen – es gab keinen Einspruch.</T>}
      {p.status === 'completed' && p.completedBy === 'staff' && <T size={13.5} color={C.muted}>{p.dispute?.resolution === 'partial' ? 'Vom BringMove-Team mit einer Teilerstattung an den Käufer abgeschlossen.' : 'Vom BringMove-Team abgeschlossen.'}</T>}

      <Card padded style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Preis</T><T w="extrabold" size={18} color={C.navy}>{money(p.price)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Übergabe</T><T w="semibold">{p.handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung'}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Zahlung</T>{platform ? <Badge label={pay?.test ? 'Über BringMove · Testzahlung' : 'Über BringMove'} tone="blue" /> : <Badge label="Privat – nicht über BringMove" tone="orange" />}</View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T>{seller ? 'Käufer' : 'Verkäufer'}</T><T w="semibold">{p.other?.name ?? '–'}</T></View>
      </Card>

      {pay && <Card padded style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={16} color={C.navy}>{seller ? 'Auszahlung' : 'Zahlungsübersicht'}</T>
          {pay.test && <Badge label="Testzahlung" tone="orange" />}</View>
        {pay.lines.map((l, n) => <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T size={14} style={{ flex: 1 }}>{l.label}{l.status ? ` (${l.status})` : ''}</T><T size={14} w="semibold">{money(l.amount)}</T></View>)}
        {!seller && pay.total != null && <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }}><T w="bold">Gesamt</T><T w="extrabold" color={C.navy}>{money(pay.total)}</T></View>}
        <T size={13.5} color={pay.status === 'refunded' ? C.green : C.muted}>{seller
          ? `${pay.payout?.label ?? ''}${pay.payout?.status === 'held' ? ' – du erhältst den vollen Preis, sobald der Käufer den Erhalt bestätigt (oder 3 Tage nach der Übergabe ohne Einspruch).' : ''}`
          : pay.status === 'refunded' ? `Erstattet am ${dmy(pay.refundedAt ?? 0)}.` : pay.status === 'captured' ? `Bezahlt am ${dmy(pay.paidAt ?? 0)}. BringMove hält das Geld zurück, bis du den Erhalt bestätigst.` : 'Du bezahlst, sobald der Verkäufer zugesagt hat.'}</T>
        {seller && pay.payout?.status === 'paid' && pay.payout.account && <T size={13.5} color={C.green}>Überwiesen{pay.payout.paidOutAt ? ` am ${dmy(pay.payout.paidOutAt)}` : ''} an {pay.payout.account}.</T>}
        {seller && pay.status !== 'refunded' && pay.payout?.status !== 'paid' && <LinkBtn label={pay.payout?.account ? 'Verkaufserlöse ansehen' : 'Auszahlungskonto einrichten'} icon="card" size={14} onPress={() => router.push('/market/payouts')} />}
        {pay.test && <T size={12.5} color={C.muted}>Testmodus: Es fließt noch kein echtes Geld.</T>}
      </Card>}
      {open && !platform && <Info icon="alert">{seller
        ? 'Der Käufer bezahlt dich direkt, z. B. bar bei der Übergabe. Übergib den Artikel erst, wenn du das Geld hast. Bestätige danach „Übergeben und bezahlt“.'
        : 'Du bezahlst privat beim Verkäufer, z. B. bar bei der Übergabe. Kein Käuferschutz von BringMove – zahle nie im Voraus an Unbekannte und schau dir den Artikel vorher an. Bestätige danach „Artikel erhalten“.'}</Info>}
      {t && <Card padded onPress={!seller ? () => router.push(`/customer/order/${t.id}`) : undefined} style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={16} color={C.navy}>BringMove-Transport</T><Badge label={t.statusLabel} tone={t.status === 'delivered' ? 'green' : activeT ? 'blue' : 'grey'} /></View>
        <T size={14}>Abholung {t.date.split('-').reverse().join('.')}, {t.slot} Uhr{t.driver ? ` · Kurier ${t.driver}` : ''}</T>
        {seller && activeT && t.status !== 'delivered' && <T size={13.5} color={C.muted}>Den Abholcode bekommst du per SMS, sobald ein Kurier bestätigt ist. Gib ihn erst bei der Übergabe weiter.</T>}
        {!seller && <T size={13.5} color={C.blue} w="semibold">Auftrag ansehen</T>}
      </Card>}
      {seller && p.handover === 'bringmove' && p.canSharePickup && (addr ? <Card padded style={{ gap: 10 }}>
        <T w="bold" size={16} color={C.navy}>Abholadresse für den Kurier</T>
        <Field icon="pin" label="Straße und Hausnummer" value={addr.street} onChangeText={v => setAddr({ ...addr, street: v })} placeholder="Straße und Hausnummer" />
        <T size={13.5} color={C.muted}>PLZ {p.item.zip} ({DISTRICTS[p.item.zip] ?? p.item.district}) wie im Inserat.</T>
        <Select icon="stairs" label="Stockwerk" value={String(addr.floor)} onChange={(v: string) => setAddr({ ...addr, floor: Number(v) })} options={FLOORS} />
        {addr.floor > 0 && <Check on={addr.elevator} onPress={() => setAddr({ ...addr, elevator: !addr.elevator })} label="Es gibt einen Aufzug, in den der Artikel passt" />}
        <T size={13.5} color={C.muted}>Sehen nur der Käufer und der Kurier, der den Transport übernimmt. Deine Handynummer bekommt nur der Kurier, für den Abholcode per SMS.</T>
        <ErrorText>{error}</ErrorText>
        <Button label={p.pickup ? 'Adresse speichern' : 'Abholadresse freigeben'} why="Gib Straße und Hausnummer ein." disabled={addr.street.trim().length < 5 || !/\d/.test(addr.street)} loading={busy} onPress={sharePickup} />
        <LinkBtn label="Abbrechen" color={C.muted} size={14} onPress={() => setAddr(null)} />
      </Card> : p.pickup
        ? <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholadresse freigegeben</T><T>{p.pickup.street}, {p.item.district}{p.pickup.floor ? ` · ${p.pickup.floor}. Stock${p.pickup.elevator ? ' mit Aufzug' : ''}` : ''}</T>
            <LinkBtn label="Adresse ändern" icon="pencil" size={14} onPress={() => { setError(null); setAddr({ street: p.pickup!.street, floor: p.pickup!.floor, elevator: p.pickup!.elevator }); }} /></Card>
        : <><Info>Der Käufer möchte den Artikel mit BringMove liefern lassen. Gib die Abholadresse frei – dann bucht er den Transport, ohne dass ihr Adresse und Telefonnummer austauschen müsst.</Info>
          <Button label="Abholadresse angeben" kind="outline" onPress={() => { setError(null); setAddr({ street: '', floor: 0, elevator: false }); }} /></>)}
      {!seller && p.status === 'accepted' && p.handover === 'bringmove' && !activeT && <Info>{me?.role !== 'customer'
        ? 'Der Artikel ist für dich reserviert. Einen Transport kannst du mit einem Kundenkonto buchen.'
        : p.pickup ? `Der Verkäufer hat die Abholadresse freigegeben. Buche jetzt den Transport (ca. ${money(p.transport?.from)}–${money(p.transport?.to)}) – Abholadresse und Telefonnummer übernehmen wir. Der Kurier sammelt kein Geld für den Verkäufer ein.`
        : 'Der Artikel ist für dich reserviert. Sobald der Verkäufer die Abholadresse freigibt, kannst du hier den Transport buchen – wir sagen dir Bescheid.'}</Info>}
      {!seller && p.status === 'accepted' && p.handover === 'pickup' && <Info>Der Artikel ist für dich reserviert. Vereinbare im Chat, wann du ihn abholst.</Info>}

      <Button label="Nachricht schreiben" kind="outline" onPress={chat} />
      {p.hasReceipt && <LinkBtn label="Kaufbeleg ansehen" icon="doc" onPress={() => router.push(`/market/kaufbeleg/${p.id}`)} />}

      {p.canRate && <Card padded style={{ gap: 10 }}>
        <T w="bold" size={17} color={C.navy}>{seller ? 'Wie war der Käufer?' : 'Wie war der Verkäufer?'}</T>
        <StarPick value={stars} onChange={setStars} />
        <Field label="Kommentar (optional)" value={comment} onChangeText={setComment} multiline />
        <Button label="Bewertung abgeben" why="Wähle zuerst die Sterne." disabled={!stars} loading={busy} onPress={() => act('rating', { stars, comment }, 'Danke für deine Bewertung')} />
      </Card>}
      {p.rated && <T size={14} color={C.green}>Du hast bewertet. Danke!</T>}

      <T w="bold" size={17} color={C.navy}>Verlauf</T>
      {p.history.map((h, n) => <View key={n} style={{ flexDirection: 'row', gap: 10 }}><T size={13} color={C.muted} style={{ width: 92 }}>{dmy(h.at)}, {hm(h.at)}</T><T size={14} style={{ flex: 1 }}>{h.text}</T></View>)}
      {p.status === 'completed' && <T size={13.5} color={C.muted}>Nach dem Abschluss noch ein Problem? Schreib uns unter Profil → „Hilfe & Support“.</T>}
      {p.canDispute && <LinkBtn label="Problem melden" icon="flag" color={C.muted} size={14} onPress={() => openSheet('problem')} />}
      {p.canCancel && <LinkBtn label={seller ? 'Verkauf stornieren' : 'Kauf stornieren'} color={C.red} size={14} onPress={() => openSheet('cancel')} />}
      <ErrorText>{error}</ErrorText>

      <Sheet visible={sheet === 'decline'} onClose={() => setSheet(null)} title="Kaufanfrage ablehnen?"
        actions={<><Button label="Ablehnen" kind="danger" loading={busy} onPress={() => act('decline', { reason }, 'Abgelehnt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <Field label="Grund (optional, sieht der Käufer)" value={reason} onChangeText={setReason} />
      </Sheet>
      <Sheet visible={sheet === 'cancel'} onClose={() => setSheet(null)} title={seller ? 'Verkauf stornieren?' : 'Kauf stornieren?'}
        actions={<><Button label="Stornieren" kind="danger" loading={busy} onPress={() => act('cancel', { reason }, 'Storniert')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>{p.status === 'accepted' ? 'Die Reservierung wird aufgehoben und der Artikel ist wieder für alle verfügbar.' : 'Die Kaufanfrage wird zurückgezogen.'}</T>
        <Field label="Grund (optional)" value={reason} onChangeText={setReason} />
      </Sheet>
      <Sheet visible={sheet === 'complete'} onClose={() => setSheet(null)} title={platform ? 'Artikel übergeben?' : 'Übergeben und bezahlt?'}
        actions={<><Button label="Ja, bestätigen" loading={busy} onPress={() => act('complete', {}, 'Bestätigt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>{platform ? 'Bestätige, wenn der Käufer den Artikel hat. Sobald er den Erhalt bestätigt (oder nach 3 Tagen ohne Einspruch), ist der Artikel verkauft und deine Auszahlung wird freigegeben.' : 'Bestätige nur, wenn der Käufer den Artikel hat und du das Geld erhalten hast. Sobald auch der Käufer bestätigt (oder nach 3 Tagen ohne Einspruch), ist der Artikel verkauft.'}</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'pay'} onClose={() => setSheet(null)} title="Über BringMove bezahlen"
        actions={<><Button label={`Bezahlen · ${money(pay?.itemTotal)}`} loading={busy} onPress={() => act('pay', { confirm: true }, pay?.test ? 'Testzahlung erfolgreich' : 'Bezahlt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        {pay?.lines.filter(l => l.kind !== 'transport').map((l, n) => <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{l.label}</T><T w="semibold">{money(l.amount)}</T></View>)}
        <T>Wir halten das Geld zurück, bis du den Erhalt bestätigst. Storniert der Verkäufer oder entscheidet unser Team für dich, bekommst du alles zurück.</T>
        {pay?.test && <Info>Testmodus: Es wird nichts abgebucht.</Info>}
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'received'} onClose={() => setSheet(null)} title="Artikel erhalten?"
        actions={<><Button label="Ja, erhalten" loading={busy} onPress={() => act('received', {}, 'Bestätigt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Bestätige nur, wenn du den Artikel hast und er der Beschreibung entspricht. Danach kannst du nicht mehr stornieren.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'problem'} onClose={() => setSheet(null)} title="Problem melden"
        actions={<><Button label="Problem melden" kind="danger" why="Beschreib das Problem kurz." disabled={problem.trim().length < 5} loading={busy} onPress={() => act('problem', { reason: problem }, 'Problem gemeldet')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Unser Team sieht sich den Kauf an und meldet sich bei euch beiden. Bis zur Entscheidung bleibt der Artikel reserviert und der Kauf kann nicht abgeschlossen werden.</T>
        <Field label="Was ist passiert?" value={problem} onChangeText={setProblem} multiline />
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </Screen>
  );
}

export default withAccount('Kaufanfrage', 'Kaufanfragen sehen nur Käufer und Verkäufer.', PurchaseScreen);
