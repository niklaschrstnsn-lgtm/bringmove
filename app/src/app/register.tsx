import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Button, Check, Field, HeaderSub, Icon, IconFill, Info, LinkBtn, Screen, Select, T, ErrorText } from '@/components/ui';
import { openLegal } from '@/lib/legal';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { ApiError } from '@/lib/api';
import { LEGAL_FORMS } from '@/lib/company';

type Kind = 'customer' | 'driver' | 'company';
const KINDS: { kind: Kind; title: string; sub: string }[] = [
  { kind: 'customer', title: 'Als Kunde', sub: 'Kaufen, verkaufen und Transporte buchen' },
  { kind: 'driver', title: 'Als Fahrer', sub: 'Mit deinem Auto Geld verdienen – kaufen und verkaufen geht auch' },
  { kind: 'company', title: 'Als Transportunternehmen', sub: 'Spedition, Kurierdienst, Umzugsfirma oder andere Transport-Dienstleister – auch mit Marktplatz' },
];

function KindIcon({ kind, on }: { kind: Kind; on: boolean }) {
  const color = on ? C.blue : C.navy;
  if (kind === 'customer') return <IconFill name="user" size={26} color={color} />;
  return <Icon name={kind === 'driver' ? 'car' : 'truck'} size={28} color={color} />;
}

export default function Register() {
  const params = useLocalSearchParams<{ role?: string }>();
  const { register, showToast } = useSession();
  const [kind, setKind] = useState<Kind>(params.role === 'driver' || params.role === 'company' ? params.role : 'customer');
  const [f, setF] = useState({ companyName: '', legalForm: '', firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [terms, setTerms] = useState(false);
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const company = kind === 'company';
  // Was fehlt noch? Statt eines grauen Knopfs sagen wir es beim Tippen auf „Konto erstellen“
  const emailBad = !!f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim());
  const pwBad = !!f.password && (f.password.length < 10 || !/\d/.test(f.password) || !/[^A-Za-z0-9]/.test(f.password));
  const missing = [
    company && f.companyName.trim().length < 2 && 'Firmenname', company && !f.legalForm && 'Rechtsform', !f.firstName.trim() && 'Vorname', !f.lastName.trim() && 'Nachname',
    !f.email.trim() && 'E-Mail', emailBad && 'gültige E-Mail-Adresse', kind !== 'customer' && !f.phone.trim() && 'Handynummer', !f.password && 'Passwort', pwBad && 'sicheres Passwort', !terms && 'Zustimmung zu AGB und Datenschutz',
  ].filter(Boolean) as string[];
  const [tried, setTried] = useState(false);
  async function submit() {
    if (missing.length) { setTried(true); return; }
    setBusy(true); setErr(null);
    try {
      const { companyName, legalForm, ...person } = f;
      await register({ ...person, ...(company ? { companyName, legalForm } : {}), role: kind, acceptTerms: terms });
      showToast({ title: 'Konto erstellt', text: kind === 'customer' ? 'Bestätige noch deine Identität.' : company ? 'Jetzt noch die Daten deines Unternehmens einreichen.' : 'Jetzt noch deine Unterlagen einreichen.' });
      router.replace(kind === 'customer' ? '/customer/verify' : '/driver/onboarding');
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Registrierung fehlgeschlagen.'); } finally { setBusy(false); }
  }
  return (
    <Screen header={<HeaderSub title="Registrieren" />} footer={<><ErrorText>{tried && missing.length ? `Es fehlt noch: ${missing.join(', ')}.` : err}</ErrorText><Button label="Konto erstellen" onPress={submit} loading={busy} /></>}>
      <T w="extrabold" size={28} color={C.navy}>Konto erstellen</T>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {KINDS.map(({ kind: k, title, sub }) => {
          const on = kind === k;
          return (
            <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.soft : '#fff', padding: 12 }}>
              <View style={{ width: 32, alignItems: 'center' }}><KindIcon kind={k} on={on} /></View>
              <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>{title}</T><T size={13} color={C.muted}>{sub}</T></View>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? C.blue : '#C3CBDC', alignItems: 'center', justifyContent: 'center' }}>{on && <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.blue }} />}</View>
            </Pressable>
          );
        })}
      </View>
      {company && <>
        <T w="bold" size={18} color={C.navy}>Unternehmen</T>
        <Field icon="truck" label="Firmenname (wie im Register)" value={f.companyName} onChangeText={set('companyName')} autoCapitalize="words" placeholder="Name deiner Firma" error={tried && missing.includes('Firmenname') ? 'Bitte den Firmennamen angeben.' : undefined} />
        <Select icon="doc" label="Rechtsform" value={f.legalForm} onChange={set('legalForm')} options={LEGAL_FORMS.map(v => ({ value: v, label: v }))} />
        <T w="bold" size={18} color={C.navy}>Ansprechpartner</T>
      </>}
      <Field icon="user" label="Vorname" value={f.firstName} onChangeText={set('firstName')} autoCapitalize="words" error={tried && missing.includes('Vorname') ? 'Bitte Vornamen angeben.' : undefined} />
      <Field icon="user" label="Nachname" value={f.lastName} onChangeText={set('lastName')} autoCapitalize="words" error={tried && missing.includes('Nachname') ? 'Bitte Nachnamen angeben.' : undefined} />
      <Field icon="mail" label={company ? 'Geschäftliche E-Mail' : 'E-Mail'} value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={tried && missing.includes('E-Mail') ? 'Bitte E-Mail angeben.' : tried && emailBad ? 'Bitte gib eine gültige E-Mail-Adresse ein.' : undefined} />
      <Field icon="phone" label={kind === 'customer' ? 'Handynummer' : 'Handynummer (Pflicht)'} value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+49 …" error={tried && missing.includes('Handynummer') ? 'Für Fahrer und Unternehmen Pflicht.' : undefined} />
      <Field icon="lock" label="Passwort" value={f.password} onChangeText={set('password')} secure autoCapitalize="none" error={tried && missing.includes('Passwort') ? 'Bitte ein Passwort wählen.' : tried && pwBad ? 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.' : undefined} />
      <T size={13} color={C.muted}>Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.</T>
      <Check on={terms} onPress={() => setTerms(!terms)} label="Ich akzeptiere die AGB und habe die Datenschutzerklärung gelesen." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
        <LinkBtn label="AGB lesen" size={14} onPress={() => openLegal('agb')} />
        <LinkBtn label="Datenschutzerklärung lesen" size={14} onPress={() => openLegal('datenschutz')} />
      </View>
      <ErrorText>{err}</ErrorText>
      <Info tone="grey">{kind === 'customer'
        ? 'Vor- und Nachname müssen mit deinem Ausweis übereinstimmen. Änderungen sind später nur über den Support möglich.'
        : company
          ? 'Im nächsten Schritt brauchen wir Anschrift, Steuer- und Registerdaten, die Gewerbeanmeldung und den Ausweis des Ansprechpartners. Ausgezahlt wird auf ein Konto deines Unternehmens.'
          : 'Im nächsten Schritt brauchen wir Geburtsdatum, Ausweis, ein Live-Selfie und dein Fahrzeug. Vor- und Nachname müssen mit deinem Ausweis übereinstimmen.'}</Info>
    </Screen>
  );
}
