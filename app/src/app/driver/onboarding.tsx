/* Fahrer werden: persönliche Daten, Ausweis, Live-Selfie, Fahrzeug */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Field, HeaderSub, Icon, IconFill, Info, Screen, Select, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { post } from '@/lib/api';

function H({ t, s }: { t: string; s: string }) { return <View style={{ gap: 4 }}><T w="extrabold" size={30} color={C.navy}>{t}</T><T size={17}>{s}</T></View>; }
export default function Onboarding() {
  const me = useMe();
  const resubmit = me.driver?.verification === 'rejected';
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ firstName: me.firstName, lastName: me.lastName, birthDate: me.birthDate ?? '', vehicleType: me.driver?.vehicle.type ?? 'Kombi', vehiclePlate: me.driver?.vehicle.plate ?? '', vehicleArea: me.driver?.vehicle.area ?? '' });
  const [ids, setIds] = useState<({ id: string; local: string } | null)[]>([null, null]);
  const [selfie, setSelfie] = useState<{ id: string; local: string } | null>(null);
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const valid = step === 1 ? !!(f.firstName && f.lastName && /^\d\d\.\d\d\.\d{4}$/.test(f.birthDate)) : step === 2 ? ids.every(Boolean) : step === 3 ? !!selfie : f.vehiclePlate.trim().length >= 4;
  const next = async () => {
    if (step < 4) { setStep(step + 1); return; }
    const r = await run(() => post('/driver/onboarding', { ...f, idPhotoIds: ids.map(x => x!.id), selfiePhotoId: selfie!.id }), { title: 'Unterlagen eingereicht', text: 'Wir prüfen deine Unterlagen – meist in 1–2 Werktagen.' });
    if (r) router.replace('/driver');
  };
  const Steps = <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>{[1, 2, 3, 4].map(i => <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>{i > 1 && <View style={{ width: 32, height: 2, backgroundColor: C.stepLine }} />}
    <View style={[{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.stepLine, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }, i === step && { borderColor: C.blue }, i < step && { backgroundColor: C.blue, borderColor: C.blue }]}>
      {i < step ? <Icon name="check" size={18} color="#fff" strokeWidth={3} /> : <T w="semibold" color={i === step ? C.blue : C.navy}>{i}</T>}</View></View>)}</View>;
  return (
    <Screen header={<HeaderSub title={resubmit ? 'Unterlagen einreichen' : 'Fahrer werden'} sub={`Schritt ${step} von 4`} onBack={() => step > 1 ? setStep(step - 1) : router.back()} />}
      footer={<Button label={step < 4 ? 'Weiter' : 'Zur Prüfung einreichen'} arrow={step < 4} disabled={!valid} loading={busy} onPress={next} />}>
      {Steps}
      {resubmit && <Info tone="grey">{`Grund der Ablehnung: ${me.driver?.rejectReason}`}</Info>}
      {step === 1 && <><H t="Persönliche Daten" s="Wie im Ausweis angegeben." /><Field icon="user" label="Vorname" value={f.firstName} onChangeText={set('firstName')} /><Field icon="user" label="Nachname" value={f.lastName} onChangeText={set('lastName')} />
        <Field icon="cal" label="Geburtsdatum (TT.MM.JJJJ)" value={f.birthDate} onChangeText={set('birthDate')} keyboardType="numbers-and-punctuation" placeholder="12.03.1994" />
        <Info>Du musst mindestens 18 Jahre alt sein und einen gültigen Führerschein besitzen.</Info></>}
      {step === 2 && <><H t="Ausweis hochladen" s={resubmit ? 'Achte auf gutes Licht und keine Spiegelungen.' : 'Vorder- und Rückseite deines Ausweises.'} />
        <View style={{ flexDirection: 'row', gap: 12 }}>{['Vorderseite', 'Rückseite'].map((l, i) => <Pressable key={l} onPress={async () => { const up = await run(() => pickAndUpload('camera')); if (up) setIds(x => x.map((y, k) => k === i ? up : y)); }}
          style={{ flex: 1, minHeight: 180, borderWidth: 1, borderColor: C.line, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
          {ids[i] ? <><Image source={{ uri: ids[i]!.local }} style={{ width: '100%', height: 110, borderRadius: 10 }} /><View style={{ position: 'absolute', top: 8, right: 8 }}><IconFill name="ok" size={26} color={C.green} /></View></> : <><Icon name="camera" size={40} color={C.blue} /><T w="semibold" color={C.navy}>Foto aufnehmen</T></>}<T w="medium">{l}</T></Pressable>)}</View></>}
      {step === 3 && <><H t="Live-Selfie" s="Wir gleichen dein Gesicht mit dem Ausweisfoto ab." /><SelfieFrame local={selfie?.local} />
        <Button label={selfie ? 'Neu aufnehmen' : 'Selfie aufnehmen'} kind={selfie ? 'outline' : 'primary'} loading={busy} onPress={async () => { const up = await run(() => pickAndUpload('camera', true)); if (up) setSelfie(up); }} /></>}
      {step === 4 && <><H t="Fahrzeug" s="Damit Kunden wissen, was du transportieren kannst." />
        <Select icon="car" label="Fahrzeugtyp" value={f.vehicleType} onChange={set('vehicleType')} options={['Kleinwagen', 'Kombi', 'Van', 'Transporter'].map(v => ({ value: v, label: v }))} />
        <Field icon="id" label="Kennzeichen" value={f.vehiclePlate} onChangeText={set('vehiclePlate')} autoCapitalize="none" placeholder="DA-BM 204" />
        <Field icon="expand" label="Ladefläche" value={f.vehicleArea} onChangeText={set('vehicleArea')} placeholder="ca. 1,7 m × 1,0 m" /></>}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
export function SelfieFrame({ local }: { local?: string }) {
  return <View style={{ height: 300, borderRadius: 24, backgroundColor: '#1E2A4D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {local ? <Image source={{ uri: local }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}
    <View style={{ width: 180, height: 236, borderRadius: 118, borderWidth: 3, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.85)' }} /></View>;
}
