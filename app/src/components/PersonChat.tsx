/* Privater Chat zwischen zwei Leuten aus der Community (Vorlage des Eigentümers, Bild 5): Kopf mit „Online“, Blasen mit Haken, Eingabe mit Foto und Smileys.
 * Die Unterhaltung selbst steckt in app/chat/[thread].tsx, hier steht nur das Aussehen. */
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Icon, MAX_W, Sheet, T, Photo } from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { CO, HeadButton, goBack } from '@/components/Community';
import { BlockSheet } from '@/components/PersonActions';
import { C, paint, pen } from '@/lib/theme';
import { post, type ChatPerson, type Message } from '@/lib/api';
import { refreshAll } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { hm } from '@/lib/format';

export const SMILEYS = ['😊', '😀', '😂', '😉', '😍', '🙏', '👍', '👋', '🎉', '❤️', '🤝', '🙈', '🤔', '😅', '😢', '📦', '🚲', '🚗'];

export function PersonHead({ p, onReport, onChanged }: { p: ChatPerson; onReport: () => void; onChanged: () => void }) {
  const [sheet, setSheet] = useState<'' | 'menu' | 'block'>(''), { run, busy } = useAction();
  const free = async () => { if (await run(() => post(`/people/${p.id}/block`, { on: false }), { title: `${p.name} ist nicht mehr blockiert` })) { setSheet(''); onChanged(); void refreshAll(); } };
  return <View style={{ borderBottomWidth: 1, borderBottomColor: CO.edge }}><View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingHorizontal: 6, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
    <HeadButton icon="left" label="Zurück" onPress={goBack('/')} />
    <View style={{ marginRight: 12 }}><Avatar initials={p.initials} uri={p.avatarUrl} size={46} />{p.online && <View style={{ position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.card, backgroundColor: paint('#22B24C') }} />}</View>
    <View style={{ flex: 1 }}><T raw accessibilityRole="header" w="semibold" size={18} color={C.navy} numberOfLines={1}>{p.name}</T>{(p.online || p.blocked) && <T size={13.5} color={C.muted}>{p.blocked ? 'Blockiert' : 'Online'}</T>}</View>
    <HeadButton icon="more" label={`Mehr zum Chat mit ${p.name}`} onPress={() => setSheet('menu')} /></View>
    {p.about && <Pressable onPress={() => router.push(`/groups/post/${p.about!.postId}` as any)} accessibilityRole="button" accessibilityLabel={`Beitrag ${p.about.title} ansehen`} style={{ borderTopWidth: 1, borderTopColor: CO.edge }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 18, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}><Glyph name="postFill" size={18} color={CO.blue} /><T raw w="medium" size={14.5} color={C.navy} numberOfLines={1} style={{ flex: 1 }}>{p.about.title}</T><Icon name="right" size={18} color={C.navySoft} /></View></Pressable>}
    <Sheet visible={sheet === 'menu'} onClose={() => setSheet('')} title={p.name} actions={<Button label="Abbrechen" kind="link" onPress={() => setSheet('')} />}>
      {p.blocked ? <Button label="Nicht mehr blockieren" kind="outline" icon="block" loading={busy} onPress={() => void free()} /> : <Button label="Blockieren" kind="outline" icon="block" onPress={() => setSheet('block')} />}
      <Button label="Dem Team melden" kind="outline" icon="flag" onPress={() => { setSheet(''); onReport(); }} />
    </Sheet>
    <BlockSheet id={p.id} name={p.name} visible={sheet === 'block'} onClose={() => setSheet('')} onDone={onChanged} />
  </View>;
}
export function PersonBubble({ m }: { m: Message }) {
  const [open, setOpen] = useState(false), insets = useSafeAreaInsets(), text = !m.photo || m.body !== 'Foto';
  return <View style={{ maxWidth: '78%', alignSelf: m.mine ? 'flex-end' : 'flex-start', backgroundColor: m.mine ? CO.fill : CO.bubble, borderRadius: 16, paddingHorizontal: m.photo ? 5 : 14, paddingTop: m.photo ? 5 : 10, paddingBottom: 7 }}>
    {m.photo && <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Foto vergrößern"><Photo source={{ uri: m.photo }} resizeMode="cover" style={{ width: 230, maxWidth: '100%', height: 180, borderRadius: 12, backgroundColor: C.soft2 }} /></Pressable>}
    <View style={{ paddingHorizontal: m.photo ? 9 : 0, paddingTop: m.photo && text ? 7 : 0 }}>{text && <T raw size={16} color={m.mine ? '#fff' : C.navy}>{m.body}</T>}
      <View accessibilityLabel={m.mine ? `${hm(m.at)}, ${m.read ? 'gelesen' : 'gesendet'}` : hm(m.at)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 }}><T size={12} color={m.mine ? pen('#E3EAFE') : C.muted}>{hm(m.at)}</T>{m.mine && <Icon name={m.read ? 'checks' : 'check'} size={17} color="#fff" strokeWidth={2.2} />}</View></View>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}><Photo source={{ uri: m.photo ?? undefined }} resizeMode="contain" style={{ width: '100%', height: '80%' }} accessibilityLabel="Foto" />
      <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Foto schließen" style={{ position: 'absolute', top: insets.top + 12, right: 14, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={24} color="#fff" /></Pressable></View></Modal>
  </View>;
}
export const Smileys = ({ onPick }: { onPick: (s: string) => void }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>{SMILEYS.map(s => <Pressable key={s} onPress={() => onPick(s)} accessibilityRole="button" accessibilityLabel={`Smiley ${s}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><T raw size={25} style={{ lineHeight: 32 }}>{s}</T></Pressable>)}</View>;
export const RoundButton = ({ icon, label, onPress, busy, blue }: { icon: 'clip' | 'smile' | 'send'; label: string; onPress: () => void; busy?: boolean; blue?: boolean }) => <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={{ width: blue ? 48 : 42, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', ...(blue ? { backgroundColor: CO.fill } : {}) }}>
  {busy ? <ActivityIndicator color={blue ? '#fff' : CO.blue} /> : icon === 'send' ? <Glyph name="sendFill" size={21} color="#fff" /> : <Icon name={icon} size={25} color={C.navySoft} />}</Pressable>;
