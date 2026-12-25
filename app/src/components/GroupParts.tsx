/* Bausteine der Gruppen: Person über einem Beitrag, Melden, Löschen mit Grund */
import { useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Avatar, Button, Chip, Empty, ErrorText, Field, HeaderSub, MAX_W, Radio, Screen, Sheet, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { ago } from '@/lib/format';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { kindLabel, likeText, replyText, topicLabel, useGroupsLive, type GroupPerson, type GroupPost } from '@/lib/groups';

/** Vor jeder Gruppen-Seite: eingeschaltet und angemeldet? */
export function GroupGate({ children }: { children: ReactNode }) {
  const live = useGroupsLive(), { token } = useSession();
  if (!live) return <Screen header={<HeaderSub title="Gruppen" />}><Empty icon="users" title="Bald verfügbar" text="Gruppen für Orte und Hochschulen kommen später." /></Screen>;
  if (!token) return <Screen header={<HeaderSub title="Gruppen" />}><Empty icon="users" title="Gruppen" text="Melde dich an, um Gruppen aus deinem Ort zu sehen."><Button label="Anmelden" onPress={() => router.push('/login')} /></Empty></Screen>;
  return children;
}

export function PersonLine({ p, at, right }: { p: GroupPerson; at?: number; right?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Avatar initials={p.initials} uri={p.avatarUrl} size={36} />
    <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy} raw>{p.name}</T>{(p.admin || at != null) && <T size={13} color={C.muted}>{[p.admin ? 'Admin' : '', at != null ? ago(at) : ''].filter(Boolean).join(' · ')}</T>}</View>
    {right}
  </View>;
}

/** Fotos eines Beitrags: eins groß, mehrere zum Wischen. Antippen zeigt das Foto ganz */
export function Photos({ list, height = 220 }: { list: string[]; height?: number }) {
  const [open, setOpen] = useState<string | null>(null), { width, height: screen } = useWindowDimensions(), insets = useSafeAreaInsets(), full = Math.min(width, MAX_W) - 40;
  if (!list.length) return null;
  const pic = (uri: string, i: number, w: number) => <Pressable key={uri} onPress={() => setOpen(uri)} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} von ${list.length} vergrößern`}><Image source={{ uri }} resizeMode="cover" style={{ width: w, height, borderRadius: 10, backgroundColor: C.soft2 }} /></Pressable>;
  return <>
    {list.length === 1 ? pic(list[0]!, 0, full) : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>{list.map((u, i) => pic(u, i, full * 0.82))}</ScrollView>}
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}><View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
      {open && <Image source={{ uri: open }} resizeMode="contain" style={{ width: '100%', height: screen * 0.8 }} accessibilityLabel="Foto" />}
      <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Foto schließen" style={{ position: 'absolute', top: insets.top + 12, right: 14, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={24} color="#fff" /></Pressable>
    </View></Modal>
  </>;
}
/** Art als Etikett, Thema daneben */
export const KindLine = ({ p }: { p: GroupPost }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Chip label={kindLabel(p.kind)} tone={p.kind === 'gift' ? 'green' : p.kind === 'help' ? 'orange' : 'blue'} />{!!p.topic && <T size={14} color={C.muted}>{topicLabel(p.topic)}</T>}</View>;
/** Unter jedem Beitrag: Antworten und „Gefällt mir“. Der Zähler springt sofort um, der Server bestätigt */
export function PostActions({ p, onReplies }: { p: GroupPost; onReplies?: () => void }) {
  const { run, busy } = useAction(), [mine, setMine] = useState<{ likes: number; liked: boolean } | null>(null), now = mine ?? p;
  const like = async () => { const on = !now.liked; setMine({ liked: on, likes: Math.max(0, now.likes + (on ? 1 : -1)) }); await run(() => post(`/group-posts/${p.id}/like`, { on })); setMine(null); };
  const item = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, minHeight: 44 };
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
    {onReplies ? <Pressable onPress={onReplies} accessibilityRole="button" style={item}><Icon name="chat" size={19} color={C.navySoft} /><T w="medium" size={14.5} color={C.navySoft}>{replyText(p.replies)}</T></Pressable> : <View />}
    <Pressable onPress={() => void like()} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: now.liked }} accessibilityLabel={likeText(now.likes)} style={item}><Icon name="heart" size={19} color={now.liked ? C.red : C.navySoft} /><T w="medium" size={14.5} color={now.liked ? C.red : C.navySoft}>{likeText(now.likes)}</T></Pressable>
  </View>;
}

const REASONS: [string, string][] = [['rules', 'Verstoß gegen die Regeln der Gruppe'], ['no_trade', 'Bezahlte Fahrten ohne Gewerbe'], ['fraud', 'Betrug oder Abzocke'], ['illegal', 'Beleidigung oder verbotener Inhalt'], ['other', 'Etwas anderes']];
/** Drei Punkte am Beitrag oder an der Antwort: löschen (eigene, Admins auch fremde) oder melden. what = „Beitrag“ oder „Antwort“ */
export function MoreButton({ path, what, name, mine, canDelete, onDeleted }: { path: string; what: 'Beitrag' | 'Antwort'; name: string; mine: boolean; canDelete: boolean; onDeleted?: () => void }) {
  const { run, busy, error, setError } = useAction(), [open, setOpen] = useState<'' | 'menu' | 'report' | 'delete'>(''), [reason, setReason] = useState(''), [details, setDetails] = useState('');
  const show = (x: typeof open) => { setError(null); setReason(''); setDetails(''); setOpen(x); };
  const mineText = what === 'Beitrag' ? 'Deinen Beitrag löschen?' : 'Deine Antwort löschen?';
  const report = async () => { if (await run(() => post(`${path}/report`, { reason, details }), { title: 'Meldung eingegangen' })) show(''); };
  const remove = async () => { if (await run(() => post(`${path}/delete`, mine ? {} : { reason: details }), { title: `${what} gelöscht` })) { show(''); onDeleted?.(); } };
  return <>
    <Pressable onPress={() => show(mine ? 'delete' : canDelete ? 'menu' : 'report')} accessibilityRole="button" accessibilityLabel={mine ? `${what} löschen` : canDelete ? `${what} von ${name} löschen oder melden` : `${what} von ${name} melden`} hitSlop={6}
      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name={mine ? 'trash' : canDelete ? 'more' : 'flag'} size={19} color={C.muted} /></Pressable>
    <Sheet visible={open === 'menu'} onClose={() => show('')} title={`${what} von ${name}`} actions={<Button label="Abbrechen" kind="link" onPress={() => show('')} />}>
      <Button label={`${what} löschen`} kind="outline" icon="trash" onPress={() => show('delete')} /><Button label="Dem Team melden" kind="outline" icon="flag" onPress={() => show('report')} />
    </Sheet>
    <Sheet visible={open === 'report'} onClose={() => show('')} title={`${what} melden`} actions={<><Button label="Melden" kind="danger" disabled={!reason} loading={busy} onPress={report} /><Button label="Abbrechen" kind="link" onPress={() => show('')} /></>}>
      <T size={14} color={C.muted}>Unser Team prüft jede Meldung. {name} erfährt nicht, wer gemeldet hat.</T>
      <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline /><ErrorText>{error}</ErrorText>
    </Sheet>
    <Sheet visible={open === 'delete'} onClose={() => show('')} title={mine ? mineText : `${what} von ${name} löschen?`} actions={<><Button label="Löschen" kind="danger" disabled={!mine && details.trim().length < 5} loading={busy} onPress={remove} /><Button label="Abbrechen" kind="link" onPress={() => show('')} /></>}>
      <T size={14} color={C.muted}>{what === 'Beitrag' ? 'Die Antworten darunter werden mit gelöscht. ' : ''}Das lässt sich nicht rückgängig machen.</T>
      {!mine && <Field label={`Grund (${name} sieht ihn)`} value={details} onChangeText={setDetails} multiline />}<ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}
