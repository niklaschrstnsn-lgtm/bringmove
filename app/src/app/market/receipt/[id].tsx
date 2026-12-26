/* Beleg für gekaufte Werbung (Hochschieben, Hervorheben, Top-Anzeige). Keine Rechnung im steuerlichen Sinn. */
import { withAccount } from '@/components/NeedAccount';
import { Platform, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Info, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type PromotionReceipt } from '@/lib/api';
import { dmy, money } from '@/lib/format';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
    <T size={15} color={strong ? C.navy : C.muted} w={strong ? 'bold' : 'regular'} style={{ flexShrink: 1 }}>{label}</T>
    <T size={15} color={C.navy} w={strong ? 'bold' : 'semibold'} style={{ textAlign: 'right', flexShrink: 1 }}>{value}</T>
  </View>;
}
const asText = (r: PromotionReceipt) => [
  `BringMove – Beleg ${r.number}`, `Gekauft am ${dmy(r.at)} von ${r.customer}`, '',
  `${r.label} für „${r.itemTitle}“${r.until ? ` (bis ${dmy(r.until)})` : ''}`, `Betrag: ${money(r.amount)}${r.test ? ' (Testzahlung)' : ''}`,
  ...(r.refunded ? [`Erstattet: ${money(r.refunded)}${r.refundedAt ? ` am ${dmy(r.refundedAt)}` : ''}`] : []), '', r.note,
].join('\n');

function PromotionReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['promo-receipt', id], queryFn: () => get<PromotionReceipt>(`/market/promotions/${id}/receipt`) });
  if (q.isError) return <Screen header={<HeaderSub title="Beleg" />}><Info tone="grey">{q.error instanceof Error ? q.error.message : 'Beleg nicht gefunden.'}</Info></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Beleg" />}><Loading /></Screen>;
  const r = q.data;
  const share = async () => {
    const text = asText(r);
    if (Platform.OS === 'web') { try { await navigator.clipboard.writeText(text); } catch { /* Zwischenablage nicht verfügbar */ } return; }
    await Share.share({ message: text });
  };
  return (
    <Screen header={<HeaderSub title="Beleg" sub={r.number} />} footer={<Button label={Platform.OS === 'web' ? 'Beleg kopieren' : 'Beleg teilen'} kind="outline" onPress={share} />}>
      {r.test && <Info><T size={15}><T w="semibold" size={15}>Testzahlung:</T> Für diesen Kauf wurde kein echtes Geld abgebucht.</T></Info>}
      <Card padded style={{ gap: 2 }}>
        <T w="bold" size={18} color={C.navy}>{r.label}</T>
        <Line label="Inserat" value={r.itemTitle} />
        <Line label="Gekauft am" value={dmy(r.at)} />
        {r.until ? <Line label="Läuft bis" value={dmy(r.until)} /> : <Line label="Wirkung" value="sofort (einmalig)" />}
        <Line label="Gekauft von" value={r.customer} />
        <Line label="Betrag" value={money(r.amount)} strong />
        {r.refunded > 0 && <Line label={`Erstattet${r.refundedAt ? ` am ${dmy(r.refundedAt)}` : ''}`} value={`−${money(r.refunded)}`} />}
        {r.refunded > 0 && <Line label="Bezahlt insgesamt" value={money(r.amount - r.refunded)} strong />}
      </Card>
      <T size={13} color={C.muted}>{r.note}</T>
      <LinkBtn label="Zum Inserat" onPress={() => router.push(`/market/item/${r.itemId}`)} />
    </Screen>
  );
}

export default withAccount('Beleg', 'Belege sind nur in deinem Konto zu sehen.', PromotionReceiptScreen);
