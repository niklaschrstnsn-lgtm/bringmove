/* Privat ohne Gewerbe: Stand der Jahresgrenze und „Gewerbe hinzufügen“ (Nachweis hochladen, das Team prüft, gleiches Konto) */
import { useFees } from '@/lib/fees';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorText, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { DocNotice } from '@/components/DocNotice';
import { TradeGuide } from '@/components/TradeInfo';
import { LimitBar, REACHED_TEXT } from '@/components/PrivateLimit';
import { C } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';

export default function PrivateDriver() {
  const { direct } = useFees();
  const { me, showToast } = useSession();
  const { run, busy, error } = useAction();
  const header = <HeaderSub title="Privat ohne Gewerbe" />;
  if (!me) return <Screen header={header}><Loading /></Screen>;
  const l = me.driver?.privateLimit;
  if (!l) return <Screen header={header}><Info>Für dein Konto gibt es keine Jahresgrenze.</Info><Button label="Zum Profil" kind="outline" onPress={() => router.replace('/driver/profile')} /></Screen>;
  const upload = async () => {
    const up = await run(() => pickAndUpload('library', false, false, true)); if (!up) return;
    if (await run(() => post<Me>('/driver/trade', { photoId: up.id }))) { await refreshAll(); showToast({ title: 'Nachweis hochgeladen', text: 'Wir prüfen ihn und melden uns bei dir.' }); }
  };
  return (
    <Screen header={header}>
      <Card padded style={{ gap: 10 }}>
        <T w="bold" size={16.5} color={C.navy}>{`Dein Stand ${l.year}`}</T>
        <LimitBar l={l} />
        <T size={14} color={C.muted}>{`${l.rides} ${l.rides === 1 ? 'gebuchte Lieferfahrt' : 'gebuchte Lieferfahrten'} in diesem Jahr`}</T>
      </Card>
      {l.reached && <T>{`Du hast deine Grenze für dieses Jahr erreicht. ${REACHED_TEXT} Bis dahin kannst du Aufträge ansehen und gebuchte Lieferfahrten zu Ende bringen.`}</T>}
      <View style={{ gap: 6 }}>
        <T w="bold" size={16.5} color={C.navy}>So zählt die Grenze</T>
        <T size={14.5}>Es zählt der volle Betrag deiner Lieferfahrten ab der Buchung{direct ? '' : ', mit Trinkgeld über die App'}. Wird eine Lieferfahrt storniert, zählt sie nicht mehr.</T>
        <T size={14.5}>Hast du noch andere Nebeneinkünfte, zählen sie mit. Darum kümmerst du dich selbst.</T>
      </View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <T w="bold" size={18} color={C.navy}>Gewerbe hinzufügen</T>
      {l.request?.status === 'pending' ? <Info>Dein Gewerbenachweis wird geprüft. Du bekommst eine Benachrichtigung, sobald es weitergeht.</Info> : <>
        <T>Mit Gewerbe fährst du ohne Grenze. Dein Konto und deine Bewertungen bleiben.</T>
        {l.request?.status === 'rejected' && <Info icon="alert">{`Nachweis nicht bestätigt: ${l.request.reason ?? 'Bitte lade ihn noch einmal hoch.'}`}</Info>}
        <TradeGuide />
        <DocNotice doc="trade" />
        <Button label="Gewerbeanmeldung hochladen" loading={busy} onPress={upload} />
        <Button label={l.reached ? 'Bis Januar warten' : 'Privat bleiben'} kind="link" onPress={() => router.back()} />
      </>}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
