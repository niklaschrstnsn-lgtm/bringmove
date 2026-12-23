/* Laden-Abo: Tarife vergleichen, buchen, wechseln, kündigen (Backend: shopplans.ts). Solange der Zahlungsanbieter im Testmodus ist, fließt kein Geld. */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, ErrorText, HeaderSub, Icon, Info, LinkBtn, Loading, Screen, Segmented, Sheet, T } from '@/components/ui';
import { ShopsSoon } from '@/components/ShopParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy, money } from '@/lib/format';
import { shopsLive, type Interval, type MyShop, type Plan, type PlanQuote, type Plans, type Subscription } from '@/lib/shops';

const per = (i: Interval) => i === 'year' ? 'im Jahr' : 'im Monat';
function status(s: Subscription) {
  if (!s.endsAt) return 'Dauerhaft kostenlos.';
  const end = dmy(s.endsAt);
  if (s.next) return `Ab dem ${end} läuft dein Laden mit ${s.next.name}.`;
  if (s.interval === 'grant') return `Kostenloser Test bis zum ${end}. Danach geht es mit Kostenlos weiter, es entstehen keine Kosten.`;
  return s.cancelled ? `Gekündigt. Läuft noch bis zum ${end}, danach mit Kostenlos.` : `Verlängert sich am ${end} um ${s.interval === 'year' ? 'ein Jahr' : 'einen Monat'}. Du kannst bis dahin kündigen.`;
}
const Line = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T color={bold ? C.navy : C.navySoft} w={bold ? 'bold' : 'regular'}>{k}</T><T w={bold ? 'bold' : 'medium'} color={C.navy}>{v}</T></View>;

function PlanPage() {
  const { token } = useSession(), { run, busy, error, setError } = useAction();
  const plans = useQuery({ queryKey: ['shop-plans'], queryFn: () => get<Plans>('/shop/plans') });
  const mine = useQuery({ queryKey: ['shop-mine'], queryFn: () => get<MyShop>('/shop/mine'), enabled: !!token });
  const [interval, setInt] = useState<Interval>('month'), [q, setQ] = useState<PlanQuote | null>(null), [stop, setStop] = useState(false);
  const header = <HeaderSub title="Dein Abo" />;
  if (plans.isError || mine.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (!plans.data || (token && !mine.data)) return <Screen header={header}><Loading /></Screen>;
  const p = plans.data, x = mine.data?.extras, sub = x?.plan, owner = !!mine.data?.owner, name = (id: string) => p.plans.find(k => k.id === id)!.name;
  const choose = async (k: Plan) => { setError(null); const r = await run(() => post<PlanQuote>('/shop/plan', { plan: k.id, interval, quote: true })); if (r) setQ(r); };
  const book = async () => { if (q && await run(() => post('/shop/plan', { plan: q.plan, interval: q.interval, amount: q.amount, confirm: true }), { title: q.kind === 'keep' ? 'Dein Abo läuft weiter' : q.kind === 'later' ? 'Wechsel vorgemerkt' : `${name(q.plan)} ist aktiv` })) setQ(null); };
  const cancel = async () => { if (await run(() => post('/shop/plan/cancel', {}), { title: 'Abo gekündigt' })) setStop(false); };
  const current = (k: Plan) => k.id === (sub?.plan ?? 'free') && (k.id === 'free' || (sub?.interval === interval && !sub.cancelled && !sub.next));
  return (
    <Screen header={header} onRefresh={() => { void plans.refetch(); void mine.refetch(); }} refreshing={mine.isRefetching}>
      {sub && <View style={{ gap: 4 }}><T w="bold" size={19} color={C.navy}>{sub.name}{sub.interval === 'grant' ? ' (Test)' : ''}</T><T color={C.muted}>{status(sub)}</T></View>}
      {p.bookable ? p.test && <Info>Testmodus: Du kannst alles ausprobieren, es wird kein Geld abgebucht.</Info> : <Info>Abos können noch nicht gebucht werden. Mit Kostenlos kannst du sofort starten.</Info>}
      <Segmented options={[{ value: 'month', label: 'Monatlich' }, { value: 'year', label: 'Jährlich' }]} value={interval} onChange={setInt} />
      {p.plans.map((k, i) => { const price = interval === 'year' && k.id !== 'free' ? k.year : k.month, on = current(k);
        return <View key={k.id} style={{ gap: 10, paddingTop: i ? 20 : 4, paddingBottom: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.lineStrong }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}><T w="bold" size={19} color={C.navy} accessibilityRole="header">{k.name}</T>
            {price == null ? <T color={C.muted}>Preis noch offen</T> : <T><T w="bold" size={19} color={C.navy}>{money(price)}</T>{k.id === 'free' ? '' : ` ${per(interval)}`}</T>}</View>
          {interval === 'year' && k.year != null && <T size={14} color={C.muted}>Das sind {money(Math.round(k.year / 12 * 100) / 100)} im Monat{k.saving ? `, ${money(k.saving)} weniger im Jahr` : ''}.</T>}
          <T color={C.muted}>{k.text}</T>
          {k.features.map(f => <View key={f} style={{ flexDirection: 'row', gap: 10 }}><Icon name="check" size={19} color={C.blue} /><T style={{ flex: 1 }}>{f}</T></View>)}
          {on ? <T w="semibold" color={C.blue}>Dein aktueller Tarif</T> : k.id !== 'free' && p.bookable && owner && x ? <Button label={sub?.plan === k.id && sub.cancelled ? `${k.name} weiterlaufen lassen` : `${k.name} wählen`} kind={k.id === 'plus' ? 'primary' : 'outline'} loading={busy && !q} onPress={() => void choose(k)} /> : null}
        </View>; })}
      {!x && <Button label="Zuerst Laden anlegen" kind="outline" onPress={() => router.push('/shops/mine' as any)} />}
      {!q && !stop && <ErrorText>{error}</ErrorText>}
      <T size={13} color={C.muted}>Ein Abo ändert nichts an der Reihenfolge der Läden. Werbeplätze stehen getrennt und heißen „Anzeige“.</T>
      {!!sub?.payments.length && <View style={{ gap: 8 }}><T w="bold" size={17} color={C.navy}>Zahlungen</T>{sub.payments.map(z => <View key={z.id} style={{ gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}><Line k={z.label} v={money(z.amount)} /><T size={13.5} color={C.muted}>{dmy(z.from)} bis {dmy(z.to)}{z.credit ? `, ${money(z.credit)} angerechnet` : ''}{z.test ? ' · Testzahlung' : ''}</T></View>)}</View>}
      {owner && sub?.interval && !sub.cancelled && (sub.interval !== 'grant' || sub.next) && <LinkBtn label={sub.interval === 'grant' ? 'Gebuchten Wechsel zurücknehmen' : 'Abo kündigen'} size={14.5} color={C.muted} onPress={() => { setError(null); setStop(true); }} />}

      <Sheet visible={!!q} onClose={() => setQ(null)} title={q ? `${name(q.plan)} ${q.kind === 'keep' ? 'behalten' : 'buchen'}` : ''} actions={<Button label={q?.kind === 'keep' ? 'Abo behalten' : p.test ? 'Testweise buchen' : 'Zahlungspflichtig buchen'} loading={busy} onPress={book} />}>
        {q && q.kind !== 'keep' && <View style={{ gap: 8 }}><Line k={`${name(q.plan)}, ${q.interval === 'year' ? 'ein Jahr' : 'ein Monat'}`} v={money(q.price)} />
          {q.credit > 0 && <Line k="Rest deines Abos" v={`– ${money(q.credit)}`} />}
          <Line k={q.kind === 'now' ? 'Heute zu zahlen' : `Zu zahlen am ${dmy(q.startsAt)}`} v={money(q.amount)} bold /></View>}
        {q && <T color={C.navySoft}>{q.kind === 'keep' ? 'Deine Kündigung oder dein geplanter Wechsel wird zurückgenommen. Heute zahlst du nichts.' : `${q.kind === 'now' ? 'Startet sofort und läuft' : 'Startet nach deinem laufenden Zeitraum und läuft'} bis zum ${dmy(q.endsAt)}. Danach verlängert es sich um ${q.interval === 'year' ? 'ein Jahr' : 'einen Monat'} für ${money(q.price)}, bis du kündigst.`}</T>}
        {p.test && q?.kind !== 'keep' && <T size={13.5} color={C.muted}>Testzahlung: Es wird kein Geld abgebucht.</T>}
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={stop} onClose={() => setStop(false)} title={sub?.interval === 'grant' ? 'Wechsel zurücknehmen' : 'Abo kündigen'} actions={<Button label={sub?.interval === 'grant' ? 'Zurücknehmen' : 'Jetzt kündigen'} loading={busy} onPress={cancel} />}>
        <T>{sub?.endsAt ? `Bis zum ${dmy(sub.endsAt)} bleibt alles, wie es ist. Danach läuft dein Laden mit Kostenlos weiter.` : ''}</T>
        <T color={C.muted}>Gelöscht wird nichts. Artikel über der Grenze werden pausiert, und du entscheidest, welche sichtbar sind.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </Screen>
  );
}
export default function PlanGate() { return shopsLive() ? <PlanPage /> : <ShopsSoon />; }
