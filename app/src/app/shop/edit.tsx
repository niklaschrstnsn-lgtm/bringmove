/* Ladenprofil anlegen oder bearbeiten: Name, Kategorie, Adresse, Beschreibung, Logo, Titelbild, Öffnungszeiten */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Label, Loading, Screen, Select, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { del, put } from '@/lib/api';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { C } from '@/lib/theme';
import { DAY_LABEL, useMyShop, useShopsMeta, type Hours, type Shop } from '@/lib/shops';

export default function EditShopPage() {
  const q = useMyShop(), meta = useShopsMeta();
  if (!q.data || !meta.data) return <Screen header={<HeaderSub title="Ladenprofil" />}><Loading /></Screen>;
  return <EditShop shop={q.data.shop} categories={meta.data.categories} />;
}

const DAYS = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const DEFAULT_HOURS: Hours = { mo: { open: '09:00', close: '18:00' }, di: { open: '09:00', close: '18:00' }, mi: { open: '09:00', close: '18:00' }, do: { open: '09:00', close: '18:00' }, fr: { open: '09:00', close: '18:00' }, sa: { open: '10:00', close: '14:00' }, so: null };

function EditShop({ shop, categories }: { shop: Shop | null; categories: Record<string, string> }) {
  const [name, setName] = useState(shop?.name ?? ''), [category, setCategory] = useState(shop?.category ?? '');
  const [street, setStreet] = useState(shop?.street ?? ''), [zip, setZip] = useState(shop?.zip ?? '');
  const [description, setDescription] = useState(shop?.description ?? ''), [website, setWebsite] = useState(shop?.website ?? '');
  const [hours, setHours] = useState<Hours>(shop ? shop.hours : DEFAULT_HOURS);
  const [logo, setLogo] = useState<{ id: string | null; uri: string | null }>({ id: null, uri: shop?.logoUrl ?? null });
  const [cover, setCover] = useState<{ id: string | null; uri: string | null }>({ id: null, uri: shop?.coverUrl ?? null });
  const [keepLogo, setKeepLogo] = useState(!!shop?.logoUrl), [keepCover, setKeepCover] = useState(!!shop?.coverUrl);
  const { run, busy, error } = useAction();
  const pick = async (kind: 'logo' | 'cover') => {
    const r = await pickAndUpload('library', false, kind === 'logo');
    if (!r) return;
    if (kind === 'logo') { setLogo({ id: r.id, uri: r.url ?? r.local }); setKeepLogo(false); } else { setCover({ id: r.id, uri: r.url ?? r.local }); setKeepCover(false); }
  };
  // Neues Foto = seine ID; ohne neues Foto das Feld weglassen, dann behält der Server das bisherige
  const body = () => ({ name, category, street, zip, description, website: website.trim(), hours,
    ...(logo.id ? { logoId: logo.id } : keepLogo ? {} : { logoId: null }), ...(cover.id ? { coverId: cover.id } : keepCover ? {} : { coverId: null }) });
  const save = async () => { if (await run(() => put('/me/shop', body()), { title: shop ? 'Gespeichert' : 'Dein Laden ist angelegt' })) router.back(); };
  const setDay = (d: string, v: { open: string; close: string } | null) => setHours(h => ({ ...h, [d]: v }));
  return (
    <Screen header={<HeaderSub title={shop ? 'Ladenprofil bearbeiten' : 'Ladenprofil anlegen'} />} footer={<Button label={shop ? 'Speichern' : 'Laden anlegen'} loading={busy} onPress={save} />}>
      <Label>Bilder</Label>
      <Pressable onPress={() => pick('cover')} accessibilityRole="button" accessibilityLabel="Titelbild wählen" style={{ height: 130, borderRadius: 8, backgroundColor: C.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {cover.uri ? <Image source={{ uri: cover.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ alignItems: 'center', gap: 4 }}><Icon name="image" size={28} color={C.blue} /><T color={C.blue} w="semibold">Titelbild wählen</T></View>}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => pick('logo')} accessibilityRole="button" accessibilityLabel="Logo wählen" style={{ width: 76, height: 76, borderRadius: 10, backgroundColor: C.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {logo.uri ? <Image source={{ uri: logo.uri }} style={{ width: '100%', height: '100%' }} /> : <Icon name="camera" size={26} color={C.blue} />}
        </Pressable>
        <T style={{ flex: 1 }} size={14} color={C.muted}>Logo (quadratisch) und Titelbild machen deinen Laden erkennbar. Beides ist freiwillig.</T>
      </View>
      <Field label="Name des Ladens" value={name} onChangeText={setName} />
      <Select label="Kategorie" value={category} onChange={setCategory} options={Object.entries(categories).map(([value, label]) => ({ value, label }))} />
      <Field icon="pin" label="Straße und Hausnummer" value={street} onChangeText={setStreet} />
      <Field label="Postleitzahl" value={zip} onChangeText={t => setZip(t.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" />
      <Field label="Über deinen Laden (optional)" value={description} onChangeText={t => setDescription(t.slice(0, 800))} multiline />
      <Field label="Webseite (optional, mit https://)" value={website} onChangeText={setWebsite} autoCapitalize="none" keyboardType="url" />
      <Label>Öffnungszeiten</Label>
      {DAYS.map(d => { const v = hours[d]; return (
        <View key={d} style={{ gap: 6, borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T w="semibold" color={C.navy}>{DAY_LABEL[d]}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T size={14} color={C.muted}>{v ? 'Geöffnet' : 'Geschlossen'}</T><Toggle value={!!v} label={`${DAY_LABEL[d]} geöffnet`} onChange={on => setDay(d, on ? { open: '09:00', close: '18:00' } : null)} /></View></View>
          {v && <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Von" value={v.open} onChangeText={t => setDay(d, { ...v, open: t.slice(0, 5) })} /></View>
            <View style={{ flex: 1 }}><Field label="Bis" value={v.close} onChangeText={t => setDay(d, { ...v, close: t.slice(0, 5) })} /></View>
          </View>}
        </View>); })}
      <ErrorText>{error}</ErrorText>
      {shop && <Button label="Laden löschen" kind="link" onPress={async () => { if (await run(() => del('/me/shop'), { title: 'Laden gelöscht' })) router.replace('/shop'); }} />}
    </Screen>
  );
}
