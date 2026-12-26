/* Marktplatz: Händlerprofil – Pflichtangaben für gewerbliche Verkäufer, Prüfung durch das BringMove-Team */
import { withAccount } from '@/components/NeedAccount';
import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, Empty, ErrorText, Field, HeaderSub, Info, Loading, Screen, Select, T } from '@/components/ui';
import { Badge } from '@/components/ItemCard';
import { Impressum } from '@/components/BusinessInfo';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { LEGAL_FORMS } from '@/lib/company';
import { get, put, type BusinessOwn } from '@/lib/api';
import { dmy } from '@/lib/format';

type Form = { name: string; legalForm: string; street: string; zip: string; city: string; email: string; phone: string; representative: string;
  registerCourt: string; registerNo: string; vatId: string; smallBusiness: boolean; withdrawal: string; terms: string; confirm: boolean };
const NO_REGISTER = ['Einzelunternehmen', 'GbR'];

function toForm(d: BusinessOwn): Form {
  const p = d.profile, dr = d.draft;
  return { name: p?.name ?? dr?.name ?? '', legalForm: p?.legalForm ?? dr?.legalForm ?? '', street: p?.street ?? dr?.street ?? '', zip: p?.zip ?? dr?.zip ?? '', city: p?.city ?? dr?.city ?? 'Darmstadt',
    email: p?.email ?? '', phone: p?.phone ?? '', representative: p?.representative ?? '', registerCourt: p?.registerCourt ?? dr?.registerCourt ?? '', registerNo: p?.registerNo ?? dr?.registerNo ?? '',
    vatId: p?.vatId ?? dr?.vatId ?? '', smallBusiness: !!p?.smallBusiness, withdrawal: p?.withdrawal ?? '', terms: p?.terms ?? '', confirm: false };
}

function Editor({ data, onDone }: { data: BusinessOwn; onDone: () => void }) {
  const [f, setF] = useState<Form>(() => toForm(data));
  const { run, busy, error } = useAction(), shop = !!useSession().me?.shopAccount;
  const set = (k: keyof Form) => (v: any) => setF(x => ({ ...x, [k]: v }));
  const save = async () => { if (await run(() => put('/market/business', f), { title: 'Zur Prüfung gesendet', text: 'Wir melden uns, sobald das Team deine Angaben geprüft hat.' })) onDone(); };
  return <>
    <Info>{shop ? 'Diese Angaben stehen im Impressum deines Ladens. Unser Team prüft sie, danach ist dein Laden sichtbar.' : 'Wer regelmäßig oder mit Gewinnabsicht verkauft, handelt gewerblich und muss Pflichtangaben machen. Nach der Prüfung erscheinen deine Inserate mit „Händler“, Impressum und Widerrufsbelehrung.'}</Info>
    <Field label="Firma" value={f.name} onChangeText={set('name')} />
    <Select label="Rechtsform" value={f.legalForm} onChange={set('legalForm')} options={LEGAL_FORMS.map(l => ({ value: l, label: l }))} />
    <Field label="Straße und Hausnummer" value={f.street} onChangeText={set('street')} />
    <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label="PLZ" value={f.zip} onChangeText={set('zip')} keyboardType="number-pad" /></View><View style={{ flex: 2 }}><Field label="Ort" value={f.city} onChangeText={set('city')} /></View></View>
    <Field label="E-Mail für Kundenanfragen" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
    <Field label="Telefon" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
    <Field label="Vertretungsberechtigte Person" value={f.representative} onChangeText={set('representative')} placeholder="Name und Funktion" />
    {!NO_REGISTER.includes(f.legalForm) && <><Field label="Registergericht" value={f.registerCourt} onChangeText={set('registerCourt')} /><Field label="Registernummer" value={f.registerNo} onChangeText={set('registerNo')} /></>}
    {!f.smallBusiness && <Field label="USt-IdNr." value={f.vatId} onChangeText={set('vatId')} autoCapitalize="none" placeholder="DE…" />}
    <Check on={f.smallBusiness} onPress={() => set('smallBusiness')(!f.smallBusiness)} label="Ich bin Kleinunternehmer (§ 19 UStG) und habe keine USt-IdNr." />
    <Field label="Widerrufsbelehrung" value={f.withdrawal} onChangeText={set('withdrawal')} multiline placeholder="Vollständigen Text einfügen" />
    <Field label="AGB (optional)" value={f.terms} onChangeText={set('terms')} multiline />
    <Check on={f.confirm} onPress={() => set('confirm')(!f.confirm)} label="Ich verkaufe gewerblich und meine Angaben sind richtig und vollständig." />
    <ErrorText>{error}</ErrorText>
    <Button label="Zur Prüfung senden" loading={busy} why="Setze zuerst den Haken." disabled={!f.confirm} onPress={save} />
  </>;
}

function BusinessScreen() {
  const q = useQuery({ queryKey: ['market-business'], queryFn: () => get<BusinessOwn>('/market/business') });
  const [editing, setEditing] = useState(false);
  const shop = !!useSession().me?.shopAccount;
  const header = <HeaderSub title={shop ? 'Angaben zum Geschäft' : 'Händlerprofil'} />;
  if (q.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text={q.error instanceof Error ? q.error.message : 'Bitte versuche es später erneut.'} /></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const d = q.data;
  if (!d.status || editing) return <Screen header={header}><Editor data={d} onDone={() => { setEditing(false); void q.refetch(); }} /></Screen>;
  return (
    <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T w="bold" size={18} color={C.navy}>Status</T>
        <Badge label={d.statusLabel ?? ''} tone={d.status === 'approved' ? 'green' : d.status === 'rejected' ? 'orange' : 'blue'} /></View>
      {d.status === 'pending' && <Info>Unser Team prüft deine Angaben{d.submittedAt ? ` (eingereicht am ${dmy(d.submittedAt)})` : ''}. {shop ? 'Bis dahin ist dein Laden noch nicht sichtbar, du kannst aber alles vorbereiten.' : 'Bis dahin erscheinen neue Inserate als Privatverkauf.'}</Info>}
      {d.status === 'rejected' && <Info icon="alert">Abgelehnt: {d.rejectReason}{'\n'}Bitte korrigiere deine Angaben und sende sie erneut.</Info>}
      {d.status === 'approved' && <Info>{shop ? 'Diese Angaben stehen im Impressum deines Ladens.' : 'Deine Inserate erscheinen als „Händler“ mit diesen Angaben.'}</Info>}
      {d.profile && <Impressum b={d.profile} />}
      <Button label="Angaben ändern" kind="outline" onPress={() => setEditing(true)} />
      {d.status === 'approved' && <T size={13.5} color={C.muted}>Änderungen werden erneut geprüft.</T>}
    </Screen>
  );
}

export default withAccount('Händlerprofil', 'Hier hinterlegen Händler ihre Angaben.', BusinessScreen);
