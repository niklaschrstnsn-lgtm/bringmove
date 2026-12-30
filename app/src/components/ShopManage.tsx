/* Teile der Laden-Verwaltung: Profil und Öffnungszeiten, Artikel, Neuigkeiten, „Mehr“ (shops/more). Genutzt vom eigenen Laden-Bereich (app/shop) und von „Mein Laden“ im Kundenkonto (shops/mine). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, List, Row, Check, Empty, ErrorText, Field, Info, LinkBtn, Select, Sheet, T, Thumb, Photo, PhotoBusy } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { HoursEditor } from '@/components/HoursEditor';
import { Left, Locked, priceText, ShopLogo } from '@/components/ShopParts';
import { C, R } from '@/lib/theme';
import { del, get, isDemo, post, put } from '@/lib/api';
import { pickAndUpload, useUpload, useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy } from '@/lib/format';
import { type Hours, type MyShop, type ShopArticle } from '@/lib/shops';
import { HoldButton } from '@/components/Confirm';

type Pic = { id: string | null; url: string | null };
/** Foto wählen; Fehler zeigt die Seite */
function usePic() {
  const { showToast } = useSession(), { upload, uploading } = useUpload();
  const pick = (set: (p: Pic) => void, square = false, field = 'pic') => upload(field, async picked => {
    try { const u = await pickAndUpload('library', false, square, false, picked); if (u) set({ id: u.id, url: u.local }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'Das Foto konnte nicht geladen werden.' }); }
  });
  return { pick, uploading };
}

export function ProfileForm({ d, onCreated }: { d: MyShop; onCreated?: () => void }) {
  const s = d.shop, { run, busy, error, setError } = useAction(), { pick, uploading } = usePic(), [ask, setAsk] = useState(false);
  const [f, setF] = useState({ name: s?.name ?? d.businessName ?? '', category: s?.category ?? '', about: s?.about ?? '', website: s?.website ?? '', delivery: d.deliveryWanted, published: s?.published ?? true });
  const [hours, setHours] = useState<Hours>(s?.hours ?? {}), [logo, setLogo] = useState<Pic>({ id: d.logoId, url: d.logoUrl }), [cover, setCover] = useState<Pic>({ id: d.coverId, url: d.coverUrl });
  const save = async () => { if (await run(() => put('/shop/mine', { ...f, hours, logoId: logo.id, coverId: cover.id }), { title: s ? 'Gespeichert' : 'Dein Laden ist angelegt', text: s ? undefined : 'Als Nächstes kannst du Artikel hinzufügen.' }) && !s) onCreated?.(); };
  const remove = async () => { if (await run(() => del('/shop/mine'), { title: 'Laden gelöscht' })) setAsk(false); };
  return <>
    {d.limits.media ? <>
    <Pressable onPress={() => pick(setCover, false, 'cover')} accessibilityRole="button" accessibilityLabel="Titelbild wählen" style={{ height: 150, borderRadius: R.card, overflow: 'hidden', borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft2 }}>
      {uploading('cover') ? <PhotoBusy style={{ width: '100%', height: '100%' }} /> : cover.url ? <Photo source={{ uri: cover.url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <><Icon name="camera" size={26} color={C.navySoft} /><T size={14} color={C.navySoft}>Foto von deinem Laden</T></>}
    </Pressable>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>{uploading('logo') ? <PhotoBusy small style={{ width: 60, height: 60, borderRadius: 30 }} /> : <ShopLogo s={{ name: f.name || 'Laden', logo: logo.url }} size={60} />}
      <View><Left><LinkBtn label={logo.url ? 'Logo ändern' : 'Logo hinzufügen'} size={15} onPress={() => pick(setLogo, true, 'logo')} /></Left>{cover.url && <Left><LinkBtn label="Titelbild entfernen" size={14} color={C.muted} onPress={() => setCover({ id: null, url: null })} /></Left>}</View></View>
    </> : <Locked what="Logo und Titelbild" plan="Plus" />}
    <Field label="Name des Ladens" value={f.name} onChangeText={name => setF({ ...f, name })} />
    <Select label="Kategorie" value={f.category} onChange={category => setF({ ...f, category })} options={Object.entries(d.categories).map(([value, label]) => ({ value, label }))} />
    <Field label="Über den Laden" value={f.about} onChangeText={about => setF({ ...f, about })} multiline placeholder="Was gibt es bei dir, was macht euch aus?" />
    <Field label="Webseite (freiwillig)" value={f.website} onChangeText={website => setF({ ...f, website })} autoCapitalize="none" keyboardType="url" placeholder="https://" />
    <T w="bold" size={17} color={C.navy}>Öffnungszeiten</T>
    <HoursEditor value={hours} onChange={setHours} />
    {!['food', 'bakery'].includes(f.category) && <Check on={f.delivery} onPress={() => setF({ ...f, delivery: !f.delivery })} label="Kunden dürfen Gekauftes von einem Kurier bei mir abholen lassen" />}
    <Check on={f.published} onPress={() => setF({ ...f, published: !f.published })} label="Laden anzeigen" />
    {!ask && <ErrorText>{error}</ErrorText>}
    <Button label={s ? 'Speichern' : 'Laden anlegen'} loading={busy || uploading()} why={f.name.trim().length < 2 ? 'Gib deinem Laden einen Namen.' : 'Wähle noch eine Kategorie.'} disabled={!f.category || f.name.trim().length < 2} onPress={save} />
    {s && <LinkBtn label="Laden löschen" size={14} color={C.muted} onPress={() => { setError(null); setAsk(true); }} />}
    <Sheet visible={ask} onClose={() => { setError(null); setAsk(false); }} title="Laden löschen?" actions={<><HoldButton label="Endgültig löschen" loading={busy} onConfirm={remove} /><Button label="Behalten" kind="outline" onPress={() => { setError(null); setAsk(false); }} /></>}>
      <T>Profil, Artikel, Neuigkeiten, Follower und Bewertungen werden gelöscht. Das lässt sich nicht rückgängig machen.</T>
      <T color={C.muted}>Willst du nur eine Pause? Dann schalte oben „Laden anzeigen“ aus.</T>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}

const NEW = { name: '', description: '', price: '', group: '', available: true };
export function Articles({ d }: { d: MyShop }) {
  const list = d.shop!.articles, { run, busy, error, setError } = useAction(), { pick, uploading } = usePic();
  const [edit, setEdit] = useState<ShopArticle | 'new' | null>(null), [f, setF] = useState(NEW), [pic, setPic] = useState<Pic>({ id: null, url: null });
  const open = (a: ShopArticle | 'new') => { setError(null); setEdit(a);
    setF(a === 'new' ? NEW : { name: a.name, description: a.description ?? '', price: a.price == null ? '' : String(a.price).replace('.', ','), group: a.group ?? '', available: a.available });
    setPic(a === 'new' ? { id: null, url: null } : { id: a.imageId, url: a.image }); };
  const save = async () => { const body = { ...f, imageId: pic.id }; if (await run(() => edit === 'new' ? post('/shop/articles', body) : put(`/shop/articles/${(edit as ShopArticle).id}`, body), { title: 'Artikel gespeichert' })) setEdit(null); };
  const remove = async () => { if (await run(() => del(`/shop/articles/${(edit as ShopArticle).id}`), { title: 'Artikel gelöscht' })) setEdit(null); };
  const shown = list.filter(a => !a.paused).length, full = shown >= d.limits.articles;
  const pause = async (a: ShopArticle) => { if (await run(() => post(`/shop/articles/${a.id}/pause`, { paused: !a.paused }), { title: a.paused ? 'Artikel ist wieder sichtbar' : 'Artikel pausiert' })) setEdit(null); };
  return <>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={17} color={C.navy}>Deine Artikel</T><T size={14} color={C.muted}>{shown} von {d.limits.articles}</T></View>
    {list.length ? <View>{list.map((a, i) => <Pressable key={a.id} onPress={() => open(a)} accessibilityRole="button" accessibilityLabel={`${a.name} bearbeiten`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
      <Thumb uri={a.image} size={54} /><View style={{ flex: 1 }}><T w="medium" color={C.navy}>{a.name}</T><T size={14} color={C.muted}>{[priceText(a), a.group, a.paused ? 'pausiert' : a.available ? null : 'gerade nicht da'].filter(Boolean).join(' · ')}</T></View><Icon name="pencil" size={18} color={C.navySoft} />
    </Pressable>)}</View> : <Empty icon="tag" title="Noch keine Artikel" text="Zeig, was es bei dir gibt. Ein Foto, ein Name und ein Preis reichen." />}
    {full ? <><T size={13.5} color={C.muted}>Mehr Platz gibt es, wenn du einen Artikel pausierst oder löschst.</T>{d.extras?.plan.plan !== 'business' && d.owner && <Left><LinkBtn label="Abos ansehen" size={14.5} onPress={() => router.push('/shops/plan' as any)} /></Left>}</> : <Button label="Artikel hinzufügen" icon="plus" onPress={() => open('new')} />}
    {d.limits.import && <LinkBtn label="Artikelliste hochladen" icon="doc" size={14.5} onPress={() => router.push('/shops/more/import' as any)} />}
    <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Neuer Artikel' : 'Artikel bearbeiten'} actions={<><Button label="Artikel speichern" loading={busy || uploading()} why="Gib dem Artikel einen Namen." disabled={f.name.trim().length < 2} onPress={save} />{edit && edit !== 'new' && <Button label={edit.paused ? 'Wieder anzeigen' : 'Pausieren'} kind="outline" onPress={() => pause(edit)} />}{edit !== 'new' && <Button label="Artikel löschen" kind="link" onPress={remove} />}</>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>{uploading() ? <PhotoBusy style={{ width: 84, height: 84 }} /> : <Thumb uri={pic.url} size={84} />}<LinkBtn label={pic.url ? 'Foto ändern' : 'Foto hinzufügen'} icon="camera" size={15} onPress={() => pick(setPic, true)} /></View>
      <Field label="Name" value={f.name} onChangeText={name => setF({ ...f, name })} />
      <Field label="Preis (leer = auf Anfrage)" value={f.price} onChangeText={price => setF({ ...f, price })} keyboardType="decimal-pad" suffix="€" />
      <Field label="Abteilung (freiwillig)" value={f.group} onChangeText={group => setF({ ...f, group })} placeholder="z. B. Sträuße" />
      <Field label="Beschreibung (freiwillig)" value={f.description} onChangeText={description => setF({ ...f, description })} multiline />
      <Check on={f.available} onPress={() => setF({ ...f, available: !f.available })} label="Gerade im Laden da" />
      <T size={13} color={C.muted}>Gib den Endpreis mit Mehrwertsteuer an.</T>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}

export function News({ d }: { d: MyShop }) {
  const s = d.shop!, { run, busy, error } = useAction(), { pick, uploading } = usePic();
  const [text, setText] = useState(''), [pic, setPic] = useState<Pic>({ id: null, url: null });
  const send = async () => { if (await run(() => post('/shop/posts', { text, imageId: pic.id }), { title: 'Neuigkeit veröffentlicht' })) { setText(''); setPic({ id: null, url: null }); } };
  if (!d.limits.postsPer30Days) return <Locked what="Neuigkeiten an deine Follower" plan="Plus" />;
  return <>
    <T color={C.muted}>{s.followers ? `Geht als Mitteilung an ${s.followers === 1 ? '1 Person, die' : `${s.followers} Personen, die`} deinem Laden ${s.followers === 1 ? 'folgt' : 'folgen'}.` : 'Noch folgt dir niemand. Neuigkeiten stehen trotzdem in deinem Laden-Profil.'}</T>
    <Field label="Was gibt es Neues?" value={text} onChangeText={setText} multiline placeholder="z. B. Ab heute frische Tulpen" />
    {uploading() ? <PhotoBusy style={{ width: '100%', height: 160 }} /> : pic.url && <Photo source={{ uri: pic.url }} style={{ width: '100%', height: 160, borderRadius: R.field }} resizeMode="cover" />}
    <Left><LinkBtn label={pic.url ? 'Foto ändern' : 'Foto hinzufügen'} icon="camera" size={15} onPress={() => pick(setPic)} /></Left>
    <ErrorText>{error}</ErrorText>
    <Button label="Veröffentlichen" loading={busy || uploading()} why={!d.visible ? 'Dein Laden ist gerade nicht sichtbar.' : !d.postsLeft ? 'Du hast gerade keine Neuigkeiten mehr frei.' : 'Schreib mindestens 5 Zeichen.'} disabled={!d.visible || !d.postsLeft || text.trim().length < 5} onPress={send} />
    <T size={13} color={C.muted}>{d.visible ? `Noch ${d.postsLeft} von ${d.limits.postsPer30Days} in 30 Tagen.` : 'Geht, sobald dein Laden sichtbar ist.'}</T>
    {s.posts.map(p => <View key={p.id} style={{ gap: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}><T size={13} color={C.muted}>{dmy(p.at)}</T><T>{p.text}</T>
      <Left><LinkBtn label="Löschen" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/posts/${p.id}`), { title: 'Neuigkeit gelöscht' })} /></Left></View>)}
  </>;
}

/** desk = Reservierungen mit aufführen (im Laden-Bereich haben sie einen eigenen Punkt in der Leiste) */
export function More({ d, desk = true }: { d: MyShop; desk?: boolean }) {
  const x = d.extras!, go = (p: string) => () => router.push(`/shops/${p}` as any), { run } = useAction(), { me } = useSession();
  const plan = `${x.plan.name}${x.plan.interval === 'grant' ? ' (Test)' : ''}`;
  return <>
    <List>
      {d.owner && <Row icon="card" label="Dein Abo" value={plan} onPress={go('plan')} />}
      {desk && <Row icon="inbox" label="Reservierungen" value={x.openReservations ? `${x.openReservations} offen` : undefined} onPress={go('desk')} />}
      <Row icon="chart" label="Statistik" onPress={go('more/stats')} />
      <Row icon="grid" label="QR-Code" onPress={go('more/qr')} />
    </List>
    <List>
      <Row icon="tag" label="Aktionen" value={d.limits.offers ? `${x.offers.length} von ${d.limits.offers}` : 'ab Plus'} onPress={go('more/offers')} />
      <Row icon="star" label="Werbeplätze" value={d.limits.ads ? `${x.ads.left} frei` : 'ab Plus'} onPress={go('more/ads')} />
      <Row icon="doc" label="Artikelliste hochladen" value={d.limits.import ? undefined : 'ab Plus'} onPress={go('more/import')} />
      {d.owner && <Row icon="users" label="Mitarbeiter" value={d.limits.staff ? `${x.staff.length} von ${d.limits.staff}` : 'ab Plus'} onPress={go('more/staff')} />}
      {d.owner && <Row icon="store" label="Filialen" value={d.limits.branches ? String(x.branches.length) : 'mit Business'} onPress={go('more/branches')} />}
      {d.owner && <Row icon="task" label="Abholung und Lieferung" value={d.limits.rules ? undefined : 'mit Business'} onPress={go('more/rules')} />}
    </List>
    {!d.owner && <LinkBtn label="Laden verlassen" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/staff/${me!.id}`), { title: 'Du hast den Laden verlassen' })} />}
  </>;
}

export const useMyShop = (on = true) => { const { token } = useSession(); return useQuery({ queryKey: ['shop-mine'], queryFn: () => get<MyShop>('/shop/mine'), enabled: on && !!token }); };
/** Stand der Prüfung */
export function ShopNotice({ d }: { d: MyShop }) {
  if (d.hiddenByTeam) return <Info icon="alert">Dein Laden wurde vom Team ausgeblendet. Den Grund findest du in deinen Benachrichtigungen.</Info>;
  if (d.business === 'pending') return <Info>Unser Team prüft noch deine Angaben zum Geschäft. Du kannst alles vorbereiten, sichtbar wird der Laden danach.</Info>;
  if (d.business === 'rejected') return <><Info icon="alert">Deine Angaben zum Geschäft müssen korrigiert werden, vorher ist der Laden nicht sichtbar.</Info>
    <Button label="Angaben korrigieren" kind="outline" onPress={() => router.push('/market/business')} /></>;
  return null;
}
/** Laden-Bereich, bevor es einen Laden gibt */
export function NoShopYet({ d, what }: { d?: MyShop; what: string }) {
  const own = !!useSession().me?.shopAccount;
  if (!d) return <Empty icon="store" title="Noch nicht freigeschaltet" text="Der Bereich für Geschäfte ist für dein Konto noch nicht offen." />;
  return <>
    <Empty icon="store" title={d.business ? 'Leg zuerst deinen Laden an' : own ? 'Richte zuerst deinen Laden ein' : 'Zuerst die Angaben zum Geschäft'} text={d.business ? `${what} gibt es, sobald dein Laden angelegt ist. Das dauert nur ein paar Minuten.`
      : own ? `${what} gibt es, sobald dein Laden eingerichtet ist. Wir führen dich Schritt für Schritt durch.`
      : isDemo() ? 'Wir brauchen sie für dein Impressum. In der Demo sind sie sofort freigegeben, später prüft sie unser Team.' : 'Wir brauchen sie für dein Impressum. Unser Team prüft sie, danach ist dein Laden sichtbar.'} />
    <Button label={d.business ? 'Laden anlegen' : own ? 'Laden einrichten' : 'Angaben zum Geschäft machen'} onPress={() => router.push((d.business ? '/shop/profile' : own ? '/shop/start' : '/market/business') as any)} />
  </>;
}
