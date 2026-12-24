import { Platform, Share } from 'react-native';
import { openLegal, useTermsLive } from '@/lib/legal';
import { Card, HeaderSub, Info, List, Row, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { useFees } from '@/lib/fees';
import { get } from '@/lib/api';
const S = [['Was Kuriere sehen', 'Vor der Bestätigung nur Stadtteil, Größe, Zeitfenster und Fotos. Die genaue Abholadresse nach deiner Bestätigung, die Lieferadresse erst nach bestätigter Abholung.'],
  ['Zahlung', 'Bezahlt wird über BringMove. Für Auszahlungen speichern wir die IBAN von Kurieren verschlüsselt. Für die gesetzliche Meldepflicht zählen wir je Kalenderjahr Aufträge und Umsätze.'],
  ['Chat', 'Ein automatischer Filter hält Telefonnummern, E-Mail-Adressen, Links und Bankdaten zurück, solange nicht gebucht ist.'],
  ['Pflichtfotos', 'Fotos zeigen nur den Gegenstand – keine Personen, Hausnummern oder Kennzeichen. Sie dienen ausschließlich der Klärung von Schäden.'],
  ['Live-Standort', 'Kuriere können ihren Standort freiwillig für einen einzelnen Auftrag teilen, nur zwischen Abholung und Ankunft am Lieferort. Der Kunde sieht auf einer Karte, in welcher Straße der Kurier ist (auf etwa 10 Meter gerundet). Es gibt keinen Verlauf, die letzte Position wird danach gelöscht. Beenden geht jederzeit. Die Karte lädt Kartenbilder von OpenStreetMap.'],
  ['Prüfunterlagen', 'Ausweisfotos und Selfies sehen nur die Mitarbeitenden, die die Prüfung durchführen. Sie dienen ausschließlich der Identitätsprüfung. Die Ausweis-Rückseite löschen wir 30 Tage nach der Freigabe, den Rest mit deinem Konto. Nicht eingereichte Fotos verschwinden nach 24 Stunden.'],
  ['Speicherdauer', 'Gelesene Benachrichtigungen bleiben 90 Tage sichtbar.']];

const DIRECT_PAY = 'Kunden bezahlen Kuriere direkt, BringMove bekommt keine Zahlungsdaten. Wir speichern Preis, gewählte Zahlungswege und ob der Kurier den Erhalt bestätigt hat. Für die gesetzliche Meldepflicht zählen wir je Kalenderjahr Aufträge und Umsätze.';
/** Datenauskunft (DSGVO Art. 15/20): JSON vom Server holen und als Datei speichern bzw. teilen */
async function downloadMyData() {
  const data = await get<Record<string, unknown>>('/me/export');
  const text = JSON.stringify(data, null, 2), name = `bringmove-daten-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else await Share.share({ title: name, message: text });
  return true;
}

export default function Privacy() {
  const { token } = useSession(); const { run } = useAction(); const termsLive = useTermsLive(), { direct } = useFees();
  return <Screen header={<HeaderSub title="Datenschutz" />}>
    <T size={14.5} color={C.muted}>Das Wichtigste in Kürze. Verbindlich ist die vollständige Datenschutzerklärung.</T>
    {!termsLive && !direct && <Info icon="alert">Die Bezahlung ist zurzeit eine Testzahlung. Den Zahlungsdienst ergänzen wir hier, bevor echte Zahlungen starten.</Info>}
    <Card padded style={{ gap: 6 }}>{S.map(([h, t]) => <T key={h}><T w="bold" color={C.navy}>{h}{'\n'}</T>{direct && h === 'Zahlung' ? DIRECT_PAY : t}</T>)}</Card>
    <List>
      <Row label="Datenschutzerklärung (vollständig)" onPress={() => openLegal('datenschutz')} />
      {termsLive ? <Row label="AGB" onPress={() => openLegal('agb')} /> : <Row label="AGB" value="Entwurf – gelten noch nicht" />}
      <Row label="Impressum" onPress={() => openLegal('impressum')} />
    </List>
    {token && <>
      <T w="bold" size={18} color={C.navy}>Meine Daten</T>
      <List><Row label="Meine Daten herunterladen" onPress={() => run(downloadMyData, { title: 'Deine Daten', text: Platform.OS === 'web' ? 'Die Datei wurde heruntergeladen.' : 'Wähle, wo du die Datei speichern möchtest.' })} /></List>
      <T size={13} color={C.muted}>Datenauskunft nach DSGVO: alle Daten, die BringMove zu deinem Konto gespeichert hat, als Datei (JSON). Konto löschen kannst du im Profil.</T>
    </>}
  </Screen>;
}
