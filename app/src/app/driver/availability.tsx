/* Verfügbarkeit: wann der Fahrer fährt (Wochentag × Zeitfenster) und Abwesenheit (Urlaub, Pause).
 * Anfragen und Mitteilungen kommen nur zu diesen Zeiten; Direktbuchungen über Festpreis-Angebote ebenso. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ErrorText, HeaderSub, Info, Loading, Radio, Screen, Select, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { get, patch } from '@/lib/api';
import { addDays, isoDate, type Schedule } from '@/lib/format';

type AvailabilityInfo = Schedule & { summary: string; awayToday: boolean; slots: string[]; weekdays: { n: number; name: string }[] };

const PRESETS: { label: string; days: number[]; from: number; to: number }[] = [
  { label: 'Werktags tagsüber', days: [1, 2, 3, 4, 5], from: 0, to: 4 },
  { label: 'Abends', days: [1, 2, 3, 4, 5], from: 4, to: 6 },
  { label: 'Wochenende', days: [6, 7], from: 0, to: 6 },
];

export default function AvailabilityScreen() {
  const q = useQuery({ queryKey: ['driverAvailability'], queryFn: () => get<AvailabilityInfo>('/driver/availability') });
  if (!q.data) return <Screen header={<HeaderSub title="Verfügbarkeit" />}><Loading /></Screen>;
  return <AvailabilityForm a={q.data} />;
}

const dateLabel = (d: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(d + 'T12:00:00'));

function AvailabilityForm({ a }: { a: AvailabilityInfo }) {
  const { run, done, busy, error } = useAction();
  const [limited, setLimited] = useState(a.limited);
  const [days, setDays] = useState<Record<string, string[]>>(a.days);
  const today = isoDate();
  const [away, setAway] = useState(!!a.awayUntil && a.awayUntil >= today);
  const [from, setFrom] = useState(a.awayFrom && a.awayFrom >= today ? a.awayFrom : today);
  const [until, setUntil] = useState(a.awayUntil && a.awayUntil >= today ? a.awayUntil : addDays(today, 7));
  const dates = Array.from({ length: 90 }, (_, i) => addDays(today, i));
  const has = (n: number, s: string) => days[String(n)]?.includes(s) ?? false;
  const toggle = (n: number, s: string) => setDays(x => {
    const cur = x[String(n)] ?? [];
    return { ...x, [String(n)]: cur.includes(s) ? cur.filter(y => y !== s) : a.slots.filter(y => y === s || cur.includes(y)) };
  });
  const dayAll = (n: number) => setDays(x => ({ ...x, [String(n)]: (x[String(n)]?.length ?? 0) === a.slots.length ? [] : [...a.slots] }));
  const preset = (p: typeof PRESETS[number]) => setDays(x => {
    const next = { ...x };
    for (const n of p.days) { const cur = next[String(n)] ?? []; const add = a.slots.slice(p.from, p.to); next[String(n)] = a.slots.filter(s => cur.includes(s) || add.includes(s)); }
    return next;
  });
  const count = Object.values(days).reduce((n, s) => n + s.length, 0);
  const save = async () => {
    const body = { limited, days, awayFrom: away ? from : null, awayUntil: away ? until : null };
    const res = await run(() => patch<AvailabilityInfo>('/driver/availability', body), { title: 'Verfügbarkeit gespeichert', text: limited ? 'Du bekommst Anfragen nur zu deinen Zeiten.' : 'Du bekommst Anfragen zu allen Zeiten.', tick: true });
    if (res) router.back();
  };
  return (
    <Screen header={<HeaderSub title="Verfügbarkeit" />} footer={<>{limited && !count && <T size={13.5} color={C.muted} center>Wähle mindestens ein Zeitfenster.</T>}<Button label="Speichern" loading={busy} done={done} onPress={save} disabled={limited && !count} /></>}>
      <View style={{ gap: 4 }}><T w="bold" size={22} color={C.navy}>Wann fährst du?</T><T size={16}>Du bekommst nur Anfragen, deren Abholzeit zu deinen Zeiten passt. Unter „Alle Aufträge“ siehst du trotzdem alles.</T></View>
      <Radio label="Immer verfügbar" on={!limited} onPress={() => setLimited(false)} />
      <Radio label="Nur zu festen Zeiten" on={limited} onPress={() => setLimited(true)} />
      {limited && <>
        <T size={13} color={C.muted}>Schnell auswählen</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map(p => <Pressable key={p.label} onPress={() => preset(p)} accessibilityRole="button" style={{ borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 }}><T w="medium" color={C.blue}>+ {p.label}</T></Pressable>)}
          <Pressable onPress={() => setDays({})} accessibilityRole="button" style={{ borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 }}><T w="medium" color={C.muted}>Leeren</T></Pressable>
        </View>
        {a.weekdays.map(w => (
          <View key={w.n} style={{ gap: 6 }}>
            <Pressable onPress={() => dayAll(w.n)} accessibilityRole="button" accessibilityLabel={`${w.name} ganz`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 }}>
              <T w="bold" color={C.navy}>{w.name}</T><T size={13} color={C.blue}>{(days[String(w.n)]?.length ?? 0) === a.slots.length ? 'Keine' : 'Ganzer Tag'}</T>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {a.slots.map(s => {
                const on = has(w.n, s);
                return <Pressable key={s} onPress={() => toggle(w.n, s)} accessibilityRole="button" accessibilityLabel={`${w.name} ${s}`} accessibilityState={{ selected: on }}
                  style={{ borderRadius: 16, borderWidth: 1, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.blue : C.white, paddingHorizontal: 10, minHeight: 40, justifyContent: 'center' }}>
                  <T size={13} w="medium" color={on ? '#fff' : C.ink}>{s.replace(/:00/g, '')}</T></Pressable>;
              })}
            </View>
          </View>
        ))}
        {!away && <ErrorText>{error}</ErrorText>}
        {!count && <Info icon="alert">Wähle mindestens ein Zeitfenster – oder stell auf „Immer verfügbar“.</Info>}
      </>}
      <T w="bold" size={16} color={C.navy}>Abwesenheit</T>
      <Check on={away} onPress={() => setAway(!away)} label="Ich bin eine Zeit lang nicht da (Urlaub, Pause)" />
      {away && <>
        <Select icon="cal" label="Ab" value={from} onChange={v => { setFrom(v); if (until < v) setUntil(v); }} options={dates.map(d => ({ value: d, label: dateLabel(d) }))} />
        <Select icon="cal" label="Bis einschließlich" value={until} onChange={setUntil} options={dates.filter(d => d >= from).map(d => ({ value: d, label: dateLabel(d) }))} />
        <ErrorText>{error}</ErrorText>
        <Info tone="grey">In dieser Zeit bekommst du keine neuen Anfragen, und deine Festpreis-Angebote sind nicht buchbar. Bereits angenommene Aufträge bleiben bestehen.</Info>
      </>}
    </Screen>
  );
}
