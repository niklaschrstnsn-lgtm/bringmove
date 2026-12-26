/* Kaufbeleg im Marktplatz – für Käufer und Verkäufer. Keine Rechnung im steuerlichen Sinn. */
import { withAccount } from '@/components/NeedAccount';
import { Platform, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Info, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type PurchaseReceipt } from '@/lib/api';
import { dmy, money } from '@/lib/format';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
    <T size={15} color={strong ? C.navy : C.muted} w={strong ? 'bold' : 'regular'} style={{ flexShrink: 1 }}>{label}</T>
    <T size={15} color={C.navy} w={strong ? 'bold' : 'semibold'} style={{ textAlign: 'right', flexShrink: 1 }}>{value}</T>
  </View>;
}
const amount = (n: number) => n < 0 ? `−${money(-n)}` : money(n);
const asText = (r: PurchaseReceipt) => [
  `BringMove – Kaufbeleg ${r.number}`, `Datum: ${dmy(r.at)}`, '',
  `Artikel: „${r.itemTitle}“`, `Verkäufer: ${r.seller}`, `Käufer: ${r.buyer}`, `Übergabe: ${r.handover}`, `Zahlung: ${r.payment}`, '',
  ...r.lines.map(l => `${l.label}: ${amount(l.amount)}`), `Gesamt: ${money(r.total)}${r.test ? ' (Testzahlung)' : ''}`,
  ...(r.refunded ? [`Erstattet: ${money(r.refunded)}${r.refundedAt ? ` am ${dmy(r.refundedAt)}` : ''}`] : []),
  ...(r.paidOut ? [`An dich ausgezahlt: ${money(r.paidOut.amount)} am ${dmy(r.paidOut.at)}`] : []), '', r.note,
].join('\n');

function PurchaseReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['purchase-receipt', id], queryFn: () => get<PurchaseReceipt>(`/market/purchases/${id}/receipt`) });
  if (q.isError) return <Screen header={<HeaderSub title="Kaufbeleg" />}><Info tone="grey">{q.error instanceof Error ? q.error.message : 'Beleg nicht gefunden.'}</Info></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Kaufbeleg" />}><Loading /></Screen>;
  const r = q.data;
  const share = async () => {
    const text = asText(r);
    if (Platform.OS === 'web') { try { await navigator.clipboard.writeText(text); } catch { /* Zwischenablage nicht verfügbar */ } return; }
    await Share.share({ message: text });
  };
  return (
    <Screen header={<HeaderSub title="Kaufbeleg" sub={r.number} />} footer={<Button label={Platform.OS === 'web' ? 'Beleg kopieren' : 'Beleg teilen'} kind="outline" onPress={share} />}>
      {r.test && <Info><T size={15}><T w="semibold" size={15}>Testzahlung:</T> Für diesen Kauf ist kein echtes Geld geflossen.</T></Info>}
      <Card padded style={{ gap: 2 }}>
        <T w="bold" size={18} color={C.navy}>{r.itemTitle}</T>
        <Line label="Datum" value={dmy(r.at)} />
        <Line label="Verkäufer" value={r.seller} />
        <Line label="Käufer" value={r.buyer} />
        <Line label="Übergabe" value={r.handover} />
        <Line label="Zahlung" value={r.payment} />
      </Card>
      <Card padded style={{ gap: 2 }}>
        {r.lines.map((l, n) => <Line key={n} label={l.label} value={amount(l.amount)} />)}
        <Line label={r.refunded > 0 ? 'Nach Erstattung' : r.role === 'seller' ? 'Dein Erlös' : 'Gesamt'} value={money(r.total)} strong />
        {r.refunded > 0 && <Line label={`Erstattet${r.refundedAt ? ` am ${dmy(r.refundedAt)}` : ''}`} value={money(r.refunded)} />}
        {r.paidOut && <Line label={`Ausgezahlt am ${dmy(r.paidOut.at)}`} value={money(r.paidOut.amount)} />}
      </Card>
      <T size={13} color={C.muted}>{r.note}</T>
      <LinkBtn label="Zum Kauf" onPress={() => router.push(`/market/purchase/${id}`)} />
    </Screen>
  );
}

export default withAccount('Kaufbeleg', 'Belege sehen nur Käufer und Verkäufer.', PurchaseReceiptScreen);
