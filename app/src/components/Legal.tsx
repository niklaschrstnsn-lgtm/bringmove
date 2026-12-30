/*
 * Bausteine für den rechtssicheren Abschluss (Wunsch Eigentümer 21.12.2026, Texte vor dem Start anwaltlich prüfen –
 * docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md):
 * - Solange sich beide direkt bezahlen (useFees().direct), zeigen beide Kästen nur den Lieferpreis und wie bezahlt wird
 * - PriceBreakdown: Lieferpreis + Servicegebühr = Gesamtpreis (eine Zahlung über BringMove)
 * - PayoutBreakdown: Kurier sieht Lieferpreis − 8 % Provision = Auszahlung
 * - WithdrawalCheck: Zustimmung zum vorzeitigen Beginn der Vermittlung (Widerrufsrecht), nicht vorausgewählt, Pflicht
 * - ReportButton: „Nutzer/Auftrag melden“ – POST /api/users/:uid/report bzw. /api/orders/:oid/report
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pressable, View } from 'react-native';
import { Button, ChoiceChips, ErrorText, Field, Icon, LinkBtn, Radio, Sheet, T } from './ui';
import { C, paint } from '@/lib/theme';
import { money } from '@/lib/format';
import { CONTRACT_SENTENCE } from './ContractNotice';
import { payMethodText, payoutFor, useFees, type PayMethod } from '@/lib/fees';
import { get, post, type Payment } from '@/lib/api';
import { useAction } from '@/lib/hooks';

/** Solange der Server nur Testzahlungen kennt (/api/meta.paymentTest), muss das bei jedem Preis stehen – sonst liefert jemand ohne Geld */
function TestPay({ courier }: { courier?: boolean }) {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ paymentTest?: boolean }>('/meta'), staleTime: 3600_000 });
  if (!meta.data?.paymentTest) return null;
  return <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderRadius: 13, backgroundColor: paint('#FFF6EC') }}><Icon name="warn" size={18} color={C.accent} />
    <T size={13} style={{ flex: 1 }}><T w="bold" size={13} color={C.navy}>Testzahlung: </T>{courier
      ? 'Es fließt noch kein echtes Geld. Für diese Lieferung bekommst du über BringMove keine Auszahlung.'
      : 'Es wird kein echtes Geld abgebucht, und der Kurier bekommt über BringMove noch keine Auszahlung.'}</T></View>;
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'regular'} color={strong ? C.navy : C.ink} style={{ flex: 1 }}>{label}</T>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'semibold'} color={C.navy}>{value}</T></View>;
}

/** Direkt bezahlen: Betrag, wer ihn bekommt, wann und womit */
function DirectPrice({ total, partner, methods, atPickup, paid }: { total: number; partner: string; methods?: PayMethod[]; atPickup?: boolean; paid?: boolean }) {
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.card }}>
      <Line label={paid ? 'Bezahlt' : 'Du zahlst'} value={money(total)} strong />
      <T size={14} color={C.ink}>{paid ? `${partner} hat bestätigt, dass das Geld da ist.` : `Direkt an ${partner}, ${atPickup ? 'bei der Abholung' : 'bei der Übergabe'}. Möglich: ${payMethodText(methods)}.`}</T>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <T size={13} color={C.muted}>Für dich keine Gebühren. Das Geld läuft nicht über BringMove, deshalb können wir nichts zurückhalten oder erstatten. Zahle nie im Voraus.</T>
    </View>
  );
}

/** Eine Zahlung, klar aufgeschlüsselt. total = Lieferpreis + Servicegebühr */
export function PriceBreakdown({ total, partner = 'der Kurier', fee, payment, methods, atPickup }: { total: number; partner?: string; /** Gebühr des gebuchten Auftrags (sonst aktuelle) */ fee?: number;
  /** Zahlung des gebuchten Auftrags; ohne Buchung gilt die aktuelle Einstellung */ payment?: Payment | null; methods?: PayMethod[]; atPickup?: boolean }) {
  const fees = useFees(), serviceFee = fee ?? fees.serviceFee;
  if (payment ? payment.status === 'direct' : fees.direct) return <DirectPrice total={total} partner={partner === 'der Kurier' ? 'den Kurier' : partner} methods={payment?.methods ?? methods} atPickup={payment ? payment.due === 'pickup' : atPickup} paid={payment?.paid} />;
  const price = Math.max(0, Math.round((total - serviceFee) * 100) / 100);
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.card }}>
      <View style={{ gap: 2 }}><Line label="Lieferpreis" value={money(price)} />
        <T size={13} color={C.muted}>{`Diesen Preis hat ${partner} selbst festgelegt.`}</T></View>
      <View style={{ gap: 2 }}><Line label="Servicegebühr BringMove" value={money(serviceFee)} />
        <T size={13} color={C.muted}>Einmalig für die Vermittlung.</T></View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <Line label="Gesamtpreis" value={money(total)} strong />
      <T size={12.5} color={C.muted}>Du zahlst alles zusammen beim Buchen über BringMove. Der Kurier bekommt seinen Anteil erst nach der bestätigten Übergabe. Nach der Übergabe kannst du freiwillig Trinkgeld geben, es geht zu 100 % an den Kurier.</T>
      <TestPay />
    </View>
  );
}

/** price = Lieferpreis, den der Kurier nennt */
export function PayoutBreakdown({ price, payment }: { price: number; /** direkte Zahlung des gebuchten Auftrags; null = über BringMove gebucht */ payment?: Payment | null }) {
  const { commissionPercent, direct } = useFees();
  if (payment === undefined ? direct : payment) return (
    <View style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.card }}>
      <Line label="Du bekommst" value={money(price)} strong />
      <T size={13.5} color={C.ink}>{payment?.paid ? 'Du hast bestätigt, dass du das Geld bekommen hast.' : `Direkt vom Auftraggeber, ${payment?.due === 'pickup' ? 'bei der Abholung' : 'bei der Übergabe'}${payment?.methodText ? ` (${payment.methodText})` : ''}. BringMove zieht nichts ab.`}</T>
    </View>
  );
  const { fee, net } = payoutFor(price, commissionPercent);
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.card }}>
      <Line label="Lieferpreis" value={money(price)} />
      <Line label={`Provision BringMove (${commissionPercent} %)`} value={`− ${money(fee)}`} />
      <View style={{ height: 1, backgroundColor: C.line }} />
      <Line label="Du bekommst" value={money(net)} strong />
      <T size={12.5} color={C.muted}>Der Auftraggeber zahlt beim Buchen über BringMove. Freigabe nach dem Übergabe-Code. Trinkgeld bekommst du ohne Abzug.</T>
      <TestPay courier />
    </View>
  );
}

export const WITHDRAWAL_TEXT = 'Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.';
/** Direkt über „Zahlungspflichtig buchen“, immer sichtbar: Vertragshinweis + Pflicht-Häkchen */
export function WithdrawalCheck({ on, onChange, contract = CONTRACT_SENTENCE }: { on: boolean; onChange: (v: boolean) => void; /** wer mit wem einen Vertrag schließt, Standard: Lieferung */ contract?: string }) {
  return (<View style={{ gap: 8 }}>
    <T w="semibold" size={13} color={C.navy}>{contract}</T>
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={WITHDRAWAL_TEXT}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.fill : C.card, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {on && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}</View>
      <T size={13} style={{ flex: 1 }}>{WITHDRAWAL_TEXT}</T>
    </Pressable>
  </View>);
}

/** Gründe wie PLATFORM_REASONS in backend/src/moderation.ts */
const REASONS: [string, string][] = [['no_trade', 'Verdacht auf gewerbliche Nutzung ohne Gewerbe'], ['fraud', 'Missbrauch oder Betrug'], ['illegal', 'Unzulässiger Inhalt'], ['rules', 'Verstoß gegen Plattformregeln'], ['other', 'Sonstiges']];
/** userId = Person, orderId = Auftrag. reportOrder: Auch der Auftrag selbst kann gemeldet werden (nicht der eigene). */
export function ReportButton({ userId, orderId, reportOrder }: { userId?: string; orderId?: string; reportOrder?: boolean }) {
  const { run, busy, error } = useAction();
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [details, setDetails] = useState('');
  const [what, setWhat] = useState<'user' | 'order'>(reportOrder ? 'order' : 'user');
  const send = async () => {
    const r = await run(() => post(what === 'order' ? `/orders/${orderId}/report` : `/users/${userId}/report`, { reason, details, ...(what === 'user' && orderId ? { orderId } : {}) }), { title: 'Meldung eingegangen' });
    if (r) { setOpen(false); setReason(''); setDetails(''); }
  };
  return <>
    <LinkBtn label="Nutzer/Auftrag melden" icon="flag" color={C.muted} size={14} onPress={() => setOpen(true)} />
    <Sheet visible={open} onClose={() => setOpen(false)} title={what === 'order' ? 'Auftrag melden' : 'Nutzer melden'}
      actions={<><Button label="Melden" kind="danger" why="Wähle zuerst einen Grund." disabled={!reason} loading={busy} onPress={send} /><Button label="Abbrechen" kind="link" onPress={() => setOpen(false)} /></>}>
      {reportOrder && !!userId && <ChoiceChips options={[{ value: 'order' as const, label: 'Auftrag' }, { value: 'user' as const, label: 'Person' }]} value={what} onChange={setWhat} />}
      <T size={14} color={C.muted}>Unser Team prüft jede Meldung. Die andere Seite erfährt nicht, wer gemeldet hat.</T>
      <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline />
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}
