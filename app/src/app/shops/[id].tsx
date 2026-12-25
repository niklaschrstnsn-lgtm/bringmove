/* Laden-Profil: Kopf mit Folgen und Route, Artikel, Neuigkeiten, Bewertungen, Öffnungszeiten und Impressum */
import { useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ChoiceChips, Empty, ErrorText, Field, HeaderSub, Info, LinkBtn, Loading, Screen, Sheet, Stars, T } from '@/components/ui';
import { ArticleGrid, Count, Left, OpenLine, people, priceText, RatingLine, ShopLogo, ShopsSoon, Tabs } from '@/components/ShopParts';
import { Impressum } from '@/components/BusinessInfo';
import { openSite, useSites } from '@/components/SiteList';
import { StarPicker } from '@/components/RatingTags';
import { C, R } from '@/lib/theme';
import { del, get, post, put } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { dmy } from '@/lib/format';
import { byGroup, dayShort, hoursLines, openRoute, seen, shopsLive, type Shop, type ShopArticle, type ShopReview } from '@/lib/shops';

type Tab = 'items' | 'news' | 'reviews' | 'info';

function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, me } = useSession();
  const q = useQuery({ queryKey: ['shop', id], queryFn: () => get<Shop>(`/shops/${id}`) });
  const site = useSites({ shop: id }).data?.[0], { run, busy, error, setError } = useAction();
  const [tab, setTab] = useState<Tab>('items'), [item, setItem] = useState<ShopArticle | null>(null);
  const [rate, setRate] = useState(false), [stars, setStars] = useState(0), [comment, setComment] = useState('');
  const [reply, setReply] = useState<ShopReview | null>(null), [report, setReport] = useState<{ review?: ShopReview } | null>(null), [text, setText] = useState('');
  const [res, setRes] = useState<ShopArticle | null>(null), [qty, setQty] = useState(1), [place, setPlace] = useState('');
  const header = <HeaderSub title="Laden" />;
  if (q.isError) return <Screen header={header}><Empty icon="store" title="Laden nicht verfügbar" text={q.error instanceof Error ? q.error.message : 'Diesen Laden gibt es nicht (mehr).'} /></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const s = q.data, own = s.reviews.find(r => r.mine);
  const login = () => router.push('/login');
  const follow = () => token ? void run(() => post(`/shops/${s.id}/follow`, { follow: !s.following })) : login();
  const openRate = () => { if (!token) return login(); setError(null); setStars(own?.stars ?? 0); setComment(own?.comment ?? ''); setRate(true); };
  const sendRate = async () => { if (await run(() => put(`/shops/${s.id}/review`, { stars, comment }), { title: 'Danke für deine Bewertung' })) setRate(false); };
  const dropRate = async () => { if (await run(() => del(`/shops/${s.id}/review`), { title: 'Bewertung gelöscht' })) setRate(false); };
  const sendReply = async () => { if (reply && await run(() => post(`/shop/reviews/${reply.id}/reply`, { reply: text }), { title: 'Antwort veröffentlicht' })) setReply(null); };
  const sendReport = async () => { if (await run(() => post(`/shops/${s.id}/report`, { reviewId: report?.review?.id, details: text }), { title: 'Danke für deine Meldung', text: 'Unser Team schaut es sich an.' })) setReport(null); };
  const openReport = (review?: ShopReview) => { if (!token) return login(); setError(null); setText(''); setReport({ review }); };
  const biz = !!me?.shopAccount; // Kundenfunktionen gibt es im Laden-Konto nicht
  // Lieferung ist eine normale Transportanfrage; Kuriere haben kein Kundenkonto offen und sehen den Knopf nicht
  const canDeliver = s.delivery && !s.mine && !biz && me?.role !== 'driver';
  const deliverable = (a: ShopArticle) => canDeliver && (s.rules.deliveryFrom == null || a.price == null || a.price >= s.rules.deliveryFrom);
  const openItem = (a: ShopArticle) => { if (!s.mine) seen(s.id, 'article', a.id); setItem(a); };
  const openReserve = (a: ShopArticle) => { setItem(null); if (!token) return login(); setError(null); setQty(1); setPlace(''); setText(''); setRes(a); };
  const reserve = async () => { if (res && await run(() => post(`/shops/${s.id}/reserve`, { articleId: res.id, qty, note: text, branchId: place || undefined }), { title: 'Reservierung gesendet', text: 'Der Laden meldet sich, sobald alles bereitliegt.' })) { setRes(null); router.push('/shops/reservations' as any); } };
  const bring = (a?: ShopArticle) => { setItem(null); router.push({ pathname: '/customer/request', params: { shop: s.id, ...(a ? { title: a.name } : {}) } }); };
  return (
    <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {s.cover && <Image source={{ uri: s.cover }} accessibilityLabel={`Foto von ${s.name}`} style={{ width: '100%', height: 170, borderRadius: R.card, backgroundColor: C.greyBg }} resizeMode="cover" />}
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <ShopLogo s={s} size={68} />
        <View style={{ flex: 1, gap: 3 }}>
          <T w="bold" size={21} color={C.navy} accessibilityRole="header">{s.name}</T>
          <T size={14.5} color={C.muted}>{s.categoryName}{s.city ? ` · ${s.city}` : ''}</T>
          <RatingLine s={s} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}><OpenLine s={s} /><T size={14} color={C.muted}>{people(s.followers)}</T></View>
      {s.mine ? <Button label="Laden bearbeiten" kind="outline" icon="pencil" onPress={() => router.push((biz ? '/shop/profile' : '/shops/mine') as any)} />
        : <View style={{ flexDirection: 'row', gap: 10 }}>
          {!biz && <Button label={s.following ? 'Du folgst' : 'Folgen'} kind={s.following ? 'outline' : 'primary'} icon={s.following ? 'check' : 'plus'} loading={busy} onPress={follow} style={{ flex: 1 }} />}
          <Button label="Route" kind="outline" icon="pin" onPress={() => openRoute(s)} style={{ flex: 1 }} />
        </View>}
      {site && <Button label="Webseite ansehen" kind="outline" icon="monitor" onPress={() => openSite(site.slug)} />}
      {s.about ? <T raw>{s.about}</T> : null}
      <Tabs options={[{ value: 'items', label: 'Artikel' }, { value: 'news', label: 'Neues' }, { value: 'reviews', label: 'Bewertungen' }, { value: 'info', label: 'Info' }]} value={tab} onChange={setTab} />

      {tab === 'items' && s.offers.length > 0 && <View style={{ gap: 10 }}><T w="bold" size={17} color={C.navy}>Aktionen</T>
        {s.offers.map((o, i) => <View key={o.id} style={{ gap: 2, paddingTop: i ? 10 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T w="semibold" color={C.navy} style={{ flex: 1 }}>{o.title}</T><T size={14} color={C.muted}>bis {dayShort(o.lastDay)}</T></View>{o.text ? <T raw size={14.5}>{o.text}</T> : null}</View>)}</View>}
      {tab === 'items' && (s.articles.length ? byGroup(s.articles).map(([g, list], _, all) => <View key={g ?? ''} style={{ gap: 10 }}>
        {(g || all.length > 1) && <T w="bold" size={17} color={C.navy}>{g ?? 'Weitere Artikel'}</T>}
        <ArticleGrid items={list} onOpen={openItem} /></View>) : <Empty icon="tag" title="Noch keine Artikel" text="Dieser Laden hat noch nichts eingestellt." />)}

      {tab === 'news' && (s.posts.length ? s.posts.map((p, i) => <View key={p.id} style={{ gap: 8, paddingTop: i ? 14 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
        <T size={13} color={C.muted}>{dmy(p.at)}</T><T raw>{p.text}</T>
        {p.image && <Image source={{ uri: p.image }} style={{ width: '100%', height: 200, borderRadius: R.field, backgroundColor: C.greyBg }} resizeMode="cover" />}
      </View>) : <Empty icon="bell" title="Noch nichts Neues" text="Folge dem Laden, dann bekommst du seine Neuigkeiten als Mitteilung." />)}

      {tab === 'reviews' && <>
        {!s.mine && !biz && <Button label={own ? 'Meine Bewertung ändern' : 'Laden bewerten'} kind="outline" icon="star" onPress={openRate} />}
        <T size={13} color={C.muted}>Bewerten kann jedes bestätigte BringMove-Konto. Ob jemand dort eingekauft hat, prüfen wir nicht.</T>
        {s.reviews.map(r => <View key={r.id} style={{ gap: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="semibold" color={C.navy}>{r.mine ? 'Deine Bewertung' : r.name}</T><T size={13} color={C.muted}>{dmy(r.at)}</T></View>
          <Stars value={r.stars} size={15} />
          {r.comment ? <T raw>{r.comment}</T> : null}
          {r.reply && <View style={{ borderLeftWidth: 2, borderLeftColor: C.lineStrong, paddingLeft: 12, gap: 2 }}><T w="semibold" size={14} color={C.navy}>Antwort von {s.name}</T><T raw size={14.5}>{r.reply}</T></View>}
          <View style={{ flexDirection: 'row', gap: 18 }}>
            {s.mine && <LinkBtn label={r.reply ? 'Antwort ändern' : 'Antworten'} size={14} onPress={() => { setError(null); setText(r.reply ?? ''); setReply(r); }} />}
            {!r.mine && <LinkBtn label="Melden" size={14} color={C.muted} onPress={() => openReport(r)} />}
          </View>
        </View>)}
      </>}

      {tab === 'info' && <>
        <View style={{ gap: 6 }}><T w="bold" size={17} color={C.navy}>Öffnungszeiten</T>
          {s.open ? hoursLines(s.hours).map(x => <View key={x.days} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T color={C.navySoft}>{x.days}</T><T>{x.time}</T></View>) : <T color={C.muted}>Der Laden hat noch keine Zeiten angegeben.</T>}</View>
        {s.street && <View style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>Adresse</T><T>{s.street}, {s.zip} {s.city}</T><Left><LinkBtn label="Route öffnen (Google Maps)" icon="pin" size={14.5} onPress={() => openRoute(s)} /></Left></View>}
        {s.branches.map(b => <View key={b.id} style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>{b.name}</T><T>{b.street}, {b.zip} {b.city}</T>
          {b.open && <T w="medium" size={14} color={b.open.open ? C.green : C.muted}>{b.open.label}</T>}
          <Left><LinkBtn label={`Route zu ${b.name}`} icon="pin" size={14.5} onPress={() => openRoute(s, b)} /></Left></View>)}
        {s.website && <View style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>Webseite</T><Left><LinkBtn label={s.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')} size={14.5} onPress={() => void Linking.openURL(s.website!)} /></Left></View>}
        {s.rules.pickupNote && <View style={{ gap: 4 }}><T w="bold" size={17} color={C.navy}>Abholung</T><T>{s.rules.pickupNote}</T></View>}
        {s.businessInfo && <Impressum b={s.businessInfo} />}
        {!s.mine && <LinkBtn label="Laden melden" icon="flag" color={C.muted} size={14} onPress={() => openReport()} />}
      </>}

      <Sheet visible={!!item} onClose={() => setItem(null)} title={item?.name ?? ''} actions={<>{item?.available && !s.mine && !biz && <Button label="Reservieren" onPress={() => openReserve(item)} />}{item?.available && deliverable(item) && <Button label="Liefern lassen" kind="outline" icon="truck" onPress={() => bring(item)} />}<Button label="Schließen" kind="link" onPress={() => setItem(null)} /></>}>
        {item?.image && <Image source={{ uri: item.image }} style={{ width: '100%', height: 240, borderRadius: R.field, backgroundColor: C.greyBg }} resizeMode="cover" />}
        {item && <T w="bold" size={19} color={C.navy}>{priceText(item)}</T>}
        {item?.description ? <T raw>{item.description}</T> : null}
        {item && !item.available && <T color={C.muted}>Gerade nicht da. Frag am besten direkt im Laden nach.</T>}
        <T size={13.5} color={C.muted}>Gekauft und bezahlt wird direkt beim Laden.{item && deliverable(item) ? ' Für eine Lieferung: Kläre den Kauf zuerst mit dem Laden, dann holt ein Kurier den Artikel dort ab.' : ''}{item && canDeliver && !deliverable(item) ? ` Lieferung ab ${String(s.rules.deliveryFrom).replace('.', ',')} €.` : ''}</T>
      </Sheet>
      <Sheet visible={!!res} onClose={() => setRes(null)} title={`${res?.name ?? ''} reservieren`} actions={<Button label="Reservierung senden" loading={busy} onPress={reserve} />}>
        <Count label="Anzahl" value={qty} onChange={setQty} max={20} />
        {s.branches.length > 0 && <View style={{ gap: 8 }}><T>Wo abholen?</T><ChoiceChips options={[{ value: '', label: `${s.name}, ${s.street}` }, ...s.branches.map(b => ({ value: b.id, label: b.name }))]} value={place} onChange={setPlace} /></View>}
        <Field label="Nachricht an den Laden (freiwillig)" value={text} onChangeText={setText} multiline />
        <T size={13.5} color={C.muted}>Reservieren ist noch kein Kauf. Du schaust dir den Artikel im Laden an und bezahlst dort.</T>
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={rate} onClose={() => setRate(false)} title={`${s.name} bewerten`} actions={<><Button label="Bewertung veröffentlichen" why="Wähle zuerst die Sterne." disabled={!stars} loading={busy} onPress={sendRate} />{own && <Button label="Bewertung löschen" kind="link" onPress={dropRate} />}</>}>
        <StarPicker value={stars} onChange={setStars} />
        <Field label="Was möchtest du sagen? (freiwillig)" value={comment} onChangeText={setComment} multiline />
        {own?.reply && <Info>Wenn du deine Bewertung änderst, verschwindet die alte Antwort des Ladens.</Info>}
        <ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={!!reply} onClose={() => setReply(null)} title="Auf Bewertung antworten" actions={<Button label="Antwort veröffentlichen" why="Schreib zuerst deine Antwort." disabled={text.trim().length < 2} loading={busy} onPress={sendReply} />}>
        <Field label="Deine Antwort" value={text} onChangeText={setText} multiline /><ErrorText>{error}</ErrorText>
      </Sheet>
      <Sheet visible={!!report} onClose={() => setReport(null)} title={report?.review ? 'Bewertung melden' : 'Laden melden'} actions={<Button label="Meldung senden" why="Schreib kurz, was nicht stimmt." disabled={text.trim().length < 5} loading={busy} onPress={sendReport} />}>
        <Field label="Was ist los?" value={text} onChangeText={setText} multiline /><ErrorText>{error}</ErrorText>
      </Sheet>
    </Screen>
  );
}
export default function ShopGate() { return shopsLive() ? <ShopPage /> : <ShopsSoon />; }
