/* Kontakt bestätigen (Kunden und Kuriere): Handynummer per SMS-Code, E-Mail per Link. Kunden brauchen keine Ausweisprüfung (Entscheidung Eigentümer 08.12.2026). */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, CodeInput, Field, HeaderSub, IconFill, Info, Screen, Soft, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe, useSession, refreshAll } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { post } from '@/lib/api';
import { publishDraft, type Req } from '@/lib/draft';
import { EmailVerifyHint } from '@/components/EmailVerify';

export default function Verify() {
  const me = useMe();
  // Gegenstand aus dem Suchfeld der Startseite: nach der Bestätigung geht es damit in die Anfrage
  const { title } = useLocalSearchParams<{ title?: string }>();
  const { draft, saveDraft, showToast } = useSession();
  const { run, busy, error } = useAction();
  const [phone, setPhone] = useState(''); const [sent, setSent] = useState<{ phone: string; devCode?: string } | null>(null); const [code, setCode] = useState('');
  const item = (done: boolean, label: string, sub: string) => <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }}><IconFill name={done ? 'ok' : 'pending'} size={26} color={done ? C.green : C.disabled} /><View><T w="bold">{label}</T><T size={13} color={C.muted}>{sub}</T></View></View>;
  const courier = me.role === 'driver';
  async function finish() {
    await refreshAll();
    if (courier) {
      showToast({ title: 'Handynummer bestätigt', text: me.emailVerified ? 'Du kannst jetzt Angebote abgeben.' : 'Bestätige noch deine E-Mail-Adresse.' });
      if (me.emailVerified) router.dismissTo('/driver');
      return;
    }
    if (draft) { try { await publishDraft(draft as Req); await saveDraft(null); await refreshAll(); showToast({ title: 'Handynummer bestätigt', text: 'Deine gespeicherte Anfrage wurde veröffentlicht.' }); } catch { showToast({ title: 'Handynummer bestätigt', text: 'Bitte veröffentliche deine Anfrage erneut.' }); } }
    else showToast({ title: 'Handynummer bestätigt', text: 'Du kannst jetzt Transporte anfragen.' });
    router.dismissTo('/customer');
    if (title) router.push({ pathname: '/customer/request', params: { title } });
  }
  return (
    <Screen header={<HeaderSub title="Kontakt bestätigen" />}>
      <T w="extrabold" size={28} color={C.navy}>Registrierung abschließen</T><T size={16}>{courier ? 'E-Mail und Handynummer müssen bestätigt sein, bevor du Angebote abgibst oder dir Geld auszahlen lässt.' : 'Damit nur echte Personen Transporte anfragen. Zum Buchen brauchst du auch die bestätigte E-Mail-Adresse.'}</T>
      <Card padded>{item(me.emailVerified, me.emailVerified ? 'E-Mail bestätigt' : 'E-Mail noch nicht bestätigt', me.email)}{item(me.phoneVerified, me.phoneVerified ? 'Handynummer bestätigt' : 'Handynummer noch nicht bestätigt', me.phone ? me.phone.replace(/ /g, '\u00A0') : 'Noch nicht hinterlegt')}</Card>
      <EmailVerifyHint me={me} />
      {!me.phoneVerified ? <Soft style={{ gap: 12 }}>
        <T w="bold" size={18} color={C.navy}>Handynummer bestätigen</T>
        {!sent ? <>
          <Field icon="phone" label="Handynummer" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={me.phone ? 'Gespeicherte Nummer verwenden' : '+49 151 12345678'} />
          <Button label="Code per SMS senden" loading={busy} onPress={async () => { const r = await run(() => post('/me/phone/send-code', phone ? { phone } : {})); if (r) setSent(r); }} />
        </> : <>
          <T>Wir haben dir einen 6-stelligen Code an {sent.phone.replace(/ /g, '\u00A0')} gesendet.</T>
          {sent.devCode && <Info tone="grey">{`Entwicklungsmodus: Dein Code ist ${sent.devCode}`}</Info>}
          <CodeInput value={code} onChange={setCode} error={!!error} />
          <ErrorText>{error}</ErrorText>
          <Button label="Bestätigen" disabled={code.length !== 6} loading={busy} onPress={async () => { if (await run(() => post('/me/phone/verify', { code }))) { setSent(null); finish(); } }} />
        </>}
      </Soft> : <Button label="Fertig" onPress={() => (courier ? router.dismissTo('/driver') : finish())} />}
      <Info tone="grey">Wir speichern nur, was für die Sicherheit der Übergabe nötig ist.</Info>
    </Screen>
  );
}
