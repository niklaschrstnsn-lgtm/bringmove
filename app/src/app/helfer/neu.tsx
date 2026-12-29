/* Hilfe anfragen: alles auf einer Seite. Der Server prüft Text, Ort und Termin noch einmal (backend/src/services.ts) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ChoiceChips, ErrorText, Field, HeaderSub, Icon, Label, Photo, PhotoBusy, Screen, T, TileChoice } from '@/components/ui';
import { ContactCheck, contactOpen } from '@/components/ContactCheck';
import { DayPicker } from '@/components/DayPicker';
import { ServiceGate } from '@/components/ServiceParts';
import { ZipField } from '@/components/ZipField';
import { C } from '@/lib/theme';
import { post } from '@/lib/api';
import { dayToDate } from '@/lib/draft';
import { availableSlots } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { useSession } from '@/lib/session';
import { SERVICE_KINDS, kindOf, type ServiceJob, type ServiceKind } from '@/lib/services';

const MAX = 5;
function Form() {
  const { art } = useLocalSearchParams<{ art?: string }>(), { me, showToast } = useSession(), { run, busy, error, setError } = useAction();
  const [kind, setKind] = useState<ServiceKind>(kindOf(art ?? '').value), [title, setTitle] = useState(''), [details, setDetails] = useState(''), [people, setPeople] = useState(1);
  const [street, setStreet] = useState(''), [zip, setZip] = useState(''), [day, setDay] = useState('Morgen'), [slot, setSlot] = useState(''), [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]), [loading, setLoading] = useState(0);
  const k = kindOf(kind), slots = availableSlots(dayToDate(day)), clear = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { setError(null); f(...a); };
  const missing = [title.trim().length < 3 && 'Titel', details.trim().length < 10 && 'Beschreibung', (street.trim().length < 5 || !/\d/.test(street)) && 'Straße und Hausnummer', !/^\d{5}$/.test(zip) && 'PLZ', !slot && 'Uhrzeit'].filter(Boolean);
  const add = async () => {
    let list: Awaited<ReturnType<typeof pickPhotos>> = []; try { list = await pickPhotos(MAX - photos.length); } catch { showToast({ title: 'Fotos konnten nicht geöffnet werden.' }); return; }
    setLoading(list.length); let failed = 0;
    for (const p of list) { try { const up = await preparePhoto(p); setPhotos(l => [...l, up].slice(0, MAX)); } catch { failed++; } setLoading(n => Math.max(0, n - 1)); }
    if (failed) showToast({ title: failed === 1 ? 'Ein Foto konnte nicht hochgeladen werden.' : `${failed} Fotos konnten nicht hochgeladen werden.` });
  };
  const send = async () => {
    const j = await run(() => post<ServiceJob>('/services/jobs', { kind, title: title.trim(), details: details.trim(), people, street: street.trim(), zip, date: dayToDate(day), slot, photoIds: photos.map(p => p.id) }), { title: 'Deine Anfrage ist online', text: 'Helfer aus deiner Nähe sind informiert.' });
    if (j) router.replace(`/helfer/${j.id}` as any);
  };
  const why = loading ? 'Die Fotos laden noch.' : `Es fehlt noch: ${missing.join(', ')}`;
  return <Screen header={<HeaderSub title="Hilfe anfragen" />} gap={16} footer={<><ErrorText>{error}</ErrorText><Button label="Anfrage kostenlos senden" why={why} disabled={missing.length > 0 || loading > 0 || (!!me && contactOpen(me))} loading={busy} onPress={send} /></>}>
    {me && <ContactCheck me={me} what="Helfer anzufragen" />}
    <TileChoice small options={SERVICE_KINDS.map(x => ({ value: x.value, label: x.label, icon: x.icon }))} value={kind} onChange={clear(setKind)} />
    <Field label="Was soll gemacht werden?" value={title} onChangeText={clear((v: string) => setTitle(v.slice(0, 80)))} placeholder={k.title} />
    <Field label="Beschreibung" multiline value={details} onChangeText={clear((v: string) => setDetails(v.slice(0, 1000)))} placeholder={k.hint} hint="Je genauer, desto besser passt der Preis. Bitte keine Telefonnummer." />
    <View style={{ gap: 8 }}><Label note="freiwillig">Fotos</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {photos.map((p, i) => <View key={p.id}><Photo source={{ uri: p.uri }} style={{ width: 84, height: 84, borderRadius: 12 }} accessibilityLabel={`Foto ${i + 1}`} />
        <Pressable onPress={() => setPhotos(l => l.filter(x => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} entfernen`} hitSlop={10} style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(4,11,46,.72)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={16} color="#fff" /></Pressable></View>)}
      {loading > 0 ? <PhotoBusy style={{ width: 84, height: 84, borderRadius: 12 }} /> : photos.length < MAX && <Pressable onPress={() => void add()} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen" style={{ width: 84, height: 84, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={26} color={C.blue} /></Pressable>}
    </View></View>
    <View style={{ gap: 8 }}><Label>Wie viele Helfer?</Label><ChoiceChips options={[{ value: 1, label: '1 Person' }, { value: 2, label: '2 Personen' }, { value: 3, label: '3 Personen' }]} value={people} onChange={setPeople} /></View>
    <View style={{ gap: 8 }}><Label>Wo?</Label><Field label="Straße und Hausnummer" value={street} onChangeText={clear(setStreet)} /><ZipField value={zip} onChange={clear(setZip)} /><T size={13.5} color={C.muted}>Helfer sehen zuerst nur den Stadtteil. Die Adresse bekommt nur, wen du buchst.</T></View>
    <View style={{ gap: 8 }}><Label>Wann?</Label><DayPicker value={day} free={d => !!availableSlots(dayToDate(d)).length} onChange={d => { setDay(d); if (!availableSlots(dayToDate(d)).includes(slot)) setSlot(''); }} />
      <ChoiceChips pairs options={slots.map(s => ({ value: s, label: s }))} value={slot} onChange={clear(setSlot)} /></View>
  </Screen>;
}
export default function NewJob() { return <ServiceGate title="Hilfe anfragen" role="customer"><Form /></ServiceGate>; }
