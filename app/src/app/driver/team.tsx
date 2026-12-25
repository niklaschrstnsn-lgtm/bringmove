/* Team eines Transportunternehmens: Fahrer einladen, Status sehen, bestätigte Fahrten zuweisen.
 * Vertragspartner bleibt das Unternehmen (Angebote, Abrechnung mit dem Auftraggeber); Teamfahrer fahren nur. */
import { useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Chip, Empty, ErrorText, Field, HeaderSub, Info, Loading, Screen, Select, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { del, get, post, type Team, type TeamMember } from '@/lib/api';

const STATUS: Record<TeamMember['status'], { label: string; tone: 'green' | 'grey' | 'orange' | 'blue' }> = {
  ready: { label: 'Einsatzbereit', tone: 'green' }, selfie: { label: 'Selfie in Prüfung', tone: 'blue' }, documents: { label: 'Unterlagen fehlen', tone: 'orange' },
  pending: { label: 'In Prüfung', tone: 'blue' }, rejected: { label: 'Nicht bestätigt', tone: 'orange' }, suspended: { label: 'Gesperrt', tone: 'orange' },
};
const dateLabel = (d: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(d + 'T12:00:00'));
const inviteText = (company: string, code: string) =>
  `${company} lädt dich ein, als Kurier bei BringMove mitzufahren. Registriere dich als Kurier und gib diesen Einladungscode ein: ${code}`;

export default function TeamScreen() {
  const q = useQuery({ queryKey: ['team'], queryFn: () => get<Team>('/company/team') });
  const { run, busy, error } = useAction();
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const t = q.data;
  if (!t) return <Screen header={<HeaderSub title="Team" />}><Loading /></Screen>;

  const invite = async () => {
    const r = await run(() => post<{ code: string }>('/company/team/invites', { name: name.trim() }), { title: 'Einladung erstellt', text: 'Gib den Code an deinen Kurier weiter.' });
    if (r) { setFresh(r.code); setName(''); }
  };
  const share = (code: string) => {
    const message = inviteText(t.company, code);
    if (Platform.OS === 'web') (globalThis as any).navigator?.clipboard?.writeText?.(message);
    else Share.share({ message }).catch(() => {});
  };
  const ready = t.members.filter(m => m.status === 'ready');
  const options = [{ value: t.self.id, label: `${t.self.name} (Firmenkonto)` }, ...ready.map(m => ({ value: m.id, label: m.name }))];
  const assign = (oid: string, driverId: string) => run(() => post(`/orders/${oid}/assign`, { driverId }), { title: 'Kurier eingeteilt', text: 'Kurier und Kunde sind informiert.' });

  return (
    <Screen header={<HeaderSub title="Team" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ gap: 4 }}>
        <T w="bold" size={22} color={C.navy}>Dein Team</T>
        <T size={16}>Lade deine Kuriere ein und teile bestätigte Lieferfahrten auf. Angebote und Auszahlungen laufen weiter über {t.company}.</T>
      </View>
      <Info tone="grey">{`Pro Zeitfenster kannst du ${t.capacity} Lieferfahrt${t.capacity === 1 ? '' : 'en'} annehmen – eine für dich und eine für jeden einsatzbereiten Kurier.`}</Info>

      <T w="bold" size={18} color={C.navy}>Lieferfahrten zuweisen</T>
      {!t.rides.length ? <Empty icon="truck" title="Keine geplanten Lieferfahrten" text="Sobald ein Kunde ein Angebot von dir annimmt, kannst du die Lieferfahrt hier einem Kurier geben." />
        : t.rides.map(r => (
          <Card key={r.id} padded style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>{r.title}</T>
              <Chip label={r.status === 'confirmed' ? 'Geplant' : 'Unterwegs'} tone={r.status === 'confirmed' ? 'green' : 'blue'} />
            </View>
            <T size={14}>{`${dateLabel(r.date)}, ${r.slot} Uhr · ${r.from} → ${r.to}`}</T>
            {r.status === 'confirmed'
              ? <Select icon="user" label={`Kurier für „${r.title}“`} value={r.assignedTo?.id ?? t.self.id} options={options} onChange={v => assign(r.id, v)} />
              : <T size={14} color={C.muted}>{`Fährt: ${r.assignedTo?.name ?? t.self.name}`}</T>}
          </Card>
        ))}
      <ErrorText>{error}</ErrorText>

      <T w="bold" size={18} color={C.navy}>{`Kuriere (${t.members.length})`}</T>
      {!t.members.length && <T color={C.muted}>Noch keine Kuriere im Team.</T>}
      {t.members.map(m => (
        <Card key={m.id} padded style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>{m.name}</T><T size={13} color={C.muted}>{`${m.plate ?? 'Kein Kennzeichen'} · ${m.ridesDone} Lieferfahrt${m.ridesDone === 1 ? '' : 'en'} erledigt · ${m.ridesPlanned} geplant`}</T></View>
            <Chip label={STATUS[m.status]?.label ?? m.status} tone={STATUS[m.status]?.tone ?? 'grey'} />
          </View>
          {confirmRemove === m.id
            ? <View style={{ gap: 8 }}>
              <T size={14}>{`${m.name} aus dem Team nehmen? Geplante Lieferfahrten gehen an dich zurück.`}</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Abbrechen" kind="grey" onPress={() => setConfirmRemove(null)} style={{ flex: 1 }} />
                <Button label="Kurier entfernen" loading={busy} onPress={async () => { await run(() => del(`/company/team/members/${m.id}`), { title: 'Kurier entfernt' }); setConfirmRemove(null); }} style={{ flex: 1 }} />
              </View>
            </View>
            : <Pressable onPress={() => setConfirmRemove(m.id)} accessibilityRole="button" accessibilityLabel={`${m.name} entfernen`} style={{ alignSelf: 'flex-end' }}><T w="semibold" size={14} color={C.orange}>Aus dem Team nehmen</T></Pressable>}
        </Card>
      ))}

      <T w="bold" size={18} color={C.navy}>Kurier einladen</T>
      <Field icon="user" label="Name des Kuriers" value={name} onChangeText={setName} autoCapitalize="words" />
      <Button label="Einladungscode erstellen" kind="outline" loading={busy} why="Gib zuerst den Namen ein." disabled={name.trim().length < 2} onPress={invite} />
      {fresh && <Card padded style={{ gap: 8, borderColor: C.blue, borderWidth: 2 }}>
        <T size={14}>Einladungscode</T>
        <T w="extrabold" size={30} color={C.navy} style={{ letterSpacing: 3 }} accessibilityLabel={`Einladungscode ${fresh}`}>{fresh}</T>
        <T size={14}>Dein Kurier registriert sich als Kurier und gibt den Code unter Profil → „Einladungscode eingeben“ ein. Danach durchläuft er die normale Prüfung.</T>
        <Button label={Platform.OS === 'web' ? 'Einladungstext kopieren' : 'Einladung teilen'} onPress={() => share(fresh)} />
      </Card>}
      {!!t.invites.length && <>
        <T w="semibold" size={15} color={C.navy}>Offene Einladungen</T>
        {t.invites.map(i => (
          <Card key={i.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }}>
            <View style={{ flex: 1 }}><T w="semibold">{i.name}</T><T size={13} color={C.muted}>{`Code ${i.code}`}</T></View>
            <Pressable onPress={() => share(i.code)} accessibilityRole="button" accessibilityLabel={`Einladung ${i.name} teilen`} style={{ padding: 6 }}><T w="semibold" size={14} color={C.blue}>Teilen</T></Pressable>
            <Pressable onPress={() => run(() => del(`/company/team/invites/${i.code}`), { title: 'Einladung zurückgezogen' })} accessibilityRole="button" accessibilityLabel={`Einladung ${i.name} zurückziehen`} style={{ padding: 6 }}><T w="semibold" size={14} color={C.orange}>Zurückziehen</T></Pressable>
          </Card>
        ))}
      </>}
    </Screen>
  );
}
