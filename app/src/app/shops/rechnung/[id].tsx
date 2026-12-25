/* Rechnung zu einem per Überweisung bezahlten Laden-Abo (Backend: planorders.ts) oder einer Anzeige (art=anzeige, bizads.ts). Alle Angaben kommen vom Server und ändern sich nach der Zahlung nicht mehr. */
import { Platform, Share, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { dmy, money } from '@/lib/format';
import type { PlanInvoice } from '@/lib/shops';

const Line = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}><T size={15} color={bold ? C.navy : C.navySoft} w={bold ? 'bold' : 'regular'} style={{ flexShrink: 1 }}>{k}</T><T size={15} w={bold ? 'bold' : 'medium'} color={C.navy} style={{ textAlign: 'right', flexShrink: 1 }}>{v}</T></View>;
const Rule = () => <View style={{ height: 1, backgroundColor: C.line, marginVertical: 10 }} />;
const rows = (r: PlanInvoice): [string, string][] => [[r.label, money(r.amount + r.credit)], ...(r.credit ? [['Rest deines Abos', `– ${money(r.credit)}`] as [string, string]] : []),
  ...(r.vatRate ? [['Nettobetrag', money(r.net)], [`Umsatzsteuer ${String(r.vatRate).replace('.', ',')} %`, money(r.vat)]] as [string, string][] : [])];
const asText = (r: PlanInvoice) => [`Rechnung ${r.number}`, `Datum: ${dmy(r.at)}`, '', r.seller.name, r.seller.address, `Steuernummer: ${r.seller.taxId}`, '', `An: ${r.buyer.name}, ${r.buyer.address}`, '', `Leistungszeitraum: ${dmy(r.from)} bis ${dmy(r.to)}`,
  ...rows(r).map(([k, v]) => `${k}: ${v}`), `Rechnungsbetrag: ${money(r.amount)}`, ...(r.note ? [r.note] : []), `Bezahlt am ${dmy(r.paidAt)} per Überweisung (${r.code}).`].join('\n');

export default function InvoiceScreen() {
  const { id, art } = useLocalSearchParams<{ id: string; art?: string }>();
  const q = useQuery({ queryKey: ['plan-invoice', id], queryFn: () => get<PlanInvoice>(art === 'anzeige' ? `/biz-ads/invoices/${id}` : `/shop/invoices/${id}`) });
  const header = <HeaderSub title="Rechnung" sub={q.data?.number} />;
  if (q.error) return <Screen header={header}><Info tone="grey">{(q.error as Error).message}</Info></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const r = q.data;
  return (
    <Screen header={header}>
      <View style={{ paddingVertical: 6 }}>
        <Logo height={30} />
        <View style={{ marginTop: 14 }}><T size={15} w="medium" color={C.navy}>{r.seller.name}</T><T size={14} color={C.muted}>{r.seller.address}</T><T size={14} color={C.muted}>Steuernummer {r.seller.taxId}</T></View>
        <Rule />
        <T size={14} color={C.muted}>Rechnung an</T><T size={15} w="medium" color={C.navy}>{r.buyer.name}</T><T size={14} color={C.muted}>{r.buyer.address}</T>
        <Rule />
        <Line k="Rechnungsnummer" v={r.number} /><Line k="Rechnungsdatum" v={dmy(r.at)} /><Line k="Leistungszeitraum" v={`${dmy(r.from)} bis ${dmy(r.to)}`} />
        <Rule />
        {rows(r).map(([k, v]) => <Line key={k} k={k} v={v} />)}
        <Line k="Rechnungsbetrag" v={money(r.amount)} bold />
        {r.note && <T size={14} color={C.muted} style={{ marginTop: 6 }}>{r.note}</T>}
        <T size={14} color={C.muted} style={{ marginTop: 6 }}>{`Bezahlt am ${dmy(r.paidAt)} per Überweisung, Verwendungszweck ${r.code}.`}</T>
      </View>
      <Button label={Platform.OS === 'web' ? 'Drucken / als PDF speichern' : 'Rechnung teilen'} kind="outline" onPress={() => Platform.OS === 'web' ? (globalThis as any).print?.() : Share.share({ message: asText(r), title: `Rechnung ${r.number}` }).catch(() => {})} />
    </Screen>
  );
}
