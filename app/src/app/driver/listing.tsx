/* Festpreis-Angebot anlegen oder bearbeiten */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, Field, HeaderSub, Icon, IconFill, Info, LinkBtn, Loading, Screen, Sheet, T, Toggle, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { api, del, get, type Listing } from '@/lib/api';
import { DISTRICTS, money } from '@/lib/format';
import { payoutFor, useFees } from '@/lib/fees';
import { queryClient } from '@/lib/session';

export default function ListingEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => get<Listing>(`/listings/${id}`), enabled: !!id });
  if (id && !q.data) return <Screen header={<HeaderSub title="Angebot bearbeiten" />}><Loading /></Screen>;
  return <Editor l={q.data} />;
}

type Pic = { id?: string; uri: string } | null;
/** Foto-Feld: tippen zum Aufnehmen bzw. Ersetzen */
function PhotoPick({ label, sub, pic, round, onPick }: { label: string; sub: string; pic: Pic; round?: boolean; onPick: () => void }) {
  return (
    <Pressable onPress={onPick} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, minHeight: 170, borderWidth: 1.5, borderStyle: pic ? 'solid' : 'dashed', borderColor: pic ? C.green : '#B8C3DC', borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10 }}>
      {pic ? <Image source={{ uri: pic.uri }} style={round ? { width: 92, height: 92, borderRadius: 46 } : { width: '100%', height: 96, borderRadius: 10 }} /> : <Icon name="camera" size={32} color={C.blue} />}
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>{pic && <IconFill name="ok" size={18} color={C.green} />}<T w="semibold" color={C.navy} center>{label}</T></View>
      <T size={12} color={C.muted} center>{pic ? 'Tippen zum Ersetzen' : sub}</T>
    </Pressable>
  );
}

type Form = { title: string; description: string; price: string; maxSize: 'S' | 'M' | 'L'; helpers: number; all: boolean; zips: string[]; active: boolean };

function Editor({ l }: { l?: Listing }) {
  const { run, busy, error } = useAction(); const fees = useFees();
  const [f, setF] = useState<Form>(() => l
    ? { title: l.title, description: l.description ?? '', price: String(l.price).replace('.', ','), maxSize: l.maxSize, helpers: l.helpers, all: l.area === 'all', zips: l.area === 'all' ? [] : l.area.map(a => a.zip), active: l.active }
    : { title: '', description: '', price: '', maxSize: 'M', helpers: 0, all: true, zips: [], active: true });
  const [remove, setRemove] = useState(false);
  const [driverPic, setDriverPic] = useState<Pic>(l?.driverPhoto ? { uri: l.driverPhoto } : null);
  const [vehiclePic, setVehiclePic] = useState<Pic>(l?.vehiclePhoto ? { uri: l.vehiclePhoto } : null);
  const pick = async (front: boolean, setPic: (p: Pic) => void) => { const up = await run(() => pickAndUpload('camera', front)); if (up) setPic({ id: up.id, uri: up.local }); };
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF(x => ({ ...x, [k]: v }));
  const price = Number(f.price.replace(',', '.'));
  const missing = [
    !driverPic && 'Foto von dir',
    !vehiclePic && 'Foto von deinem Fahrzeug',
    f.title.trim().length < 5 && 'Titel (mind. 5 Zeichen)',
    !(f.price.trim() && price >= 0 && price <= 2000) && 'Festpreis',
    !(f.all || f.zips.length > 0) && 'mindestens ein Stadtteil',
  ].filter(Boolean) as string[];
  const valid = missing.length === 0;
  const toggleZip = (z: string) => set('zips')(f.zips.includes(z) ? f.zips.filter(x => x !== z) : [...f.zips, z]);
  async function save() {
    const body = { title: f.title, description: f.description, price, maxSize: f.maxSize, helpers: f.helpers, zips: f.all ? 'all' : f.zips, ...(l ? { active: f.active } : {}),
      // nur neu aufgenommene Fotos mitschicken (beim Bearbeiten bleiben die alten sonst erhalten)
      ...(driverPic?.id ? { driverPhotoId: driverPic.id } : {}), ...(vehiclePic?.id ? { vehiclePhotoId: vehiclePic.id } : {}) };
    const r = await run(() => l ? api('PATCH', `/driver/listings/${l.id}`, body) : api('POST', '/driver/listings', body), { title: l ? 'Angebot gespeichert' : 'Angebot veröffentlicht', text: l ? undefined : 'Kunden können dich jetzt direkt buchen.' });
    if (r) { await queryClient.invalidateQueries({ queryKey: ['my-listings'] }); await queryClient.invalidateQueries({ queryKey: ['listings'] }); router.back(); }
  }
  return (
    <Screen header={<HeaderSub title={l ? 'Angebot bearbeiten' : 'Neues Angebot'} />} footer={<View style={{ gap: 8 }}>{!valid && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label={l ? 'Speichern' : 'Veröffentlichen'} disabled={!valid} loading={busy} onPress={save} /></View>}>
      {l && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View><T w="bold" size={16} color={C.navy}>{f.active ? 'Aktiv' : 'Pausiert'}</T><T size={13} color={C.muted}>{f.active ? 'Kunden sehen und buchen dieses Angebot.' : 'Für Kunden unsichtbar.'}</T></View><Toggle value={f.active} onChange={set('active')} /></View>}
      <Info>Solange dein Angebot aktiv ist, können Kunden es buchen und dir dazu schreiben. Darüber informieren wir dich auch, wenn du offline bist. Pausieren kannst du es jederzeit.</Info>
      <T w="bold" size={16} color={C.navy}>Fotos</T>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <PhotoPick label="Foto von dir" sub="Gut erkennbar, freundlich" pic={driverPic} round onPick={() => pick(true, setDriverPic)} />
        <PhotoPick label="Dein Fahrzeug" sub="Am besten mit offener Ladefläche" pic={vehiclePic} onPick={() => pick(false, setVehiclePic)} />
      </View>
      <T size={13} color={C.muted}>So sehen Kunden vor der Buchung, wer kommt und ob ihr Gegenstand ins Fahrzeug passt.</T>
      <Field icon="doc" label="Titel" value={f.title} onChangeText={set('title')} placeholder="z. B. Kleintransport in der Stadt" />
      <Field icon="doc" label="Beschreibung (optional)" value={f.description} onChangeText={set('description')} multiline placeholder="Was transportierst du, was ist inklusive, worauf sollen Kunden achten?" />
      <Field label="Festpreis" value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" suffix="€" />
      <T size={13} color={C.muted}>{`Du legst den Preis selbst fest.${price > 0 ? ` Du bekommst ${money(payoutFor(price, fees.commissionPercent).net)} nach ${fees.commissionPercent} % Provision.` : ''}`}</T>
      <T w="bold" size={16} color={C.navy}>Bis zu welcher Größe?</T>
      <ChoiceChips options={[{ value: 'S' as const, label: 'Klein (S)' }, { value: 'M' as const, label: 'Mittel (M)' }, { value: 'L' as const, label: 'Groß (L)' }]} value={f.maxSize} onChange={set('maxSize')} />
      <T w="bold" size={16} color={C.navy}>Tragehilfe im Preis</T>
      <ChoiceChips options={[{ value: 0, label: 'Keine' }, { value: 1, label: '1 Helfer' }, { value: 2, label: '2 Helfer' }]} value={f.helpers} onChange={set('helpers')} />
      <T w="bold" size={16} color={C.navy}>Einsatzgebiet</T>
      <Check on={f.all} onPress={() => set('all')(!f.all)} label="Überall in meinem Einsatzgebiet" />
      {!f.all && <View style={{ gap: 6 }}>
        <T size={13} color={C.muted}>Abholung und Lieferung müssen in diesen Stadtteilen liegen.</T>
        {Object.entries(DISTRICTS).map(([zip, name]) => <Check key={zip} on={f.zips.includes(zip)} onPress={() => toggleZip(zip)} label={`${name} (${zip})`} />)}
      </View>}
      <ErrorText>{error}</ErrorText>
      <Info>Kunden buchen dich direkt zu diesem Preis. Du bestätigst jede Buchung selbst. Lehnst du ab, wird die Anfrage für alle Kuriere sichtbar.</Info>
      {l && <LinkBtn label="Angebot löschen" color={C.red} onPress={() => setRemove(true)} />}
      <Sheet visible={remove} onClose={() => setRemove(false)} title="Angebot löschen?" actions={<><Button label="Löschen" kind="danger" loading={busy} onPress={async () => { if (l && await run(() => del(`/driver/listings/${l.id}`), { title: 'Angebot gelöscht' })) { setRemove(false); await queryClient.invalidateQueries({ queryKey: ['my-listings'] }); router.back(); } }} /><Button label="Abbrechen" kind="outline" onPress={() => setRemove(false)} /></>}>
        <T>Bestehende Buchungen bleiben erhalten. Kunden sehen das Angebot nicht mehr.</T>
      </Sheet>
    </Screen>
  );
}
