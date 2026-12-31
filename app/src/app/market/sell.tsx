/* Marktplatz: Artikel einstellen oder bearbeiten (Biete/Suche → Fotos → Angaben → Preis → Standort und Übergabe).
 * Fotos: mehrere auf einmal wählen, einzeln drehen/zuschneiden/verschieben (components/PhotoEditor.tsx, lib/photos.ts). */
import { withAccount } from '@/components/NeedAccount';
import { MarketSoon } from '@/components/MarketSoon';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Check, ChoiceChips, ErrorText, Field, HeaderSub, Info, Loading, Screen, Segmented, Select, T, Photo, PhotoBusy } from '@/components/ui';
import { PhotoEditor, type EditablePhoto } from '@/components/PhotoEditor';
import { PhotoAi } from '@/components/PhotoAi';
import { Icon } from '@/components/Icon';
import { C, R, line } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { NO_EDIT, pickPhotos, preparePhoto, takePhoto, type Edit } from '@/lib/photos';
import { ApiError, get, patch, post, type MarketAttrDef, type MarketDraft, type MarketItem, type MarketPriceType } from '@/lib/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { WEIGHTS } from '@/lib/format';
import { usePlace } from '@/lib/places';
import { ZipField } from '@/components/ZipField';
import { useMarketMeta, useMarketLive } from '@/lib/market';

type Form = { kind: 'offer' | 'wanted'; title: string; description: string; category: string; condition: string; priceType: MarketPriceType; price: string; zip: string; size: 'S' | 'M' | 'L' | '';
  pickup: boolean; bringmove: boolean; quantity: string; trade: boolean; weight: string; attrs: Record<string, string> };
const MAX_PHOTOS = 10;
const TITLE_MAX = 70;

function PhotoTile({ p, n, onPress }: { p: EditablePhoto; n: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Foto ${n + 1} bearbeiten`} style={{ width: 96, height: 96, borderRadius: 13, overflow: 'hidden', backgroundColor: C.soft2 }}>
      <Photo source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      {n === 0 && <View style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: C.fill, borderRadius: 6, paddingHorizontal: 5 }}><T w="semibold" size={11} color="#fff">Titelbild</T></View>}
      <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: C.card, borderRadius: 8, padding: 4 }}><Icon name="pencil" size={13} /></View>
    </Pressable>
  );
}

/** gespeicherter Entwurf → Formular (fehlende Felder bekommen die Startwerte) */
function fromDraft(d: Record<string, any>, home?: string): Form {
  const b = (k: string, dflt: boolean) => typeof d[k] === 'boolean' ? d[k] : dflt;
  return { kind: d.kind === 'wanted' ? 'wanted' : 'offer', title: d.title ?? '', description: d.description ?? '', category: d.category ?? '', condition: d.condition ?? '',
    priceType: ['fixed', 'negotiable', 'free'].includes(d.priceType) ? d.priceType : 'fixed', price: d.price ?? '', zip: d.zip ?? home ?? '',
    size: ['S', 'M', 'L'].includes(d.size) ? d.size : '', pickup: b('pickup', true), bringmove: b('bringmove', true), quantity: d.quantity ?? '1', trade: b('trade', false),
    weight: d.weight ?? '', attrs: d.attrs ?? {} };
}

function Sell() {
  const { id, kind, draft } = useLocalSearchParams<{ id?: string; kind?: string; draft?: string }>();
  const existing = useQuery({ queryKey: ['market-item', id], queryFn: () => get<MarketItem>(`/market/items/${id}`), enabled: !!id });
  const saved = useQuery({ queryKey: ['market-draft', draft], queryFn: () => get<MarketDraft>(`/market/drafts/${draft}`), enabled: !!draft && !id, gcTime: 0 });
  if (id && !existing.data) return <Screen header={<HeaderSub title="Inserat bearbeiten" />}><Loading /></Screen>;
  if (draft && !id && !saved.data) return <Screen header={<HeaderSub title="Entwurf" />}>{saved.error ? <ErrorText>Entwurf nicht gefunden.</ErrorText> : <Loading />}</Screen>;
  return <SellForm key={saved.data?.id ?? 'neu'} item={existing.data} draft={saved.data} startKind={kind === 'wanted' ? 'wanted' : 'offer'} />;
}

function SellForm({ item, draft, startKind }: { item?: MarketItem; draft?: MarketDraft; startKind: 'offer' | 'wanted' }) {
  const { me, showToast } = useSession();
  const qc = useQueryClient();
  const [draftId, setDraftId] = useState(draft?.id);
  const [savingDraft, setSavingDraft] = useState(false);
  const meta = useMarketMeta();
  const { run, done, busy, error } = useAction();
  const home = me?.homeAddress?.zip;
  const [f, setF] = useState<Form>(() => item
    ? { kind: item.kind, title: item.title, description: item.description ?? '', category: item.category, condition: item.condition, priceType: item.priceType,
      price: item.priceType === 'free' || (item.kind === 'wanted' && !item.price) ? '' : String(item.price).replace('.', ','), zip: item.zip, size: item.size, pickup: item.pickup, bringmove: item.bringmove,
      quantity: String(item.quantity ?? 1), trade: !!item.trade, weight: item.weight ?? '', attrs: Object.fromEntries(Object.entries(item.attrs ?? {}).map(([k, v]) => [k, String(v)])) }
    : draft?.data ? fromDraft(draft.data, home)
    : { kind: startKind, title: '', description: '', category: '', condition: '', priceType: 'fixed', price: '', zip: home ?? '', size: '', pickup: true, bringmove: true,
      quantity: '1', trade: false, weight: '', attrs: {} });
  const [photos, setPhotos] = useState<EditablePhoto[]>(() => item ? item.images.map((uri, n) => ({ uri, src: uri, id: item.imageIds?.[n], edit: NO_EDIT }))
    : (draft?.images ?? []).map(p => ({ uri: p.url, src: p.url, id: p.id, edit: NO_EDIT })));
  const [photosChanged, setPhotosChanged] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF(x => ({ ...x, [k]: v }));
  const setAttr = (k: string) => (v: string) => setF(x => ({ ...x, attrs: { ...x.attrs, [k]: v } }));
  const wanted = f.kind === 'wanted';
  const attrDefs = meta.data?.attributes?.[f.category] ?? [];
  const dims = attrDefs.filter(d => ['width', 'height', 'depth'].includes(d.key));
  const otherAttrs = attrDefs.filter(d => !d.ask && !['width', 'height', 'depth'].includes(d.key));
  const asked = wanted ? [] : attrDefs.filter(d => d.ask), told = asked.filter(d => f.attrs[d.key]).length; // was Käufer sonst im Chat fragen
  const changePhotos = (fn: (ps: EditablePhoto[]) => EditablePhoto[]) => { setPhotos(fn); setPhotosChanged(true); };

  async function addPhotos(source: 'library' | 'camera') {
    const free = MAX_PHOTOS - photos.length;
    let picked: { uri: string; file?: Blob; mime?: string }[] = [];
    try { picked = source === 'camera' ? [await takePhoto()].filter(Boolean) as typeof picked : await pickPhotos(free); }
    catch { showToast({ title: 'Fotos konnten nicht geöffnet werden.' }); return; }
    if (!picked.length) return;
    setUploading(picked.length);
    let failed = 0;
    // nacheinander hochladen, damit die Reihenfolge der Auswahl erhalten bleibt
    for (const p of picked.slice(0, free)) {
      try { const up = await preparePhoto(p); changePhotos(ps => [...ps, { id: up.id, uri: up.uri, src: p.uri, edit: NO_EDIT }]); }
      catch { failed++; }
      setUploading(n => Math.max(0, n - 1));
    }
    if (failed) showToast({ title: failed === 1 ? 'Ein Foto konnte nicht hochgeladen werden.' : `${failed} Fotos konnten nicht hochgeladen werden.` });
  }
  async function applyEdit(n: number, edit: Edit) {
    const p = photos[n];
    try {
      const up = await preparePhoto({ uri: p.src }, edit);
      changePhotos(ps => ps.map((x, i) => i === n ? { ...x, id: up.id, uri: up.uri, edit } : x));
    } catch (e) { showToast({ title: e instanceof ApiError ? e.message : 'Foto konnte nicht gespeichert werden.' }); throw e; }
  }
  const move = (n: number, dir: -1 | 1) => { const to = n + dir; if (to < 0 || to >= photos.length) return; changePhotos(ps => { const a = [...ps]; [a[n], a[to]] = [a[to], a[n]]; return a; }); setEditing(to); };
  const cover = (n: number) => { changePhotos(ps => [ps[n], ...ps.filter((_, i) => i !== n)]); setEditing(0); };
  const remove = (n: number) => { changePhotos(ps => ps.filter((_, i) => i !== n)); setEditing(null); };

  const zipPlace = usePlace(f.zip, 'market');
  const price = Number(f.price.replace(',', '.'));
  const qty = Number(f.quantity);
  const missing = [
    !wanted && !photos.length && 'mindestens ein Foto',
    f.title.trim().length < 3 && 'Titel',
    !f.category && 'Kategorie',
    !wanted && !f.condition && 'Zustand',
    !f.size && 'Größe',
    f.priceType !== 'free' && !(price >= 1) && !(wanted && !f.price.trim()) && (wanted ? 'Budget' : 'Preis'),
    !(Number.isInteger(qty) && qty >= 1 && qty <= 99) && 'Anzahl',
    (!f.zip || !zipPlace.data?.serviced) && 'PLZ im Servicegebiet',
    !f.pickup && !f.bringmove && 'Übergabe',
  ].filter(Boolean) as string[];

  async function save() {
    const attrs = Object.fromEntries(attrDefs.filter(d => !(wanted && d.ask)).map(d => [d.key, f.attrs[d.key] ?? '']).filter(([, v]) => String(v).trim() !== ''));
    const body: Record<string, any> = { kind: f.kind, title: f.title, description: f.description, category: f.category, condition: f.condition || 'good' /* Gesuche haben keinen Zustand */, priceType: f.priceType,
      price: f.priceType === 'free' ? 0 : wanted && !f.price.trim() ? '' : price, zip: f.zip, size: f.size, pickup: f.pickup, bringmove: f.bringmove,
      quantity: qty, trade: f.trade, weight: f.weight || null, attrs };
    if (!item || photosChanged) body.imageIds = photos.map(p => p.id).filter(Boolean);
    if (!item && draftId) body.draftId = draftId;
    const r = await run(() => item ? patch<MarketItem>(`/market/items/${item.id}`, body) : post<MarketItem>('/market/items', body), { tick: true });
    if (!r) return;
    if (!item && draftId) void qc.invalidateQueries({ queryKey: ['market-drafts'] });
    showToast(r.status === 'review'
      ? { title: 'Inserat wird geprüft', text: 'Wir sehen es uns kurz an, bevor es sichtbar wird.' }
      : { title: item ? 'Inserat gespeichert' : wanted ? 'Gesuch veröffentlicht' : 'Inserat veröffentlicht', text: item ? undefined : wanted ? 'Wer den Artikel hat, kann dir jetzt schreiben.' : 'Käufer in deiner Nähe können es jetzt finden.' });
    // Neu und sofort sichtbar: direkt Werbung anbieten (Inserat-Seite öffnet das Angebot einmal)
    if (item) router.back(); else router.replace(r.status === 'active' ? `/market/item/${r.id}?boost=1` : `/market/item/${r.id}`);
  }

  // Entwurf: speichert auch unvollständige Angaben, ohne Prüfung – veröffentlicht wird erst mit „Veröffentlichen“
  async function saveDraft() {
    setSavingDraft(true);
    try {
      const r = await post<MarketDraft>('/market/drafts', { id: draftId, data: { ...f, imageIds: photos.map(p => p.id).filter(Boolean) } });
      setDraftId(r.id);
      void qc.invalidateQueries({ queryKey: ['market-drafts'] });
      showToast({ title: 'Entwurf gespeichert', text: 'Du findest ihn unter Mein Marktplatz → Inserate.' });
      router.back();
    } catch (e) { showToast({ title: e instanceof ApiError ? e.message : 'Entwurf konnte nicht gespeichert werden.' }); }
    finally { setSavingDraft(false); }
  }

  const attrField = (d: MarketAttrDef) => d.type === 'select'
    ? <View key={d.key} style={{ gap: 6 }}><T w="semibold" size={14}>{d.label}</T><ChoiceChips options={[{ value: '', label: 'Keine Angabe' }, ...d.options!.map(o => ({ value: o, label: o }))]} value={f.attrs[d.key] ?? ''} onChange={setAttr(d.key)} /></View>
    : <Field key={d.key} label={d.label} value={f.attrs[d.key] ?? ''} onChangeText={setAttr(d.key)} keyboardType={d.type === 'number' ? 'number-pad' : 'default'} suffix={d.unit} />;

  return (
    <Screen header={<HeaderSub title={item ? 'Inserat bearbeiten' : wanted ? 'Gesuch aufgeben' : 'Artikel verkaufen'} />}
      footer={<View style={{ gap: 6 }}>{missing.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label={item ? 'Speichern' : 'Veröffentlichen'} disabled={missing.length > 0 || uploading > 0} loading={busy} done={done} onPress={save} />
        {!item && <Button kind="outline" label="Als Entwurf speichern" disabled={uploading > 0 || busy} loading={savingDraft} onPress={saveDraft} />}</View>}>
      <Segmented options={[{ value: 'offer' as const, label: 'Ich biete' }, { value: 'wanted' as const, label: 'Ich suche' }]} value={f.kind} onChange={v => setF(x => ({ ...x, kind: v, priceType: v === 'wanted' && x.priceType === 'free' ? 'negotiable' : x.priceType }))} />
      {wanted && <T size={13} color={C.muted}>Ein Gesuch zeigt anderen, was du suchst. Wer den Artikel hat, schreibt dir eine Nachricht. Foto und Budget sind freiwillig.</T>}

      <T w="bold" size={17} color={C.navy}>Fotos ({photos.length}/{MAX_PHOTOS}){wanted ? ' – optional' : ''}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((p, n) => <PhotoTile key={(p.id ?? p.uri) + n} p={p} n={n} onPress={() => setEditing(n)} />)}
        {uploading > 0 && <PhotoBusy style={{ width: 96, height: 96, borderRadius: 13 }} />}
        {photos.length + uploading < MAX_PHOTOS && <Pressable onPress={() => addPhotos('library')} disabled={uploading > 0} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen"
          style={{ width: 96, height: 96, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#B8C3DC'), alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Icon name="plus" size={24} color={C.blue} /><T w="semibold" size={12.5} color={C.blue} center>Mehrere Fotos auswählen</T>
        </Pressable>}
        {photos.length + uploading < MAX_PHOTOS && <Pressable onPress={() => addPhotos('camera')} disabled={uploading > 0} accessibilityRole="button" accessibilityLabel="Foto aufnehmen"
          style={{ width: 96, height: 96, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#B8C3DC'), alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Icon name="camera" size={24} color={C.blue} /><T w="semibold" size={12.5} color={C.blue}>Kamera</T>
        </Pressable>}
      </View>
      <T size={13} color={C.muted}>Du kannst mehrere Fotos auf einmal auswählen. Tippe ein Foto an, um es zu drehen, zuzuschneiden, zum Titelbild zu machen oder zu verschieben. Nur den Artikel fotografieren – keine Personen, Hausnummern oder Kennzeichen.</T>

      {!item && !wanted && photos[0]?.id && !uploading && <PhotoAi imageId={photos[0].id} onIdea={idea => setF(x => ({ ...x, // eigene Eingaben bleiben immer stehen
        title: x.title.trim() ? x.title : idea.title?.slice(0, TITLE_MAX) ?? '', description: x.description.trim() ? x.description : idea.description ?? '', category: x.category || idea.category || '' }))} />}
      <Field label="Titel" value={f.title} onChangeText={v => set('title')(v.slice(0, TITLE_MAX))} placeholder={wanted ? 'z. B. Suche Kinderbett 70 × 140' : 'z. B. Marke + Gegenstand + Zustand'} />
      <T size={12.5} color={f.title.length >= TITLE_MAX ? C.orange : C.muted} style={{ marginTop: -8, alignSelf: 'flex-end' }}>{f.title.length}/{TITLE_MAX}</T>
      <Select label="Kategorie" value={f.category} options={(meta.data?.categories ?? []).map(c => ({ value: c.id, label: c.name }))} onChange={set('category')} />
      {!wanted && <>
        <T w="bold" size={16} color={C.navy}>Zustand</T>
        <ChoiceChips options={Object.entries(meta.data?.conditions ?? {}).map(([value, label]) => ({ value, label }))} value={f.condition} onChange={set('condition')} />
      </>}

      {attrDefs.length > 0 && <>
        <T w="bold" size={16} color={C.navy}>Angaben (optional)</T>
        {dims.length > 0 && <>
          <T size={13} color={C.muted}>Maße in cm – Käufer und Kuriere sehen so sofort, ob es passt.</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>{dims.map(d => <View key={d.key} style={{ flex: 1 }}>{attrField(d)}</View>)}</View>
        </>}
        {otherAttrs.map(attrField)}
      </>}
      {asked.length > 0 && <View style={{ gap: 14, padding: 16, borderRadius: R.card, backgroundColor: C.soft }}>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>Das fragen Käufer oft</T><T w="semibold" size={14} color={told === asked.length ? C.green : C.blue}>{told} von {asked.length}</T></View>
          <T size={13.5} color={C.muted}>Kurz antippen, dann musst du später weniger Nachrichten beantworten.</T>
        </View>
        {asked.map(d => <View key={d.key} style={{ gap: 6 }}><T w="semibold" size={14.5} color={C.navy}>{d.ask}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{d.options!.map(o => { const on = f.attrs[d.key] === o;
            return <Pressable key={o} onPress={() => setAttr(d.key)(on ? '' : o)} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} accessibilityLabel={`${d.label}: ${o}`}
              style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 13, borderWidth: 1, borderColor: on ? C.fill : C.line, backgroundColor: on ? C.fill : C.card }}><T w="semibold" size={14} color={on ? '#fff' : C.navy}>{o}</T></Pressable>; })}</View></View>)}
      </View>}
      <Field label="Beschreibung" value={f.description} onChangeText={set('description')} multiline placeholder={wanted ? 'Was genau suchst du? Maße, Farbe, Zustand …' : 'Marke, Maße, Farbe, Mängel, Zubehör …'} />
      <Field label="Anzahl" value={f.quantity} onChangeText={v => set('quantity')(v.replace(/[^0-9]/g, '').slice(0, 2))} keyboardType="number-pad" suffix="Stück" />

      <T w="bold" size={16} color={C.navy}>{wanted ? 'Budget' : 'Preis'}</T>
      {!wanted && <ChoiceChips options={[{ value: 'fixed' as const, label: 'Festpreis' }, { value: 'negotiable' as const, label: 'Verhandelbar (VB)' }, { value: 'free' as const, label: 'Zu verschenken' }]} value={f.priceType} onChange={set('priceType')} />}
      {f.priceType !== 'free' && <Field label={wanted ? 'Budget bis (optional)' : 'Preis'} value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" suffix="€" />}
      <Check label={wanted ? 'Tausch möglich – ich biete auch etwas zum Tausch' : 'Tausch möglich'} on={f.trade} onPress={() => set('trade')(!f.trade)} />
      {!wanted && <T size={13} color={C.muted}>Verkaufen ist kostenlos – du erhältst den vollen Preis. {meta.data?.payModes?.includes('platform') ? 'Käufer zahlen bar bei der Übergabe oder über BringMove.' : 'Käufer bezahlen dich direkt, zum Beispiel bar bei der Übergabe.'}</T>}

      <T w="bold" size={16} color={C.navy}>{wanted ? 'Wo bist du?' : 'Wo steht der Artikel?'}</T>
      <ZipField label="PLZ" icon="pin" value={f.zip} onChange={set('zip')} source="market" />
      <T size={13} color={C.muted}>Andere sehen nur PLZ und Ort. Die genaue Adresse gibst du erst im Chat weiter.</T>
      <T w="bold" size={16} color={C.navy}>Größe (für den Transport)</T>
      <ChoiceChips options={[{ value: 'S' as const, label: 'Klein' }, { value: 'M' as const, label: 'Mittel' }, { value: 'L' as const, label: 'Groß' }]} value={f.size} onChange={set('size')} />
      <T w="bold" size={16} color={C.navy}>Gewicht (optional)</T>
      <ChoiceChips options={[{ value: '', label: 'Keine Angabe' }, ...Object.entries(WEIGHTS).filter(([k]) => k !== 'unknown').map(([value, w]) => ({ value, label: w.label }))]} value={f.weight} onChange={set('weight')} />
      {f.weight && WEIGHTS[f.weight] ? <T size={13} color={C.muted}>{WEIGHTS[f.weight].hint}</T> : null}
      <T w="bold" size={16} color={C.navy}>Übergabe</T>
      <Check label={wanted ? 'Ich hole ab' : 'Abholung bei mir'} on={f.pickup} onPress={() => set('pickup')(!f.pickup)} />
      <Check label={wanted ? 'Lieferung mit BringMove (ich buche und bezahle den Transport)' : 'Lieferung mit BringMove (Käufer bucht und bezahlt den Transport)'} on={f.bringmove} onPress={() => set('bringmove')(!f.bringmove)} />
      <ErrorText>{error}</ErrorText>
      <Info tone="grey">Nicht erlaubt: Waffen, Drogen, Medikamente, Tabak und Alkohol, lebende Tiere, Fälschungen, Ausweise. Inserate mit Telefonnummern oder Links prüft unser Team vor der Veröffentlichung.</Info>
      {editing !== null && photos[editing] && <PhotoEditor key={`${editing}-${photos[editing].id}`} photo={photos[editing]} index={editing} count={photos.length} onClose={() => setEditing(null)}
        onApply={edit => applyEdit(editing, edit)} onCover={() => cover(editing)} onMove={d => move(editing, d)} onRemove={() => remove(editing)} />}
    </Screen>
  );
}

/** Marktplatz vorerst aus: nur „Bald verfügbar“ */
const SellPage = withAccount('Artikel verkaufen', 'Um etwas zu verkaufen oder zu verschenken, brauchen wir dein Konto.', Sell);
export default function SellGate() { return useMarketLive() ? <SellPage /> : <MarketSoon />; }
