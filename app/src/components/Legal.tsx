/*
 * Bausteine für den rechtssicheren Abschluss (Wunsch Eigentümer 21.12.2026, Texte vor dem Start anwaltlich prüfen –
 * docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md):
 * - PriceBreakdown: Lieferpreis (direkt an den Kurier) und Servicegebühr (an BringMove) strikt getrennt, dazu die Summe
 * - DirectPayInfo: Kurier sieht, dass er seinen vollen Preis direkt vom Auftraggeber bekommt
 * - WithdrawalCheck: Zustimmung zum vorzeitigen Beginn der Vermittlung (Widerrufsrecht), nicht vorausgewählt, Pflicht
 * - ReportButton: „Nutzer/Auftrag melden“ – POST /api/users/:uid/report bzw. /api/orders/:oid/report
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, ChoiceChips, ErrorText, Field, Icon, LinkBtn, Radio, Sheet, T } from './ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { CONTRACT_SENTENCE } from './ContractNotice';
import { useFees } from '@/lib/fees';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'regular'} color={strong ? C.navy : C.ink} style={{ flex: 1 }}>{label}</T>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'semibold'} color={C.navy}>{value}</T></View>;
}

/** Zwei Zahlungen, zwei Empfänger. total = Summe aus Lieferpreis + Servicegebühr */
export function PriceBreakdown({ total, partner = 'den Kurier' }: { total: number; partner?: string }) {
  const { serviceFee } = useFees();
  const courier = Math.max(0, Math.round((total - serviceFee) * 100) / 100);
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
      <View style={{ gap: 2 }}><Line label="1. Jetzt an BringMove" value={money(serviceFee)} strong />
        <T size={13} color={C.muted}>Vermittlungs- und Freischaltgebühr. Sie ist keine Anzahlung auf den Lieferpreis.</T></View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <View style={{ gap: 2 }}><Line label={`2. Direkt an ${partner}`} value={money(courier)} strong />
        <T size={13} color={C.muted}>Vereinbarter Lieferpreis. Ihr rechnet ihn direkt miteinander ab, z. B. bar bei der Übergabe, per PayPal oder Überweisung. Er läuft nicht über BringMove.</T></View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <Line label="Gesamtkosten für dich" value={money(total)} />
      <T size={12.5} color={C.muted}>Tipp: Zahle den Lieferpreis erst, wenn dein Gegenstand da ist.</T>
    </View>
  );
}

/** price = Preis, den der Kurier nennt */
export function DirectPayInfo({ price }: { price: number }) {
  return (
    <View style={{ gap: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
      <Line label="Du bekommst vom Auftraggeber" value={money(price)} strong />
      <T size={13} color={C.muted}>Direkt von ihm, z. B. bar bei der Übergabe, per PayPal oder Überweisung. BringMove behält davon nichts ein und wickelt die Zahlung nicht ab.</T>
    </View>
  );
}

export const WITHDRAWAL_TEXT = 'Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.';
/** Direkt über „Zahlungspflichtig buchen“, immer sichtbar: Vertragshinweis + Pflicht-Häkchen */
export function WithdrawalCheck({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (<View style={{ gap: 8 }}>
    <T w="semibold" size={13} color={C.navy}>{CONTRACT_SENTENCE}</T>
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={WITHDRAWAL_TEXT}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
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
      actions={<><Button label="Melden" kind="danger" disabled={!reason} loading={busy} onPress={send} /><Button label="Abbrechen" kind="link" onPress={() => setOpen(false)} /></>}>
      {reportOrder && !!userId && <ChoiceChips options={[{ value: 'order' as const, label: 'Auftrag' }, { value: 'user' as const, label: 'Person' }]} value={what} onChange={setWhat} />}
      <T size={14} color={C.muted}>Unser Team prüft jede Meldung. Die andere Seite erfährt nicht, wer gemeldet hat.</T>
      <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline />
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}
