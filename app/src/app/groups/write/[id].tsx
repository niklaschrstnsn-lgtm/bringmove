/* Neuer Beitrag: Angebot, Gesuch, Verschenken oder Hilfe, dazu Fotos, Titel und Thema (Vorlage des Eigentümers, 25.12.2026) */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ChoiceChips, Field, HeaderSub, Loading, Screen, Select, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { GroupGate } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { KINDS, MAX_PHOTOS, TEXT_MAX, TITLE_MAX, TOPICS, type Group, type PostKind } from '@/lib/groups';

function Write() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useQuery({ queryKey: ['group', id, ''], queryFn: () => get<Group>(`/groups/${id}`) }), { run, busy, error, setError } = useAction(), { showToast } = useSession();
  const [chosen, setKind] = useState<PostKind | null>(null), [title, setTitle] = useState(''), [topic, setTopic] = useState(''), [text, setText] = useState(''), [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]), [loading, setLoading] = useState(0);
  const kind = chosen ?? (id.startsWith('verschenken') ? 'gift' : 'offer'), k = KINDS.find(x => x.value === kind)!, missing = [title.trim().length < 2 && 'Titel', text.trim().length < 2 && 'Beschreibung'].filter(Boolean);
  const add = async () => {
    let picked: Awaited<ReturnType<typeof pickPhotos>> = []; try { picked = await pickPhotos(MAX_PHOTOS - photos.length); } catch { showToast({ title: 'Fotos konnten nicht geöffnet werden.' }); return; }
    let failed = 0; setLoading(picked.length);
    for (const p of picked) { try { const up = await preparePhoto(p); setPhotos(l => [...l, up].slice(0, MAX_PHOTOS)); } catch { failed++; } setLoading(n => Math.max(0, n - 1)); }
    if (failed) showToast({ title: failed === 1 ? 'Ein Foto konnte nicht hochgeladen werden.' : `${failed} Fotos konnten nicht hochgeladen werden.` });
  };
  const send = async () => { if (await run(() => post(`/groups/${id}/posts`, { kind, title: title.trim(), topic, text, photoIds: photos.map(p => p.id) }), { title: 'Dein Beitrag ist in der Gruppe' })) { if (router.canGoBack()) router.back(); else router.replace(`/groups/${id}` as any); } };
  const clear = () => setError(null);
  return <Screen header={<HeaderSub title="Neuer Beitrag" sub={q.data?.name} />} footer={<>{missing.length > 0 && <T size={13.5} color={C.muted} center>Es fehlt noch: {missing.join(', ')}</T>}<Button label="Beitrag veröffentlichen" disabled={missing.length > 0 || loading > 0} loading={busy} onPress={send} /></>}>
    <ChoiceChips pairs options={KINDS} value={kind} onChange={setKind} />
    {!photos.length && !loading ? <Pressable onPress={() => void add()} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, minHeight: 84, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft }}>
      <Icon name="image" size={28} color={C.blue} /><View><T w="semibold" size={16} color={C.navy}>Fotos hinzufügen</T><T size={14} color={C.muted}>freiwillig, höchstens {MAX_PHOTOS}</T></View></Pressable>
      : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((p, i) => <View key={p.id}><Image source={{ uri: p.uri }} resizeMode="cover" style={{ width: 96, height: 96, borderRadius: 8 }} accessibilityLabel={`Foto ${i + 1}`} />
          <Pressable onPress={() => setPhotos(l => l.filter(x => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} entfernen`} hitSlop={10} style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(4,11,46,.72)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={16} color="#fff" /></Pressable></View>)}
        {loading > 0 ? <View style={{ width: 96, height: 96, borderRadius: 8, backgroundColor: C.soft2, justifyContent: 'center' }}><Loading /></View>
          : photos.length < MAX_PHOTOS && <Pressable onPress={() => void add()} accessibilityRole="button" accessibilityLabel="Fotos hinzufügen" style={{ width: 96, height: 96, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B8C3DC', alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={24} color={C.blue} /></Pressable>}
      </View>}
    <Field label="Titel" value={title} onChangeText={v => { setTitle(v.slice(0, TITLE_MAX)); clear(); }} placeholder={k.title} />
    <Select label="Thema (freiwillig)" value={topic} options={TOPICS} onChange={setTopic} />
    <Field label="Beschreibung" value={text} onChangeText={v => { setText(v.slice(0, TEXT_MAX)); clear(); }} placeholder="Was möchtest du teilen?" multiline error={error} />
    <T size={14} color={C.muted}>{k.hint}</T>
    <T size={14} color={C.muted}>Bitte keine Adressen, Telefonnummern oder Links. Fotografiere nur den Gegenstand, keine Personen, Hausnummern oder Kennzeichen. Beiträge ohne neue Antwort verschwinden nach 90 Tagen.</T>
  </Screen>;
}
export default function WritePage() { return <GroupGate><Write /></GroupGate>; }
