/* Ladenprofil (shops.ts): Titelbild, Logo, Folgen, Öffnungszeiten, Standort mit Route, Katalog, Bewertungen */
import { useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, ErrorText, Field, HeaderSub, Loading, Screen, Segmented, Sheet, Stars, T, Thumb } from '@/components/ui';
import { Icon, IconFill } from '@/components/Icon';
import { del, get, post, put } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useMe } from '@/lib/session';
import { dmy, money, rating } from '@/lib/format';
import { C } from '@/lib/theme';
import { hoursLines, type Product, type Shop } from '@/lib/shops';

export default function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const q = useQuery({ queryKey: ['shop', id], queryFn: () => get<{ shop: Shop }>(`/shops/${id}`) });
  const [tab, setTab] = useState<'catalog' | 'info' | 'reviews'>('catalog');
  const [review, setReview] = useState(false), [product, setProduct] = useState<Product | null>(null);
  const { run, busy } = useAction();
  if (q.isError) return <Screen header={<HeaderSub title="Laden" />}><T center color={C.muted}>Diesen Laden gibt es nicht (mehr).</T></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Laden" />}><Loading /></Screen>;
  const s = q.data.shop;
  const follow = () => {
    if (!me) { router.push('/login'); return; }
    run(() => s.following ? del(`/shops/${s.id}/follow`) : post(`/shops/${s.id}/follow`), s.following ? undefined : { title: `Du folgst ${s.name}`, text: 'Neues aus dem Sortiment siehst du in deinen Benachrichtigungen.' }).then(() => q.refetch());
  };
  const route = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${s.street}, ${s.zip} ${s.city}`)}`);
  return (
    <Screen header={<HeaderSub title={s.name} />} padded={false} gap={0} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View>
        {s.coverUrl ? <Image source={{ uri: s.coverUrl }} style={{ width: '100%', height: 170, backgroundColor: C.soft }} resizeMode="cover" accessibilityLabel="Titelbild" />
          : <View style={{ width: '100%', height: 110, backgroundColor: C.soft }} />}
        <View style={{ paddingHorizontal: 18, marginTop: -36, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          {s.logoUrl ? <Image source={{ uri: s.logoUrl }} style={{ width: 76, height: 76, borderRadius: 10, borderWidth: 3, borderColor: '#fff', backgroundColor: '#fff' }} accessibilityLabel="Logo" />
            : <View style={{ width: 76, height: 76, borderRadius: 10, borderWidth: 3, borderColor: '#fff', backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={30} color="#fff">{s.name.slice(0, 1).toUpperCase()}</T></View>}
          <View style={{ flex: 1, paddingBottom: 4 }}><T size={13.5} color={C.muted}>{s.categoryLabel}</T></View>
        </View>
      </View>
      <View style={{ paddingHorizontal: 18, paddingTop: 10, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T w="bold" size={22} color={C.navy}>{s.name}</T>
          <T color={C.muted}>{s.street}, {s.zip} {s.city}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
            {s.rating.avg != null ? <><Stars value={s.rating.avg} size={15} /><T size={14} color={C.navy}>{rating(s.rating.avg)} ({s.rating.count})</T></> : <T size={14} color={C.muted}>Noch keine Bewertungen</T>}
            <T size={14} color={C.muted}>{s.followers} {s.followers === 1 ? 'Follower' : 'Follower'}</T>
            <T size={14} w="semibold" color={s.openNow ? C.green : C.muted}>{s.openNow ? 'Jetzt geöffnet' : 'Gerade geschlossen'}</T>
          </View>
        </View>
        {s.owner ? <Button label="Meinen Laden bearbeiten" kind="outline" icon="pencil" onPress={() => router.push('/shop')} />
          : <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button label={s.following ? 'Gefolgt' : 'Folgen'} kind={s.following ? 'outline' : 'primary'} icon={s.following ? 'check' : 'plus'} loading={busy} onPress={follow} /></View>
            <View style={{ flex: 1 }}><Button label="Route" kind="outline" icon="route" onPress={route} /></View>
          </View>}
        {s.description ? <T>{s.description}</T> : null}
        <Segmented value={tab} onChange={setTab} options={[{ value: 'catalog', label: 'Sortiment' }, { value: 'info', label: 'Infos' }, { value: 'reviews', label: 'Bewertungen' }]} />
        {tab === 'catalog' && (s.catalog.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {s.catalog.map(p => <Pressable key={p.id} onPress={() => setProduct(p)} accessibilityRole="button" accessibilityLabel={p.title} style={({ pressed }) => ({ width: '47%', flexGrow: 1, maxWidth: '48.5%', gap: 4, opacity: pressed ? 0.7 : p.available ? 1 : 0.5 })}>
            <View style={{ aspectRatio: 1, width: '100%', borderRadius: 8, overflow: 'hidden', backgroundColor: C.soft }}>{p.imageUrl ? <Image source={{ uri: p.imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={34} color="#7C9BE8" /></View>}</View>
            <T w="semibold" size={14.5} color={C.navy} numberOfLines={2}>{p.title}</T>
            <T w="bold" size={14.5} color={C.blue}>{p.price == null ? 'Preis auf Anfrage' : money(p.price)}</T>
            {!p.available && <T size={12.5} color={C.muted}>Ausgeblendet</T>}
          </Pressable>)}
        </View> : <T color={C.muted} center style={{ paddingVertical: 20 }}>Noch keine Artikel im Sortiment.</T>)}
        {tab === 'info' && <View style={{ gap: 12 }}>
          <Card padded style={{ gap: 6 }}>
            <T w="bold" color={C.navy}>Öffnungszeiten</T>
            {Object.values(s.hours).some(Boolean) ? hoursLines(s.hours).map(l => <View key={l.days} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{l.days}</T><T color={l.time === 'geschlossen' ? C.muted : C.ink}>{l.time === 'geschlossen' ? 'Geschlossen' : `${l.time} Uhr`}</T></View>)
              : <T color={C.muted}>Keine Öffnungszeiten angegeben.</T>}
          </Card>
          <Card padded style={{ gap: 6 }}>
            <T w="bold" color={C.navy}>Standort</T>
            <T>{s.street}{'\n'}{s.zip} {s.city}</T>
            <Button label="Route planen" kind="outline" icon="route" onPress={route} small />
          </Card>
          {s.website ? <Card padded onPress={() => Linking.openURL(s.website)} accessibilityLabel="Webseite öffnen" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="nav" size={20} /><T style={{ flex: 1 }} color={C.blue} numberOfLines={1}>{s.website.replace(/^https:\/\//, '')}</T></Card> : null}
        </View>}
        {tab === 'reviews' && <View style={{ gap: 10 }}>
          {!s.owner && <Button label={s.myReview ? 'Meine Bewertung ändern' : 'Laden bewerten'} kind="outline" icon="star" onPress={() => me ? setReview(true) : router.push('/login')} />}
          {s.reviews.length ? s.reviews.map(r => <ReviewCard key={r.id} r={r} owner={s.owner} onReply={() => q.refetch()} />) : <T color={C.muted} center style={{ paddingVertical: 20 }}>Noch keine Bewertungen. Sei die erste Person!</T>}
        </View>}
        <View style={{ height: 24 }} />
      </View>
      <ReviewSheet visible={review} shopId={s.id} mine={s.myReview} onClose={() => { setReview(false); q.refetch(); }} />
      <Sheet visible={!!product} onClose={() => setProduct(null)} title={product?.title ?? ''} actions={product && !s.owner && me?.role === 'customer' ? <Button label="Liefern lassen" icon="truck" onPress={() => { const t = product.title; setProduct(null); router.push({ pathname: '/customer/request', params: { title: t } }); }} /> : undefined}>
        {product && <View style={{ gap: 10 }}>
          {product.imageUrl ? <Image source={{ uri: product.imageUrl }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: C.soft }} resizeMode="cover" /> : <Thumb size={88} />}
          <T w="bold" size={20} color={C.blue}>{product.price == null ? 'Preis auf Anfrage' : money(product.price)}</T>
          {product.description ? <T>{product.description}</T> : null}
          <T size={13.5} color={C.muted}>Erhältlich bei {s.name}, {s.street}. Kauf und Bezahlung laufen direkt im Laden{me?.role === 'customer' ? ' – einen Kurier für die Lieferung kannst du hier anfragen.' : '.'}</T>
        </View>}
      </Sheet>
    </Screen>
  );
}

function ReviewCard({ r, owner, onReply }: { r: Shop['reviews'][number]; owner: boolean; onReply: () => void }) {
  const [open, setOpen] = useState(false), [text, setText] = useState('');
  const { run, busy, error } = useAction();
  return (
    <Card padded style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" color={C.navy}>{r.author}</T><T size={13} color={C.muted}>{dmy(r.at)}</T></View>
      <Stars value={r.stars} size={16} />
      {r.comment ? <T>{r.comment}</T> : null}
      {r.reply ? <View style={{ backgroundColor: C.soft2, borderRadius: 6, padding: 10, gap: 2 }}><T w="bold" size={13.5} color={C.navy}>Antwort des Ladens</T><T size={14}>{r.reply}</T></View>
        : owner && (open ? <View style={{ gap: 8 }}>
          <Field label="Deine Antwort" value={text} onChangeText={setText} multiline />
          <ErrorText>{error}</ErrorText>
          <Button label="Antwort veröffentlichen" small loading={busy} disabled={!text.trim()} onPress={async () => { if (await run(() => post(`/me/shop/reviews/${r.id}/reply`, { reply: text }), { title: 'Antwort veröffentlicht' })) onReply(); }} />
        </View> : <Button label="Antworten" kind="link" small onPress={() => setOpen(true)} />)}
    </Card>
  );
}

function ReviewSheet({ visible, shopId, mine, onClose }: { visible: boolean; shopId: string; mine: Shop['myReview']; onClose: () => void }) {
  const [stars, setStars] = useState(mine?.stars ?? 0), [comment, setComment] = useState(mine?.comment ?? '');
  const { run, busy, error } = useAction();
  const save = async () => { if (await run(() => put(`/shops/${shopId}/review`, { stars, comment }), { title: 'Danke für deine Bewertung' })) onClose(); };
  return (
    <Sheet visible={visible} onClose={onClose} title={mine ? 'Bewertung ändern' : 'Laden bewerten'} actions={<>
      <Button label="Bewertung speichern" loading={busy} disabled={!stars} onPress={save} />
      {mine && <Button label="Bewertung löschen" kind="link" onPress={async () => { if (await run(() => del(`/shops/${shopId}/review`), { title: 'Bewertung gelöscht' })) onClose(); }} />}
    </>}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          {[1, 2, 3, 4, 5].map(i => <Pressable key={i} onPress={() => setStars(i)} accessibilityRole="button" accessibilityLabel={`${i} ${i === 1 ? 'Stern' : 'Sterne'}`} hitSlop={4}><IconFill name="star" size={38} color={stars >= i ? C.star : C.starOff} /></Pressable>)}
        </View>
        <Field label="Was hat dir gefallen? (optional)" value={comment} onChangeText={t => setComment(t.slice(0, 500))} multiline />
        <T size={13} color={C.muted}>Deine Bewertung ist öffentlich mit Vorname und erstem Buchstaben des Nachnamens. Bitte keine Telefonnummern oder Links.</T>
        <ErrorText>{error}</ErrorText>
      </View>
    </Sheet>
  );
}
