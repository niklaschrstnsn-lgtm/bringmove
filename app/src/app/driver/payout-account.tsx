/* Auszahlungskonto: mit Mollie (me.driver.payoutAccount.required) das Mollie-Konto, sonst wie bisher Kontoinhaber + IBAN mit Passwort */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Field, HeaderSub, Icon, IconFill, Info, Screen, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, type Earnings } from '@/lib/api';
import { api } from '@/lib/api';
import { MollieAccount } from '@/components/MollieAccount';

/** IBAN in 4er-Blöcken anzeigen */
const fmt = (s: string) => s.replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
function ibanOk(raw: string) {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22)) return false;
  let rest = 0; for (const ch of (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55))) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
}

export default function PayoutAccount() {
  const me = useMe();
  const { mollie } = useLocalSearchParams<{ mollie?: string }>();
  // Mit Mollie: kein IBAN-Formular bei BringMove – das Bankkonto liegt bei Mollie (Eigentümer 22.12.2026)
  if (me.driver?.payoutAccount?.required || me.driver?.payoutAccount?.viaCompany) return <Screen header={<HeaderSub title="Auszahlungskonto" />}><MollieAccount result={mollie} /></Screen>;
  return <IbanAccount />;
}

function IbanAccount() {
  const me = useMe();
  const e = useQuery({ queryKey: ['earnings', 0], queryFn: () => get<Earnings>('/driver/earnings') });
  const [holder, setHolder] = useState(me.company?.name ?? `${me.firstName} ${me.lastName}`);
  const [iban, setIban] = useState(''); const [pw, setPw] = useState('');
  const { run, busy, error } = useAction();
  const clean = iban.replace(/\s/g, '');
  const ibanErr = clean.length >= 15 && !ibanOk(clean) ? 'Diese IBAN ist ungültig. Bitte prüfe deine Eingabe.' : null;
  const missing = [holder.trim().length < 3 && 'Kontoinhaber', !ibanOk(clean) && 'gültige IBAN', !pw && 'Passwort'].filter(Boolean) as string[];
  const save = async () => {
    const r = await run(() => api('PUT', '/driver/payout-account', { holder, iban: clean, password: pw }), { title: e.data?.account ? 'Konto geändert' : 'Konto verbunden', text: 'Auszahlungen gehen ab jetzt auf dieses Konto.' });
    if (r) router.back();
  };
  return (
    <Screen header={<HeaderSub title="Auszahlungskonto" />} footer={<>{missing.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label={e.data?.account ? 'Konto ändern' : 'Konto verbinden'} disabled={missing.length > 0} loading={busy} onPress={save} /></>}>
      {e.data?.account && <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><IconFill name="ok" size={26} color={C.green} />
        <View style={{ flex: 1 }}><T w="bold" color={C.navy}>Verbunden: {e.data.account.iban}</T><T size={13} color={C.muted}>{e.data.account.holder}</T></View></Card>}
      <T w="extrabold" size={28} color={C.navy}>{e.data?.account ? 'Neues Konto hinterlegen' : 'Bankkonto verbinden'}</T>
      <T size={16}>Dein Verdienst wird per SEPA-Überweisung auf dieses Konto ausgezahlt.</T>
      <Field icon="user" label="Kontoinhaber" value={holder} onChangeText={setHolder} autoCapitalize="words" />
      <Field icon="card" label="IBAN" value={fmt(iban)} onChangeText={v => setIban(v.slice(0, 42))} autoCapitalize="none" placeholder="DE00 0000 0000 0000 0000 00" error={ibanErr} />
      {ibanOk(clean) && <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: -8 }}><Icon name="check" size={16} color={C.green} /><T size={13.5} color={C.green}>IBAN gültig</T></View>}
      <Field icon="lock" label="Passwort zur Bestätigung" value={pw} onChangeText={setPw} secure autoCapitalize="none" />
      <ErrorText>{error}</ErrorText>
      <Info>{(me.company ? `Das Konto muss auf dein Unternehmen laufen (${me.company.name}).` : 'Das Konto muss auf deinen geprüften Namen laufen.') + ' Die IBAN wird verschlüsselt gespeichert. Bei jeder Änderung bekommst du eine Benachrichtigung.'}</Info>
    </Screen>
  );
}
