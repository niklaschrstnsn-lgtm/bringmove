/* Marktplatz: Artikel einstellen oder bearbeiten (Fotos → Angaben → Preis → Standort und Übergabe) */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, ErrorText, Field, HeaderSub, Info, Loading, Screen, Select, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { ApiError, get, patch, post, type MarketItem, type MarketPriceType } from '@/lib/api';
import { DISTRICTS } from '@/lib/format';
import { useMarketMeta } from '@/lib/market';

type Photo = { id?: string; uri: string };
type Form = { title: string; description: string; category: string; condition: string; priceType: MarketPriceType; price: string; zip: string; size: 'S' | 'M' | 'L'; pickup: boolean; bringmove: boolean };
const MAX_PHOTOS = 10;

function PhotoTile({ p, n, onRemove }: { p: Photo; n: number; onRemove: () => void }) {
  return (
    <View style={{ width: 96, height: 96, borderRadius: 14, overflow: 'hidden', backgroundColor: C.soft2 }}>
      <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      {n === 0 && <View style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: C.blue, borderRadius: 6, paddingHorizontal: 5 }}><T w="semibold" size={11} color="#fff">Titelbild</T></View>}
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Foto ${n + 1} entfernen`} hitSlop={6} style={{ position: 'absolute', top: 4, right: 4, backgroundColor: '#fff', borderRadius: 12, padding: 3 }}><Icon name="x" size={14} /></Pressable>
    </View>
  );
}

export default function Sell() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useQuery({ queryKey: ['market-item', id], queryFn: () => get<MarketItem>(`/market/items/${id}`), enabled: !!id });
  if (id && !existing.data) return <Screen header={<HeaderSub title="Inserat bearbeiten" />}><Loading /></Screen>;
  return <SellForm item={existing.data} />;
}

function SellForm({ item }: { item?: MarketItem }) {
  const { me, showToast } = useSession();
  const meta = useMarketMeta();
  const { run, busy, error } = useAction();
  const home = me?.homeAddress?.zip;
  const [f, setF] = useState<Form>(() => item
    ? { title: item.title, description: item.description ?? '', category: item.category, condition: item.condition, priceType: item.priceType, price: item.priceType === 'free' ? '' : String(item.price).replace('.', ','), zip: item.zip, size: item.size, pickup: item.pickup, bringmove: item.bringmove }
    : { title: '', description: '', category: '', condition: 'good', priceType: 'fixed', price: '', zip: home && DISTRICTS[home] ? home : '', size: 'M', pickup: true, bringmove: true });
  const [photos, setPhotos] = useState<Photo[]>(() => item ? item.images.map(uri => ({ uri })) : []);
  const [photosChanged, setPhotosChanged] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF(x => ({ ...x, [k]: v }));

  async function addPhoto() {
    setUploading(true);
    try {
      const up = await pickAndUpload('library');
      // Beim Bearbeiten ersetzen neue Fotos die bisherigen (die alten haben in der App keine Upload-ID)
      if (up) { setPhotos(ps => [...(photosChanged || !item ? ps : []), { id: up.id, uri: up.local ?? up.url }]); setPhotosChanged(true); }
    } catch (e) { showToast({ title: e instanceof ApiError ? e.message : 'Foto konnte nicht hochgeladen werden.' }); }
    finally { setUploading(false); }
  }
  const removePhoto = (n: number) => { setPhotos(ps => ps.filter((_, i) => i !== n)); setPhotosChanged(true); };

  const price = Number(f.price.replace(',', '.'));
  const missing = [
    !photos.length && 'mindestens ein Foto',
    f.title.trim().length < 3 && 'Titel',
    !f.category && 'Kategorie',
    f.priceType !== 'free' && !(price >= 1) && 'Preis',
    !f.zip && 'Stadtteil',
    !f.pickup && !f.bringmove && 'Übergabe',
  ].filter(Boolean) as string[];

  async function save() {
    const body: Record<string, any> = { title: f.title, description: f.description, category: f.category, condition: f.condition, priceType: f.priceType, price: f.priceType === 'free' ? 0 : price, zip: f.zip, size: f.size, pickup: f.pickup, bringmove: f.bringmove };
    if (!item || photosChanged) body.imageIds = photos.map(p => p.id).filter(Boolean);
    const r = await run(() => item ? patch<MarketItem>(`/market/items/${item.id}`, body) : post<MarketItem>('/market/items', body));
    if (!r) return;
    showToast(r.status === 'review'
      ? { title: 'Inserat wird geprüft', text: 'Wir sehen es uns kurz an, bevor es sichtbar wird.' }
      : { title: item ? 'Inserat gespeichert' : 'Inserat veröffentlicht', text: item ? undefined : 'Käufer in Darmstadt können es jetzt finden.' });
    if (item) router.back(); else router.replace(`/market/item/${r.id}`);
  }

  return (
    <Screen header={<HeaderSub title={item ? 'Inserat bearbeiten' : 'Artikel verkaufen'} />}
      footer={<View style={{ gap: 6 }}>{missing.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label={item ? 'Speichern' : 'Veröffentlichen'} disabled={missing.length > 0 || uploading} loading={busy} onPress={save} /></View>}>
      <T w="bold" size={17} color={C.navy}>Fotos ({photos.length}/{MAX_PHOTOS})</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((p, n) => <PhotoTile key={p.uri + n} p={p} n={n} onRemove={() => removePhoto(n)} />)}
        {photos.length < MAX_PHOTOS && <Pressable onPress={addPhoto} disabled={uploading} accessibilityRole="button" accessibilityLabel="Foto hinzufügen"
          style={{ width: 96, height: 96, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B8C3DC', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          {uploading ? <Loading /> : <><Icon name="camera" size={26} color={C.blue} /><T w="semibold" size={12.5} color={C.blue}>Foto</T></>}
        </Pressable>}
      </View>
      {item && !photosChanged && <T size={13} color={C.muted}>Neue Fotos ersetzen die bisherigen.</T>}
      <T size={13} color={C.muted}>Nur den Artikel fotografieren – keine Personen, Hausnummern oder Kennzeichen.</T>

      <Field label="Titel" value={f.title} onChangeText={set('title')} placeholder="Was verkaufst du?" />
      <Select label="Kategorie" value={f.category} options={(meta.data?.categories ?? []).map(c => ({ value: c.id, label: c.name }))} onChange={set('category')} />
      <T w="bold" size={16} color={C.navy}>Zustand</T>
      <ChoiceChips options={Object.entries(meta.data?.conditions ?? {}).map(([value, label]) => ({ value, label }))} value={f.condition} onChange={set('condition')} />
      <Field label="Beschreibung (optional)" value={f.description} onChangeText={set('description')} multiline placeholder="Maße, Marke, Mängel, Zubehör …" />

      <T w="bold" size={16} color={C.navy}>Preis</T>
      <ChoiceChips options={[{ value: 'fixed' as const, label: 'Festpreis' }, { value: 'negotiable' as const, label: 'Verhandelbar (VB)' }, { value: 'free' as const, label: 'Zu verschenken' }]} value={f.priceType} onChange={set('priceType')} />
      {f.priceType !== 'free' && <Field label="Preis" value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" suffix="€" />}
      <T size={13} color={C.muted}>Verkaufen ist kostenlos. Käufer bezahlen dich zum Start privat, z. B. bar bei der Übergabe.</T>

      <T w="bold" size={16} color={C.navy}>Wo steht der Artikel?</T>
      <Select label="Stadtteil" value={f.zip} options={Object.entries(DISTRICTS).map(([zip, name]) => ({ value: zip, label: `${name} (${zip})` }))} onChange={set('zip')} />
      <T size={13} color={C.muted}>Käufer sehen nur den Stadtteil. Die genaue Adresse gibst du erst im Chat weiter.</T>
      <T w="bold" size={16} color={C.navy}>Größe (für den Transport)</T>
      <ChoiceChips options={[{ value: 'S' as const, label: 'Klein' }, { value: 'M' as const, label: 'Mittel' }, { value: 'L' as const, label: 'Groß' }]} value={f.size} onChange={set('size')} />
      <T w="bold" size={16} color={C.navy}>Übergabe</T>
      <Check label="Abholung bei mir" on={f.pickup} onPress={() => set('pickup')(!f.pickup)} />
      <Check label="Lieferung mit BringMove (Käufer bucht und bezahlt den Transport)" on={f.bringmove} onPress={() => set('bringmove')(!f.bringmove)} />
      <ErrorText>{error}</ErrorText>
      <Info tone="grey">Nicht erlaubt: Waffen, Drogen, Medikamente, Tabak und Alkohol, lebende Tiere, Fälschungen, Ausweise. Inserate mit Telefonnummern oder Links prüft unser Team vor der Veröffentlichung.</Info>
    </Screen>
  );
}
