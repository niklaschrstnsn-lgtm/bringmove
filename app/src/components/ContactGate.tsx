/**
 * Eingangssperre (Eigentümer 22.12.2026): Ohne bestätigte E-Mail-Adresse und Handynummer kommt niemand in die App.
 * Liegt über der ganzen App, solange der Server me.contactOpen meldet (backend/src/terms.ts); er lehnt bis dahin auch alle anderen Anfragen ab.
 * Nur die Seiten aus den Mails (/email-confirm, /reset) bleiben frei. Bestätigt man die E-Mail auf einem anderen Gerät, geht es hier von selbst weiter.
 */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, ErrorText, Field, IconFill, LinkBtn, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { EmailVerifyHint } from '@/components/EmailVerify';
import { PhoneConfirm } from '@/components/PhoneConfirm';
import { api, type Me } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useDesk } from '@/lib/desk';
import { refreshAll, useSession } from '@/lib/session';
import { CLASSIC as C } from '@/lib/theme';
import { Classic } from '@/lib/look';

function ContactGatePage() {
  const { me, showToast } = useSession();
  const path = usePathname();
  const was = useRef<string | null>(null); // Konto, das gerade noch gesperrt war
  const open = me?.contactOpen;
  useEffect(() => {
    if (!me) { was.current = null; return; }
    if (open) { was.current = me.id; return; }
    if (was.current !== me.id) return;
    was.current = null;
    void refreshAll(); // die Seiten darunter wurden bis eben abgelehnt
    showToast({ title: 'Alles bestätigt', text: 'Willkommen bei BringMove!' });
  }, [me, open, showToast]);
  if (!me || !open || path === '/email-confirm' || path === '/reset') return null;
  return <Gate me={me} open={open} />;
}

function Gate({ me, open }: { me: Me; open: { email: boolean; phone: boolean } }) {
  const { logout } = useSession(), desk = useDesk();
  const insets = useSafeAreaInsets();
  const line = (todo: boolean, label: string, sub: string) => (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }}>
      <IconFill name={todo ? 'pending' : 'ok'} size={26} color={todo ? C.disabled : C.green} />
      <View style={{ flex: 1 }}><T w="bold">{label}</T><T size={13} color={C.muted}>{sub}</T></View>
    </View>
  );
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', zIndex: 40 }]} accessibilityViewIsModal>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {!desk && <Logo height={34} />}
        <View style={{ gap: 6 }}>
          <T w="bold" size={22} color={C.navy}>Registrierung abschließen</T>
          <T size={16}>{open.email && open.phone ? 'Bestätige deine E-Mail-Adresse und deine Handynummer, dann kann es losgehen.' : open.email ? 'Bestätige noch deine E-Mail-Adresse, dann kann es losgehen.' : 'Bestätige noch deine Handynummer, dann kann es losgehen.'}</T>
        </View>
        <Card padded>
          {line(open.email, open.email ? 'E-Mail noch nicht bestätigt' : 'E-Mail bestätigt', me.email)}
          {(open.phone || me.phoneVerified) && line(open.phone, open.phone ? 'Handynummer noch nicht bestätigt' : 'Handynummer bestätigt', me.phone ? me.phone.replace(/ /g, '\u00A0') : 'Noch nicht hinterlegt')}
        </Card>
        {open.email && <><EmailVerifyHint me={me} /><ChangeEmail /></>}
        {open.phone && <PhoneConfirm me={me} />}
        <T size={14} color={C.muted}>So sind bei BringMove nur echte Personen unterwegs. Keine Mail da? Schau auch im Spam-Ordner nach. Bei Problemen schreib uns an bringmove.de@gmail.com.</T>
        {!desk && <LinkBtn label="Abmelden" color={C.muted} onPress={() => void logout()} />}
      </ScrollView>
    </View>
  );
}

/** Vertippt? Adresse ändern – der neue Link geht sofort raus */
function ChangeEmail() {
  const { run, busy, error } = useAction();
  const [on, setOn] = useState(false); const [email, setEmail] = useState('');
  if (!on) return <LinkBtn label="E-Mail-Adresse ändern" size={14} onPress={() => setOn(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <Field icon="mail" label="Neue E-Mail-Adresse" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <ErrorText>{error}</ErrorText>
      <Button label="Ändern und Link senden" kind="outline" loading={busy} why="Gib deine neue E-Mail-Adresse ein." disabled={!email.trim()} onPress={async () => { if (await run(() => api('PATCH', '/me', { email: email.trim() }))) { setOn(false); setEmail(''); } }} />
    </View>
  );
}

/** Behält die bisherige Gestaltung (lib/look.ts) */
export function ContactGate() { return <Classic><ContactGatePage /></Classic>; }
