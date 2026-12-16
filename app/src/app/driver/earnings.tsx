/* Verdienst & Auszahlung – Guthaben, Wochen-Diagramm, Fahrten, Auszahlungen */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Button, Card, Chip, ErrorText, Field, HeaderSub, Icon, IconFill, Info, Loading, Screen, SectionHeader, Sheet, Soft, T, Thumb } from '@/components/ui';
import { CountUp, FadeIn, GrowBar } from '@/components/anim';
import { C, F } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { get, post, type Claim, type ClaimStatus, type Earnings, type Payout } from '@/lib/api';
import { dmy, isoToDmy, money } from '@/lib/format';

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const PAYOUT_STATUS: Record<Payout['status'], { label: string; tone: 'green' | 'blue' | 'grey' | 'orange' }> = {
  requested: { label: 'Beantragt', tone: 'blue' }, processing: { label: 'In Bearbeitung', tone: 'blue' }, paid: { label: 'Überwiesen', tone: 'green' }, failed: { label: 'Fehlgeschlagen', tone: 'orange' },
};
const CLAIM_TONE: Record<ClaimStatus, 'green' | 'blue' | 'grey' | 'orange'> = {
  review: 'orange', disputed: 'blue', confirmed: 'orange', settled_order: 'grey', settled_transfer: 'green', settled_offset: 'green', waived: 'green',
};
const OFFSET_TEXT = 'Ich stimme zu, dass diese Rückforderung mit meiner nächsten Auszahlung verrechnet wird. Diese Zustimmung gilt nur für diese eine Forderung.';

/** Rückforderung nach einer Erstattung: Begründung, Stand und die Wege des Fahrers (Widerspruch, Überweisung, Verrechnung nur mit Zustimmung) */
function ClaimCard({ c, onDispute, onOffset }: { c: Claim; onDispute: () => void; onOffset: () => void }) {
  const canDispute = c.status === 'review' || (c.status === 'confirmed' && !c.offsetConsentAt);
  return (
    <Card padded style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><T w="bold" color={C.navy}>{c.title}</T><T size={13} color={C.muted}>Rückforderung {money(c.amount)} · {dmy(c.createdAt)}</T></View>
        <Chip label={c.statusLabel} tone={CLAIM_TONE[c.status]} dot={['review', 'disputed', 'confirmed'].includes(c.status)} />
      </View>
      <T size={14}>Begründung: {c.reason}</T>
      {c.withheld > 0 && <T size={13} color={C.muted}>{money(c.withheld)} aus dem noch nicht ausgezahlten Verdienst dieser Fahrt{c.status === 'review' || c.status === 'disputed' ? ' werden bis zur Entscheidung zurückgehalten.' : '.'}</T>}
      {c.decisionNote && <T size={13} color={C.muted}>Entscheidung: {c.decisionNote}</T>}
      {c.disputeText && <T size={13} color={C.muted}>Dein Widerspruch: {c.disputeText}</T>}
      {c.status === 'confirmed' && c.open > 0 && <>
        <T w="semibold" color={C.navy}>Offen: {money(c.open)}</T>
        {c.offsetConsentAt ? <T size={13} color={C.muted}>Du hast zugestimmt: wird mit deiner nächsten Auszahlung verrechnet.</T>
          : <T size={13} color={C.muted}>Nichts wird ohne deine Zustimmung verrechnet. Du kannst überweisen (Bankverbindung und Verwendungszweck nennt dir der Support-Chat) oder der Verrechnung zustimmen.</T>}
      </>}
      {c.status === 'review' && <T size={13} color={C.muted}>Ein Mensch aus unserem Team prüft den Fall. Bist du nicht einverstanden, widersprich und schreib, was passiert ist.</T>}
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
        {canDispute && <Button label="Widersprechen" kind="outline" onPress={onDispute} />}
        {c.status === 'confirmed' && !c.offsetConsentAt && c.open > 0 && <Button label="Mit Auszahlung verrechnen" kind="outline" onPress={onOffset} />}
      </View>
    </Card>
  );
}

export default function EarningsScreen() {
  const [week, setWeek] = useState(0);
  const q = useQuery({ queryKey: ['earnings', week], queryFn: () => get<Earnings>(`/driver/earnings?week=${week}`), refetchInterval: 15000 });
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [dispute, setDispute] = useState<Claim | null>(null);
  const [offset, setOffset] = useState<Claim | null>(null);
  const [text, setText] = useState('');
  const act = useAction();
  if (!q.data) return <Screen header={<HeaderSub title="Verdienst & Auszahlung" />}><Loading /></Screen>;
  const e = q.data, max = Math.max(1, ...e.week.days.map(d => d.amount));
  const running = e.payouts.find(p => ['requested', 'processing'].includes(p.status));
  // Mit Zustimmung vereinbarte Verrechnung darf auch kleinere Beträge ausgleichen (es wird dann nichts überwiesen)
  const canPayout = !!e.account && !running && (e.available >= e.minPayout || (e.offsetPending > 0 && e.available > 0));
  const payNow = Math.max(0, e.available - e.offsetPending);
  const openClaims = (e.claims ?? []).filter(c => ['review', 'disputed', 'confirmed'].includes(c.status));
  const doneClaims = (e.claims ?? []).filter(c => !['review', 'disputed', 'confirmed'].includes(c.status));
  const sendDispute = async () => {
    if (!dispute) return;
    const r = await act.run(() => post(`/driver/claims/${dispute.id}/dispute`, { text: text.trim() }), { title: 'Widerspruch gesendet', text: 'Unser Team prüft deinen Einwand.' });
    if (r) { setDispute(null); setText(''); }
  };
  const sendOffset = async () => {
    if (!offset) return;
    const r = await act.run(() => post(`/driver/claims/${offset.id}/offset`, { confirm: true }), { title: 'Zustimmung gespeichert', text: 'Wird mit deiner nächsten Auszahlung verrechnet.' });
    if (r) setOffset(null);
  };
  const today = new Date(); const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const diff = e.week.offset === 0 && e.week.lastWeek > 0 ? Math.round((e.week.total / e.week.lastWeek - 1) * 100) : null;
  const payout = async () => {
    const r = await run(() => post<Payout>('/driver/payouts'), { title: 'Auszahlung beantragt', text: 'Das Geld ist in 1–2 Werktagen auf deinem Konto.' });
    setConfirm(false);
    if (r) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  return (
    <Screen header={<HeaderSub title="Verdienst & Auszahlung" />} onRefresh={() => q.refetch()}>
      {/* Guthaben */}
      <FadeIn>
        <View style={{ backgroundColor: C.blue, borderRadius: 22, padding: 20, gap: 6, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -40, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.08)' }} />
          <View style={{ position: 'absolute', right: 30, bottom: -60, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.06)' }} />
          <T size={15} color="#DCE6FF">Verfügbares Guthaben</T>
          <CountUp value={e.available} format={money} style={{ fontFamily: F.extrabold, fontSize: 40, color: '#fff', letterSpacing: -1 }} />
          {e.held > 0 && <T size={13} color="#DCE6FF">{money(e.held)} zurückgehalten wegen offener Klärung</T>}
          {e.inReview > 0 && <T size={13} color="#DCE6FF">{money(e.inReview)} in Prüfung wegen einer Erstattung</T>}
          {e.offsetPending > 0 && <T size={13} color="#DCE6FF">{money(Math.min(e.offsetPending, Math.max(0, e.available)))} werden mit deiner Zustimmung verrechnet</T>}
          <Pressable accessibilityRole="button" disabled={!canPayout} onPress={() => setConfirm(true)} style={({ pressed }) => [{ marginTop: 10, backgroundColor: '#fff', borderRadius: 24, paddingVertical: 13, alignItems: 'center', opacity: canPayout ? 1 : 0.55 }, pressed && { transform: [{ scale: 0.98 }] }]}>
            <T w="semibold" size={17} color={C.blue}>{running ? 'Auszahlung läuft …' : 'Jetzt auszahlen'}</T>
          </Pressable>
          {!e.account ? <T size={13} color="#DCE6FF" center>Verbinde zuerst dein Bankkonto.</T>
            : !running && e.available < e.minPayout ? <T size={13} color="#DCE6FF" center>Auszahlungen ab {money(e.minPayout)} möglich.</T> : null}
        </View>
      </FadeIn>

      {/* Rückforderungen nach Erstattungen */}
      {!!openClaims.length && <>
        <SectionHeader title="Rückforderungen" />
        {openClaims.map(c => <ClaimCard key={c.id} c={c} onDispute={() => { setText(''); act.setError(null); setDispute(c); }} onOffset={() => { act.setError(null); setOffset(c); }} />)}
      </>}

      {/* Konto */}
      <FadeIn delay={80}>
        <Card onPress={() => router.push('/driver/payout-account')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="card" size={24} color={C.blue} /></View>
          <View style={{ flex: 1 }}>{e.account ? <><T w="bold" color={C.navy}>{e.account.iban}</T><T size={13} color={C.muted}>{e.account.holder}</T></> : <><T w="bold" color={C.navy}>Bankkonto verbinden</T><T size={13} color={C.muted}>Für Auszahlungen per SEPA-Überweisung</T></>}</View>
          {e.account ? <T w="semibold" size={14} color={C.blue}>Ändern</T> : <Icon name="right" size={20} />}
        </Card>
      </FadeIn>

      {/* Woche */}
      <FadeIn delay={160}>
        <Card padded style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" onPress={() => setWeek(week + 1)} hitSlop={10} accessibilityLabel="Vorherige Woche"><Icon name="back" size={22} /></Pressable>
            <T w="semibold" color={C.navy}>{week === 0 ? 'Diese Woche' : week === 1 ? 'Letzte Woche' : `Woche ab ${isoToDmy(e.week.start).slice(0, 6)}`}</T>
            <Pressable accessibilityRole="button" disabled={week === 0} onPress={() => setWeek(week - 1)} hitSlop={10} accessibilityLabel="Nächste Woche" style={{ opacity: week === 0 ? 0.25 : 1 }}><Icon name="arrow" size={22} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <T w="extrabold" size={30} color={C.navy}>{money(e.week.total)}</T>
            {diff != null && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: diff >= 0 ? C.greenBg : C.orangeBg, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 6 }}>
              <Icon name={diff >= 0 ? 'up' : 'down'} size={14} color={diff >= 0 ? C.green : C.orange} /><T w="semibold" size={13} color={diff >= 0 ? C.green : C.orange}>{Math.abs(diff)} %</T></View>}
          </View>
          <T size={13} color={C.muted}>{e.week.rides} Fahrt{e.week.rides === 1 ? '' : 'en'} · nach {e.feePercent} % Vermittlungsprovision</T>
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
            {e.week.days.map((d, i) => (
              <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <T size={11} color={C.muted} style={{ height: 14 }}>{d.amount ? Math.round(d.amount) + ' €' : ''}</T>
                <GrowBar ratio={d.amount / max} delay={i * 60} height={110} color={d.date === todayIso ? C.blue : '#8FB0FF'} />
                <T size={12} w={d.date === todayIso ? 'bold' : 'regular'} color={d.date === todayIso ? C.blue : C.muted}>{DAYS[i]}</T>
              </View>
            ))}
          </View>
        </Card>
      </FadeIn>

      {/* Auszahlungen */}
      {!!e.payouts.length && <>
        <SectionHeader title="Auszahlungen" />
        <Card>{e.payouts.map((p, i) => (
          <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
            <View style={{ flex: 1 }}><T w="bold" color={C.navy}>{money(p.amount)}</T><T size={13} color={C.muted}>{dmy(p.createdAt)} · {p.iban}</T>{p.failReason && <T size={13} color={C.orange}>{p.failReason}</T>}</View>
            <Chip label={PAYOUT_STATUS[p.status].label} tone={PAYOUT_STATUS[p.status].tone} dot={p.status !== 'paid'} />
          </View>))}</Card>
      </>}

      {/* Fahrten */}
      <SectionHeader title="Letzte Fahrten" />
      {e.items.length ? <Card>{e.items.slice(0, 12).map((it, i) => (
        <Pressable key={it.orderId} accessibilityRole="button" accessibilityLabel={`Beleg für ${it.title}`} onPress={() => router.push(`/receipt/${it.orderId}`)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }, pressed && { backgroundColor: C.soft2 }]}>
          <Thumb uri={it.image} size={48} radius={10} />
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>{it.title}</T><T size={13} color={C.muted}>{dmy(it.at)} · {money(it.price)} − {money(it.fee)} Provision</T></View>
          <View style={{ alignItems: 'flex-end' }}><T w="bold" color={it.held ? C.orange : C.green}>+{money(it.earning)}</T>{it.held ? <T size={11} color={C.orange}>zurückgehalten</T>
            : it.inReview > 0 ? <T size={11} color={C.orange}>{money(it.inReview)} in Prüfung</T> : it.refunds?.length ? <T size={11} color={C.muted}>Erstattung · Beleg</T> : <T size={11} color={C.blue}>Beleg</T>}</View>
        </Pressable>))}</Card> : <Soft><T center color={C.muted}>Noch keine abgeschlossenen Fahrten.</T></Soft>}
      {!!doneClaims.length && <Info tone="grey">{`Erledigte Rückforderungen: ${doneClaims.map(c => `${c.title} (${money(c.amount)}, ${c.statusLabel})`).join(' · ')}`}</Info>}
      <Info>{`Gesamt verdient: ${money(e.totalEarned)}. Verdienst aus Fahrten mit offener Klärung wird erst nach Abschluss des Falls freigegeben. Erstattet BringMove einem Kunden Geld, bleibt dein Verdienst unverändert – außer unser Team stellt nach Prüfung fest, dass du verantwortlich bist. Dann wirst du vorher informiert und kannst widersprechen.`}</Info>

      <Sheet visible={!!dispute} onClose={() => setDispute(null)} title="Widersprechen" actions={<><Button label="Widerspruch senden" loading={act.busy} disabled={text.trim().length < 10} onPress={sendDispute} /><Button label="Abbrechen" kind="link" onPress={() => setDispute(null)} /></>}>
        <T>Schreib kurz, was passiert ist (mind. 10 Zeichen). Ein Mensch aus unserem Team prüft deinen Einwand.</T>
        <Field label="Dein Widerspruch" value={text} onChangeText={setText} multiline />
        <ErrorText>{act.error}</ErrorText>
      </Sheet>
      <Sheet visible={!!offset} onClose={() => setOffset(null)} title="Verrechnung zustimmen?" actions={<><Button label="Ja, ich stimme zu" loading={act.busy} onPress={sendOffset} /><Button label="Abbrechen" kind="link" onPress={() => setOffset(null)} /></>}>
        <T>{OFFSET_TEXT}</T>
        {offset && <T w="semibold" color={C.navy}>Betrag: {money(offset.open)}</T>}
        <ErrorText>{act.error}</ErrorText>
      </Sheet>

      <Sheet visible={confirm} onClose={() => setConfirm(false)} title="Guthaben auszahlen?" actions={<><Button label={payNow >= e.minPayout ? `${money(payNow)} auszahlen` : 'Verrechnung ausführen'} loading={busy} onPress={payout} /><Button label="Abbrechen" kind="link" onPress={() => setConfirm(false)} /></>}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><IconFill name="info" size={22} /><T style={{ flex: 1 }}>{payNow >= e.minPayout ? <>Wir überweisen <T w="bold">{money(payNow)}</T> per SEPA auf {e.account?.iban}. Das dauert meist 1–2 Werktage.</> : <>Es wird nichts überwiesen.</>}{e.offsetPending > 0 ? ` Mit deiner Zustimmung verrechnet: ${money(Math.min(e.offsetPending, e.available))}.` : ''}</T></View>
      </Sheet>
    </Screen>
  );
}
