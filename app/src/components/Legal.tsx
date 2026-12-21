/*
 * Bausteine für den rechtssicheren Abschluss (Wunsch Eigentümer 21.12.2026, Texte vor dem Start anwaltlich prüfen –
 * docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md):
 * - PriceBreakdown: Kunde sieht Kurierpreis + Servicepauschale = Endpreis (keine Kosten im letzten Schritt versteckt)
 * - PayoutBreakdown: Kurier sieht seinen Preis − Provision = Auszahlung, bevor er ein Angebot abgibt
 * - WithdrawalCheck: Zustimmung zum vorzeitigen Beginn der Vermittlung (Widerrufsrecht), nicht vorausgewählt, Pflicht
 * - ReportUser: Nutzer/Verstoß melden (Profil, Auftrag) – POST /api/users/:uid/report
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, ErrorText, Field, Icon, LinkBtn, Radio, Sheet, T } from './ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { payoutFor, useFees } from '@/lib/fees';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'regular'} color={strong ? C.navy : C.ink} style={{ flex: 1 }}>{label}</T>
    <T size={strong ? 16 : 15} w={strong ? 'bold' : 'semibold'} color={C.navy}>{value}</T></View>;
}

/** total = Endpreis, den der Kunde sieht (Kurierpreis + Servicepauschale) */
export function PriceBreakdown({ total }: { total: number }) {
  const { serviceFee } = useFees();
  const courier = Math.max(0, Math.round((total - serviceFee) * 100) / 100);
  if (total <= 0) return ( // Nachbarschaftshilfe: kostenlos, keine Pauschale
    <View style={{ gap: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
      <Line label="Nachbarschaftshilfe" value={money(0)} strong />
      <T size={12.5} color={C.muted}>Keine Servicepauschale, keine Zahlung. Nach der Lieferung kannst du ein freiwilliges Trinkgeld geben – es geht zu 100 % an den Kurier.</T>
    </View>
  );
  return (
    <View accessibilityLabel={`Preis des Kuriers ${money(courier)}, Servicepauschale ${money(serviceFee)}, Gesamtpreis ${money(total)}`}
      style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
      <Line label="Preis des Kuriers" value={money(courier)} />
      <Line label="Servicepauschale BringMove" value={money(serviceFee)} />
      <View style={{ height: 1, backgroundColor: C.line }} />
      <Line label="Gesamtpreis (Endpreis)" value={money(total)} strong />
      <T size={12.5} color={C.muted}>Es kommen keine weiteren Kosten dazu.</T>
    </View>
  );
}

/** price = Preis, den der Kurier eingibt */
export function PayoutBreakdown({ price }: { price: number }) {
  const { commissionPercent, serviceFee } = useFees();
  const { fee, net } = payoutFor(price, commissionPercent);
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
      <Line label="Dein Preis" value={money(price)} />
      <Line label={`Vermittlungsprovision ${commissionPercent} %`} value={`− ${money(fee)}`} />
      <View style={{ height: 1, backgroundColor: C.line }} />
      <Line label="Deine Auszahlung" value={money(net)} strong />
      <T size={12.5} color={C.muted}>{`Der Kunde sieht deinen Preis zzgl. ${money(serviceFee)} Servicepauschale.`}</T>
    </View>
  );
}

export const WITHDRAWAL_TEXT = 'Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.';
export function WithdrawalCheck({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={WITHDRAWAL_TEXT}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {on && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}</View>
      <T size={13} style={{ flex: 1 }}>{WITHDRAWAL_TEXT}</T>
    </Pressable>
  );
}

/** Gründe wie REPORT_REASONS im Backend */
const REASONS: [string, string][] = [['fraud', 'Betrugsversuch (z. B. Vorkasse, fremder Bezahllink)'], ['offensive', 'Beleidigend, belästigend oder gefährlich'], ['prohibited', 'Verstoß gegen Gesetz oder Regeln (z. B. verbotene Ware)'], ['contact', 'Will außerhalb von BringMove abwickeln'], ['other', 'Sonstiges']];
export function ReportUser({ userId, orderId, name }: { userId: string; orderId?: string; name: string }) {
  const { run, busy, error } = useAction();
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [details, setDetails] = useState('');
  const send = async () => { if (await run(() => post(`/users/${userId}/report`, { reason, details, ...(orderId ? { orderId } : {}) }), { title: 'Danke – unser Team prüft die Meldung' })) { setOpen(false); setReason(''); setDetails(''); } };
  return <>
    <LinkBtn label={`${name} melden`} icon="flag" color={C.muted} size={14} onPress={() => setOpen(true)} />
    <Sheet visible={open} onClose={() => setOpen(false)} title="Nutzer oder Verstoß melden"
      actions={<><Button label="Melden" kind="danger" disabled={!reason} loading={busy} onPress={send} /><Button label="Abbrechen" kind="link" onPress={() => setOpen(false)} /></>}>
      <T size={14} color={C.muted}>Unser Team prüft jede Meldung. Die Person erfährt nicht, wer gemeldet hat.</T>
      <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline />
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}
