/* Bausteine der Gruppen: Beitrag, Person, Fotos, Melden, Löschen mit Grund */
import { useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Avatar, Button, Empty, ErrorText, Field, HeaderSub, MAX_W, Radio, Screen, Sheet, T } from '@/components/ui';
import { Glyph, Icon } from '@/components/Icon';
import { CO } from '@/components/Community';
import { BlockSheet, WriteButton } from '@/components/PersonActions';
import { C, paint, pen } from '@/lib/theme';
import { ago } from '@/lib/format';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { buzz, Pop } from '@/components/anim';
import { KIND_TAG, kindLabel, likeText, replyText, topicLabel, useGroupsLive, type FeedPost, type GroupPerson, type GroupPost } from '@/lib/groups';
import { openFrom } from '@/components/Grow';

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
  const pic = (uri: string, i: number, w: number) => <Pressable key={uri} onPress={() => setOpen(uri)} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} von ${list.length} vergrößern`}><Image source={{ uri }} resizeMode="cover" style={{ width: w, height, borderRadius: 14, backgroundColor: C.soft2 }} /></Pressable>;
  return <>
    {list.length === 1 ? pic(list[0]!, 0, full) : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>{list.map((u, i) => pic(u, i, full * 0.82))}</ScrollView>}
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}><View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
      {open && <Image source={{ uri: open }} resizeMode="contain" style={{ width: '100%', height: screen * 0.8 }} accessibilityLabel="Foto" />}
      <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Foto schließen" style={{ position: 'absolute', top: insets.top + 12, right: 14, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={24} color="#fff" /></Pressable>
    </View></Modal>
  </>;
}
/** Etikett oben rechts am Beitrag („Gesucht“) */
export function KindTag({ kind }: { kind: string }) {
  const t = KIND_TAG[kind] ?? { label: kindLabel(kind), bg: CO.pill, color: C.navySoft };
  return <View style={{ borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: paint(t.bg) }}><T w="semibold" size={13} color={pen(t.color)}>{t.label}</T></View>;
}
/** Ein Beitrag wie in der Vorlage: Person und Etikett, Text, Foto, Antworten und „Gefällt mir“, Nachricht schreiben. full = auf der eigenen Seite */
export function PostCard({ p, full, group, onDeleted }: { p: GroupPost & Partial<Pick<FeedPost, 'group' | 'member'>>; full?: boolean; /** Gruppe dazuschreiben */ group?: boolean; onDeleted?: () => void }) {
  const open = () => router.push(`/groups/post/${p.id}` as any), member = p.member ?? true;
  const body = <>{!!p.title && <T raw w="semibold" size={full ? 20 : 18} color={C.navy} style={{ lineHeight: full ? 26 : 24 }}>{p.title}</T>}<T raw size={16} color={C.navySoft} numberOfLines={full ? undefined : p.photos.length ? 3 : 6}>{p.text}</T></>;
  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar initials={p.author.initials} uri={p.author.avatarUrl} size={46} />
      <View style={{ flex: 1 }}><T raw size={16} w="semibold" color={C.navy}>{p.author.name}{p.author.admin ? <T size={13} color={C.muted}>{'  Admin'}</T> : null}</T><T size={13.5} color={C.muted}>{[ago(p.at), p.place.replace('Darmstadt-', ''), topicLabel(p.topic)].filter(Boolean).join(' · ')}</T></View>
      <KindTag kind={p.kind} /><MoreButton path={`/group-posts/${p.id}`} what="Beitrag" id={p.author.id} name={p.author.name} mine={p.mine} canDelete={p.canDelete} onDeleted={onDeleted} /></View>
    {full ? <View style={{ gap: 6 }}>{body}</View> : <Pressable onPress={e => openFrom(e, `/groups/post/${p.id}`)} accessibilityRole="button" accessibilityLabel={`Beitrag von ${p.author.name} öffnen`} style={({ pressed }) => ({ gap: 4, opacity: pressed ? 0.7 : 1 })}>{body}</Pressable>}
    <Photos list={p.photos} height={full ? 270 : 220} />
    {group && p.group && <Pressable onPress={() => router.push(`/groups/${p.group!.id}` as any)} accessibilityRole="button" accessibilityLabel={`Zur Gruppe ${p.group.name}`} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }}><Glyph name="teamFill" size={13} color={CO.blue} /><T w="medium" size={14} color={CO.blue}>{p.group.name}</T></Pressable>}
    <PostActions p={p} member={member} onReplies={full ? undefined : open} />
    {!p.mine && <WriteButton id={p.author.id} name={p.author.name} postId={p.id} />}
  </View>;
}
/** Unter jedem Beitrag: Antworten und „Gefällt mir“. Der Zähler springt sofort um, der Server bestätigt */
export function PostActions({ p, member = true, onReplies }: { p: GroupPost; /** „Gefällt mir“ geht nur in der eigenen Gruppe */ member?: boolean; onReplies?: () => void }) {
  const { run, busy } = useAction(), [mine, setMine] = useState<{ likes: number; liked: boolean } | null>(null), now = mine ?? p;
  const like = async () => { const on = !now.liked; if (on) buzz('light'); setMine({ liked: on, likes: Math.max(0, now.likes + (on ? 1 : -1)) }); await run(() => post(`/group-posts/${p.id}/like`, { on })); setMine(null); };
  const item = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, minHeight: 44 };
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
    {onReplies ? <Pressable onPress={onReplies} accessibilityRole="button" style={item}><Icon name="msg" size={21} color={C.navySoft} /><T w="medium" size={14.5} color={C.navySoft}>{replyText(p.replies)}</T></Pressable> : <View style={item}><Icon name="msg" size={21} color={C.navySoft} /><T w="medium" size={14.5} color={C.navySoft}>{replyText(p.replies)}</T></View>}
    <Pressable onPress={() => void like()} disabled={busy || !member} accessibilityRole="button" accessibilityState={{ selected: now.liked, disabled: !member }} accessibilityLabel={likeText(now.likes)} style={item}><Pop on={now.liked}>{now.liked ? <Glyph name="heartFill" size={19} color={C.red} /> : <Icon name="heart" size={19} color={C.navySoft} />}</Pop><T w="medium" size={14.5} color={now.liked ? C.red : C.navySoft}>{likeText(now.likes)}</T></Pressable>
  </View>;
}

const REASONS: [string, string][] = [['rules', 'Verstoß gegen die Regeln der Gruppe'], ['no_trade', 'Bezahlte Fahrten ohne Gewerbe'], ['fraud', 'Betrug oder Abzocke'], ['illegal', 'Beleidigung oder verbotener Inhalt'], ['other', 'Etwas anderes']];
/** Drei Punkte am Beitrag oder an der Antwort: löschen (eigene, Admins auch fremde), melden oder die Person blockieren. what = „Beitrag“ oder „Antwort“ */
export function MoreButton({ path, what, id, name, mine, canDelete, onDeleted }: { path: string; what: 'Beitrag' | 'Antwort'; /** Konto der Person */ id: string; name: string; mine: boolean; canDelete: boolean; onDeleted?: () => void }) {
  const { run, busy, error, setError } = useAction(), [open, setOpen] = useState<'' | 'menu' | 'report' | 'delete' | 'block'>(''), [reason, setReason] = useState(''), [details, setDetails] = useState('');
  const show = (x: typeof open) => { setError(null); setReason(''); setDetails(''); setOpen(x); };
  const mineText = what === 'Beitrag' ? 'Deinen Beitrag löschen?' : 'Deine Antwort löschen?';
  const report = async () => { if (await run(() => post(`${path}/report`, { reason, details }), { title: 'Meldung eingegangen' })) show(''); };
  const remove = async () => { if (await run(() => post(`${path}/delete`, mine ? {} : { reason: details }), { title: `${what} gelöscht` })) { show(''); onDeleted?.(); } };
  return <>
    <Pressable onPress={() => show(mine ? 'delete' : 'menu')} accessibilityRole="button" accessibilityLabel={mine ? `${what} löschen` : `Mehr zu: ${what} von ${name}`} hitSlop={6}
      style={{ width: 36, height: 40, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}><Glyph name="more" size={20} color={C.navy} /></Pressable>
    {!mine && <BlockSheet id={id} name={name} visible={open === 'block'} onClose={() => show('')} onDone={onDeleted} />}
    <Sheet visible={open === 'menu'} onClose={() => show('')} title={`${what} von ${name}`} actions={<Button label="Abbrechen" kind="link" onPress={() => show('')} />}>
      {canDelete && <Button label={`${what} löschen`} kind="outline" icon="trash" onPress={() => show('delete')} />}<Button label="Dem Team melden" kind="outline" icon="flag" onPress={() => show('report')} /><Button label={`${name} blockieren`} kind="outline" icon="block" onPress={() => show('block')} />
    </Sheet>
    <Sheet visible={open === 'report'} onClose={() => show('')} title={`${what} melden`} actions={<><Button label="Melden" kind="danger" why="Wähle zuerst einen Grund." disabled={!reason} loading={busy} onPress={report} /><Button label="Abbrechen" kind="link" onPress={() => show('')} /></>}>
      <T size={14} color={C.muted}>Unser Team prüft jede Meldung. {name} erfährt nicht, wer gemeldet hat.</T>
      <View>{REASONS.map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field label="Was ist passiert? (optional)" value={details} onChangeText={setDetails} multiline /><ErrorText>{error}</ErrorText>
    </Sheet>
    <Sheet visible={open === 'delete'} onClose={() => show('')} title={mine ? mineText : `${what} von ${name} löschen?`} actions={<><Button label="Löschen" kind="danger" why="Schreib kurz, warum du löschst." disabled={!mine && details.trim().length < 5} loading={busy} onPress={remove} /><Button label="Abbrechen" kind="link" onPress={() => show('')} /></>}>
      <T size={14} color={C.muted}>{what === 'Beitrag' ? 'Die Antworten darunter werden mit gelöscht. ' : ''}Das lässt sich nicht rückgängig machen.</T>
      {!mine && <Field label={`Grund (${name} sieht ihn)`} value={details} onChangeText={setDetails} multiline />}<ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}
