/* Registrierung abschließen: Handynummer per SMS-Code, Identität per Ausweisfoto */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, CodeInput, Field, HeaderSub, Icon, IconFill, Info, Screen, Soft, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe, useSession, refreshAll } from '@/lib/session';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { post } from '@/lib/api';
import { publishDraft, type Req } from '@/lib/draft';
import { EmailVerifyHint } from '@/components/EmailVerify';

export default function Verify() {
  const me = useMe();
  const { draft, saveDraft, showToast } = useSession();
  const { run, busy, error } = useAction();
  const [phone, setPhone] = useState(''); const [sent, setSent] = useState<{ phone: string; devCode?: string } | null>(null); const [code, setCode] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const item = (done: boolean, label: string, sub: string) => <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }}><IconFill name={done ? 'ok' : 'pending'} size={26} color={done ? C.green : C.disabled} /><View><T w="bold">{label}</T><T size={13} color={C.muted}>{sub}</T></View></View>;
  async function finish() {
    await refreshAll();
    if (draft) { try { await publishDraft(draft as Req); await saveDraft(null); await refreshAll(); showToast({ title: 'Identität bestätigt', text: 'Deine gespeicherte Anfrage wurde veröffentlicht.' }); } catch { showToast({ title: 'Identität bestätigt', text: 'Bitte veröffentliche deine Anfrage erneut.' }); } }
    else showToast({ title: 'Identität bestätigt', text: 'Du kannst jetzt Transporte anfragen.' });
    router.dismissTo('/customer');
  }
  return (
    <Screen header={<HeaderSub title="Identität bestätigen" />}>
      <T w="extrabold" size={28} color={C.navy}>Registrierung abschließen</T><T size={16}>Damit nur echte Personen Transporte anfragen.</T>
      <Card padded>{item(me.emailVerified, me.emailVerified ? 'E-Mail bestätigt' : 'E-Mail noch nicht bestätigt', me.email)}{item(me.phoneVerified, me.phoneVerified ? 'Handynummer bestätigt' : 'Handynummer noch nicht bestätigt', me.phone ?? 'Noch nicht hinterlegt')}{item(me.identityStatus === 'verified', me.identityStatus === 'verified' ? 'Identität bestätigt' : 'Identität noch nicht bestätigt', me.identityStatus === 'pending' ? 'Wird geprüft …' : 'Ausweis oder Reisepass')}</Card>
      <EmailVerifyHint me={me} />
      {!me.phoneVerified ? <Soft style={{ gap: 12 }}>
        <T w="bold" size={18} color={C.navy}>Handynummer bestätigen</T>
        {!sent ? <>
          <Field icon="phone" label="Handynummer" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={me.phone ? 'Gespeicherte Nummer verwenden' : '+49 151 12345678'} />
          <Button label="Code per SMS senden" loading={busy} onPress={async () => { const r = await run(() => post('/me/phone/send-code', phone ? { phone } : {})); if (r) setSent(r); }} />
        </> : <>
          <T>Wir haben dir einen 6-stelligen Code an {sent.phone} gesendet.</T>
          {sent.devCode && <Info tone="grey">{`Entwicklungsmodus: Dein Code ist ${sent.devCode}`}</Info>}
          <CodeInput value={code} onChange={setCode} error={!!error} />
          <ErrorText>{error}</ErrorText>
          <Button label="Bestätigen" disabled={code.length !== 6} loading={busy} onPress={async () => { if (await run(() => post('/me/phone/verify', { code }))) { setSent(null); if (me.identityStatus === 'verified') finish(); } }} />
        </>}
      </Soft> : me.identityStatus !== 'verified' ? <Soft style={{ alignItems: 'center', gap: 10 }}>
        <Icon name="id" size={48} color={C.blue} /><T w="bold" size={18} color={C.navy}>Ausweis fotografieren</T><T center>Vorder- und Rückseite. Deine Daten werden verschlüsselt geprüft.</T>
        {me.identityStatus === 'pending' ? <Info>Deine Unterlagen werden geprüft. Wir benachrichtigen dich.</Info> : <>
          <Button label={ids.length ? 'Rückseite fotografieren' : 'Vorderseite fotografieren'} loading={busy} onPress={async () => { const up = await run(() => pickAndUpload('camera')); if (up) setIds([...ids, up.id]); }} />
          {ids.length >= 2 && <Button label="Zur Prüfung senden" kind="outline" loading={busy} onPress={async () => { const r = await run(() => post('/me/identity', { photoIds: ids })); if (r?.identityStatus === 'verified') finish(); }} />}
          <T size={13} color={C.muted}>{ids.length} von 2 Fotos aufgenommen</T>
        </>}
      </Soft> : <Button label="Fertig" onPress={finish} />}
      <Info tone="grey">Wir speichern nur, was für die Sicherheit der Übergabe nötig ist.</Info>
    </Screen>
  );
}
