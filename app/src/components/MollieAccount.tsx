/* Auszahlungskonto bei Mollie (Schritt 3 des Mollie-Plans, Eigentümer 22.12.2026).
 * Ersetzt das alte IBAN-Formular, sobald Mollie aktiv ist (me.driver.payoutAccount.required).
 * Kurier: eigenes Konto (Adresse wird für Mollie vorausgefüllt). Unternehmen: Konto auf die Firma, gilt für das ganze Team.
 * Teamfahrer: nichts einzurichten. BringMove sieht die IBAN nicht – die liegt bei Mollie. */
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field, IconFill, Info, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { post, type PayoutAccount } from '@/lib/api';

/** Rückmeldungen nach dem Rücksprung von Mollie (?mollie=…) */
export const MOLLIE_RESULT: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: 'Dein Konto ist mit BringMove verbunden. Mollie prüft jetzt deine Angaben.' },
  abgebrochen: { ok: false, text: 'Du hast die Einrichtung abgebrochen. Du kannst sie jederzeit neu starten.' },
  abgelaufen: { ok: false, text: 'Der Einrichtungslink ist abgelaufen. Bitte starte die Einrichtung neu.' },
  vergeben: { ok: false, text: 'Dieses Mollie-Konto ist schon mit einem anderen BringMove-Konto verbunden. Bitte nimm ein eigenes Konto oder schreib unserem Support.' },
  'anderes-konto': { ok: false, text: 'Du hast ein anderes Mollie-Konto gewählt als beim letzten Mal. Bitte nimm dein bisheriges Konto oder schreib unserem Support.' },
  fehler: { ok: false, text: 'Mollie war gerade nicht erreichbar. Bitte versuche es gleich noch einmal.' },
};

const STATUS: Record<PayoutAccount['status'], { label: string; tone: 'green' | 'grey' | 'orange' | 'blue' }> = {
  none: { label: 'Noch nicht eingerichtet', tone: 'grey' },
  link_created: { label: 'Einrichtung begonnen', tone: 'blue' },
  'needs-data': { label: 'Mollie braucht noch Angaben', tone: 'orange' },
  'in-review': { label: 'Mollie prüft dein Konto', tone: 'blue' },
  completed: { label: 'Bereit', tone: 'green' },
  company: { label: 'Über dein Unternehmen', tone: 'green' },
};

const open = (url: string) => { if (Platform.OS === 'web') window.location.assign(url); else Linking.openURL(url).catch(() => {}); };

/** Kurze Statuszeile für Einnahmen und Profil */
export function mollieStatusText(p: PayoutAccount) {
  if (p.viaCompany) return 'Ausgezahlt wird an dein Unternehmen';
  if (p.ready) return 'Bereit für Auszahlungen';
  return STATUS[p.status]?.label ?? 'Noch nicht eingerichtet';
}

export function MollieAccount({ result }: { result?: string }) {
  const me = useMe();
  const p = me.driver?.payoutAccount;
  const company = me.driver?.accountType === 'company';
  const [street, setStreet] = useState(''); const [zip, setZip] = useState(''); const [city, setCity] = useState('');
  const { run, busy, error } = useAction();
  const refresh = useAction();
  if (!p) return null;
  const msg = result ? MOLLIE_RESULT[result] : undefined;
  const st = STATUS[p.status] ?? STATUS.none;

  if (p.viaCompany) return <>
    <T w="extrabold" size={28} color={C.navy}>Auszahlung</T>
    <Info>Du fährst für {me.employer?.name ?? 'ein Unternehmen'}. Ausgezahlt wird an das Mollie-Konto deines Unternehmens – du musst nichts einrichten.</Info>
  </>;

  const missing = company ? [] : [street.trim().length < 3 && 'Straße und Hausnummer', !/^\d{5}$/.test(zip) && 'PLZ', city.trim().length < 2 && 'Ort'].filter(Boolean) as string[];
  const start = async () => {
    const r = await run(() => post<{ url: string }>('/driver/mollie/link', company ? {} : { street: street.trim(), zip, city: city.trim() }));
    if (r?.url) open(r.url);
  };
  return <>
    <T w="extrabold" size={28} color={C.navy}>Auszahlungskonto bei Mollie</T>
    {msg && <Info icon={msg.ok ? 'info' : 'alert'}>{msg.text}</Info>}
    <Card padded style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {p.ready ? <IconFill name="ok" size={26} color={C.green} /> : <IconFill name="info" size={26} color={C.blue} />}
        <View style={{ flex: 1 }}><T w="bold" color={C.navy}>{p.ready ? 'Dein Konto ist bereit' : 'Stand deines Kontos'}</T></View>
        <Chip label={st.label} tone={st.tone} dot={st.tone !== 'green'} />
      </View>
      <T size={15}>{p.ready ? 'Du kannst Angebote abgeben. Dein Anteil wird nach dem Übergabe-PIN über Mollie an dich weitergeleitet.' : 'Ohne fertig geprüftes Konto kannst du keine Angebote abgeben.'}</T>
    </Card>

    <T size={16}>Dein Verdienst kommt über Mollie, unseren Zahlungsdienstleister. Dafür richtest du einmal ein eigenes Konto bei Mollie ein. Mollie prüft deine Angaben und dein Bankkonto – BringMove sieht deine IBAN nicht.</T>
    {company
      ? <Info>Das Konto läuft auf dein Unternehmen ({me.company?.name}). Alle Lieferfahrten deines Teams werden dorthin ausgezahlt. Name und Anschrift übernehmen wir aus deinen Firmendaten.</Info>
      : <Info>Mollie nimmt für Auszahlungen in der Regel Unternehmen auf, zum Beispiel mit Kleingewerbe. Ob es in deinem Fall auch ohne Gewerbe geht, prüft Mollie bei der Einrichtung.</Info>}

    {p.needsData && p.dashboardUrl && <Button label="Angaben bei Mollie ergänzen" arrow onPress={() => open(p.dashboardUrl!)} />}

    {!p.ready && !p.needsData && <>
      {!company && p.status === 'none' && <>
        <T w="bold" size={18} color={C.navy}>Deine Anschrift für Mollie</T>
        <Field icon="pin" label="Straße und Hausnummer" value={street} onChangeText={setStreet} autoCapitalize="words" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 120 }}><Field label="PLZ" value={zip} onChangeText={v => setZip(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Ort" value={city} onChangeText={setCity} autoCapitalize="words" /></View>
        </View>
      </>}
      {!p.enabled && <Info tone="grey">Die Einrichtung wird gerade freigeschaltet. Wir sagen dir Bescheid, sobald es losgeht.</Info>}
      {p.enabled && missing.length > 0 && p.status === 'none' && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}
      <Button label={p.status === 'none' ? 'Konto bei Mollie einrichten' : 'Einrichtung bei Mollie fortsetzen'} arrow loading={busy}
        disabled={!p.enabled || (p.status === 'none' && missing.length > 0)} onPress={start} />
    </>}
    <ErrorText>{error}</ErrorText>
    {p.enabled && p.status !== 'none' && !p.ready && <Button label="Stand aktualisieren" kind="outline" loading={refresh.busy} onPress={() => refresh.run(() => post('/driver/mollie/refresh'))} />}
    <ErrorText>{refresh.error}</ErrorText>
  </>;
}
