/*
 * Registrierung im neuen Design (Vorlage des Eigentümers 21.12.2026):
 * Kopfbild mit Logo und „Registrieren“, Umschalter „Als Kunde“ / „Als Kurier“ / „Als Geschäft“, Felder als Karten,
 * Vorteile-Karte, bei Kurier/Unternehmen Schrittanzeige und Hinweis zur Prüfung,
 * „Jetzt registrieren“ bzw. „Weiter“, darunter Google/Apple und „Einloggen“.
 * Alles von vorher bleibt: Transportunternehmen (Auswahl unter „Als Kurier“), Vor- und Nachname,
 * Passwortregeln + Auge, Einladungscode (nur mit BETA_CODE), Zustimmung, Datenschutz-Link, „Es fehlt noch …“.
 */
import { backTo, openAfterLogin } from '@/lib/weiter';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Platform, Pressable, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Fade, WHITE } from '@/components/Fade';
import { Button, Check, Icon, IconFill, Info, LinkBtn, Screen, Select, T, ErrorText, useErrorSpot } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { openLegal, useTermsLive } from '@/lib/legal';
import { useFees } from '@/lib/fees';
import { CLASSIC as C, F } from '@/lib/theme';
import { Classic } from '@/lib/look';
import { homePath, queryClient, useSession } from '@/lib/session';
import { ApiError, get, patch, type Me } from '@/lib/api';
import { SocialButtons, takePendingGoogle, type GoogleSignup } from '@/components/GoogleButton';
import type { AppleResult } from '@/components/AppleButton';
import { useQuery } from '@tanstack/react-query';
import { LEGAL_FORMS } from '@/lib/company';
import { Logo } from '@/components/Start';
import { leaveToSite, shopDoor } from '@/lib/door';
import { useDesk } from '@/lib/desk';
import { DeskExample, DeskSplit } from '@/components/DeskBar';

type Kind = 'customer' | 'driver' | 'company' | 'shop';
const HEAD_KUNDE = require('@/assets/images/brand/register-kunde.jpg');
const HEAD_KURIER = require('@/assets/images/brand/register-kurier.jpg');
const SUB: Record<Kind, string> = { customer: 'Werde Teil unserer Community', driver: 'Werde Kurier bei BringMove', company: 'Registriere dein Transportunternehmen', shop: 'Zeig dein Geschäft in deiner Region' };
const PERKS: Record<Kind, { title: string; lines: string[] }> = {
  customer: { title: 'Deine Vorteile als Kunde', lines: ['Transport einfach anfragen', 'Angebote von Kurieren aus deiner Region', 'Übergabe mit Code und Fotos'] },
  driver: { title: 'Deine Vorteile als Kurier', lines: ['Flexible Aufträge in deiner Nähe', 'Zu Fuß, mit dem Rad oder dem Auto', 'Preise selbst festlegen', 'Ablehnen jederzeit ohne Nachteile'] },
  company: { title: 'Deine Vorteile als Unternehmen', lines: ['Aufträge in deinem Gebiet', 'Kuriere per Einladungscode ins Team holen', 'Preise selbst festlegen', 'Auszahlung über BringMove'] },
  shop: { title: 'Deine Vorteile als Geschäft', lines: ['Eigener Bereich, getrennt von deinem privaten Konto', 'Profil mit Öffnungszeiten und Adresse', 'Artikel zeigen, wenn du möchtest', 'Der Einstieg ist kostenlos'] },
};
const STEPS: Record<'driver' | 'company', string[]> = {
  driver: ['Konto', 'Angaben & Unterlagen', 'Prüfung', 'Startklar'],
  company: ['Konto', 'Firma & Unterlagen', 'Prüfung', 'Startklar'],
};
const CHECK_TEXT: Record<'driver' | 'company', string> = {
  driver: 'Im nächsten Schritt brauchen wir Geburtsdatum, wie du unterwegs bist, Ausweis und ein Live-Selfie – mit Auto auch dein Fahrzeug. Vor- und Nachname müssen mit deinem Ausweis übereinstimmen. Unser Team prüft alles von Hand.',
  company: 'Im nächsten Schritt brauchen wir Anschrift, Steuer- und Registerdaten, die Gewerbeanmeldung und den Ausweis des Ansprechpartners. Ausgezahlt wird auf ein Konto deines Unternehmens. Unser Team prüft alles von Hand.',
};

/** Schild mit Haken (gefüllt, wie in der Vorlage) */
function ShieldOk({ size = 40 }: { size?: number }) {
  return <Svg width={size} height={size * 1.1} viewBox="0 0 40 44"><Path d="M20 2 4 8v12c0 11 7 19 16 22 9-3 16-11 16-22V8L20 2Z" fill={C.blue} /><Path d="m12 22 6 6 11-12" stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

/** Eingabefeld als Karte: Symbol links, Platzhalter = Bezeichnung (klein darüber, sobald etwas drinsteht), Hinweis darunter, Auge bei Passwörtern */
function RegField({ icon, label, hint, value, onChangeText, error, secure, keyboardType, autoCapitalize = 'none', half }: {
  /** zwei Felder nebeneinander (Vorname, Nachname). Sonst nie flex: 1, sonst schrumpft das Feld und der Fehlertext liegt unter dem nächsten (Nachtest 25.12.2026) */ half?: boolean; icon: IconName; label: string; hint?: string; value: string; onChangeText: (v: string) => void; error?: string; secure?: boolean; keyboardType?: KeyboardTypeOptions; autoCapitalize?: 'none' | 'words';
}) {
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const spot = useErrorSpot(!!error, 90);
  return (
    <View ref={spot} testID={`feld-${label}`} style={[{ gap: 5 }, half && { flex: 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: half ? 8 : 12, minHeight: 60, paddingHorizontal: half ? 12 : 16, paddingVertical: 8, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1.5, borderColor: error ? C.red : focus ? C.blue : '#E4EAF6', shadowColor: '#0A1E5C', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}>
        <Icon name={icon} size={23} color={C.blue} />
        <View style={{ flex: 1 }}>
          {!!value && <T size={12} color={C.muted}>{label}</T>}
          <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor="#66718F" value={value} onChangeText={onChangeText}
            onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} secureTextEntry={secure && !show} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false}
            style={[{ fontFamily: F.medium, fontSize: 16.5, color: C.ink, paddingVertical: 2, paddingHorizontal: 0 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          {!!hint && <T size={12.5} color={C.muted}>{hint}</T>}
        </View>
        {secure && <Pressable onPress={() => setShow(!show)} accessibilityRole="button" accessibilityLabel={show ? 'Passwort verbergen' : 'Passwort anzeigen'} hitSlop={8}
          style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}><Icon name={show ? 'eye' : 'eyeOff'} size={22} color={C.navy} /></Pressable>}
      </View>
      {!!error && <T size={13} color={C.red}>{error}</T>}
    </View>
  );
}

/** Überblick ohne Nummern – gezählt wird nur im Onboarding (Schritt 1 von 7 …) */
const STEP_ICONS: IconName[] = ['user', 'doc', 'shield', 'check'];
function Steps({ labels }: { labels: string[] }) {
  return (
    <View accessibilityLabel={`Ablauf: ${labels.join(', ')}`} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {labels.map((l, i) => (
        <View key={l} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
            <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : '#D5DEEF' }} />
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? C.blue : C.soft, borderWidth: i === 0 ? 3 : 0, borderColor: '#C9D8FA' }}>
              <Icon name={STEP_ICONS[i]} size={19} color={i === 0 ? '#fff' : C.navy} />
            </View>
            <View style={{ flex: 1, height: 2, backgroundColor: i === labels.length - 1 ? 'transparent' : '#D5DEEF' }} />
          </View>
          <T w={i === 0 ? 'bold' : 'medium'} size={12.5} color={i === 0 ? C.blue : C.muted} center>{l}</T>
        </View>
      ))}
    </View>
  );
}

function Toggle({ kind, onPick }: { kind: Kind; onPick: (k: Kind) => void }) {
  const opts: { k: Kind; label: string; icon: IconName }[] = [{ k: 'customer', label: 'Als Kunde', icon: 'user' }, { k: 'driver', label: 'Als Kurier', icon: 'car' }, { k: 'shop', label: 'Als Geschäft', icon: 'store' }];
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', padding: 5, borderRadius: 24, backgroundColor: '#fff', shadowColor: '#0A1E5C', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
      {opts.map(o => {
        const on = kind === o.k || (o.k === 'driver' && kind === 'company');
        return (
          <Pressable key={o.k} onPress={() => { if (!on) onPick(o.k); }} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={o.label}
            style={{ flex: 1, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? C.blue : 'transparent' }}>
            <Icon name={o.icon} size={22} color={on ? '#fff' : C.navy} />
            <T w="semibold" size={14.5} numberOfLines={1} color={on ? '#fff' : C.navy}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Gleiche Regeln wie im Backend (domain.ts normPhone, nameProblem): alle Fehler auf einmal zeigen, nicht erst nach und nach vom Server */
const phoneOk = (s: string) => { const d = s.replace(/[^\d+]/g, ''); return /^\+\d{9,15}$/.test(d.startsWith('+') ? d : d.startsWith('00') ? '+' + d.slice(2) : d.startsWith('0') ? '+49' + d.slice(1) : '+49' + d); };
const nameBad = (s: string) => !/\p{L}/u.test(s) || /\d/.test(s);

function RegisterPage() {
  const { model, direct } = useFees();
  const params = useLocalSearchParams<{ role?: string; google?: string; ziel?: string; weiter?: string }>(), weiter = backTo(params.weiter);
  const { register, google, apple, showToast } = useSession();
  const termsLive = useTermsLive();
  // Mit Google: kommt vom Login (takePendingGoogle) oder vom Knopf hier – dann ohne E-Mail/Passwort
  const [gs, setGs] = useState<GoogleSignup | null>(() => params.google ? takePendingGoogle() : null);
  const [kind, setKind] = useState<Kind>(shopDoor ? 'shop' : params.role === 'driver' || params.role === 'company' || params.role === 'shop' ? params.role : 'customer');
  const [f, setF] = useState({ companyName: '', legalForm: '', firstName: gs?.firstName ?? '', lastName: gs?.lastName ?? '', email: '', phone: '', password: '', password2: '' });
  const [terms, setTerms] = useState(false), [big, setBig] = useState(false); // big = große, einfache Ansicht (nur Kunden), steht danach am Konto
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ beta?: boolean; contactGate?: boolean; shopSignup?: boolean; shopOpen?: boolean }>('/meta'), staleTime: 3600_000 });
  const gate = !!meta.data?.contactGate; // E-Mail und Handynummer müssen vor dem ersten Öffnen der App bestätigt sein
  const beta = !!meta.data?.beta && !(kind === 'shop' && meta.data.shopOpen); // Geschäfte brauchen keinen Einladungscode mehr, sobald ihr Eingang offen ist
  const [betaCode, setBetaCode] = useState(''); const [codeOpen, setCodeOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const company = kind === 'company', shop = kind === 'shop', deskShop = useDesk() && shop;
  // Was fehlt noch? Statt eines grauen Knopfs sagen wir es beim Tippen auf „Jetzt registrieren“ / „Weiter“
  const emailBad = !!f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim());
  const pwBad = !!f.password && (f.password.length < 10 || !/\d/.test(f.password) || !/[^A-Za-z0-9]/.test(f.password));
  const nameTyped = [f.firstName, f.lastName].some(s => !!s.trim() && nameBad(s));
  const phoneBad = !!f.phone.trim() && !phoneOk(f.phone);
  const missing = [
    company && f.companyName.trim().length < 2 && 'Firmenname', company && !f.legalForm && 'Rechtsform', nameBad(f.firstName) && 'Vorname', nameBad(f.lastName) && 'Nachname', phoneBad && 'gültige Telefonnummer',
    !gs && !f.email.trim() && 'E-Mail', !gs && emailBad && 'gültige E-Mail-Adresse', !gs && !f.password && 'Passwort', !gs && pwBad && 'sicheres Passwort', !gs && !!f.password && !pwBad && f.password2 !== f.password && 'Passwort-Bestätigung', !terms && (termsLive ? 'Zustimmung zu AGB und Datenschutz' : 'Zustimmung zum Datenschutz-Hinweis'), beta && !betaCode.trim() && 'Einladungscode',
  ].filter(Boolean) as string[];
  // Leere Telefonnummer nur nennen, nicht hier sperren: Pflicht prüft der Server (einzelne Konten sind ausgenommen)
  const noNumber = !f.phone.trim() && (gate || kind !== 'customer'), at = missing.findIndex(m => /Passwort|Zustimmung|Einladungscode/.test(m));
  const shown = noNumber && missing.length ? (at < 0 ? [...missing, 'Telefonnummer'] : [...missing.slice(0, at), 'Telefonnummer', ...missing.slice(at)]) : missing;
  const [tried, setTried] = useState(false);
  const [errorTick, setErrorTick] = useState(0);
  const [why, setWhy] = useState(false);
  const [noPhone, setNoPhone] = useState(false); // Pflicht prüft der Server (einzelne Konten sind ausgenommen)
  async function submit() {
    if (missing.length) { setTried(true); setErrorTick(n => n + 1); // zum ersten fehlerhaften Feld springen
      if (missing.includes('Einladungscode')) setCodeOpen(true); return; }
    setBusy(true); setErr(null);
    try {
      const { companyName, legalForm, email, password, password2: _repeat, ...person } = f;
      const data = { ...person, ...(company ? { companyName, legalForm } : {}), role: kind, acceptTerms: terms, ...(betaCode.trim() ? { betaCode: betaCode.trim() } : {}) };
      const me = gs ? await (gs.provider === 'apple' ? apple : google)(gs.credential, data) : await register({ ...data, email, password });
      // Nur eine Einstellung: Klappt sie nicht, ist das Konto trotzdem angelegt und der Schalter bleibt im Menü und im Profil
      if (big && kind === 'customer') await patch<Me>('/me', { settings: { easy: true } }).then(next => queryClient.setQueryData(['me'], next)).catch(() => showToast({ title: 'Die große Ansicht ist noch aus', text: 'Du kannst sie im Menü einschalten.' }));
      const ready = kind === 'customer' && 'contactCheck' in me && me.contactCheck === false; // Demo ohne Bestätigung
      const gated = 'contactOpen' in me && !!me.contactOpen; // Eingangssperre sagt selbst, wie es weitergeht
      if (!gated) showToast({ title: 'Konto erstellt', text: shop ? 'Jetzt kannst du dein Geschäft einrichten.' : ready ? (weiter ? 'Jetzt kannst du loslegen.' : 'Du kannst jetzt Transporte anfragen.') : kind === 'customer' ? 'Bestätige noch deine Handynummer.' : company ? 'Jetzt noch die Daten deines Unternehmens einreichen.' : 'Jetzt noch deine Unterlagen einreichen.' });
      if (weiter && kind === 'customer') { if (ready || gated) openAfterLogin(me as Me, weiter); else router.replace({ pathname: '/customer/verify', params: { weiter } }); return; }
      router.replace(shop ? (params.ziel === 'webseite' ? '/local' : '/shop') as any : kind === 'customer' && (ready || gated) ? '/customer' : kind === 'customer' ? '/customer/verify' : '/driver/onboarding');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'beta_code') setCodeOpen(true);
      setNoPhone(e instanceof ApiError && e.code === 'phone');
      setErr(!(e instanceof ApiError) ? 'Registrierung fehlgeschlagen.' : e.code === 'email_taken' && kind !== 'customer' && !shop ? `${e.message} Ist es ein Kundenkonto? Dann nimm für dein Kurierkonto eine andere E-Mail-Adresse.` : e.message);
    } finally { setBusy(false); }
  }
  const other = (r: Me) => (shop && !r.shopAccount ? ' Für dein Geschäft brauchst du eine andere E-Mail-Adresse.' : '');
  async function withGoogle(credential: string) {
    setBusy(true); setErr(null);
    try {
      const r = await google(credential);
      if ('needsSignup' in r) { setGs({ provider: 'google', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); setF(x => ({ ...x, firstName: x.firstName || r.firstName, lastName: x.lastName || r.lastName })); return; }
      showToast({ title: `Willkommen zurück, ${r.firstName}!`, text: `Zu deinem Google-Konto gibt es schon ein BringMove-Konto.${other(r)}` });
      if (weiter) { openAfterLogin(r, weiter, params.ziel); return; }
      router.replace(r.role === 'driver' || r.shopAccount || shop || kind === 'customer' ? homePath(r, params.ziel) : '/customer?kurier=1'); // Kurier gewählt, aber es ist ein Kundenkonto: erklären
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Google fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function withApple({ credential, firstName, lastName }: AppleResult) {
    setBusy(true); setErr(null);
    try {
      const r = await apple(credential, { firstName, lastName });
      if ('needsSignup' in r) { setGs({ provider: 'apple', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); setF(x => ({ ...x, firstName: x.firstName || r.firstName, lastName: x.lastName || r.lastName })); return; }
      showToast({ title: `Willkommen zurück, ${r.firstName}!`, text: `Zu deinem Apple-Konto gibt es schon ein BringMove-Konto.${other(r)}` });
      if (weiter) { openAfterLogin(r, weiter, params.ziel); return; }
      router.replace(r.role === 'driver' || r.shopAccount || shop || kind === 'customer' ? homePath(r, params.ziel) : '/customer?kurier=1'); // Kurier gewählt, aber es ist ein Kundenkonto: erklären
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Apple fehlgeschlagen.'); } finally { setBusy(false); }
  }
  const pro = kind === 'customer' || kind === 'shop' ? null : kind;
  const errOf = (k: string, msg: string) => (tried && missing.includes(k) ? msg : undefined);
  const form = <>
    {/* Kurier: allein oder als Firma (Wunsch Eigentümer 24.12.2026, vorher unter „Weitere Kontoarten“) */}
    {pro && <View style={{ gap: 8 }}>
      <T w="bold" size={17} color={C.navy}>Wie arbeitest du?</T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
        {([['driver', 'Einzelperson', 'user', 'Ich liefere selbst'], ['company', 'Transportfirma', 'truck', 'Auch Spedition oder Umzug']] as const).map(([k, label, icon, sub]) => {
          const on = kind === k;
          return <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`Als ${label}`}
            style={{ flex: 1, gap: 4, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.blue : '#E4EAF6', backgroundColor: on ? C.soft : '#fff' }}>
            <Icon name={icon} size={22} color={on ? C.blue : C.navy} /><T w="semibold" size={15.5} color={on ? C.blue : C.navy}>{label}</T><T size={13} color={C.muted}>{sub}</T>
          </Pressable>;
        })}
      </View>
    </View>}

    {pro && <View style={{ paddingVertical: 4 }}><Steps labels={STEPS[pro]} /></View>}

    {gs && <Info>{`Du registrierst dich mit deinem ${gs.provider === 'apple' ? 'Apple' : 'Google'}-Konto ${gs.email}. Ein Passwort brauchst du nicht.`}</Info>}

    {shop && <Info>{`Nimm für dein Geschäft eine andere E-Mail-Adresse als für dein privates Konto. Deine Handynummer darf dieselbe sein.${meta.data?.shopSignup === false ? ' Im Moment sind Konten für Geschäfte nur für freigeschaltete E-Mail-Adressen möglich.' : ''}`}</Info>}
    {shop && <T w="bold" size={17} color={C.navy}>Ansprechpartner</T>}
    {company && <>
      <T w="bold" size={17} color={C.navy}>Unternehmen</T>
      <RegField icon="truck" label="Firmenname (wie im Register)" value={f.companyName} onChangeText={set('companyName')} autoCapitalize="words" error={errOf('Firmenname', 'Bitte den Firmennamen angeben.')} />
      <Select icon="doc" label="Rechtsform" value={f.legalForm} onChange={set('legalForm')} options={LEGAL_FORMS.map(v => ({ value: v, label: v }))} />
      <T w="bold" size={17} color={C.navy}>Ansprechpartner</T>
    </>}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <RegField half icon="user" label="Vorname" value={f.firstName} onChangeText={set('firstName')} autoCapitalize="words" error={errOf('Vorname', f.firstName.trim() ? 'Bitte ohne Zahlen.' : 'Bitte Vornamen angeben.')} />
      <RegField half icon="user" label="Nachname" value={f.lastName} onChangeText={set('lastName')} autoCapitalize="words" error={errOf('Nachname', f.lastName.trim() ? 'Bitte ohne Zahlen.' : 'Bitte Nachnamen angeben.')} />
    </View>
    {!gs && <RegField icon="mail" label={company || shop ? 'Geschäftliche E-Mail-Adresse' : 'E-Mail-Adresse'} value={f.email} onChangeText={set('email')} keyboardType="email-address"
      error={errOf('E-Mail', 'Bitte E-Mail angeben.') ?? (tried && emailBad ? 'Bitte gib eine gültige E-Mail-Adresse ein.' : undefined)} />}
    <RegField icon="phone" label={kind === 'customer' ? 'Telefonnummer' : 'Telefonnummer *'} value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad"
      hint={gate ? 'Pflicht: Du bekommst gleich einen Code per SMS.' : kind === 'customer' ? 'Wird zur Bestätigung per SMS und zur Kommunikation benötigt.' : 'Wird zur Verifizierung und Kommunikation benötigt.'}
      error={tried && phoneBad ? 'Bitte gib eine gültige Handynummer ein, z. B. 0151 23456789.' : (noPhone && !f.phone.trim()) || (tried && noNumber) ? 'Bitte gib deine Handynummer an.' : undefined} />
    {!gs && <>
      <RegField icon="lock" label="Passwort" value={f.password} onChangeText={set('password')} secure hint="Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen."
        error={errOf('Passwort', 'Bitte ein Passwort wählen.') ?? (tried && pwBad ? 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.' : undefined)} />
      <RegField icon="lock" label="Passwort bestätigen" value={f.password2} onChangeText={set('password2')} secure error={errOf('Passwort-Bestätigung', 'Die Passwörter stimmen nicht überein.')} />
    </>}

    {/* Vorteile (am Computer stehen sie links neben dem Formular) */}
    {!deskShop && <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', padding: 18, borderRadius: 20, backgroundColor: '#E6EEFD' }}>
      {pro ? <Icon name={company ? 'truck' : 'car'} size={44} color={C.blue} /> : shop ? <Icon name="store" size={44} color={C.blue} /> : <ShieldOk />}
      <View style={{ flex: 1, gap: 4 }}>
        <T w="bold" size={16.5} color={C.navy}>{PERKS[kind].title}</T>
        {PERKS[kind].lines.map(l => (direct && l === 'Auszahlung über BringMove' ? 'Kunden zahlen direkt an euch, ohne Abzug' : l)).map(l => <View key={l} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="check" size={17} color={C.navy} strokeWidth={2.6} /><T size={14.5} color={C.ink} style={{ flex: 1 }}>{l}</T></View>)}
      </View>
    </View>}

    {/* Kurier/Unternehmen: Prüfung */}
    {pro && (
      <Pressable onPress={() => setWhy(!why)} accessibilityRole="button" accessibilityState={{ expanded: why }} accessibilityLabel="Verifizierung erforderlich – mehr erfahren"
        style={{ flexDirection: 'row', gap: 14, padding: 16, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4EAF6' }}>
        <ShieldOk size={38} />
        <View style={{ flex: 1, gap: 4 }}>
          <T w="bold" size={16} color={C.navy}>Verifizierung erforderlich</T>
          <T size={14} color={C.muted}>{company ? 'Deine Firmendaten werden geprüft, bevor du Aufträge annehmen kannst.' : 'Deine Angaben werden geprüft, um als Kurier tätig zu sein.'}</T>
          {why && <T size={14} color={C.ink} style={{ marginTop: 4 }}>{direct ? CHECK_TEXT[pro].replace(' Ausgezahlt wird auf ein Konto deines Unternehmens.', '') : CHECK_TEXT[pro]}</T>}
        </View>
        <IconFill name="info" size={22} color={C.blue} />
      </Pressable>
    )}

    {kind === 'driver' && <Info tone="grey">Hinweis: Wenn du regelmäßig Lieferungen gegen Bezahlung übernimmst, brauchst du in Deutschland in der Regel ein Kleingewerbe (online meist in etwa 15 Minuten erledigt). Du handelst bei BringMove auf eigene Rechnung – Preis, Zeiten und Aufträge bestimmst du selbst.</Info>}
    {pro && <Info tone="grey">{model}</Info>}

    {beta && (codeOpen || betaCode
      ? <RegField icon="lock" label="Einladungscode" value={betaCode} onChangeText={setBetaCode} error={errOf('Einladungscode', 'Im Moment geht die Registrierung nur mit Einladungscode.')} />
      : <View style={{ alignSelf: 'flex-start' }}><LinkBtn label="Du hast einen Einladungscode?" size={15} icon="lock" onPress={() => setCodeOpen(true)} /></View>)}
    {kind === 'customer' && <Check on={big} onPress={() => setBig(!big)} label="Große, einfache Ansicht mit großer Schrift einschalten (jederzeit änderbar)" />}
    <Check on={terms} onPress={() => setTerms(!terms)} label={termsLive ? 'Ich akzeptiere die AGB und habe die Datenschutzerklärung gelesen.' : 'Ich möchte ein Konto bei BringMove und habe die Datenschutzerklärung gelesen.'} />
    {!termsLive && <T size={13} color={C.muted}>{direct ? '' : 'Zurzeit sind alle Zahlungen Testzahlungen: Es fließt kein echtes Geld. '}Unsere AGB folgen, dann bitten wir dich um deine Zustimmung.</T>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
      {termsLive && <LinkBtn label="AGB lesen" size={14} onPress={() => openLegal('agb')} />}
      <LinkBtn label="Datenschutzerklärung lesen" size={14} onPress={() => openLegal('datenschutz')} />
    </View>

    <ErrorText>{tried && missing.length ? `${phoneBad || emailBad || pwBad || nameTyped ? 'Bitte prüfe' : 'Es fehlt noch'}: ${shown.join(', ')}.` : err}</ErrorText>
    <Button label={pro ? 'Weiter' : 'Jetzt registrieren'} arrow onPress={submit} loading={busy} />
    {!gs && <SocialButtons mode="signup" below onGoogle={withGoogle} onApple={withApple} onError={setErr} />}
    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 4 }}>
      <T size={15} color={C.muted}>Du hast bereits ein Konto?</T>
      <LinkBtn label="Einloggen" size={15} onPress={() => router.replace(weiter ? { pathname: '/login', params: { weiter } } : kind === 'customer' ? '/login?role=customer' : shop && params.ziel === 'webseite' ? '/login?ziel=webseite' as any : '/login?role=driver')} />
    </View>
  </>;
  if (deskShop) return <Screen padded={false} gap={0} bg="#F6F8FD" wide errorTick={errorTick}>
    <DeskSplit title="Dein Geschäft im Netz, kostenlos" text="Leg ein Konto an, wähl deine Branche und füll deine Seite direkt hier am Computer aus. Du siehst dabei immer, wie sie für Besucher aussieht."
      points={['Öffnungszeiten, Fotos, Angebote und Route', 'Passendes Design für deine Branche', 'Online geht erst etwas, wenn du es bestätigst']} image={<DeskExample />}>
      <T w="bold" size={22} color={C.navy}>Geschäft registrieren</T>{form}
    </DeskSplit>
  </Screen>;
  return (
    <Screen padded={false} gap={0} bg="#F6F8FD" errorTick={errorTick}>
      {/* Kopf: Bild mit Logo, „Registrieren“ und Untertitel */}
      <View style={{ height: 300, overflow: 'hidden' }}>
        <Image source={pro ? HEAD_KURIER : HEAD_KUNDE} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} accessibilityLabel={pro ? 'Kurier mit Rucksack in der Stadt' : 'Stadt im Abendlicht'} />
        <Fade to="right" stops={pro ? [[0, WHITE, 0.96], [0.6, WHITE, 0.82], [1, WHITE, 0]] : [[0, WHITE, 0.92], [0.6, WHITE, 0.55], [1, WHITE, 0]]} />
        <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 6 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : shopDoor ? leaveToSite() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center', marginLeft: -4 }}>
            <Icon name="back" size={22} color={C.navy} />
          </Pressable>
          <View style={{ marginTop: 6 }}><Logo height={44} /></View>
          <T w="extrabold" size={36} color={C.navy} style={{ marginTop: 10 }}>Registrieren</T>
          <T w="semibold" size={16.5} color={C.navy}>{SUB[kind]}</T>
        </View>
      </View>

      {/* Weißes Feld über dem Bild */}
      <View style={{ marginTop: -36, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#F6F8FD', paddingHorizontal: 18, paddingTop: 0, paddingBottom: 30, gap: 14 }}>
        {shopDoor ? <View style={{ height: 10 }} /> : <View style={{ marginTop: -4 }}><Toggle kind={kind} onPick={setKind} /></View>}
        {form}
      </View>
    </Screen>
  );
}

/** Behält die bisherige Gestaltung (lib/look.ts) */
export default function Register() { return <Classic><RegisterPage /></Classic>; }
