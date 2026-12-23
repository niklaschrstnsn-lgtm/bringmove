/* Artikel im Katalog anlegen oder bearbeiten (?id=): Foto, Name, Preis (leer = „Preis auf Anfrage“), Beschreibung, sichtbar */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Loading, Row, Screen, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { del, patch, post } from '@/lib/api';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { C } from '@/lib/theme';
import { useMyShop, type Product } from '@/lib/shops';

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useMyShop();
  if (!q.data) return <Screen header={<HeaderSub title="Artikel" />}><Loading /></Screen>;
  if (!q.data.shop) return <Screen header={<HeaderSub title="Artikel" />}><T>Lege zuerst dein Ladenprofil an.</T><Button label="Ladenprofil anlegen" onPress={() => router.replace('/shop/edit')} /></Screen>;
  return <ProductForm p={id ? q.data.shop.catalog.find(x => x.id === id) ?? null : null} />;
}

function ProductForm({ p }: { p: Product | null }) {
  const [title, setTitle] = useState(p?.title ?? ''), [price, setPrice] = useState(p?.price != null ? String(p.price).replace('.', ',') : '');
  const [description, setDescription] = useState(p?.description ?? ''), [available, setAvailable] = useState(p?.available ?? true);
  const [image, setImage] = useState<{ id: string | null; uri: string | null }>({ id: p?.imageId ?? null, uri: p?.imageUrl ?? null });
  const { run, busy, error } = useAction();
  const pick = async () => { const r = await pickAndUpload('library', false, true); if (r) setImage({ id: r.id, uri: r.url ?? r.local }); };
  const body = { title, price: price.trim() || null, description, available, imageId: image.id };
  const save = async () => { if (await run(() => p ? patch(`/me/shop/products/${p.id}`, body) : post('/me/shop/products', body), { title: p ? 'Gespeichert' : 'Artikel hinzugefügt' })) router.back(); };
  return (
    <Screen header={<HeaderSub title={p ? 'Artikel bearbeiten' : 'Neuer Artikel'} />} footer={<Button label={p ? 'Speichern' : 'Artikel hinzufügen'} loading={busy} disabled={!title.trim()} onPress={save} />}>
      <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Foto wählen" style={{ alignSelf: 'center', width: 180, height: 180, borderRadius: 10, backgroundColor: C.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {image.uri ? <Image source={{ uri: image.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ alignItems: 'center', gap: 4 }}><Icon name="camera" size={30} color={C.blue} /><T color={C.blue} w="semibold">Foto wählen</T></View>}
      </Pressable>
      <Field label="Name des Artikels" value={title} onChangeText={t => setTitle(t.slice(0, 80))} />
      <Field label="Preis in € (leer = Preis auf Anfrage)" value={price} onChangeText={t => setPrice(t.replace(/[^\d,.]/g, '').slice(0, 9))} keyboardType="decimal-pad" suffix="€" />
      <Field label="Beschreibung (optional)" value={description} onChangeText={t => setDescription(t.slice(0, 600))} multiline />
      <Row label="Im Laden sichtbar" right={<Toggle value={available} label="Im Laden sichtbar" onChange={setAvailable} />} />
      <ErrorText>{error}</ErrorText>
      {p && <Button label="Artikel löschen" kind="link" onPress={async () => { if (await run(() => del(`/me/shop/products/${p.id}`), { title: 'Artikel gelöscht' })) router.back(); }} />}
    </Screen>
  );
}
