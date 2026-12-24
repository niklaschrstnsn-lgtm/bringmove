/* Laden-Abo (Aussehen nach den Bildern des Eigentümers, 24.12.2026: immer ein Tarif, oben umschalten): Tarife ansehen, buchen, wechseln, kündigen (Backend: shopplans.ts). Bei Zahlung per Überweisung (plans.transfer, planorders.ts): bestellen, überweisen, verlängern, Rechnungen. Solange der Zahlungsanbieter im Testmodus ist, fließt kein Geld. */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, ErrorText, HeaderSub, Icon, LinkBtn, Loading, Screen, Sheet, T } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { ShopsSoon } from '@/components/ShopParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy, money } from '@/lib/format';
import { shopsLive, type Interval, type MyShop, type Plan, type PlanId, type PlanQuote, type Plans, type Subscription } from '@/lib/shops';

const per = (i: Interval) => i === 'year' ? 'im Jahr' : 'im Monat';
function status(s: Subscription) {
  if (!s.endsAt) return 'Dauerhaft kostenlos.';
  const end = dmy(s.endsAt);
  if (s.next) return `Ab dem ${end} läuft dein Laden mit ${s.next.name}.`;
  if (s.interval === 'grant') return `Kostenloser Test bis zum ${end}. Danach geht es mit Kostenlos weiter, es entstehen keine Kosten.`;
  if (s.transfer) return `Bezahlt bis zum ${end}. Es verlängert sich nicht von selbst.${s.extend ? ' Verlängern kannst du jetzt.' : ''}`;
  return s.cancelled ? `Gekündigt. Läuft noch bis zum ${end}, danach mit Kostenlos.` : `Verlängert sich am ${end} um ${s.interval === 'year' ? 'ein Jahr' : 'einen Monat'}. Du kannst bis dahin kündigen.`;
}
/** Preis wie in der Vorlage: volle Euro ohne „,00“ */
const euro = (n: number) => Number.isInteger(n) ? `${n.toLocaleString('de-DE')}\u00a0€` : money(n);
const PHOTOS: Record<PlanId, number> = { free: require('@/assets/images/brand/abo-kostenlos.jpg'), plus: require('@/assets/images/brand/abo-plus.jpg'), business: require('@/assets/images/brand/abo-business.jpg') };
/** Umschalter wie in der Vorlage: feiner Rand, Auswahl blau gefüllt */
function Pills<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.lineStrong, borderRadius: 999 }}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label}
      style={{ flex: 1, minHeight: 44, margin: -1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? C.blue : 'transparent' }}>
      <T w="semibold" size={15} color={on ? '#fff' : C.muted} center>{o.label}</T></Pressable>; })}</View>;
}
const Line = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T color={bold ? C.navy : C.navySoft} w={bold ? 'bold' : 'regular'}>{k}</T><T w={bold ? 'bold' : 'medium'} color={C.navy}>{v}</T></View>;

function PlanPage() {
  const { token } = useSession(), { run, busy, error, setError } = useAction();
  const plans = useQuery({ queryKey: ['shop-plans'], queryFn: () => get<Plans>('/shop/plans') });
  const mine = useQuery({ queryKey: ['shop-mine'], queryFn: () => get<MyShop>('/shop/mine'), enabled: !!token });
  const [interval, setInt] = useState<Interval>('month'), [q, setQ] = useState<PlanQuote | null>(null), [stop, setStop] = useState(false), [tab, setTab] = useState<PlanId | null>(null);
  const header = <HeaderSub title="Dein Abo" />;
  if (plans.isError || mine.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (!plans.data || (token && !mine.data)) return <Screen header={header}><Loading /></Screen>;
  const p = plans.data, x = mine.data?.extras, sub = x?.plan, owner = !!mine.data?.owner, name = (id: string) => p.plans.find(k => k.id === id)!.name;
  const choose = async (k: Plan) => { setError(null); const r = await run(() => post<PlanQuote>('/shop/plan', { plan: k.id, interval, quote: true })); if (r) setQ(r); };
  const book = async () => { if (q && await run(() => post('/shop/plan', { plan: q.plan, interval: q.interval, amount: q.amount, confirm: true }), { title: q.kind !== 'keep' && p.transfer && q.amount > 0 ? 'Bestellt. Jetzt überweisen' : q.kind === 'keep' ? 'Dein Abo läuft weiter' : q.kind === 'later' ? 'Wechsel vorgemerkt' : `${name(q.plan)} ist aktiv` })) setQ(null); };
  const dropOrder = () => run(() => post('/shop/plan/order/cancel', {}), { title: 'Bestellung zurückgezogen' });
  const cancel = async () => { if (await run(() => post('/shop/plan/cancel', {}), { title: 'Abo gekündigt' })) setStop(false); };
  const running = sub?.plan ?? 'free', k = p.plans.find(z => z.id === (tab ?? (running === 'free' ? 'plus' : running)))!, paid = k.id !== 'free', mineNow = k.id === running && !!x; // ohne eigenen Tarif zuerst Plus zeigen
  const extend = mineNow && paid && !!sub?.extend, order = owner ? sub?.order : null;
  const on = mineNow && !extend && (!paid || !!sub?.transfer || (sub?.interval === interval && !sub.cancelled && !sub.next)), price = paid && interval === 'year' ? k.year : k.month;
  const canStop = owner && !!sub?.interval && !sub.transfer && !sub.cancelled && (sub.interval !== 'grant' || !!sub.next), askStop = () => { setError(null); setStop(true); };
  const big = (label: string, onPress: () => void, kind: 'primary' | 'outline' = 'primary') => <Button label={label} kind={kind} loading={busy && !q && !stop} onPress={onPress} style={{ borderRadius: 999, minHeight: 54 }} />;
  const note = (t: string) => <T size={14} color={C.navySoft} center>{t}</T>;
  const footer = !x ? <>{big(paid ? 'Zuerst Laden anlegen' : 'Kostenlos starten', () => router.push('/shops/mine' as any))}{note(paid ? 'Danach kannst du das Abo wählen' : 'Keine Kosten, kein Ablaufdatum')}</>
    : on ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 }}><Icon name="checkCircle" size={20} color={C.blue} /><T w="semibold" color={C.blue}>Dein aktueller Tarif</T></View>
    : !owner ? note('Das Abo kann nur die Inhaberin oder der Inhaber ändern.')
    : !paid ? canStop && sub?.interval !== 'grant' ? <>{big('Zu Kostenlos wechseln', askStop, 'outline')}{note('Dein Abo läuft bis zum bezahlten Ende weiter')}</> : note(sub?.endsAt ? `Ab dem ${dmy(sub.endsAt)} geht es ${sub.next ? `mit ${sub.next.name}` : 'mit Kostenlos'} weiter.` : 'Keine Kosten, kein Ablaufdatum')
    : order ? note(`Offene Bestellung: Bitte überweise ${money(order.amount)} mit dem Verwendungszweck ${order.code}.`)
    : !p.bookable ? note('Abos können noch nicht gebucht werden.')
    : <>{big(extend ? `${k.name} verlängern` : mineNow && sub?.cancelled ? `${k.name} weiterlaufen lassen` : `${k.name} wählen`, () => void choose(k))}{note(p.transfer ? 'Bezahlung per Überweisung, keine automatische Verlängerung' : interval === 'year' ? 'Kündbar zum Ende des bezahlten Jahres' : 'Monatlich kündbar zum Ende des bezahlten Zeitraums')}</>;
  return (
    <Screen header={header} footer={footer} gap={16} onRefresh={() => { void plans.refetch(); void mine.refetch(); }} refreshing={mine.isRefetching}>
      <Pills options={p.plans.map(z => ({ value: z.id, label: z.name }))} value={k.id} onChange={v => { setError(null); setTab(v); }} />
      <View style={{ width: '100%', aspectRatio: 774 / 334, borderRadius: 12, overflow: 'hidden', backgroundColor: C.soft2 }} importantForAccessibility="no-hide-descendants" aria-hidden>
        {p.plans.map(z => <Image key={z.id} source={PHOTOS[z.id]} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: z.id === k.id ? 1 : 0 }} />)}
      </View>
      <View style={{ gap: 2 }}><T w="bold" size={28} color={C.navy} accessibilityRole="header">{k.name}{mineNow && sub?.interval === 'grant' ? ' (Test)' : ''}</T><T size={17} color={C.muted}>{k.text}</T></View>
      {mineNow && paid && sub && <T w="medium" color={C.blue}>{status(sub)}</T>}
      {order && <View accessibilityLabel="Offene Überweisung" style={{ gap: 8, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.lineStrong }}>
        <T w="bold" size={18} color={C.navy}>Bitte überweisen</T>
        <T color={C.navySoft}>{`${order.label}. Sobald dein Geld bei uns angekommen ist, schalten wir das Abo frei und du bekommst die Rechnung.`}</T>
        <Line k="Betrag" v={money(order.amount)} bold /><Line k="Empfänger" v={order.pay.name} /><Line k="IBAN" v={order.pay.iban} /><Line k="Verwendungszweck" v={order.code} bold /><Line k="Bitte bis" v={dmy(order.dueAt)} />
        <LinkBtn label="Bestellung zurückziehen" size={14.5} color={C.muted} onPress={() => void dropOrder()} />
      </View>}
      {paid && <Pills options={[{ value: 'month', label: 'Monatlich' }, { value: 'year', label: 'Jährlich' }]} value={interval} onChange={setInt} />}
      <View style={{ gap: 2 }}>
        {price == null ? <T w="bold" size={20} color={C.navy}>Preis noch offen</T> : <T w="bold" size={30} color={C.navy}>{euro(price)}{paid && <T w="bold" size={19} color={C.navy}> {per(interval)}</T>}</T>}
        {paid && k.year != null && k.month != null && <T color={C.muted}>{interval === 'month' ? `oder ${euro(k.year)} im Jahr` : `Das sind ${money(Math.round(k.year / 12 * 100) / 100)} im Monat${k.saving ? `, ${money(k.saving)} weniger im Jahr` : ''}.`}</T>}
      </View>
      <View>{k.features.map((f, i) => <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.lineStrong }}><Icon name={(k.icons?.[i] ?? 'check') as IconName} size={24} color={C.blue} strokeWidth={1.8} /><T size={16} color={C.navy} style={{ flex: 1 }}>{f}</T></View>)}</View>
      {!q && !stop && <ErrorText>{error}</ErrorText>}
      {p.bookable && p.test && <T size={14} color={C.muted}>Testmodus: Du kannst alles ausprobieren, es wird kein Geld abgebucht.</T>}
      {paid && <T size={14} color={C.muted}>Ein Abo ändert nichts an der Reihenfolge der Läden. Werbeplätze stehen getrennt und heißen „Anzeige“.</T>}
      {!!sub?.invoices?.length && <View style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>Rechnungen</T>{sub.invoices.map(z => <Pressable key={z.id} accessibilityRole="button" accessibilityLabel={`Rechnung ${z.number}`} onPress={() => router.push(`/shops/rechnung/${z.id}` as any)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderTopWidth: 1, borderTopColor: C.line }}><View style={{ flex: 1 }}><T w="medium" color={C.navy}>{z.label}</T><T size={13.5} color={C.muted}>{z.number}, {dmy(z.at)}</T></View><T w="medium" color={C.navy}>{money(z.amount)}</T><Icon name="right" size={18} /></Pressable>)}</View>}
      {mineNow && !sub?.invoices?.length && !!sub?.payments.length && <View style={{ gap: 8 }}><T w="bold" size={17} color={C.navy}>Zahlungen</T>{sub.payments.map(z => <View key={z.id} style={{ gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}><Line k={z.label} v={money(z.amount)} /><T size={13.5} color={C.muted}>{dmy(z.from)} bis {dmy(z.to)}{z.credit ? `, ${money(z.credit)} angerechnet` : ''}{z.test ? ' · Testzahlung' : ''}</T></View>)}</View>}
      {mineNow && paid && canStop && <LinkBtn label={sub?.interval === 'grant' ? 'Gebuchten Wechsel zurücknehmen' : 'Abo kündigen'} size={14.5} color={C.muted} onPress={askStop} />}

      <Sheet visible={!!q} onClose={() => setQ(null)} title={q ? `${name(q.plan)} ${q.kind === 'keep' ? 'behalten' : p.transfer ? 'bestellen' : 'buchen'}` : ''} actions={<Button label={q?.kind === 'keep' ? 'Abo behalten' : p.test ? 'Testweise buchen' : p.transfer ? 'Zahlungspflichtig bestellen' : 'Zahlungspflichtig buchen'} loading={busy} onPress={book} />}>
        {q && q.kind !== 'keep' && <View style={{ gap: 8 }}><Line k={`${name(q.plan)}, ${q.interval === 'year' ? 'ein Jahr' : 'ein Monat'}`} v={money(q.price)} />
          {q.credit > 0 && <Line k="Rest deines Abos" v={`– ${money(q.credit)}`} />}
          <Line k={p.transfer ? 'Zu überweisen' : q.kind === 'now' ? 'Heute zu zahlen' : `Zu zahlen am ${dmy(q.startsAt)}`} v={money(q.amount)} bold /></View>}
        {q && <T color={C.navySoft}>{q.kind === 'keep' ? 'Deine Kündigung oder dein geplanter Wechsel wird zurückgenommen. Heute zahlst du nichts.' : p.transfer ? `${q.amount > 0 ? 'Nach der Bestellung zeigen wir dir unsere Bankverbindung. ' : ''}${q.kind === 'later' ? `Der neue Zeitraum beginnt am ${dmy(q.startsAt)}` : q.amount > 0 ? 'Das Abo startet, sobald dein Geld bei uns angekommen ist,' : 'Das Abo startet sofort'} und läuft ${q.interval === 'year' ? 'ein Jahr' : 'einen Monat'}. Danach endet es von selbst, wenn du nicht verlängerst.`
          : `${q.kind === 'now' ? 'Startet sofort und läuft' : 'Startet nach deinem laufenden Zeitraum und läuft'} bis zum ${dmy(q.endsAt)}. Danach verlängert es sich um ${q.interval === 'year' ? 'ein Jahr' : 'einen Monat'} für ${money(q.price)}, bis du kündigst.`}</T>}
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
