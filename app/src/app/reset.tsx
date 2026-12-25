/* Ziel des Links aus der Mail „Passwort zurücksetzen“ (Web-App): neues Passwort festlegen, danach direkt angemeldet.
 * Bis 22.12.2026 führte der Link auf die Website – dort endete der Weg ohne Rückkehr in die App. */
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, IconFill, Info, Screen, Soft, T } from '@/components/ui';
import { CLASSIC as C } from '@/lib/theme';
import { Classic } from '@/lib/look';
import { ApiError, post } from '@/lib/api';
import { useSession } from '@/lib/session';

function ResetPage() {
  const { token: raw } = useLocalSearchParams<{ token?: string }>();
  const token = typeof raw === 'string' ? raw : '';
  const { login, showToast } = useSession();
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false), [tried, setTried] = useState(false), [err, setErr] = useState<string | null>(null);
  // Link verbraucht oder abgelaufen: nur noch ein neuer Link hilft
  const [dead, setDead] = useState(token ? '' : 'Dem Link fehlt ein Teil. Bitte öffne ihn direkt aus der E-Mail.');
  const weak = pw.length < 10 || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw);

  async function save() {
    setTried(true); setErr(null);
    if (weak || pw !== pw2) return;
    setBusy(true);
    try {
      const { email } = await post<{ email: string }>('/auth/password/reset', { token, password: pw });
      try { await login(email, pw); router.replace('/'); showToast({ title: 'Passwort geändert', text: 'Du bist jetzt angemeldet.' }); }
      catch { router.replace('/login'); showToast({ title: 'Passwort geändert', text: 'Bitte melde dich mit deinem neuen Passwort an.' }); }
    } catch (e) {
      if (e instanceof ApiError && ['invalid_token', 'token_expired', 'token_used'].includes(e.code)) setDead(e.message);
      else setErr(e instanceof ApiError ? e.message : 'Keine Verbindung. Bitte versuche es gleich noch einmal.');
    } finally { setBusy(false); }
  }

  if (dead) return (
    <Screen header={<HeaderSub title="Passwort zurücksetzen" />} footer={<Button label="Neuen Link anfordern" onPress={() => router.replace('/forgot')} />}>
      <Soft style={{ alignItems: 'center', gap: 10 }}>
        <IconFill name="alert" size={48} color={C.red} />
        <T w="bold" size={20} color={C.navy} center>Dieser Link funktioniert nicht mehr</T>
        <T center>{dead}</T>
      </Soft>
    </Screen>
  );
  return (
    <Screen header={<HeaderSub title="Passwort zurücksetzen" />} footer={<Button label="Passwort speichern" onPress={save} loading={busy} />}>
      <T w="bold" size={22} color={C.navy}>Neues Passwort festlegen</T>
      <T size={16}>Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.</T>
      <Field icon="lock" label="Neues Passwort" value={pw} onChangeText={setPw} secure autoCapitalize="none" error={tried && weak ? 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.' : null} />
      <Field icon="lock" label="Passwort wiederholen" value={pw2} onChangeText={setPw2} secure autoCapitalize="none" error={tried && !weak && pw !== pw2 ? 'Die Passwörter stimmen nicht überein.' : null} />
      <ErrorText>{err}</ErrorText>
      <Info tone="grey">Danach bist du hier angemeldet und auf allen anderen Geräten abgemeldet.</Info>
    </Screen>
  );
}

/** Behält die bisherige Gestaltung (lib/look.ts) */
export default function Reset() { return <Classic><ResetPage /></Classic>; }
