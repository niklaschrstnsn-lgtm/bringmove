/* Festpreis-Angebot anlegen oder bearbeiten */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, Field, HeaderSub, Icon, IconFill, Info, LinkBtn, Loading, Screen, Sheet, T, Toggle, ErrorText, Photo, PhotoBusy } from '@/components/ui';
import { C, line } from '@/lib/theme';
import { useAction, pickAndUpload, useUpload } from '@/lib/hooks';
import { api, del, get, type Listing } from '@/lib/api';
import { DISTRICTS, money } from '@/lib/format';
import { payoutFor, useFees } from '@/lib/fees';
import { queryClient, useSession } from '@/lib/session';
import { MODE_LABEL, type Mode } from '@/components/Modes';

type Size = 'XS' | 'S' | 'M' | 'L';
const SIZES: Size[] = ['XS', 'S', 'M', 'L'];
const SIZE_LABEL: Record<Size, string> = { XS: 'Sehr klein (XS)', S: 'Klein (S)', M: 'Mittel (M)', L: 'Groß (L)' };
/** Was sich mit der Transportart ändert (Regeln prüft das Backend: listings.ts, Grenzen aus modes.ts) */
const KIND: Record<Mode, { max: Size; photo: string | null; photoSub: string; need: boolean; missing: string; title: string; hint: string }> = {
  car: { max: 'L', photo: 'Dein Fahrzeug', photoSub: 'Am besten mit offener Ladefläche', need: true, missing: 'Foto von deinem Fahrzeug', title: 'z. B. Kleintransport in der Stadt', hint: 'So sehen Kunden vor der Buchung, wer kommt und ob ihr Gegenstand ins Fahrzeug passt.' },
  cargobike: { max: 'M', photo: 'Dein Lastenrad', photoSub: 'Am besten mit Ladefläche', need: true, missing: 'Foto von deinem Lastenrad', title: 'z. B. Lieferung mit dem Lastenrad', hint: 'Mit dem Lastenrad: bis Größe M, bis 40\u00A0kg und bis 8\u00A0km. Das prüfen wir bei jeder Buchung.' },
  bike: { max: 'S', photo: 'Dein Fahrrad (optional)', photoSub: 'Gern mit Tasche oder Korb', need: false, missing: '', title: 'z. B. Schnell mit dem Rad', hint: 'Mit dem Fahrrad: Kleines bis 15\u00A0kg und bis 8\u00A0km. Das prüfen wir bei jeder Buchung.' },
  foot: { max: 'XS', photo: null, photoSub: '', need: false, missing: '', title: 'z. B. Kleine Botengänge zu Fuß', hint: 'Zu Fuß: sehr Kleines bis 5\u00A0kg und bis 2\u00A0km. Das prüfen wir bei jeder Buchung.' },
};

export default function ListingEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Eigene Ansicht laden: /listings/:id zeigt den Kundenpreis inkl. Servicegebühr, der sonst als neuer Festpreis gespeichert würde.
  // Immer frisch (gcTime 0), damit Preis und Pausen-Grund stimmen
  const q = useQuery({ queryKey: ['my-listing', id], gcTime: 0, enabled: !!id, queryFn: async () => (await get<Listing[]>('/driver/listings')).find(l => l.id === id) ?? null });
  if (id && q.data === null) return <Screen header={<HeaderSub title="Angebot bearbeiten" />}><Info>Dieses Angebot gibt es nicht mehr.</Info></Screen>;
  if (id && !q.data) return <Screen header={<HeaderSub title="Angebot bearbeiten" />}><Loading /></Screen>;
  return <Editor l={q.data ?? undefined} />;
}

type Pic = { id?: string; uri: string } | null;
/** Foto-Feld: tippen zum Aufnehmen bzw. Ersetzen */
function PhotoPick({ label, sub, pic, round, busy, onPick }: { busy: boolean; label: string; sub: string; pic: Pic; round?: boolean; onPick: () => void }) {
  return (
    <Pressable onPress={onPick} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, minHeight: 170, borderWidth: 1.5, borderStyle: pic ? 'solid' : 'dashed', borderColor: pic ? C.green : line('#B8C3DC'), borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10 }}>
      {busy ? <PhotoBusy style={round ? { width: 92, height: 92, borderRadius: 46 } : { width: '100%', height: 96, borderRadius: 16 }} /> : pic ? <Photo source={{ uri: pic.uri }} style={round ? { width: 92, height: 92, borderRadius: 46 } : { width: '100%', height: 96, borderRadius: 16 }} /> : <Icon name="camera" size={32} color={C.blue} />}
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>{pic && !busy && <IconFill name="ok" size={18} color={C.green} />}<T w="semibold" color={C.navy} center>{label}</T></View>
      <T size={12} color={C.muted} center>{pic ? 'Tippen zum Ersetzen' : sub}</T>
    </Pressable>
  );
}

type Form = { title: string; description: string; price: string; maxSize: Size; helpers: number; all: boolean; zips: string[]; active: boolean };

function Editor({ l }: { l?: Listing }) {
  const { run, busy, error } = useAction();
  const { upload, uploading } = useUpload(); const fees = useFees();
  const { me } = useSession();
  const profilePic: Pic = me?.avatarId && me.avatarUrl ? { id: me.avatarId, uri: me.avatarUrl } : null;
  const d = me?.driver, own = (d?.modes ?? ['car']) as Mode[];
  // Nur eigene Transportarten; ist die des Angebots weg, muss der Kurier neu wählen
  const [mode, setMode] = useState<Mode>(() => l && own.includes(l.mode) ? l.mode : own[0]);
  const kind = KIND[mode], cap: Size = mode === 'car' ? (d?.vehicle.fits as Size) ?? 'L' : kind.max;
  const sizes = SIZES.slice(mode === 'car' ? 1 : 0, SIZES.indexOf(cap) + 1);
  const [f, setF] = useState<Form>(() => l
    ? { title: l.title, description: l.description ?? '', price: String(l.price).replace('.', ','), maxSize: l.maxSize, helpers: l.helpers, all: l.area === 'all', zips: l.area === 'all' ? [] : l.area.map(a => a.zip), active: l.active }
    : { title: '', description: '', price: '', maxSize: cap === 'L' ? 'M' : cap, helpers: 0, all: true, zips: [], active: true });
  const [remove, setRemove] = useState(false);
  const [driverPic, setDriverPic] = useState<Pic>(l?.driverPhoto ? { uri: l.driverPhoto } : l ? null : profilePic); // neues Angebot: Profilbild ist schon eingesetzt
  const [photoSheet, setPhotoSheet] = useState(false);
  const [vehiclePic, setVehiclePic] = useState<Pic>(l?.vehiclePhoto && l.pausedReason !== 'vehicle' && l.mode === mode ? { uri: l.vehiclePhoto } : null);
  const pickMode = (m: Mode) => {
    setMode(m); setVehiclePic(null); // das Foto gehört zur alten Transportart
    const top: Size = m === 'car' ? (d?.vehicle.fits as Size) ?? 'L' : KIND[m].max;
    setF(x => ({ ...x, maxSize: top === 'L' ? 'M' : top, helpers: m === 'car' ? x.helpers : 0 }));
  };
  // Ungespeicherte Eingaben: Zurück (Pfeil, Zurück-Taste, Wischen) fragt erst nach
  const state = JSON.stringify([mode, f, driverPic?.uri, vehiclePic?.uri]);
  const [start] = useState(state);
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);
  const [done, setDone] = useState(false);
  const letGo = usePreventRemove(state !== start && !done && !!me, ({ repeat }) => setLeave({ go: repeat }));
  const size = sizes.includes(f.maxSize) ? f.maxSize : sizes[sizes.length - 1];
  const pick = (front: boolean, setPic: (p: Pic) => void) => upload(front ? 'me' : 'car', async picked => { const up = await run(() => pickAndUpload('camera', front, false, false, picked)); if (up) setPic({ id: up.id, uri: up.local }); });
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF(x => ({ ...x, [k]: v }));
  const price = Number(f.price.replace(',', '.'));
  const missing = [
    !driverPic && 'Foto von dir',
    kind.need && !vehiclePic && kind.missing,
    f.title.trim().length < 5 && 'Titel (mind. 5 Zeichen)',
    !(f.price.trim() && price >= 0 && price <= 2000) && 'Festpreis',
    !(f.all || f.zips.length > 0) && 'mindestens ein Stadtteil',
  ].filter(Boolean) as string[];
  const valid = missing.length === 0;
  const toggleZip = (z: string) => set('zips')(f.zips.includes(z) ? f.zips.filter(x => x !== z) : [...f.zips, z]);
  async function save() {
    const body = { title: f.title, description: f.description, price, mode, maxSize: size, helpers: mode === 'car' ? f.helpers : 0, zips: f.all ? 'all' : f.zips, ...(l ? { active: f.active } : {}),
      // nur neu aufgenommene Fotos mitschicken (beim Bearbeiten bleiben die alten sonst erhalten)
      ...(driverPic?.id ? { driverPhotoId: driverPic.id } : {}), ...(vehiclePic?.id ? { vehiclePhotoId: vehiclePic.id } : {}) };
    const r = await run(() => l ? api('PATCH', `/driver/listings/${l.id}`, body) : api('POST', '/driver/listings', body), { title: l ? 'Angebot gespeichert' : 'Angebot veröffentlicht', text: l ? undefined : 'Kunden können dich jetzt direkt buchen.' });
    if (r) { await queryClient.invalidateQueries({ queryKey: ['my-listings'] }); await queryClient.invalidateQueries({ queryKey: ['listings'] }); setDone(true); letGo(); router.back(); }
  }
  return (
    <Screen header={<HeaderSub title={l ? 'Angebot bearbeiten' : 'Neues Angebot'} />} footer={<View style={{ gap: 8 }}>{!valid && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label={l ? 'Speichern' : 'Veröffentlichen'} disabled={!valid} loading={busy} onPress={save} /></View>}>
      {l && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View><T w="bold" size={16} color={C.navy}>{f.active ? 'Aktiv' : 'Pausiert'}</T><T size={13} color={C.muted}>{f.active ? 'Kunden sehen und buchen dieses Angebot.' : 'Für Kunden unsichtbar.'}</T></View><Toggle value={f.active} onChange={set('active')} /></View>}
      <Info>Solange dein Angebot aktiv ist, können Kunden es buchen und dir dazu schreiben. Darüber informieren wir dich auch, wenn du offline bist. Pausieren kannst du es jederzeit.</Info>
      {l?.pausedReason === 'vehicle' && mode === 'car' && <Info icon="alert">Du hast ein anderes Fahrzeug eingetragen. Nimm ein neues Foto auf und schalte das Angebot wieder auf „Aktiv“.</Info>}
      {l?.pausedReason === 'mode' && <Info icon="alert">{`Das Angebot war für „${MODE_LABEL[l.mode]}“. Das steht nicht mehr in deinem Profil. Prüfe die Angaben und schalte es wieder auf „Aktiv“.`}</Info>}
      <T w="bold" size={16} color={C.navy}>Womit lieferst du?</T>
      {own.length > 1
        ? <><ChoiceChips options={own.map(m => ({ value: m, label: MODE_LABEL[m] }))} value={mode} onChange={pickMode} /><T size={13} color={C.muted}>Für jede Transportart kannst du ein eigenes Angebot anlegen.</T></>
        : <T size={15}>{MODE_LABEL[mode]}</T>}
      <LinkBtn label="Transportarten ändern" size={14} onPress={() => router.push('/driver/modes')} />
      <T w="bold" size={16} color={C.navy}>{kind.photo ? 'Fotos' : 'Foto'}</T>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <PhotoPick label="Foto von dir" sub="Gut erkennbar, freundlich" pic={driverPic} busy={uploading('me')} round onPick={() => profilePic ? setPhotoSheet(true) : pick(true, setDriverPic)} />
        {kind.photo && <PhotoPick label={kind.photo} sub={kind.photoSub} pic={vehiclePic} busy={uploading('car')} onPick={() => pick(false, setVehiclePic)} />}
      </View>
      <T size={13} color={C.muted}>{kind.hint}</T>
      <Field icon="doc" label="Titel" value={f.title} onChangeText={set('title')} placeholder={kind.title} />
      <Field icon="doc" label="Beschreibung (optional)" value={f.description} onChangeText={set('description')} multiline placeholder="Was transportierst du, was ist inklusive, worauf sollen Kunden achten?" />
      <Field label="Festpreis" value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" suffix="€" />
      <T size={13} color={C.muted}>{`Du legst den Preis selbst fest.${fees.direct ? ' Der Kunde zahlt ihn direkt an dich, ohne Abzug.' : price > 0 ? ` Du bekommst ${money(payoutFor(price, fees.commissionPercent).net)} nach ${fees.commissionPercent} % Provision.` : ''}`}</T>
      <T w="bold" size={16} color={C.navy}>Bis zu welcher Größe?</T>
      <ChoiceChips options={sizes.map(v => ({ value: v, label: SIZE_LABEL[v] }))} value={size} onChange={set('maxSize')} />
      {mode === 'car' && cap !== 'L' && <T size={13} color={C.muted}>{`Mehr passt nicht in dein Fahrzeug${d?.vehicle.name ? ` (${d.vehicle.name})` : ''}.`}</T>}
      {mode === 'car' && <><T w="bold" size={16} color={C.navy}>Tragehilfe im Preis</T>
      <ChoiceChips options={[{ value: 0, label: 'Keine' }, { value: 1, label: '1 Helfer' }, { value: 2, label: '2 Helfer' }]} value={f.helpers} onChange={set('helpers')} /></>}
      <T w="bold" size={16} color={C.navy}>Einsatzgebiet</T>
      <Check on={f.all} onPress={() => set('all')(!f.all)} label="Überall in meinem Einsatzgebiet" />
      {!f.all && <View style={{ gap: 6 }}>
        <T size={13} color={C.muted}>Abholung und Lieferung müssen in diesen Stadtteilen liegen.</T>
        {Object.entries(DISTRICTS).map(([zip, name]) => <Check key={zip} on={f.zips.includes(zip)} onPress={() => toggleZip(zip)} label={`${name} (${zip})`} />)}
      </View>}
      <ErrorText>{error}</ErrorText>
      <Info>Kunden buchen dich direkt zu diesem Preis. Du bestätigst jede Buchung selbst. Lehnst du ab, wird die Anfrage für alle Kuriere sichtbar.</Info>
      {l && <LinkBtn label="Angebot löschen" color={C.red} onPress={() => setRemove(true)} />}
      <Sheet visible={remove} onClose={() => setRemove(false)} title="Angebot löschen?" actions={<><Button label="Löschen" kind="danger" loading={busy} onPress={async () => { if (l && await run(() => del(`/driver/listings/${l.id}`), { title: 'Angebot gelöscht' })) { setRemove(false); await queryClient.invalidateQueries({ queryKey: ['my-listings'] }); setDone(true); letGo(); router.back(); } }} /><Button label="Abbrechen" kind="outline" onPress={() => setRemove(false)} /></>}>
        <T>Bestehende Buchungen bleiben erhalten. Kunden sehen das Angebot nicht mehr.</T>
      </Sheet>
      <Sheet visible={photoSheet} onClose={() => setPhotoSheet(false)} title="Foto von dir" actions={<>
        <Button label="Profilbild verwenden" onPress={() => { setPhotoSheet(false); setDriverPic(profilePic); }} />
        <Button label="Neues Foto aufnehmen" kind="outline" onPress={() => { setPhotoSheet(false); void pick(true, setDriverPic); }} />
        <Button label="Abbrechen" kind="link" onPress={() => setPhotoSheet(false)} /></>}>
        <T>Kunden sehen dieses Foto bei deinem Angebot und in den Nachrichten dazu. Es sollte dich gut erkennbar zeigen.</T>
      </Sheet>
      <Sheet visible={!!leave} onClose={() => setLeave(null)} title="Änderungen verwerfen?" actions={<>
        <Button label="Weiter bearbeiten" onPress={() => setLeave(null)} />
        <Button label="Verwerfen" kind="danger" onPress={() => { const go = leave?.go; setLeave(null); setDone(true); go?.(); }} /></>}>
        <T>{l ? 'Deine Änderungen sind noch nicht gespeichert.' : 'Dein Angebot ist noch nicht veröffentlicht. Deine Eingaben gehen verloren.'}</T>
      </Sheet>
    </Screen>
  );
}
