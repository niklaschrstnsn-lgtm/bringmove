/* Verkaufserlöse: Auszahlungskonto für den Marktplatz und Übersicht aller über BringMove bezahlten Verkäufe */
import { withAccount } from '@/components/NeedAccount';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ItemCard';
import { Button, Card, ErrorText, Field, HeaderSub, Icon, IconFill, Info, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { api, get, type PayoutState, type SellerEarnings } from '@/lib/api';
import { dmy, money } from '@/lib/format';

/** IBAN in 4er-Blöcken anzeigen */
const fmt = (s: string) => s.replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
function ibanOk(raw: string) {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22)) return false;
  let rest = 0; for (const ch of (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55))) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
}
const TONE: Record<PayoutState, 'blue' | 'green' | 'orange' | 'grey'> = { held: 'blue', waiting: 'orange', paid: 'green', refunded: 'grey' };

function Tile({ n, label }: { n: number; label: string }) {
  return <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12, gap: 2 }}>
    <T w="extrabold" size={17} color={C.navy}>{money(n)}</T><T size={12.5} color={C.muted}>{label}</T></View>;
}

function AccountForm({ initial, onDone }: { initial: string; onDone: () => void }) {
  const [holder, setHolder] = useState(initial);
  const [iban, setIban] = useState(''); const [pw, setPw] = useState('');
  const { run, busy, error } = useAction();
  const clean = iban.replace(/\s/g, '');
  const ibanErr = clean.length >= 15 && !ibanOk(clean) ? 'Diese IBAN ist ungültig. Bitte prüfe deine Eingabe.' : null;
  const missing = [holder.trim().length < 3 && 'Kontoinhaber', !ibanOk(clean) && 'gültige IBAN', !pw && 'Passwort'].filter(Boolean) as string[];
  const save = async () => {
    const r = await run(() => api<{ paidOut: number }>('PUT', '/market/payouts/account', { holder, iban: clean, password: pw }), { title: 'Auszahlungskonto gespeichert', text: 'Verkaufserlöse gehen ab jetzt auf dieses Konto.' });
    if (r) onDone();
  };
  return <Card padded style={{ gap: 12 }}>
    <Field icon="user" label="Kontoinhaber" value={holder} onChangeText={setHolder} autoCapitalize="words" />
    <Field icon="card" label="IBAN" value={fmt(iban)} onChangeText={v => setIban(v.slice(0, 42))} autoCapitalize="none" placeholder="DE00 0000 0000 0000 0000 00" error={ibanErr} />
    {ibanOk(clean) && <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: -6 }}><Icon name="check" size={16} color={C.green} /><T size={13.5} color={C.green}>IBAN gültig</T></View>}
    <Field icon="lock" label="Passwort zur Bestätigung" value={pw} onChangeText={setPw} secure autoCapitalize="none" />
    {missing.length > 0 && <T size={13.5} color={C.muted}>Es fehlt noch: {missing.join(', ')}</T>}
    <ErrorText>{error}</ErrorText>
    <Button label="Konto speichern" disabled={missing.length > 0} loading={busy} onPress={save} />
    <T size={13} color={C.muted}>Das Konto muss auf deinen Namen laufen (bei Händlern oder Unternehmen auf die Firma). Wir speichern nur die letzten Stellen der IBAN. Bei jeder Änderung bekommst du eine Benachrichtigung.</T>
  </Card>;
}

function Payouts() {
  const me = useMe();
  const q = useQuery({ queryKey: ['market-payouts'], queryFn: () => get<SellerEarnings>('/market/payouts') });
  const [edit, setEdit] = useState(false);
  if (!q.data) return <Screen header={<HeaderSub title="Verkaufserlöse" />}><Loading /></Screen>;
  const e = q.data, acc = e.account;
  const done = () => { setEdit(false); void q.refetch(); };
  return (
    <Screen header={<HeaderSub title="Verkaufserlöse" />}>
      <T w="bold" size={22} color={C.navy}>Verkaufserlöse</T>
      <T size={15} color={C.muted}>Hier landet das Geld, wenn Käufer über BringMove bezahlen. Du bekommst immer den vollen Preis – sobald der Käufer den Erhalt bestätigt.</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile n={e.totals.held} label="Bis zum Erhalt" /><Tile n={e.totals.waiting} label="Wartet auf Konto" /><Tile n={e.totals.paid} label="Ausgezahlt" />
      </View>
      {e.totals.waiting > 0 && !acc && <Info icon="alert"><T size={15}><T w="semibold" size={15}>{money(e.totals.waiting)} warten auf dich.</T> Richte unten dein Auszahlungskonto ein, dann überweisen wir sofort.</T></Info>}

      <T w="bold" size={18} color={C.navy}>Auszahlungskonto</T>
      {acc && !edit ? <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <IconFill name="ok" size={26} color={C.green} />
        <View style={{ flex: 1 }}><T w="bold" color={C.navy}>{acc.iban}</T><T size={13} color={C.muted}>{acc.holder} · seit {dmy(acc.updatedAt)}</T></View>
        <LinkBtn label="Ändern" size={14} onPress={() => setEdit(true)} />
      </Card> : <AccountForm initial={me.company?.name ?? `${me.firstName} ${me.lastName}`} onDone={done} />}

      <T w="bold" size={18} color={C.navy}>Verkäufe über BringMove</T>
      {e.sales.length ? e.sales.map(s => <Pressable key={s.purchaseId} onPress={() => router.push(`/market/purchase/${s.purchaseId}`)} accessibilityRole="button" accessibilityLabel={`${s.title}, ${money(s.amount)}, ${s.label}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T w="semibold" numberOfLines={1}>{s.title}</T>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><Badge label={s.label} tone={TONE[s.state]} />
            <T size={12.5} color={C.muted}>{s.paidOutAt ? `am ${dmy(s.paidOutAt)}` : `bezahlt am ${dmy(s.paidAt)}`}</T></View>
        </View>
        <T w="bold" color={s.state === 'refunded' ? C.muted : C.navy} style={s.state === 'refunded' ? { textDecorationLine: 'line-through' } : undefined}>{money(s.amount)}</T>
        <Icon name="right" size={18} />
      </Pressable>) : <T size={14.5} color={C.muted}>Noch keine Verkäufe mit Zahlung über BringMove. Privat bezahlte Verkäufe erscheinen hier nicht – das Geld bekommst du direkt vom Käufer.</T>}
      {e.test && <Info><T size={15}><T w="semibold" size={15}>Testzahlung:</T> Die Bezahlung ist noch im Testmodus – es wird kein echtes Geld überwiesen.</T></Info>}
    </Screen>
  );
}

export default withAccount('Verkaufserlöse', 'Hier stehen deine Verkäufe und Auszahlungen.', Payouts);
