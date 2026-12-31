/* Handynummer per SMS-Code bestätigen – in der Eingangssperre (ContactGate) und auf „Kontakt bestätigen“ */
import { useState } from 'react';
import { Button, CodeInput, ErrorText, Field, Info, LinkBtn, Soft, T } from './ui';
import { useLook } from '@/lib/look';
import { useAction } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';

export function PhoneConfirm({ me, onDone }: { me: Me; onDone?: () => void }) {
  const { C } = useLook();
  const { run, busy, error, setError } = useAction();
  const [phone, setPhone] = useState(''), [other, setOther] = useState(false), typed = other || !me.phone; // Nummer aus der Registrierung: nicht noch einmal fragen
  const [sent, setSent] = useState<{ phone: string; devCode?: string } | null>(null); const [code, setCode] = useState('');
  const send = async () => { const r = await run(() => post<{ phone: string; devCode?: string }>('/me/phone/send-code', phone.trim() ? { phone } : {})); if (r) { setCode(''); setSent(r); } };
  return (
    <Soft style={{ gap: 12 }}>
      <T w="bold" size={18} color={C.navy}>Handynummer bestätigen</T>
      {!sent ? <>
        {me.phone && !typed && <T>Wir schicken den Code an deine Nummer <T w="semibold">{me.phone.replace(/ /g, '\u00A0')}</T>.</T>}
        {typed && <Field icon="phone" label={me.phone ? 'Andere Handynummer' : 'Handynummer'} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+49 151 12345678" />}
        <ErrorText>{error}</ErrorText>
        <Button label="Code per SMS senden" loading={busy} why="Gib zuerst deine Handynummer ein." disabled={typed && phone.replace(/\D/g, '').length < 7} onPress={send} />
        {!!me.phone && <LinkBtn label={other ? 'Doch meine Nummer nehmen' : 'Andere Nummer verwenden'} size={14.5} onPress={() => { setError(null); setPhone(''); setOther(!other); }} />}
      </> : <>
        <T>Wir haben dir einen 6-stelligen Code an {sent.phone.replace(/ /g, '\u00A0')} gesendet.</T>
        {sent.devCode && <Info tone="grey">{`Entwicklungsmodus: Dein Code ist ${sent.devCode}`}</Info>}
        <CodeInput value={code} onChange={setCode} error={!!error} />
        <ErrorText>{error}</ErrorText>
        <Button label="Bestätigen" why="Gib alle 6 Ziffern aus der SMS ein." disabled={code.length !== 6} loading={busy} onPress={async () => { if (await run(() => post('/me/phone/verify', { code }))) { setSent(null); onDone?.(); } }} />
        <LinkBtn label="Neuen Code oder andere Nummer" size={14} onPress={() => { setError(null); setSent(null); }} />
      </>}
    </Soft>
  );
}
