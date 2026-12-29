/* Helfer-Profil eines geprüften Kurierkontos: welche Arbeiten, kurze Beschreibung, einmalige Bestätigung */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ErrorText, Field, HeaderSub, Label, Loading, Screen, T, Toggle } from '@/components/ui';
import { HomeRows } from '@/components/HomeParts';
import { LoadState } from '@/components/LoadState';
import { ServiceGate } from '@/components/ServiceParts';
import { C } from '@/lib/theme';
import { get, put } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { SERVICE_KINDS, type HelperProfile, type ServiceKind } from '@/lib/services';

function Edit({ p, confirm }: { p: HelperProfile; confirm: string }) {
  const [skills, setSkills] = useState<ServiceKind[]>(p.active ? p.skills : []), [about, setAbout] = useState(p.about), [ok, setOk] = useState(p.confirmed), { run, busy, error } = useAction();
  const off = p.confirmed && !skills.length;
  const save = async () => { if (await run(() => put('/services/profile', { skills: off ? p.skills : skills, active: !off, about: about.trim(), confirm: ok }), { title: off ? 'Du bekommst keine Anfragen mehr' : 'Dein Helfer-Profil ist aktiv' })) router.dismissTo('/helfer' as any); };
  return <Screen header={<HeaderSub title="Mein Helfer-Profil" />} gap={16} footer={<><ErrorText>{error}</ErrorText><Button label={off ? 'Helfer-Profil ausschalten' : 'Speichern'} why={!skills.length ? 'Schalte mindestens eine Arbeit ein.' : 'Bitte bestätige den Hinweis.'} disabled={(!skills.length && !p.confirmed) || !ok} loading={busy} onPress={save} /></>}>
    <Label>Was bietest du an?</Label>
    {SERVICE_KINDS.map(k => <View key={k.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}><T w="medium" size={16} color={C.navy} style={{ flex: 1 }}>{k.label}</T><Toggle label={k.label} value={skills.includes(k.value)} onChange={v => setSkills(l => (v ? [...l, k.value] : l.filter(x => x !== k.value)))} /></View>)}
    <Field label="Über dich als Helfer (freiwillig)" multiline value={about} onChangeText={v => setAbout(v.slice(0, 400))} placeholder="z. B. Ich baue seit Jahren Möbel auf und bringe Werkzeug mit." />
    <HomeRows rows={[{ icon: 'pin', label: 'Einsatzgebiet', text: p.zip ? `${p.place ?? p.zip}, ${p.radius} km Umkreis, wie bei deinen Lieferfahrten` : 'Noch nicht festgelegt, du bekommst Anfragen von überall', onPress: () => router.push('/driver/area') }]} />
    {!p.confirmed && <Check label={confirm} on={ok} onPress={() => setOk(!ok)} />}
    <T size={13.5} color={C.muted}>Kunden zahlen dich direkt vor Ort. Ohne Gewerbe zählt der Verdienst mit deinen Lieferfahrten in die Grenze von 250 € im Jahr.</T>
  </Screen>;
}
function Load() {
  const p = useQuery({ queryKey: ['services', 'profile'], queryFn: () => get<HelperProfile>('/services/profile') }), m = useQuery({ queryKey: ['services', 'meta'], queryFn: () => get<{ confirm: string }>('/services/meta') });
  if (!p.data || !m.data) return <Screen header={<HeaderSub title="Mein Helfer-Profil" />}>{p.isError ? <LoadState q={p} what="Helfer-Profil" /> : <Loading />}</Screen>;
  return <Edit p={p.data} confirm={m.data.confirm} />;
}
export default function Profile() { return <ServiceGate title="Mein Helfer-Profil" role="driver"><Load /></ServiceGate>; }
