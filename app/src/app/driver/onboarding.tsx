/* Fahrer werden: persönliche Daten, Ausweis, Führerschein, Live-Selfie, Fahrzeug.
 * Transportunternehmen haben vorher einen Schritt „Unternehmen“ (Firmendaten, Gewerbenachweis, Versicherung). */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Check, ChoiceChips, Field, HeaderSub, Icon, IconFill, Info, Screen, Select, T, ErrorText } from '@/components/ui';
import { TradeGuide } from '@/components/TradeInfo';
import { C } from '@/lib/theme';
import { useFees } from '@/lib/fees';
import { money } from '@/lib/format';
import { useMe, useSession } from '@/lib/session';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { post, api, type Company, type Me } from '@/lib/api';
import { LEGAL_FORMS, NO_REGISTER } from '@/lib/company';
import { ModePicker, type Mode } from '@/components/Modes';
import type { IconName } from '@/components/Icon';
import { VehiclePicker, vehicleBody, vehicleValid, type VehicleValue } from '@/components/VehiclePicker';

type CompanyForm = { name: string; legalForm: string; street: string; zip: string; city: string; vatId: string; taxNo: string; registerNo: string; registerCourt: string; fleetSize: string; heavyVehicles: boolean; licenseNo: string; insuranceConfirmed: boolean };
const companyForm = (c: Company): CompanyForm => ({ name: c.name, legalForm: c.legalForm, street: c.street ?? '', zip: c.zip ?? '', city: c.city ?? '', vatId: c.vatId ?? '', taxNo: c.taxNo ?? '', registerNo: c.registerNo ?? '', registerCourt: c.registerCourt ?? '', fleetSize: c.fleetSize ? String(c.fleetSize) : '1', heavyVehicles: c.heavyVehicles, licenseNo: c.licenseNo ?? '', insuranceConfirmed: c.insuranceConfirmed });
/** Was im Schritt „Firmendaten“ noch fehlt (leer = vollständig) */
function companyMissing(c: CompanyForm, upload: boolean) {
  const reg = NO_REGISTER.includes(c.legalForm) || !!(c.registerNo.trim() && c.registerCourt.trim());
  return [
    c.name.trim().length < 2 && 'Firmenname', !c.legalForm && 'Rechtsform', c.street.trim().length < 3 && 'Straße', !/^\d{5}$/.test(c.zip) && 'PLZ', c.city.trim().length < 2 && 'Ort',
    !(c.vatId.trim() || c.taxNo.trim()) && 'USt-IdNr. oder Steuernummer', !reg && 'Registernummer und Registergericht',
    !(Number(c.fleetSize) >= 1) && 'Anzahl Fahrzeuge', c.heavyVehicles && !c.licenseNo.trim() && 'Lizenznummer',
    !upload && (NO_REGISTER.includes(c.legalForm) ? 'Gewerbeanmeldung' : 'Registerauszug'), !c.insuranceConfirmed && 'Bestätigung der Versicherung',
  ].filter(Boolean) as string[];
}

function H({ t, s }: { t: string; s: string }) { return <View style={{ gap: 4 }}><T w="extrabold" size={30} color={C.navy}>{t}</T><T size={17}>{s}</T></View>; }
export default function Onboarding() {
  const me = useMe();
  const resubmit = me.driver?.verification === 'rejected';
  const isCompany = me.accountType === 'company' && !!me.company;
  // Schlüssel der Schritte; Unternehmen haben zusätzlich „company“ am Anfang
  // Private Fahrer: zusätzlich „Gewerbe & Versicherung“ am Ende (backend/src/trade.ts)
  const isPrivate = !isCompany && me.driver?.accountType === 'individual';
  // Transportarten (backend/src/modes.ts): Führerschein + Fahrzeug nur mit Auto. Unternehmen fahren immer mit Fahrzeug.
  const [modes, setModes] = useState<Mode[]>(() => (me.driver?.modes as Mode[] | undefined) ?? ['car']);
  const car = isCompany || modes.includes('car');
  type Key = 'company' | 'person' | 'modes' | 'id' | 'license' | 'selfie' | 'vehicle' | 'trade';
  const keys: Key[] = isCompany ? ['company', 'person', 'id', 'license', 'selfie', 'vehicle']
    : [...(['person', 'modes', 'id'] as Key[]), ...(car ? ['license'] as Key[] : []), 'selfie', ...(car ? ['vehicle'] as Key[] : []), ...(isPrivate ? ['trade'] as Key[] : [])];
  const [step, setStep] = useState(isCompany && me.company?.submitted ? 2 : 1);
  const key = keys[step - 1];
  const total = keys.length;
  const [f, setF] = useState({ firstName: me.firstName, lastName: me.lastName, birthDate: me.birthDate ?? '', vehicleType: me.driver?.vehicle.type ?? (isCompany ? 'Transporter' : 'Kombi'), vehiclePlate: me.driver?.vehicle.plate ?? '', vehicleArea: me.driver?.vehicle.area ?? '' });
  const [veh, setVeh] = useState<VehicleValue>(() => ({ model: me.driver?.vehicle.model ?? '', custom: me.driver?.vehicle.custom ?? '', type: me.driver?.vehicle.type ?? (isCompany ? 'Transporter' : 'Kombi'), area: me.driver?.vehicle.model === 'other' ? me.driver?.vehicle.area ?? '' : '' }));
  const [c, setC] = useState<CompanyForm | null>(me.company ? companyForm(me.company) : null);
  const [trade, setTrade] = useState<{ id: string; local: string } | null>(null);
  const [ids, setIds] = useState<({ id: string; local: string } | null)[]>([null, null]);
  const [lic, setLic] = useState<({ id: string; local: string } | null)[]>([null, null]);
  const [selfie, setSelfie] = useState<{ id: string; local: string } | null>(null);
  const [tradeStatus, setTradeStatus] = useState<'' | 'registered' | 'later' | 'none' | 'neighbor'>('');
  const [tradeDoc, setTradeDoc] = useState<{ id: string; local: string } | null>(null);
  const [insurance, setInsurance] = useState(false);
  const [duties, setDuties] = useState(false);
  const [independent, setIndependent] = useState(false);
  const cap = useFees().privateCap;
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const setc = <K extends keyof CompanyForm>(k: K) => (v: CompanyForm[K]) => setC(x => x && ({ ...x, [k]: v }));
  const missingCompany = key === 'company' && c ? companyMissing(c, !!trade || !!me.company?.tradeLicenseUploaded) : [];
  const valid = key === 'company' ? !!c && !missingCompany.length
    : key === 'modes' ? modes.length > 0
    : key === 'person' ? !!(f.firstName && f.lastName && /^\d\d\.\d\d\.\d{4}$/.test(f.birthDate)) : key === 'id' ? ids.every(Boolean) : key === 'license' ? lic.every(Boolean) : key === 'selfie' ? !!selfie : key === 'trade' ? planFits(tradeStatus, car) && insurance && duties && independent && (tradeStatus !== 'registered' || !!tradeDoc) : f.vehiclePlate.trim().length >= 4 && vehicleValid(veh);
  const next = async () => {
    if (key === 'company' && c && !me.company?.submitted) {
      if (!trade) return; // Upload ist Pflicht (wird erneut verlangt, falls die Seite neu geladen wurde)
      const r = await run(() => api('PUT', '/company', { ...c, fleetSize: Number(c.fleetSize), tradeLicensePhotoId: trade.id }));
      if (r) setStep(step + 1);
      return;
    }
    if (step < total) { setStep(step + 1); return; }
    const r = await run(() => post<Me>('/driver/onboarding', { firstName: f.firstName, lastName: f.lastName, birthDate: f.birthDate, idPhotoIds: ids.map(x => x!.id), selfiePhotoId: selfie!.id,
      ...(isCompany ? {} : { modes }), ...(car ? { ...f, ...vehicleBody(veh, 'onboarding'), licensePhotoIds: lic.map(x => x!.id) } : {}),
      ...(isPrivate ? { trade: tradeStatus, insuranceConfirmed: insurance, dutiesConfirmed: duties, independentConfirmed: independent, ...(tradeStatus === 'registered' ? { tradePhotoId: tradeDoc!.id } : {}) } : {}) }));
    if (!r) return;
    // Sofort bestätigt (z. B. Demo) oder Prüfung durch das Team – die Meldung muss zum echten Stand passen
    showToast(r.driver?.verification === 'verified' ? { title: 'Prüfung bestanden', text: 'Du kannst jetzt online gehen.' }
      : { title: 'Unterlagen eingereicht', text: isCompany ? 'Wir prüfen dein Unternehmen – meist in 1–3 Werktagen.' : 'Wir prüfen deine Unterlagen – meist in 1–2 Werktagen.' });
    router.replace('/driver');
  };
  type Pic = { id: string; local: string } | null;
  const photoPair = (list: Pic[], setList: (fn: (x: Pic[]) => Pic[]) => void, doc: string) => (
    <View style={{ flexDirection: 'row', gap: 12 }}>{['Vorderseite', 'Rückseite'].map((l, i) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={`${doc} ${l} fotografieren`} onPress={async () => { const up = await run(() => pickAndUpload('camera', false, false, true)); if (up) setList(x => x.map((y, k) => k === i ? up : y)); }}
      style={{ flex: 1, minHeight: 180, borderWidth: 1, borderColor: C.line, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
      {list[i] ? <><Image source={{ uri: list[i]!.local }} style={{ width: '100%', height: 110, borderRadius: 10 }} /><View style={{ position: 'absolute', top: 8, right: 8 }}><IconFill name="ok" size={26} color={C.green} /></View></> : <><Icon name="camera" size={40} color={C.blue} /><T w="semibold" color={C.navy}>Foto aufnehmen</T></>}<T w="medium">{l}</T></Pressable>)}</View>
  );
  const Steps = <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>{keys.map((_, k) => { const i = k + 1; return <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>{i > 1 && <View style={{ width: total > 4 ? 22 : 32, height: 2, backgroundColor: C.stepLine }} />}
    <View style={[{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.stepLine, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }, i === step && { borderColor: C.blue }, i < step && { backgroundColor: C.blue, borderColor: C.blue }]}>
      {i < step ? <Icon name="check" size={18} color="#fff" strokeWidth={3} /> : <T w="semibold" color={i === step ? C.blue : C.navy}>{i}</T>}</View></View>; })}</View>;
  return (
    <Screen header={<HeaderSub title={resubmit ? 'Unterlagen einreichen' : isCompany ? 'Unternehmen prüfen lassen' : 'Kurier werden'} sub={`Schritt ${step} von ${total}`} onBack={() => step > 1 ? setStep(step - 1) : router.back()} />}
      footer={<>{missingCompany.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missingCompany.join(', ')}</T>}<Button label={step < total ? 'Weiter' : 'Zur Prüfung einreichen'} arrow={step < total} disabled={!valid} loading={busy} onPress={next} /></>}>
      {Steps}
      {resubmit && <Info tone="grey">{`Grund der Ablehnung: ${me.driver?.rejectReason}`}</Info>}
      {key === 'company' && c && <><H t="Unternehmen" s="Wie in Gewerbeanmeldung oder Handelsregister." />
        <Field icon="truck" label="Firmenname" value={c.name} onChangeText={setc('name')} />
        <Select icon="doc" label="Rechtsform" value={c.legalForm} onChange={setc('legalForm')} options={LEGAL_FORMS.map(v => ({ value: v, label: v }))} />
        <Field icon="pin" label="Straße und Hausnummer" value={c.street} onChangeText={setc('street')} />
        <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ width: 120 }}><Field label="PLZ" value={c.zip} onChangeText={setc('zip')} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><Field label="Ort" value={c.city} onChangeText={setc('city')} /></View></View>
        <Field icon="doc" label="USt-IdNr." value={c.vatId} onChangeText={setc('vatId')} autoCapitalize="none" placeholder="DE…" />
        <Field icon="doc" label="Steuernummer (falls keine USt-IdNr.)" value={c.taxNo} onChangeText={setc('taxNo')} placeholder="Steuernummer" />
        {!NO_REGISTER.includes(c.legalForm) && <>
          <Field icon="id" label="Handelsregisternummer" value={c.registerNo} onChangeText={setc('registerNo')} placeholder="HRB …" />
          <Field icon="id" label="Registergericht" value={c.registerCourt} onChangeText={setc('registerCourt')} placeholder="Amtsgericht …" />
        </>}
        <Field icon="car" label="Anzahl Fahrzeuge" value={c.fleetSize} onChangeText={setc('fleetSize')} keyboardType="number-pad" />
        <Check on={c.heavyVehicles} onPress={() => setc('heavyVehicles')(!c.heavyVehicles)} label="Wir setzen auch Fahrzeuge über 3,5 t ein" />
        {c.heavyVehicles && <Field icon="doc" label="Nr. der Güterkraftverkehrserlaubnis / EU-Lizenz" value={c.licenseNo} onChangeText={setc('licenseNo')} />}
        <Pressable accessibilityRole="button" onPress={async () => { const up = await run(() => pickAndUpload('library', false, false, true)); if (up) setTrade(up); }}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: trade ? C.green : C.line, borderRadius: 16, padding: 14 }}>
          {trade ? <IconFill name="ok" size={26} color={C.green} /> : <Icon name="doc" size={26} color={C.blue} />}
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>{NO_REGISTER.includes(c.legalForm) ? 'Gewerbeanmeldung hochladen' : 'Handelsregisterauszug hochladen'}</T><T size={13} color={C.muted}>{trade ? 'Hochgeladen – tippen zum Ersetzen' : 'Foto oder Scan, nicht älter als 6 Monate'}</T></View>
        </Pressable>
        <Check on={c.insuranceConfirmed} onPress={() => setc('insuranceConfirmed')(!c.insuranceConfirmed)} label="Für mein Unternehmen besteht eine Betriebshaftpflicht- und Güterschadenversicherung." />
        <Info>Ausgezahlt wird auf ein Konto, das auf dein Unternehmen läuft. Im nächsten Schritt brauchen wir den Ausweis des Ansprechpartners.</Info></>}
      {key === 'person' && <><H t={isCompany ? 'Ansprechpartner' : 'Persönliche Daten'} s="Wie im Ausweis angegeben." /><Field icon="user" label="Vorname" value={f.firstName} onChangeText={set('firstName')} /><Field icon="user" label="Nachname" value={f.lastName} onChangeText={set('lastName')} />
        <Field icon="cal" label="Geburtsdatum (TT.MM.JJJJ)" value={f.birthDate} onChangeText={set('birthDate')} keyboardType="numbers-and-punctuation" placeholder="TT.MM.JJJJ" />
        <Info>{isCompany ? 'Der Ansprechpartner fährt zunächst selbst und muss mindestens 18 Jahre alt sein und einen gültigen Führerschein besitzen.' : 'Du musst mindestens 18 Jahre alt sein. Fährst du mit dem Auto, brauchst du außerdem einen gültigen Führerschein.'}</Info></>}
      {key === 'modes' && <><H t="Wie bist du unterwegs?" s="Wähle alles, womit du liefern willst. Du siehst nur Aufträge, die dazu passen." />
        <ModePicker value={modes} onChange={setModes} />
        <Info>Ohne Auto brauchst du keinen Führerschein. Ändern kannst du das später jederzeit im Profil unter „Transportarten“.</Info></>}
      {key === 'id' && <><H t="Ausweis hochladen" s={resubmit ? 'Achte auf gutes Licht und keine Spiegelungen.' : 'Vorder- und Rückseite deines Ausweises.'} />
        {photoPair(ids, setIds, 'Ausweis')}</>}
      {key === 'license' && <><H t="Führerschein hochladen" s="Vorder- und Rückseite deines Kartenführerscheins (mind. Klasse B)." />
        {photoPair(lic, setLic, 'Führerschein')}
        <Info>Wir gleichen Name und Foto mit deinem Ausweis ab. Ohne gültigen Führerschein kannst du keine Fahrten übernehmen.</Info></>}
      {key === 'selfie' && <><H t="Live-Selfie" s="Wir gleichen dein Gesicht mit dem Ausweisfoto ab." /><SelfieFrame local={selfie?.local} />
        <Button label={selfie ? 'Neu aufnehmen' : 'Selfie aufnehmen'} kind={selfie ? 'outline' : 'primary'} loading={busy} onPress={async () => { const up = await run(() => pickAndUpload('camera', true, false, true)); if (up) setSelfie(up); }} /></>}
      {key === 'vehicle' && <><H t="Fahrzeug" s={isCompany ? 'Das Fahrzeug, mit dem du die ersten Aufträge fährst.' : 'Damit Kunden wissen, was du transportieren kannst.'} />
        <VehiclePicker value={veh} onChange={setVeh} />
        <Field icon="id" label="Kennzeichen" value={f.vehiclePlate} onChangeText={set('vehiclePlate')} autoCapitalize="none" placeholder="Wie im Fahrzeugschein" /></>}
      {key === 'trade' && <><H t="Wie bist du bei BringMove unterwegs?" s="Du lieferst als selbstständiger Kurier auf eigene Rechnung. Wähle, was zu dir passt – das kannst du später ändern." />
        <Info>Gut zu wissen: Gelegentliche Fahrten gegen eine reine Beteiligung an deinen Fahrtkosten sind privat möglich. Übernimmst du regelmäßig Lieferungen und willst damit Geld verdienen – auch mit dem Rad oder zu Fuß –, brauchst du ein Kleingewerbe und handelst auf eigene Rechnung (online in ca. 10 Minuten angemeldet).</Info>
        {car && <PlanCard icon="car" title="Privat-Fahrer" sub="Mitbring-Fahrt mit dem Auto, ohne Gewerbe" on={tradeStatus === 'none'} onPress={() => setTradeStatus('none')}
          text={`Dein Preis deckt nur deine Fahrtkosten${cap ? ` – höchstens ca. ${money(cap.perKm)} je km, mindestens ${money(cap.min)}` : ''}.`} />}
        <PlanCard icon="briefcase" title="Kurier mit Kleingewerbe" sub="Rad, Lastenrad oder Auto – freie Preise" on={tradeStatus === 'registered' || tradeStatus === 'later'} onPress={() => setTradeStatus(tradeStatus === 'registered' ? 'registered' : 'later')}
          text="Für alle, die regelmäßig Geld verdienen wollen. Du legst deine Preise selbst fest." />
        {!car && <PlanCard icon="heart" title="Nachbarschaftshilfe" sub="Zu Fuß oder mit dem Rad, ohne Gewerbe" on={tradeStatus === 'neighbor'} onPress={() => setTradeStatus('neighbor')}
          text="Du hilfst kostenlos. Kunden können dir ein freiwilliges Trinkgeld geben – das bekommst du zu 100 %." />}
        {(tradeStatus === 'registered' || tradeStatus === 'later') && <>
          <T w="bold" size={16} color={C.navy}>Hast du dein Gewerbe schon angemeldet?</T>
          <ChoiceChips options={[{ value: 'registered', label: 'Ja, angemeldet' }, { value: 'later', label: 'Reiche ich nach' }]} value={tradeStatus} onChange={v => setTradeStatus(v as 'registered' | 'later')} />
        </>}
        {tradeStatus === 'registered' && <Pressable accessibilityRole="button" accessibilityLabel="Gewerbeanmeldung hochladen" onPress={async () => { const up = await run(() => pickAndUpload('library', false, false, true)); if (up) setTradeDoc(up); }}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: tradeDoc ? C.green : C.line, borderRadius: 16, padding: 14 }}>
          {tradeDoc ? <IconFill name="ok" size={26} color={C.green} /> : <Icon name="doc" size={26} color={C.blue} />}
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>Gewerbeanmeldung hochladen</T><T size={13} color={C.muted}>{tradeDoc ? 'Hochgeladen – tippen zum Ersetzen' : 'Foto oder Scan der Anmeldung vom Gewerbeamt'}</T></View>
        </Pressable>}
        {tradeStatus === 'later' && <><Info>Kein Problem: Du kannst deine Unterlagen schon einreichen. Freischalten können wir dich, sobald du die Gewerbeanmeldung in der App nachreichst.</Info><TradeGuide /></>}
        {tradeStatus === 'none' && <><Info tone="grey">Ohne Gewerbe lieferst du in eigener Verantwortung und nur gegen Erstattung deiner Fahrtkosten. Lieferst du regelmäßig oder willst du mehr verdienen, melde ein Kleingewerbe an und lade den Nachweis später im Profil hoch – dann entfällt die Obergrenze.</Info><TradeGuide /></>}
        {tradeStatus === 'neighbor' && <Info tone="grey">Als Nachbarschaftshilfe ist dein Lieferpreis immer 0 €. Es fällt keine Provision an. Ein Trinkgeld ist freiwillig und geht vollständig an dich.</Info>}
        <Check on={insurance} onPress={() => setInsurance(!insurance)} label={car ? 'Mein Fahrzeug ist versichert. Vor meiner ersten Fahrt kläre ich mit meiner Versicherung, dass bezahlte Transporte und die Ladung abgedeckt sind.' : 'Ich habe eine private Haftpflichtversicherung. Vor meiner ersten Lieferung kläre ich, dass bezahlte Lieferungen und die Ladung abgedeckt sind.'} />
        <Check on={duties} onPress={() => setDuties(!duties)} label="Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten (insbesondere ggf. erforderliche Gewerbeanmeldung, Versteuerung und passenden Versicherungsschutz) selbstständig erfülle." />
        <Check on={independent} onPress={() => setIndependent(!independent)} label="Ich bin selbstständig tätig: Ich schließe Beförderungsverträge selbst und direkt mit den Auftraggebern. BringMove vermittelt nur den Kontakt und ist weder mein Auftraggeber noch mein Arbeitgeber. Preis, Zeiten und welche Aufträge ich annehme, bestimme ich selbst." />
        <Info tone="grey">Deine Einnahmen versteuerst du selbst. BringMove meldet Einnahmen von Kurieren, soweit gesetzlich vorgeschrieben (Plattformen-Steuertransparenzgesetz), an das Bundeszentralamt für Steuern.</Info></>}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
/** Modus passt zur Transportart (gleiche Regel wie backend/src/trade.ts checkTradeModes) */
function planFits(t: string, car: boolean) { return !!t && !(t === 'none' && !car) && !(t === 'neighbor' && car); }
function PlanCard({ icon, title, sub, text, on, onPress }: { icon: IconName; title: string; sub: string; text: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: on }}
    style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', borderWidth: 2, borderColor: on ? C.blue : C.line, backgroundColor: on ? '#EEF3FE' : '#fff', borderRadius: 18, padding: 16 }}>
    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blue : '#E8EFFD' }}><Icon name={icon} size={22} color={on ? '#fff' : C.blue} /></View>
    <View style={{ flex: 1, gap: 2 }}><T w="bold" size={16.5} color={C.navy}>{title}</T><T w="semibold" size={13.5} color={C.blue}>{sub}</T><T size={14} color={C.ink}>{text}</T></View>
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? C.blue : '#B8C3DC', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>{on && <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.blue }} />}</View>
  </Pressable>;
}
export function SelfieFrame({ local }: { local?: string }) {
  return <View style={{ height: 300, borderRadius: 24, backgroundColor: '#1E2A4D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {local ? <Image source={{ uri: local }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}
    <View style={{ width: 180, height: 236, borderRadius: 118, borderWidth: 3, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.85)' }} /></View>;
}
