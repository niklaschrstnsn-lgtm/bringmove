/* Marktplatz: eine Kaufanfrage (private Zahlung) – für Käufer und Verkäufer */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Empty, ErrorText, Field, HeaderSub, Info, LinkBtn, Loading, Screen, Sheet, StatusSteps, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Badge, PURCHASE_LABEL, priceLabel } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, post, type Purchase } from '@/lib/api';
import { dmy, hm, money } from '@/lib/format';

const STEP: Record<string, number> = { requested: 0, accepted: 1, paid: 1, disputed: 1, completed: 2 };

function StarPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map(n => <Pressable key={n} onPress={() => onChange(n)} accessibilityRole="button" accessibilityLabel={n === 1 ? '1 Stern' : `${n} Sterne`} hitSlop={4}>
    <T size={34} color={n <= value ? C.star : C.starOff}>★</T></Pressable>)}</View>;
}

export default function PurchaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const { run, busy, error, setError } = useAction();
  const q = useQuery({ queryKey: ['market-purchase', id], queryFn: () => get<Purchase>(`/market/purchases/${id}`), refetchInterval: 15_000 });
  const [sheet, setSheet] = useState<'decline' | 'cancel' | 'complete' | 'received' | 'problem' | null>(null);
  const [problem, setProblem] = useState('');
  const [reason, setReason] = useState('');
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  if (q.isError) return <Screen header={<HeaderSub title="Kaufanfrage" />}><Empty icon="alert" title="Nicht verfügbar" text={q.error instanceof Error ? q.error.message : 'Diese Kaufanfrage gibt es nicht (mehr).'}><Button label="Erneut versuchen" kind="outline" onPress={() => q.refetch()} /></Empty></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Kaufanfrage" />}><Loading /></Screen>;
  const p = q.data, seller = p.role === 'seller';
  const act = async (action: string, body: object, title: string) => { if (await run(() => post(`/market/purchases/${p.id}/${action}`, body), { title })) { setSheet(null); setReason(''); setProblem(''); void q.refetch(); } };
  const openSheet = (k: 'decline' | 'cancel' | 'complete' | 'received' | 'problem') => { setError(null); setSheet(k); };
  const chat = () => router.push(`/chat/${encodeURIComponent(p.thread)}`);
  const bookTransport = () => router.push({ pathname: '/customer/request', params: { item: p.item.id } });
  const open = ['requested', 'accepted'].includes(p.status);
  const until = (ts: number | null) => ts ? `${dmy(ts)}, ${hm(ts)} Uhr` : '';
  const confirmLabel = seller ? 'Übergeben und bezahlt' : 'Artikel erhalten';
  const transportBtn = !seller && p.status === 'accepted' && p.handover === 'bringmove' && me?.role === 'customer' && !p.iConfirmed;

  const footer = seller && p.status === 'requested'
    ? <View style={{ gap: 4 }}><Button label="Kaufanfrage annehmen" loading={busy} onPress={() => act('accept', {}, 'Angenommen – Artikel ist reserviert')} /><LinkBtn label="Ablehnen" color={C.red} onPress={() => openSheet('decline')} /></View>
    : p.canConfirm ? <View style={{ gap: 6 }}>{transportBtn && <Button label="Transport buchen" kind="outline" onPress={bookTransport} />}<Button label={confirmLabel} onPress={() => openSheet(seller ? 'complete' : 'received')} /></View>
      : transportBtn ? <Button label="Transport buchen" onPress={bookTransport} /> : undefined;

  return (
    <Screen header={<HeaderSub title={seller ? 'Verkauf' : 'Kauf'} sub={PURCHASE_LABEL[p.status]} />} footer={footer} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Card onPress={() => router.push(`/market/item/${p.item.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
        <View style={{ width: 64, height: 64, borderRadius: 12, overflow: 'hidden', backgroundColor: C.soft2 }}>{p.item.image ? <Avatar initials="" size={64} uri={p.item.image} /> : null}</View>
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
          : `${seller ? 'Der Käufer hat den Erhalt' : 'Der Verkäufer hat Übergabe und Bezahlung'} bestätigt. Bitte bestätige auch – oder melde ein Problem. Ohne Rückmeldung gilt der Kauf am ${until(p.autoCompleteAt)} als abgeschlossen.`}</Info>
        : p.status === 'accepted' && p.reservedUntil ? <T size={13.5} color={C.muted}>Reserviert bis {until(p.reservedUntil)}. Bestätigt ihr die Übergabe bis dahin nicht, wird die Reservierung aufgehoben.</T> : null}
      {p.status === 'completed' && p.completedBy === 'auto' && <T size={13.5} color={C.muted}>Automatisch abgeschlossen – es gab keinen Einspruch.</T>}
      {p.status === 'completed' && p.completedBy === 'staff' && <T size={13.5} color={C.muted}>Vom BringMove-Team abgeschlossen.</T>}

      <Card padded style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Preis</T><T w="extrabold" size={18} color={C.navy}>{money(p.price)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Übergabe</T><T w="semibold">{p.handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung'}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Zahlung</T><Badge label="Privat – nicht über BringMove" tone="orange" /></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T>{seller ? 'Käufer' : 'Verkäufer'}</T><T w="semibold">{p.other?.name ?? '–'}</T></View>
      </Card>

      {open && <Info icon="alert">{seller
        ? 'Der Käufer bezahlt dich direkt, z. B. bar bei der Übergabe. Übergib den Artikel erst, wenn du das Geld hast. Bestätige danach „Übergeben und bezahlt“.'
        : 'Du bezahlst privat beim Verkäufer, z. B. bar bei der Übergabe. Kein Käuferschutz von BringMove – zahle nie im Voraus an Unbekannte und schau dir den Artikel vorher an. Bestätige danach „Artikel erhalten“.'}</Info>}
      {!seller && p.status === 'accepted' && p.handover === 'bringmove' && <Info>{me?.role === 'customer'
        ? `Der Artikel ist für dich reserviert. Buche jetzt den Transport (ca. ${money(p.transport?.from)}–${money(p.transport?.to)}). Die genaue Abholadresse und wie du bezahlst, klärst du mit dem Verkäufer im Chat. Der Fahrer sammelt kein Geld für den Verkäufer ein.`
        : 'Der Artikel ist für dich reserviert. Einen Transport kannst du mit einem Kundenkonto buchen.'}</Info>}
      {!seller && p.status === 'accepted' && p.handover === 'pickup' && <Info>Der Artikel ist für dich reserviert. Vereinbare im Chat, wann du ihn abholst.</Info>}

      <Button label="Nachricht schreiben" kind="outline" onPress={chat} />

      {p.canRate && <Card padded style={{ gap: 10 }}>
        <T w="bold" size={17} color={C.navy}>{seller ? 'Wie war der Käufer?' : 'Wie war der Verkäufer?'}</T>
        <StarPick value={stars} onChange={setStars} />
        <Field label="Kommentar (optional)" value={comment} onChangeText={setComment} multiline />
        <Button label="Bewertung abgeben" disabled={!stars} loading={busy} onPress={() => act('rating', { stars, comment }, 'Danke für deine Bewertung')} />
      </Card>}
      {p.rated && <T size={14} color={C.green}>Du hast bewertet. Danke!</T>}

      <T w="bold" size={17} color={C.navy}>Verlauf</T>
      {p.history.map((h, n) => <View key={n} style={{ flexDirection: 'row', gap: 10 }}><T size={13} color={C.muted} style={{ width: 92 }}>{dmy(h.at)}, {hm(h.at)}</T><T size={14} style={{ flex: 1 }}>{h.text}</T></View>)}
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
      <Sheet visible={sheet === 'complete'} onClose={() => setSheet(null)} title="Übergeben und bezahlt?"
        actions={<><Button label="Ja, bestätigen" loading={busy} onPress={() => act('complete', {}, 'Bestätigt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Bestätige nur, wenn der Käufer den Artikel hat und du das Geld erhalten hast. Sobald auch der Käufer bestätigt (oder nach 3 Tagen ohne Einspruch), ist der Artikel verkauft.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'received'} onClose={() => setSheet(null)} title="Artikel erhalten?"
        actions={<><Button label="Ja, erhalten" loading={busy} onPress={() => act('received', {}, 'Bestätigt')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Bestätige nur, wenn du den Artikel hast und er der Beschreibung entspricht. Danach kannst du nicht mehr stornieren.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={sheet === 'problem'} onClose={() => setSheet(null)} title="Problem melden"
        actions={<><Button label="Problem melden" kind="danger" disabled={problem.trim().length < 5} loading={busy} onPress={() => act('problem', { reason: problem }, 'Problem gemeldet')} /><Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>Unser Team sieht sich den Kauf an und meldet sich bei euch beiden. Bis zur Entscheidung bleibt der Artikel reserviert und der Kauf kann nicht abgeschlossen werden.</T>
        <Field label="Was ist passiert?" value={problem} onChangeText={setProblem} multiline />
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </Screen>
  );
}
