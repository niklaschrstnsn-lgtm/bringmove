/* Mitglieder einer Gruppe; Admins beantworten hier Anfragen, entfernen Leute, ernennen weitere Admins und wählen das Titelbild */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Loading, Sheet, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ReportButton } from '@/components/Legal';
import { PersonLine } from '@/components/GroupParts';
import { CButton } from '@/components/Community';
import { BlockSheet, useWriteTo } from '@/components/PersonActions';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { COVERS, memberText, type GroupPerson } from '@/lib/groups';

type Person = GroupPerson & { me: boolean; blocked?: boolean };
export function GroupMembers({ id }: { id: string }) {
  const write = useWriteTo(), [block, setBlock] = useState<Person | null>(null);
  const { run, busy } = useAction(), { showToast } = useSession(), [who, setWho] = useState<Person | null>(null), [open, setOpen] = useState(false), [cover, setCover] = useState(false), [loading, setLoading] = useState(false);
  const q = useQuery({ queryKey: ['group-members', id], queryFn: () => get<{ name: string; admin: boolean; join: 'open' | 'request'; members: Person[]; waiting: Person[] }>(`/groups/${id}/members`), retry: false }), d = q.data;
  const act = async (p: Person, action: string, title: string) => { if (await run(() => post(`/groups/${id}/members/${p.id}`, { action }), { title })) setOpen(false); };
  if (!d) return q.isError ? <Empty icon="users" title="Nur für Mitglieder" text="Tritt der Gruppe bei, um die Mitglieder zu sehen." /> : <Loading />;
  const take = async (body: { photoId?: string; preset?: string }) => { if (await run(() => post(`/groups/${id}/cover`, body), { title: 'Titelbild geändert' })) setCover(false); };
  const own = async () => { try { const [p] = await pickPhotos(1); if (!p) return; setLoading(true); await take({ photoId: (await preparePhoto(p)).id }); } catch { showToast({ title: 'Das Foto konnte nicht hochgeladen werden.' }); } finally { setLoading(false); } };
  const more = (p: Person) => p.me && !p.admin ? undefined : <Pressable onPress={() => { setWho(p); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`Mehr zu ${p.name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" size={20} color={C.muted} /></Pressable>;
  return <View style={{ gap: 18 }}>
    {d.waiting.length > 0 && <View style={{ gap: 12 }}><T w="bold" size={17} color={C.navy}>Anfragen</T>{d.waiting.map(p => <View key={p.id} style={{ gap: 8 }}><PersonLine p={p} />
      <View style={{ flexDirection: 'row', gap: 10 }}><Button small label="Annehmen" disabled={busy} style={{ flex: 1 }} onPress={() => void act(p, 'accept', `${p.name} ist dabei`)} /><Button small kind="outline" label="Ablehnen" disabled={busy} style={{ flex: 1 }} onPress={() => void act(p, 'decline', 'Anfrage abgelehnt')} /></View></View>)}</View>}
    <View style={{ gap: 10 }}><T w="bold" size={17} color={C.navy}>{memberText(d.members.length)}</T>{d.members.map(p => <PersonLine key={p.id} p={p} right={p.me ? <><T size={14} color={C.muted}>Du</T>{more(p)}</> : more(p)} />)}</View>
    {d.admin && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 }}>
      <View style={{ flex: 1 }}><T w="semibold" size={15.5} color={C.navy}>Beitritt nur auf Anfrage</T><T size={14} color={C.muted}>Neue Leute sind erst dabei, wenn ein Admin sie annimmt.</T></View>
      <Toggle label="Beitritt nur auf Anfrage" value={d.join === 'request'} onChange={v => void run(() => post(`/groups/${id}/join-mode`, { join: v ? 'request' : 'open' }))} /></View>}
    {d.admin && <Button kind="outline" icon="image" label="Titelbild ändern" onPress={() => setCover(true)} />}
    <Sheet visible={cover} onClose={() => setCover(false)} title="Titelbild ändern" actions={<><Button label="Eigenes Foto wählen" loading={loading || busy} onPress={() => void own()} /><Button label="Abbrechen" kind="link" onPress={() => setCover(false)} /></>}>
      <T size={14} color={C.muted}>Nimm nur Fotos, die du selbst gemacht hast, ohne erkennbare Personen. Oder wähle eines dieser Bilder:</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Object.entries(COVERS).map(([k, c]) => <Pressable key={k} disabled={busy} onPress={() => void take({ preset: k })} accessibilityRole="button" accessibilityLabel={`Bild ${c.label} nehmen`}><Image source={c.image} resizeMode="cover" style={{ width: 98, height: 58, borderRadius: 8 }} /></Pressable>)}</View>
    </Sheet>
    <Sheet visible={open} onClose={() => setOpen(false)} title={who?.name ?? ''} actions={<Button label="Schließen" kind="link" onPress={() => setOpen(false)} />}>
      {who && !who.me && !who.blocked && <CButton icon="pencilFill" label="Nachricht schreiben" loading={write.busy} onPress={() => { setOpen(false); void write.go(who.id); }} />}
      {who && (who.me ? <Button kind="outline" label="Nicht mehr Admin sein" loading={busy} onPress={() => void act(who, 'member', 'Du bist kein Admin mehr')} /> : <>
        {d.admin && !who.admin && <><Button kind="outline" label="Zum Admin machen" loading={busy} onPress={() => void act(who, 'admin', `${who.name} ist jetzt Admin`)} /><Button kind="outline" label="Aus der Gruppe entfernen" loading={busy} onPress={() => void act(who, 'remove', `${who.name} wurde entfernt`)} /></>}
        {who.blocked ? <T size={14} color={C.muted}>Du kannst dieser Person nicht schreiben.</T> : <Button kind="outline" icon="block" label="Blockieren" onPress={() => { setOpen(false); setBlock(who); }} />}
        <ReportButton userId={who.id} /></>)}
    </Sheet>
    {write.sheet}{block && <BlockSheet id={block.id} name={block.name} visible onClose={() => setBlock(null)} />}
  </View>;
}
