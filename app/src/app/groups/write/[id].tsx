/* Neuen Beitrag erstellen (Vorlage des Eigentümers, Bild 4): Art, Fotos, Titel, Kategorie, Standort, „In meiner Nähe anzeigen“, Beschreibung.
 * /groups/write/neu fragt zusätzlich nach der Gruppe (rundes Plus, Kacheln der Community). */
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { Button, Empty, ErrorText, Loading, Screen, Sheet, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CButton, CHead, CO, Pills, PlaceList, goBack } from '@/components/Community';
import { GroupGate } from '@/components/GroupParts';
import { C, F, line, live, pen } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { KINDS, MAX_PHOTOS, PLACES, TEXT_MAX, TITLE_MAX, TOPICS, nearestPlace, topicLabel, usePlace, type Group, type PostKind } from '@/lib/groups';

const box = live(() => ({ borderWidth: 1, borderColor: line('#D9DFEC'), borderRadius: 13, backgroundColor: C.card, paddingHorizontal: 16 }));
const plain = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null;
function Line({ label, value, onPress, left, right, two }: { label: string; value: string; onPress: () => void; left?: ReactNode; right?: ReactNode; /** Wert unter der Bezeichnung */ two?: boolean }) {
  return <View style={[box, { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingRight: right ? 4 : 14 }]}><Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
    {left}{two ? <View style={{ flex: 1, paddingVertical: 6 }}><T size={13.5} color={C.muted}>{label}</T><T w="medium" size={16} color={C.navy}>{value}</T></View> : <><T w="medium" size={16} color={C.navy} style={{ flex: 1 }}>{label}</T><T size={15.5} color={C.navySoft} numberOfLines={1} style={{ flexShrink: 1, maxWidth: '62%' }}>{value}</T><Icon name="right" size={20} color={C.navy} /></>}</Pressable>{right}</View>;
}

function Write() {
  const { id, art } = useLocalSearchParams<{ id: string; art?: string }>(), free = id === 'neu', at = usePlace(), { run, busy, error, setError } = useAction(), { showToast } = useSession();
  const list = useQuery({ queryKey: ['groups'], queryFn: () => get<{ groups: Group[] }>('/groups') }), mine = (list.data?.groups ?? []).filter(g => g.state === 'active');
  const [picked, setPicked] = useState(''), gid = free ? picked || (mine.length === 1 ? mine[0]!.id : '') : id;
  const [chosen, setKind] = useState<PostKind | null>(KINDS.find(k => k.value === art)?.value ?? null), [title, setTitle] = useState(''), [topic, setTopic] = useState(''), [text, setText] = useState(''), [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]), [loading, setLoading] = useState(0);
  const [place, setPlace] = useState(at || 'Darmstadt'), [near, setNear] = useState(false), [finding, setFinding] = useState(false), [sheet, setSheet] = useState<'' | 'group' | 'topic' | 'place'>('');
  const kind = chosen ?? (id.startsWith('verschenken') ? 'gift' : 'offer'), k = KINDS.find(x => x.value === kind)!, missing = [!gid && 'Gruppe', title.trim().length < 2 && 'Titel', text.trim().length < 2 && 'Beschreibung'].filter(Boolean);
  const add = async () => {
    let list: Awaited<ReturnType<typeof pickPhotos>> = []; try { list = await pickPhotos(MAX_PHOTOS - photos.length); } catch { showToast({ title: 'Fotos konnten nicht geöffnet werden.' }); return; }
    let failed = 0; setLoading(list.length);
    for (const p of list) { try { const up = await preparePhoto(p); setPhotos(l => [...l, up].slice(0, MAX_PHOTOS)); } catch { failed++; } setLoading(n => Math.max(0, n - 1)); }
    if (failed) showToast({ title: failed === 1 ? 'Ein Foto konnte nicht hochgeladen werden.' : `${failed} Fotos konnten nicht hochgeladen werden.` });
  };
  /** Ort über das Handy bestimmen: Die Position bleibt auf dem Gerät, gespeichert wird nur der Name des Orts */
  const locate = async () => {
    setFinding(true);
    try {
      if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') { showToast({ title: 'Standort ist nicht freigegeben', text: 'Wähle den Ort aus der Liste.' }); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), near = nearestPlace(coords.latitude, coords.longitude);
      if (near) setPlace(near); else showToast({ title: 'Du bist gerade nicht in der Nähe von Darmstadt', text: 'Wähle den Ort aus der Liste.' });
    } catch { showToast({ title: 'Standort nicht gefunden', text: 'Wähle den Ort aus der Liste.' }); } finally { setFinding(false); }
  };
  const send = async () => { if (await run(() => post(`/groups/${gid}/posts`, { kind, title: title.trim(), topic, text, place, near, photoIds: photos.map(p => p.id) }), { title: 'Dein Beitrag ist in der Gruppe' })) { if (free) router.replace(`/groups/${gid}` as any); else if (router.canGoBack()) router.back(); else router.replace(`/groups/${gid}` as any); } };
  const clear = () => setError(null), head = <CHead title="Neuen Beitrag erstellen" onBack={goBack('/groups')} />;
  if (free && !list.data) return <Screen header={head}><Loading /></Screen>;
  if (free && !mine.length) return <Screen header={head}><Empty icon="team" title="Erst einer Gruppe beitreten" text="Beiträge schreibst du in einer Gruppe, zum Beispiel für deinen Stadtteil."><Button label="Gruppen ansehen" onPress={() => router.replace('/groups' as any)} /></Empty></Screen>;
  return <Screen header={head} gap={11} footer={<>{missing.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<CButton label="Beitrag veröffentlichen" disabled={missing.length > 0 || loading > 0} loading={busy} onPress={send} /></>}>
    <Pills fill options={KINDS} value={kind} onChange={setKind} />
    {!photos.length && !loading ? <Pressable onPress={() => void add()} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, minHeight: 92, marginTop: 3, borderRadius: 13, borderWidth: 1, borderColor: line('#DCE2EF'), backgroundColor: CO.pill, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="image" size={32} color={C.navySoft} strokeWidth={1.7} /><View><T w="medium" size={16.5} color={C.navy}>Fotos hinzufügen</T><T size={14} color={C.muted}>(max. {MAX_PHOTOS})</T></View></Pressable>
      : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 3 }}>
        {photos.map((p, i) => <View key={p.id}><Image source={{ uri: p.uri }} resizeMode="cover" style={{ width: 96, height: 96, borderRadius: 13 }} accessibilityLabel={`Foto ${i + 1}`} />
          <Pressable onPress={() => setPhotos(l => l.filter(x => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} entfernen`} hitSlop={10} style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(4,11,46,.72)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={16} color="#fff" /></Pressable></View>)}
        {loading > 0 ? <View style={{ width: 96, height: 96, borderRadius: 13, backgroundColor: CO.pill, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={CO.blue} /></View>
          : photos.length < MAX_PHOTOS && <Pressable onPress={() => void add()} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen" style={{ width: 96, height: 96, borderRadius: 13, backgroundColor: CO.pill, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={26} color={CO.blue} /></Pressable>}
      </View>}
    {free && <Line label="Gruppe" value={mine.find(g => g.id === gid)?.name ?? 'Auswählen'} onPress={() => setSheet('group')} />}
    <View style={[box, { paddingVertical: 8 }]}><T size={13.5} color={C.muted}>Titel</T><TextInput accessibilityLabel="Titel" value={title} onChangeText={v => { setTitle(v.slice(0, TITLE_MAX)); clear(); }} placeholder={k.title} placeholderTextColor={pen('#6B7590')} style={[{ fontFamily: F.regular, fontSize: 16, color: C.navy, paddingVertical: 2, paddingHorizontal: 0 }, plain]} /></View>
    <Line label="Kategorie" value={topicLabel(topic) || 'Auswählen'} onPress={() => setSheet('topic')} />
    <Line two label="Standort" value={place} onPress={() => setSheet('place')} left={<Icon name="pin" size={22} color={C.navy} />} right={<Pressable onPress={() => void locate()} disabled={finding} accessibilityRole="button" accessibilityLabel="Meinen Standort verwenden" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>{finding ? <ActivityIndicator color={CO.blue} /> : <Icon name="target" size={24} color={CO.blue} />}</Pressable>} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 2 }}><View style={{ flex: 1 }}><T w="medium" size={16} color={C.navy}>In meiner Nähe anzeigen</T><T size={13} color={C.muted}>{near ? 'Alle in der Community sehen den Beitrag.' : 'Nur deine Gruppe sieht den Beitrag.'}</T></View><Toggle label="In meiner Nähe anzeigen" value={near} onChange={setNear} /></View>
    <View style={[box, { paddingVertical: 9 }, !!error && { borderColor: C.red }]}><T size={13.5} color={C.muted}>Beschreibung</T><TextInput accessibilityLabel="Beschreibung" multiline value={text} onChangeText={v => { setText(v.slice(0, TEXT_MAX)); clear(); }} placeholder="Was möchtest du teilen?" placeholderTextColor={pen('#6B7590')} style={[{ fontFamily: F.regular, fontSize: 16, lineHeight: 22, color: C.navy, minHeight: 84, paddingVertical: 2, paddingHorizontal: 0, textAlignVertical: 'top' }, plain]} />
      <T size={13} color={C.muted} style={{ textAlign: 'right' }}>{text.length}/{TEXT_MAX}</T></View>
    <ErrorText>{error}</ErrorText>
    <T size={13.5} color={C.muted}>Bitte keine Adressen, Telefonnummern oder Links, und auf Fotos keine Personen, Hausnummern oder Kennzeichen. Beiträge ohne neue Antwort verschwinden nach 90 Tagen.</T>
    <Sheet visible={sheet === 'group'} onClose={() => setSheet('')} title="Gruppe"><PlaceList value={gid} options={mine.map(g => ({ value: g.id, label: g.name }))} onPick={v => { setPicked(v); setSheet(''); }} /></Sheet>
    <Sheet visible={sheet === 'topic'} onClose={() => setSheet('')} title="Kategorie"><PlaceList value={topic} options={TOPICS} onPick={v => { setTopic(v); setSheet(''); }} /></Sheet>
    <Sheet visible={sheet === 'place'} onClose={() => setSheet('')} title="Standort"><PlaceList value={place} options={PLACES.map(p => ({ value: p, label: p === 'Darmstadt' ? 'Ganz Darmstadt' : p }))} onPick={v => { setPlace(v); setSheet(''); }} /></Sheet>
  </Screen>;
}
export default function WritePage() { return <GroupGate><Write /></GroupGate>; }
