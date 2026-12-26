/* Kontakt bestätigen (Kunden und Kuriere): Handynummer per SMS-Code, E-Mail per Link. Kunden brauchen keine Ausweisprüfung (Entscheidung Eigentümer 08.12.2026). */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, HeaderSub, IconFill, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe, useSession, refreshAll } from '@/lib/session';
import { publishDraft, type Req } from '@/lib/draft';
import { EmailVerifyHint } from '@/components/EmailVerify';
import { PhoneConfirm } from '@/components/PhoneConfirm';
import { phoneOpen } from '@/components/ContactCheck';
import { backTo } from '@/lib/weiter';

export default function Verify() {
  const me = useMe();
  // Gegenstand aus dem Suchfeld der Startseite: nach der Bestätigung geht es damit in die Anfrage
  const { title, art, ad, weiter } = useLocalSearchParams<{ title?: string; art?: string; ad?: string; weiter?: string }>(), next = backTo(weiter);
  const { draft, saveDraft, showToast } = useSession();
  const item = (done: boolean, label: string, sub: string) => <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }}><IconFill name={done ? 'ok' : 'pending'} size={26} color={done ? C.green : C.disabled} /><View><T w="bold">{label}</T><T size={13} color={C.muted}>{sub}</T></View></View>;
  const courier = me.role === 'driver';
  async function finish() {
    await refreshAll();
    if (courier) {
      showToast({ title: 'Handynummer bestätigt', text: me.emailVerified ? 'Du kannst jetzt Angebote abgeben.' : 'Bestätige noch deine E-Mail-Adresse.' });
      if (me.emailVerified) router.dismissTo('/driver');
      return;
    }
    if (me.shopAccount) { showToast({ title: 'Handynummer bestätigt', text: 'Jetzt kannst du deinen Laden einrichten.' }); router.dismissTo('/shop' as any); return; }
    if (draft) { try { await publishDraft(draft as Req); await saveDraft(null); await refreshAll(); showToast({ title: 'Handynummer bestätigt', text: 'Deine gespeicherte Anfrage wurde veröffentlicht.' }); } catch { showToast({ title: 'Handynummer bestätigt', text: 'Bitte veröffentliche deine Anfrage erneut.' }); } }
    else showToast({ title: 'Handynummer bestätigt', text: next ? 'Jetzt kannst du loslegen.' : 'Du kannst jetzt Transporte anfragen.' });
    router.dismissTo('/customer');
    if (next) { router.push(next as any); return; }
    if (title || art || ad) router.push({ pathname: '/customer/request', params: ad ? { ad } : title ? { title } : { art } });
  }
  return (
    <Screen header={<HeaderSub title="Kontakt bestätigen" />}>
      <T w="bold" size={22} color={C.navy}>Registrierung abschließen</T><T size={16}>{courier ? 'E-Mail und Handynummer müssen bestätigt sein, bevor du Angebote abgibst oder dir Geld auszahlen lässt.' : me.shopAccount ? 'Damit nur echte Geschäfte auf BringMove sind.' : 'Damit nur echte Personen Transporte anfragen. Zum Buchen brauchst du auch die bestätigte E-Mail-Adresse.'}</T>
      <Card padded>{item(me.emailVerified, me.emailVerified ? 'E-Mail bestätigt' : 'E-Mail noch nicht bestätigt', me.email)}{item(me.phoneVerified, me.phoneVerified ? 'Handynummer bestätigt' : 'Handynummer noch nicht bestätigt', me.phone ? me.phone.replace(/ /g, '\u00A0') : 'Noch nicht hinterlegt')}</Card>
      <EmailVerifyHint me={me} />
      {phoneOpen(me) ? <PhoneConfirm me={me} onDone={finish} />
        : <Button label="Fertig" onPress={() => (courier ? router.dismissTo('/driver') : finish())} />}
      <Info tone="grey">Wir speichern nur, was für die Sicherheit der Übergabe nötig ist.</Info>
    </Screen>
  );
}
