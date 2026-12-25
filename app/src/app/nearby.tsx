/* „In deiner Nähe“: alles Neue aus der Umgebung, „Für dich“ nach festen Regeln oder „Neueste zuerst“ (Backend: nearby.ts) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Empty, HeaderSub, LinkBtn, Loading, Screen, Segmented, Sheet, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ZipField } from '@/components/ZipField';
import { NearbyRow } from '@/components/Nearby';
import { homeCard } from '@/components/HomeHero';
import { C } from '@/lib/theme';
import { post } from '@/lib/api';
import { queryClient, useSession } from '@/lib/session';
import { setMarketPlace, useMarketPlace } from '@/lib/market';
import { zipOk } from '@/lib/places';
import { useNearby, useNearbyLive, type NearbyItem } from '@/lib/nearby';

const WHY: [string, string][] = [['Neu', 'Was gerade eingestellt wurde, steht weiter oben. Nach zwei Wochen zählt das nicht mehr.'], ['Nah', 'Je näher an deinem Ort, desto weiter oben.'], ['Passt zu dir', 'Suchaufträge, Geschäfte, denen du folgst, und deine Gruppen.'], ['Beliebt', 'Ein wenig zählt auch, wie viele Leute geantwortet, „Gefällt mir“ getippt oder sich etwas gemerkt haben.']];

function List() {
  const { showToast } = useSession(), [sort, setSort] = useState<'best' | 'new'>('best'), q = useNearby(sort), { zip } = useMarketPlace(), [more, setMore] = useState<NearbyItem | null>(null), [why, setWhy] = useState(false), [where, setWhere] = useState(false), [draft, setDraft] = useState('');
  const items = q.data?.pages.flatMap(p => p.items) ?? [], place = q.data?.pages[0]?.place;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['nearby'] });
  const hide = async () => { const e = more; setMore(null); if (!e) return; try { await post('/nearby/hide', { key: e.key }); showToast({ title: 'Ausgeblendet', text: 'Nur du siehst diesen Eintrag nicht mehr.' }); } catch { showToast({ title: 'Das hat nicht geklappt', text: 'Bitte versuche es noch einmal.' }); } void refresh(); };
  const openPlace = () => { setDraft(zip); setWhere(true); }, take = (z: string) => { setMarketPlace({ zip: z }); setWhere(false); };
  return <>
    <Pressable onPress={openPlace} accessibilityRole="button" accessibilityLabel={`Ort: ${place ?? 'noch keiner gewählt'}`} style={({ pressed }) => ({ ...homeCard, borderRadius: 27, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, backgroundColor: pressed ? C.soft2 : '#fff' })}>
      <Icon name="pin" size={21} color={C.blue} /><T w="medium" size={16} color={C.navy} style={{ flex: 1 }} numberOfLines={1}>{place ?? 'Deinen Ort wählen'}</T><Icon name="down" size={20} color={C.navy} /></Pressable>
    <Segmented options={[{ value: 'best', label: 'Für dich' }, { value: 'new', label: 'Neueste zuerst' }]} value={sort} onChange={setSort} />
    {q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut."><Button label="Erneut versuchen" onPress={() => q.refetch()} /></Empty> : !q.data ? <Loading />
      : !items.length ? <Empty icon="pin" title="Noch nichts Neues" text="Sobald jemand in deiner Umgebung etwas einstellt, siehst du es hier." />
      : <View style={{ ...homeCard, overflow: 'hidden' }}>{items.map((e, i) => <NearbyRow key={e.key} e={e} first={!i} onMore={() => setMore(e)} />)}</View>}
    {q.hasNextPage && <Button label="Mehr anzeigen" kind="outline" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />}
    <LinkBtn label="So sortieren wir" size={14.5} onPress={() => setWhy(true)} />
    <Sheet visible={!!more} onClose={() => setMore(null)} title={more?.title ?? ''} actions={<><Button label="Diesen Eintrag ausblenden" onPress={() => void hide()} /><Button label="Schließen" kind="link" onPress={() => setMore(null)} /></>}>
      <T>{`Warum du das siehst: ${more?.reason ?? ''}`}</T><T color={C.muted}>Ist etwas nicht in Ordnung? Öffne den Eintrag und tippe dort auf „Melden“.</T></Sheet>
    <Sheet visible={why} onClose={() => setWhy(false)} title="So sortieren wir" actions={<Button label="Verstanden" onPress={() => setWhy(false)} />}>
      {WHY.map(([k, v]) => <View key={k}><T w="semibold" color={C.navy}>{k}</T><T color={C.navySoft}>{v}</T></View>)}
      <T color={C.navySoft}>Niemand kann sich hier einen besseren Platz kaufen. Deine Nachrichten und Aufträge fließen nicht ein. Mit „Neueste zuerst“ siehst du alles nur nach der Zeit.</T></Sheet>
    <Sheet visible={where} onClose={() => setWhere(false)} title="Dein Ort" actions={<><Button label="Übernehmen" why="Gib eine gültige Postleitzahl ein." disabled={!zipOk(draft)} onPress={() => take(draft)} />{!!zip && <Button label="Ohne Ort" kind="link" onPress={() => take('')} />}</>}>
      <ZipField label="Postleitzahl" value={draft} onChange={setDraft} mode="any" /><T size={14} color={C.muted}>Der Ort bleibt auf diesem Gerät gespeichert und gilt auch für den Marktplatz.</T></Sheet>
  </>;
}
export default function NearbyScreen() {
  const on = useNearbyLive();
  return <Screen header={<HeaderSub title="In deiner Nähe" />} onRefresh={() => queryClient.invalidateQueries({ queryKey: ['nearby'] })}>
    {on ? <List /> : <Empty icon="pin" title="In deiner Nähe" text="Diesen Bereich gibt es noch nicht."><Button label="Zur Startseite" onPress={() => router.replace('/' as any)} /></Empty>}
  </Screen>;
}
