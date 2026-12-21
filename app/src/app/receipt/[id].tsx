/* Auftragsbeleg – Lieferpreis (direkt an den Kurier) und Servicegebühr (an BringMove) getrennt. Frühere Aufträge: Gesamtpreis, Provision, Verdienst. Keine Rechnung. */
import { Logo } from '@/components/Start';
import { Platform, Share, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type Receipt } from '@/lib/api';
import { dmy, isoToDmy, money } from '@/lib/format';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
    <T size={15} color={strong ? C.navy : C.muted} w={strong ? 'bold' : 'regular'} style={{ flexShrink: 1 }}>{label}</T>
    <T size={15} color={C.navy} w={strong ? 'bold' : 'semibold'} style={{ textAlign: 'right', flexShrink: 1 }}>{value}</T>
  </View>;
}

function asText(r: Receipt) {
  const lines = [`BringMove – Beleg ${r.number}`, `Zugestellt am ${dmy(r.deliveredAt)}`, '',
    `${r.service.title} (${r.service.category}, Größe ${r.service.size}${r.service.helpers ? `, inkl. ${r.service.helpers} Helfer` : ''})`, `${r.service.from} → ${r.service.to}`, `Termin: ${isoToDmy(r.service.date)}, ${r.service.slot}`, '',
    `Anbieter: ${r.provider.name}${r.provider.company?.address ? `, ${r.provider.company.address}` : ''}`, `Kunde: ${r.customer.name}`, '',
    ...(r.settlement === 'direct' ? [`Lieferpreis, direkt an den Kurier: ${money(r.deliveryPrice ?? 0)}`, ...(r.role === 'customer' ? [`Servicegebühr BringMove: ${money(r.serviceFee ?? 0)}`, `Gesamtkosten: ${money(r.price)}`] : [])]
      : [`Auftragspreis: ${money(r.price)}${r.serviceFee ? ` (inkl. ${money(r.serviceFee)} Servicepauschale)` : ''}`])];
  if (r.tip) lines.push(`Trinkgeld (100 % an den Kurier): ${money(r.tip)}`);
  if (r.payment) lines.push(`${r.payment.test ? 'Zahlung (Testmodus)' : 'Zahlung'}: ${r.payment.label}`);
  if (r.role === 'provider' && r.settlement !== 'direct') lines.push(`Vermittlungsprovision (${r.feePercent} %): −${money(r.fee)}`, `Dein Verdienst: ${money(r.net)}`);
  for (const x of r.refunds ?? []) lines.push(`Erstattung am ${dmy(x.at)}: −${money(x.amount)} (Verantwortung: ${x.liability})${x.claim ? `, Rückforderung ${money(x.claim.amount)}: ${x.claim.status}` : ''}`);
  if (r.refunds?.length && r.role === 'customer') lines.push(`Bezahlt nach Erstattung: ${money(r.paidNet)}`);
  if (r.current) lines.push(`Provision nach Erstattung: −${money(r.current.fee)}`, `Dein Verdienst nach Erstattung: ${money(r.current.net)}${r.current.inReview ? ` (${money(r.current.inReview)} in Prüfung)` : ''}`);
  lines.push('', r.note);
  return lines.join('\n');
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['receipt', id], queryFn: () => get<Receipt>(`/orders/${id}/receipt`) });
  if (q.error) return <Screen header={<HeaderSub title="Beleg" />}><Info tone="grey">{(q.error as Error).message}</Info></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Beleg" />}><Loading /></Screen>;
  const r = q.data, s = r.service;
  const share = () => Platform.OS === 'web' ? (globalThis as any).print?.() : Share.share({ message: asText(r), title: `Beleg ${r.number}` }).catch(() => {});
  return (
    <Screen header={<HeaderSub title="Beleg" sub={r.number} />}>
      <Card padded style={{ gap: 2 }}>
        <View style={{ marginBottom: 4 }}><Logo height={30} /></View>
        <T size={13} color={C.muted}>Beleg {r.number} · zugestellt am {dmy(r.deliveredAt)}</T>
        <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
        <T w="bold" size={17} color={C.navy}>{s.title}</T>
        <T size={14} color={C.muted}>{s.category} · Größe {s.size}{s.helpers ? ` · inkl. ${s.helpers} Helfer` : ''}</T>
        <T size={14} color={C.muted}>{s.from} → {s.to}</T>
        <T size={14} color={C.muted}>Termin: {isoToDmy(s.date)}, {s.slot} Uhr</T>
        <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
        <Line label="Anbieter" value={r.provider.name} />
        {r.provider.company?.address ? <Line label="Anschrift" value={r.provider.company.address} /> : null}
        {r.provider.company?.vatId ? <Line label="USt-IdNr." value={r.provider.company.vatId} /> : null}
        <Line label="Kunde" value={r.customer.name} />
        <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
        {r.settlement === 'direct' ? <>
          <Line label="Lieferpreis, direkt an den Kurier" value={money(r.deliveryPrice ?? 0)} strong={r.role === 'provider'} />
          {r.role === 'customer' && <><Line label="Servicegebühr BringMove" value={money(r.serviceFee ?? 0)} /><Line label="Gesamtkosten" value={money(r.price)} strong /></>}
        </> : <>
          <Line label="Auftragspreis" value={money(r.price)} strong={r.role === 'customer'} />
          {!!r.serviceFee && <T size={13} color={C.muted}>inkl. {money(r.serviceFee)} Servicepauschale</T>}
        </>}
        {r.payment && <Line label={`${r.settlement === 'direct' ? 'Servicegebühr' : 'Zahlung'}${r.payment.test ? ' (Testmodus)' : ''}`} value={r.payment.label} />}
        {!!r.tip && <Line label="Trinkgeld (100 % an den Kurier)" value={money(r.tip)} />}
        {r.role === 'provider' && r.settlement !== 'direct' && <>
          <Line label={`Vermittlungsprovision (${r.feePercent} %)`} value={`−${money(r.fee)}`} />
          <Line label="Dein Verdienst" value={money(r.net)} strong={!r.current} />
        </>}
        {!!r.refunds?.length && <>
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
          {r.refunds.map((x, i) => <View key={i}>
            <Line label={`Erstattung am ${dmy(x.at)}`} value={`−${money(x.amount)}`} />
            <T size={13} color={C.muted}>Verantwortung: {x.liability}{x.claim ? ` · Rückforderung ${money(x.claim.amount)}: ${x.claim.status}` : ''}</T>
          </View>)}
          {r.role === 'customer' && r.paidNet != null && <Line label="Bezahlt nach Erstattung" value={money(r.paidNet)} strong />}
          {r.current && <>
            <Line label="Provision nach Erstattung" value={`−${money(r.current.fee)}`} />
            <Line label="Dein Verdienst nach Erstattung" value={money(r.current.net)} strong />
            {r.current.inReview > 0 && <T size={13} color={C.orange}>{money(r.current.inReview)} werden geprüft – du kannst unter „Verdienst“ widersprechen.</T>}
          </>}
        </>}
      </Card>
      <Info tone="grey">{r.note}</Info>
      <Button label={Platform.OS === 'web' ? 'Drucken / als PDF speichern' : 'Beleg teilen'} kind="outline" onPress={share} />
    </Screen>
  );
}
