import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Button, Field, HeaderSub, Icon, IconFill, Info, Screen, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { ApiError } from '@/lib/api';

export default function Register() {
  const params = useLocalSearchParams<{ role?: string }>();
  const { register, showToast } = useSession();
  const [role, setRole] = useState<'customer' | 'driver'>(params.role === 'driver' ? 'driver' : 'customer');
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  async function submit() {
    setBusy(true); setErr(null);
    try {
      await register({ ...f, role });
      showToast({ title: 'Konto erstellt', text: role === 'driver' ? 'Jetzt noch deine Unterlagen einreichen.' : 'Bestätige noch deine Identität.' });
      router.replace(role === 'driver' ? '/driver/onboarding' : '/customer/verify');
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Registrierung fehlgeschlagen.'); } finally { setBusy(false); }
  }
  return (
    <Screen header={<HeaderSub title="Registrieren" />} footer={<Button label="Konto erstellen" onPress={submit} loading={busy} disabled={!f.firstName || !f.lastName || !f.email || !f.password} />}>
      <T w="extrabold" size={28} color={C.navy}>Konto erstellen</T>
      <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
        {([['customer', 'Als Kunde', 'Lieferungen buchen'], ['driver', 'Als Fahrer', 'Geld verdienen mit deinem Auto']] as const).map(([r, t, s]) => {
          const on = role === r;
          return (
            <Pressable key={r} onPress={() => setRole(r)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={{ flex: 1, borderRadius: 16, borderWidth: 2, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.soft : '#fff', padding: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                {r === 'customer' ? <IconFill name="user" size={26} color={on ? C.blue : C.navy} /> : <Icon name="car" size={28} color={on ? C.blue : C.navy} />}
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? C.blue : '#C3CBDC', alignItems: 'center', justifyContent: 'center' }}>{on && <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.blue }} />}</View>
              </View>
              <T w="bold" size={16} color={C.navy}>{t}</T><T size={13} color={C.muted}>{s}</T>
            </Pressable>
          );
        })}
      </View>
      <Field icon="user" label="Vorname" value={f.firstName} onChangeText={set('firstName')} autoCapitalize="words" />
      <Field icon="user" label="Nachname" value={f.lastName} onChangeText={set('lastName')} autoCapitalize="words" />
      <Field icon="mail" label="E-Mail" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
      <Field icon="phone" label="Handynummer" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+49 151 12345678" />
      <Field icon="lock" label="Passwort" value={f.password} onChangeText={set('password')} secure autoCapitalize="none" />
      <T size={13} color={C.muted}>Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.</T>
      <ErrorText>{err}</ErrorText>
      <Info tone="grey">Vor- und Nachname müssen mit deinem Ausweis übereinstimmen. Änderungen sind später nur über den Support möglich.</Info>
    </Screen>
  );
}
