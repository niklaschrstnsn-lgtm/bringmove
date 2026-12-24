/* Mein Laden: Profil und Öffnungszeiten, Artikel, Neuigkeiten; unter „Mehr“ Abo, Reservierungen und die übrigen Funktionen (shops/more). Grundlage ist das freigegebene Händlerprofil (market/business). */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, List, Row, Check, Empty, ErrorText, Field, HeaderSub, Info, LinkBtn, Loading, Screen, Segmented, Select, Sheet, T, Thumb } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { HoursEditor } from '@/components/HoursEditor';
import { Left, Locked, priceText, ShopLogo, ShopsSoon } from '@/components/ShopParts';
import { C, R } from '@/lib/theme';
import { del, get, isDemo, post, put } from '@/lib/api';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy } from '@/lib/format';
import { shopsLive, type Hours, type MyShop, type ShopArticle } from '@/lib/shops';

type Pic = { id: string | null; url: string | null };
/** Foto wählen; Fehler zeigt die Seite */
function usePic() {
  const { showToast } = useSession();
  return async (set: (p: Pic) => void, square = false) => {
    try { const u = await pickAndUpload('library', false, square); if (u) set({ id: u.id, url: u.local }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'Das Foto konnte nicht geladen werden.' }); }
  };
}

function ProfileForm({ d }: { d: MyShop }) {
  const s = d.shop, { run, busy, error, setError } = useAction(), pick = usePic(), [ask, setAsk] = useState(false);
  const [f, setF] = useState({ name: s?.name ?? d.businessName ?? '', category: s?.category ?? '', about: s?.about ?? '', website: s?.website ?? '', delivery: d.deliveryWanted, published: s?.published ?? true });
  const [hours, setHours] = useState<Hours>(s?.hours ?? {}), [logo, setLogo] = useState<Pic>({ id: d.logoId, url: d.logoUrl }), [cover, setCover] = useState<Pic>({ id: d.coverId, url: d.coverUrl });
  const save = () => run(() => put('/shop/mine', { ...f, hours, logoId: logo.id, coverId: cover.id }), { title: s ? 'Gespeichert' : 'Dein Laden ist angelegt', text: s ? undefined : 'Als Nächstes kannst du Artikel hinzufügen.' });
  const remove = async () => { if (await run(() => del('/shop/mine'), { title: 'Laden gelöscht' })) setAsk(false); };
  return <>
    {d.limits.media ? <>
    <Pressable onPress={() => pick(setCover)} accessibilityRole="button" accessibilityLabel="Titelbild wählen" style={{ height: 150, borderRadius: R.card, overflow: 'hidden', borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft2 }}>
      {cover.url ? <Image source={{ uri: cover.url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <><Icon name="camera" size={26} color={C.navySoft} /><T size={14} color={C.navySoft}>Foto von deinem Laden</T></>}
    </Pressable>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><ShopLogo s={{ name: f.name || 'Laden', logo: logo.url }} size={60} />
      <View><Left><LinkBtn label={logo.url ? 'Logo ändern' : 'Logo hinzufügen'} size={15} onPress={() => pick(setLogo, true)} /></Left>{cover.url && <Left><LinkBtn label="Titelbild entfernen" size={14} color={C.muted} onPress={() => setCover({ id: null, url: null })} /></Left>}</View></View>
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
    <Button label={s ? 'Speichern' : 'Laden anlegen'} loading={busy} disabled={!f.category || f.name.trim().length < 2} onPress={save} />
    {s && <LinkBtn label="Laden löschen" size={14} color={C.muted} onPress={() => { setError(null); setAsk(true); }} />}
    <Sheet visible={ask} onClose={() => { setError(null); setAsk(false); }} title="Laden löschen?" actions={<><Button label="Endgültig löschen" kind="danger" loading={busy} onPress={remove} /><Button label="Behalten" kind="outline" onPress={() => { setError(null); setAsk(false); }} /></>}>
      <T>Profil, Artikel, Neuigkeiten, Follower und Bewertungen werden gelöscht. Das lässt sich nicht rückgängig machen.</T>
      <T color={C.muted}>Willst du nur eine Pause? Dann schalte oben „Laden anzeigen“ aus.</T>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}

const NEW = { name: '', description: '', price: '', group: '', available: true };
function Articles({ d }: { d: MyShop }) {
  const list = d.shop!.articles, { run, busy, error, setError } = useAction(), pick = usePic();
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
    <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Neuer Artikel' : 'Artikel bearbeiten'} actions={<><Button label="Artikel speichern" loading={busy} disabled={f.name.trim().length < 2} onPress={save} />{edit && edit !== 'new' && <Button label={edit.paused ? 'Wieder anzeigen' : 'Pausieren'} kind="outline" onPress={() => pause(edit)} />}{edit !== 'new' && <Button label="Artikel löschen" kind="link" onPress={remove} />}</>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Thumb uri={pic.url} size={84} /><LinkBtn label={pic.url ? 'Foto ändern' : 'Foto hinzufügen'} icon="camera" size={15} onPress={() => pick(setPic, true)} /></View>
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

function News({ d }: { d: MyShop }) {
  const s = d.shop!, { run, busy, error } = useAction(), pick = usePic();
  const [text, setText] = useState(''), [pic, setPic] = useState<Pic>({ id: null, url: null });
  const send = async () => { if (await run(() => post('/shop/posts', { text, imageId: pic.id }), { title: 'Neuigkeit veröffentlicht' })) { setText(''); setPic({ id: null, url: null }); } };
  if (!d.limits.postsPer30Days) return <Locked what="Neuigkeiten an deine Follower" plan="Plus" />;
  return <>
    <T color={C.muted}>{s.followers ? `Geht als Mitteilung an ${s.followers === 1 ? '1 Person, die' : `${s.followers} Personen, die`} deinem Laden ${s.followers === 1 ? 'folgt' : 'folgen'}.` : 'Noch folgt dir niemand. Neuigkeiten stehen trotzdem in deinem Laden-Profil.'}</T>
    <Field label="Was gibt es Neues?" value={text} onChangeText={setText} multiline placeholder="z. B. Ab heute frische Tulpen" />
    {pic.url && <Image source={{ uri: pic.url }} style={{ width: '100%', height: 160, borderRadius: R.field }} resizeMode="cover" />}
    <Left><LinkBtn label={pic.url ? 'Foto ändern' : 'Foto hinzufügen'} icon="camera" size={15} onPress={() => pick(setPic)} /></Left>
    <ErrorText>{error}</ErrorText>
    <Button label="Veröffentlichen" loading={busy} disabled={!d.visible || !d.postsLeft || text.trim().length < 5} onPress={send} />
    <T size={13} color={C.muted}>{d.visible ? `Noch ${d.postsLeft} von ${d.limits.postsPer30Days} in 30 Tagen.` : 'Geht, sobald dein Laden sichtbar ist.'}</T>
    {s.posts.map(p => <View key={p.id} style={{ gap: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}><T size={13} color={C.muted}>{dmy(p.at)}</T><T>{p.text}</T>
      <Left><LinkBtn label="Löschen" size={14} color={C.muted} onPress={() => void run(() => del(`/shop/posts/${p.id}`), { title: 'Neuigkeit gelöscht' })} /></Left></View>)}
  </>;
}

function More({ d }: { d: MyShop }) {
  const x = d.extras!, go = (p: string) => () => router.push(`/shops/${p}` as any), { run } = useAction(), { me } = useSession();
  const plan = `${x.plan.name}${x.plan.interval === 'grant' ? ' (Test)' : ''}`;
  return <>
    <List>
      {d.owner && <Row icon="card" label="Dein Abo" value={plan} onPress={go('plan')} />}
      <Row icon="inbox" label="Reservierungen" value={x.openReservations ? `${x.openReservations} offen` : undefined} onPress={go('desk')} />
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

function Mine() {
  const { token } = useSession();
  const q = useQuery({ queryKey: ['shop-mine'], queryFn: () => get<MyShop>('/shop/mine'), enabled: !!token });
  const [tab, setTab] = useState<'profile' | 'items' | 'news' | 'more'>('profile');
  const header = <HeaderSub title="Mein Laden" />;
  if (!token) return <Screen header={header}><Empty icon="store" title="Mein Laden" text="Melde dich an, um deinen Laden anzulegen."><Button label="Anmelden" onPress={() => router.push('/login')} /></Empty></Screen>;
  if (q.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const d = q.data, toBusiness = () => router.push('/market/business');
  const at = d.owner || tab !== 'profile' ? tab : 'items', open = d.extras?.openReservations ?? 0;
  if (!d.business) return <Screen header={header}>
    <Empty icon="store" title="Zeig deinen Laden" text="Mit Profil, Öffnungszeiten und Artikeln finden dich Leute aus deiner Nähe. Sie können dir folgen und dich bewerten." />
    <T color={C.muted}>{isDemo() ? 'Zuerst brauchen wir die Angaben für dein Impressum. In der Demo sind sie sofort freigegeben, später prüft sie unser Team.' : 'Zuerst brauchen wir die Angaben für dein Impressum. Unser Team prüft sie, danach ist dein Laden sichtbar.'}</T>
    <Button label="Angaben zum Geschäft machen" onPress={toBusiness} />
    <LinkBtn label="Du arbeitest in einem Laden mit? Code eingeben" size={14.5} onPress={() => router.push('/shops/more/join' as any)} /></Screen>;
  return (
    <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {d.hiddenByTeam ? <Info icon="alert">Dein Laden wurde vom Team ausgeblendet. Den Grund findest du in deinen Benachrichtigungen.</Info>
        : d.business === 'pending' ? <Info>Unser Team prüft noch deine Angaben zum Geschäft. Du kannst alles vorbereiten, sichtbar wird der Laden danach.</Info>
        : d.business === 'rejected' ? <Info icon="alert">Deine Angaben zum Geschäft müssen korrigiert werden, vorher ist der Laden nicht sichtbar.</Info> : null}
      {d.business === 'rejected' && <Button label="Angaben korrigieren" kind="outline" onPress={toBusiness} />}
      {d.shop && <Button label={d.visible ? 'Laden ansehen' : 'Vorschau ansehen'} kind="outline" icon="eye" onPress={() => router.push(`/shops/${d.shop!.id}` as any)} />}
      {open > 0 && <List><Row icon="inbox" label={open === 1 ? '1 neue Reservierung' : `${open} neue Reservierungen`} onPress={() => router.push('/shops/desk' as any)} /></List>}
      {d.shop && <Segmented options={[...(d.owner ? [{ value: 'profile' as const, label: 'Profil' }] : []), { value: 'items', label: 'Artikel' }, { value: 'news', label: 'Neues' }, { value: 'more', label: 'Mehr' }]} value={at} onChange={setTab} />}
      {!d.shop || at === 'profile' ? <ProfileForm key={`${d.shop?.id ?? 'neu'}${d.limits.media}`} d={d} /> : at === 'items' ? <Articles d={d} /> : at === 'news' ? <News d={d} /> : <More d={d} />}
      {(!d.shop || at === 'profile') && d.business !== 'rejected' && <LinkBtn label="Adresse und Impressum ändern" icon="doc" size={14} color={C.muted} onPress={toBusiness} />}
    </Screen>
  );
}
export default function MineGate() { return shopsLive() ? <Mine /> : <ShopsSoon />; }
