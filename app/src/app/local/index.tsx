/* Meine Webseite: anlegen, Stand, Besucherzahlen, wichtigste Angaben. Bearbeitet wird in edit.tsx. */
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, CopyBtn, Empty, ErrorText, Field, HeaderSub, Info, LinkBtn, List, Loading, Row, Screen, Sheet, T, Toggle } from '@/components/ui';
import { ServerIcon } from '@/components/Icon';
import { LocalPreview } from '@/components/LocalPreview';
import { MissingList, PublishSheet } from '@/components/LocalPublish';
import { C, R } from '@/lib/theme';
import { del, get, isDemo, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useDesk } from '@/lib/desk';
import { useSession } from '@/lib/session';
import { isoToDmy } from '@/lib/format';
import { hoursLines } from '@/lib/shops';
import { useAdsLive } from '@/lib/ads';
import { NeedShopAccount } from '@/components/NeedShopAccount';
import { localLive, useSitesLive, setLocal, SOURCE, STATUS, TAPS, type LocalMine, type LocalSite, type LocalStats, type Part } from '@/lib/local';
import { HoldButton } from '@/components/Confirm';

const edit = (part?: Part) => router.push((part ? `/local/edit?part=${part}` : '/local/edit') as any);

function Create({ d }: { d: LocalMine }) {
  const desk = useDesk();
  const { run, busy, error } = useAction(), k = d.suggest, [branch, setBranch] = useState(k?.branch ?? ''), [name, setName] = useState(k?.name ?? ''), [zip, setZip] = useState(k?.zip ?? '');
  const go = async () => { const r = await run(() => post<LocalMine>('/local/mine', { branch, name, zip })); if (r) { setLocal(r); edit(); } };
  const sample = async () => { const r = await run(() => post<LocalMine>('/local/sample')); if (r) setLocal(r); };
  const intro = <>
    <T w="bold" size={22} color={C.navy}>Deine eigene Webseite, kostenlos</T>
    <T>Wähle deine Branche, das passende Design ist dann schon fertig. Texte, Fotos und Farben änderst du, wann du willst. Online geht die Seite erst, wenn du es bestätigst.</T>
  </>, branches = <>
    <T w="bold" size={16} color={C.navy} style={{ marginTop: 8 }}>Was für ein Geschäft hast du?</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{d.options.branches.map(b => { const c = d.options.palettes.find(p => p.id === b.palette)!, on = b.id === branch;
      return <Pressable key={b.id} onPress={() => setBranch(b.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={b.name} style={{ flexGrow: 1, flexBasis: 150, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, padding: 8, borderRadius: R.card, borderWidth: on ? 2 : 1, borderColor: on ? C.blue : C.lineStrong, margin: on ? 0 : 1 }}>
        <View style={{ width: 42, height: 42, borderRadius: R.field, backgroundColor: c.deep, alignItems: 'center', justifyContent: 'center' }}><ServerIcon name={b.icon} src={d.options.icons[b.icon]} size={23} color={c.on === '#FFFFFF' ? '#fff' : c.btn} /></View><T w="medium" size={14.5} color={C.navy} style={{ flex: 1 }}>{b.name.replace(/(geschäft|betrieb)/, '\u00AD$1')}</T></Pressable>; })}</View>
  </>, fields = <>
    <Field label="Name deines Geschäfts" value={name} onChangeText={setName} /><Field label="Postleitzahl" value={zip} onChangeText={v => setZip(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" />
    <ErrorText>{error}</ErrorText>
    <Button label="Seite anlegen" loading={busy} why={!branch ? 'Wähle zuerst deine Branche.' : name.trim().length < 2 ? 'Gib den Namen deines Geschäfts ein.' : 'Gib deine Postleitzahl ein.'} disabled={!branch || name.trim().length < 2 || zip.length !== 5} onPress={go} />
    {d.sample && <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginTop: 8, gap: 10 }}><T w="bold" size={16} color={C.navy}>Erst mal nur ausprobieren?</T><T color={C.muted}>Die Testseite „Blumenhaus Müller“ ist fertig ausgefüllt und frei erfunden. Du kannst daran alles ändern.</T><Button label="Testseite öffnen" kind="outline" disabled={busy} onPress={sample} /></View>}
  </>;
  return desk ? <View style={{ flexDirection: 'row', gap: 40 }}><View style={{ flex: 1, gap: 14 }}>{intro}{branches}</View><View style={{ width: 360, gap: 14 }}><T w="bold" size={16} color={C.navy} style={{ marginTop: 8 }}>Name und Ort</T>{fields}</View></View> : <>{intro}{branches}{fields}</>;
}

/** Besucher je Tag: eine Reihe, eine Farbe, die Zahl des gewählten Tages steht darüber */
function Days({ days }: { days: LocalStats['days'] }) {
  const [at, setAt] = useState<number | null>(null), max = Math.max(1, ...days.map(d => d.n)), d = at == null ? null : days[at];
  return <View style={{ gap: 6 }}>
    <T size={14} color={C.muted}>{d ? <><T w="semibold" size={14} color={C.navy}>{d.n} Besucher</T> am {isoToDmy(d.day)}</> : 'Besucher je Tag, tippe auf einen Balken'}</T>
    <View style={{ height: 96, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.lineStrong }}>{days.map((x, i) => <Pressable key={x.day} onPress={() => setAt(i)} onHoverIn={() => setAt(i)} onHoverOut={() => setAt(null)} accessibilityLabel={`${isoToDmy(x.day)}: ${x.n} Besucher`} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 1 }}>
      <View style={{ height: x.n ? Math.max(3, Math.round(90 * x.n / max)) : 0, backgroundColor: C.fill, opacity: at == null || at === i ? 1 : 0.45, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} /></Pressable>)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={13} color={C.muted}>{isoToDmy(days[0].day).slice(0, 6)}</T><T size={13} color={C.muted}>Heute</T></View>
  </View>;
}
/** Anteile als Balken, eine Farbe, die Zahl steht daneben */
function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return <View style={{ gap: 10 }}>{rows.map(([label, n]) => <View key={label} accessible accessibilityLabel={`${label}: ${n}`} style={{ gap: 4 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T size={14.5} style={{ flex: 1 }}>{label}</T><T w="semibold" size={14.5} color={C.navy}>{n}</T></View>
    <View style={{ height: 6, borderRadius: 3, backgroundColor: C.soft }}><View style={{ height: 6, borderRadius: 3, width: `${100 * n / max}%`, backgroundColor: C.fill }} /></View></View>)}</View>;
}
/** Zahlen in Echtzeit: Solange die Übersicht offen ist, werden sie alle 10 Sekunden neu geholt */
function Numbers({ s }: { s: LocalSite }) {
  const q = useQuery({ queryKey: ['local-stats'], queryFn: () => get<LocalStats>('/local/mine/stats'), refetchInterval: 10_000, initialData: s.stats }), st = q.data;
  const cell = (label: string, n: number, sub: string, i: number) => <View key={label} style={{ flex: 1, paddingLeft: i ? 14 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}><T size={14} color={C.muted}>{label}</T><T w="bold" size={24} color={C.navy}>{n}</T><T size={13} color={C.muted}>{sub}</T></View>;
  const taps = (Object.keys(TAPS) as (keyof typeof TAPS)[]).filter(k => st.taps[k]).map(k => [TAPS[k], st.taps[k]] as [string, number]);
  return <View style={{ gap: 16 }}>
    <View><T w="bold" size={17} color={C.navy}>Besucher</T>{s.test && <T size={14} color={C.muted}>Beispielzahlen der Testseite, letzte 30 Tage</T>}</View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite"><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: st.live ? C.greenDot : C.lineStrong }} />
      <View style={{ flex: 1 }}><T w="medium" color={C.navy}>{st.live ? `${st.live} ${st.live === 1 ? 'Aufruf' : 'Aufrufe'} in den letzten 30 Minuten` : 'Gerade schaut niemand vorbei'}</T><T size={13} color={C.muted}>{q.isError ? 'Keine Verbindung, wir versuchen es weiter' : `Stand ${new Date(st.at).toLocaleTimeString('de-DE')}, aktualisiert sich von allein`}</T></View></View>
    <View style={{ flexDirection: 'row', gap: 14 }}>{cell('Heute', st.today.visitors, 'Besucher', 0)}{cell('30 Tage', st.visitors.now, `davor ${st.visitors.before}`, 1)}{cell('Aufrufe', st.views.now, `davor ${st.views.before}`, 2)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}><T color={C.navy}>Follower in der App</T><T w="bold" color={C.navy}>{st.followers}</T></View>
    <Days days={st.days} />
    <View style={{ gap: 10 }}><T w="semibold" color={C.navy}>Woher sie kommen</T>{st.sources.length ? <Bars rows={st.sources.map(x => [SOURCE[x.id] ?? x.id, x.n])} /> : <T size={14} color={C.muted}>Sobald jemand deine Seite besucht, siehst du hier, ob er über Google, die App oder einen Link kam.</T>}</View>
    <View style={{ gap: 10 }}><T w="semibold" color={C.navy}>Was sie angetippt haben</T>{taps.length ? <Bars rows={taps} /> : <T size={14} color={C.muted}>Hier zählen wir, wie oft jemand auf Anrufen, Route, WhatsApp oder E-Mail tippt.</T>}</View>
    <T size={13} color={C.muted}>Jedes Gerät zählt einmal am Tag. Wer dich besucht, speichern wir nicht, deshalb stehen hier keine Namen. „Google“ zählt nur, wenn der Browser die Herkunft mitschickt.</T>
  </View>;
}
function Dashboard({ d }: { d: LocalMine }) {
  const ads = useAdsLive();
  const desk = useDesk();
  const s = d.site!, x = s.draft, st = STATUS[s.status], { run, busy, error } = useAction(), { showToast } = useSession(), [ask, setAsk] = useState(false), [kill, setKill] = useState(false);
  const pause = async (on: boolean) => { const r = await run(() => post<LocalMine>('/local/mine/pause', { paused: !on }), { title: on ? 'Deine Seite ist wieder online' : 'Deine Seite macht Pause' }); if (r) setLocal(r); };
  const remove = async () => { const r = await run(() => del<LocalMine>('/local/mine'), { title: 'Webseite gelöscht' }); if (r) { setKill(false); setLocal(r); } };
  const look = () => s.online && !isDemo() ? void Linking.openURL(s.url!) : router.push('/local/view' as any), lines = hoursLines(x.hours).filter(l => l.time !== 'Geschlossen');
  const page = <>
    {s.test && <Info icon="info" plain>Testseite: Das Geschäft und alle Angaben sind frei erfunden. Probier alles aus.</Info>}
    <Pressable onPress={() => edit()} accessibilityRole="button" accessibilityLabel="Webseite bearbeiten" style={{ borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' }}><View pointerEvents="none"><LocalPreview html={s.html} url={s.previewUrl} device="desktop" height={desk ? 440 : 230} /></View></Pressable>
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><T w="bold" size={20} color={C.navy}>{x.name}</T><Chip dot label={st.label} tone={st.tone} /></View>
      <T color={C.muted}>{s.test && s.status === 'live' ? 'So sieht es aus, wenn deine Seite online ist. Die Testseite selbst erscheint nicht bei Google.' : st.text}</T>{s.reason ? <T color={C.red}>{s.reason}</T> : null}
      {s.url && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}><T size={14} color={C.navySoft} selectable>{isDemo() ? s.url.replace('demo:', 'bringmove.de') : s.url.replace(/^https?:\/\//, '')}</T>{!isDemo() && <CopyBtn size={14} text={s.url} what="Adresse" onFail={() => showToast({ title: s.url! })} />}</View>}
    </View>
    <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Button label="Bearbeiten" icon="pencil" onPress={() => edit()} /></View><View style={{ flex: 1 }}><Button label="Ansehen" kind="outline" icon="eye" onPress={look} /></View></View>
  </>, todo = <>
    {s.changed && s.status !== 'hidden' && <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14 }}>{s.missing.length ? <><T w="bold" size={17} color={C.navy}>Das fehlt noch zum Veröffentlichen</T><MissingList site={s} onPart={edit} /></> : <><T>{s.publishedAt ? 'Du hast etwas geändert, das noch nicht online ist.' : 'Alles ausgefüllt. Schau dir die Seite noch einmal an und veröffentliche sie dann.'}</T><Button label={s.publishedAt ? 'Änderungen veröffentlichen' : 'Veröffentlichen'} kind="outline" onPress={() => setAsk(true)} /></>}</View>}
  </>, numbers = s.publishedAt && <>{ads && !desk && <List><Row icon="megaphone" label="Werbung in der App" onPress={() => router.push('/local/ads' as any)} /></List>}<View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 }}><Numbers s={s} /></View></>, more = <>
    <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14, gap: 4 }}><T w="bold" size={17} color={C.navy}>Deine wichtigsten Angaben</T><List>
      <Row icon="pin" label="Adresse" value={[x.contact.street, x.contact.city].filter(Boolean).join(', ') || 'Fehlt noch'} onPress={() => edit('contact')} /><Row icon="phone" label="Telefon" value={x.contact.phone || 'Fehlt noch'} onPress={() => edit('contact')} />
      <Row icon="clock" label="Öffnungszeiten" value={lines.length ? `${lines[0].days}, ${lines[0].time}` : 'Fehlen noch'} onPress={() => edit('hours')} /><Row icon="megaphone" label="Angebote und Neuigkeiten" value={String(x.offers.length)} onPress={() => edit('offers')} />
    </List></View>
    {s.publishedAt && s.status !== 'hidden' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14 }}><View style={{ flex: 1 }}><T w="medium" color={C.navy}>Seite ist sichtbar</T><T size={14} color={C.muted}>Zum Beispiel im Urlaub kurz ausschalten.</T></View><Toggle label="Seite ist sichtbar" value={!s.paused} onChange={on => void pause(on)} /></View>}
    <ErrorText>{error}</ErrorText><LinkBtn size={14} color={C.muted} label={s.test ? 'Testseite löschen' : 'Webseite löschen'} onPress={() => setKill(true)} />
  </>, sheets = <>
    <PublishSheet site={s} visible={ask} onClose={() => setAsk(false)} onPart={edit} />
    <Sheet visible={kill} onClose={() => setKill(false)} title={s.test ? 'Testseite löschen?' : 'Webseite löschen?'} actions={<><HoldButton label="Endgültig löschen" loading={busy} onConfirm={remove} /><Button label="Behalten" kind="outline" onPress={() => setKill(false)} /></>}><T>Die Seite, der Entwurf und die Besucherzahlen werden gelöscht. Das lässt sich nicht rückgängig machen.</T>{!s.test && <T color={C.muted}>Für eine Pause reicht der Schalter „Seite ist sichtbar“.</T>}</Sheet>
  </>;
  if (!desk) return <>{page}{todo}{numbers}{more}{sheets}</>;
  return <View style={{ flexDirection: 'row', gap: 40 }}><View style={{ flex: 1, gap: 14 }}>{page}{numbers}</View><View style={{ width: 380, gap: 18 }}>{todo}{more}
    <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14, gap: 4 }}><T w="medium" color={C.navy}>Auch unterwegs bearbeiten</T><T size={14} color={C.muted}>Wenn du magst, öffne am Handy bringmove.de/app und melde dich mit demselben Konto an. Nötig ist das nicht, am Computer geht alles.</T></View></View>{sheets}</View>;
}
export default function MyLocal() {
  const { token, me } = useSession(), open = useSitesLive(), on = token ? localLive() : open, q = useQuery({ queryKey: ['local'], queryFn: () => get<LocalMine>('/local/mine'), enabled: on && !!token });
  return <Screen wide header={<HeaderSub root title="Meine Webseite" />}>
    {!on ? <Empty icon="store" title="Eigene Webseite" text="Bald kannst du hier kostenlos eine Webseite für dein Geschäft bauen." />
      : !token ? <Empty icon="store" title="Eigene Webseite für dein Geschäft" text="Kostenlos und direkt hier im Browser, am Handy oder Computer."><Button label="Als Geschäft registrieren" onPress={() => router.replace('/register?role=shop&ziel=webseite' as any)} /><Button label="Anmelden" kind="outline" onPress={() => router.replace('/login?ziel=webseite' as any)} /></Empty>
      : q.data ? (q.data.site ? <Dashboard d={q.data} /> : me && !me.shopAccount ? <NeedShopAccount what="eine Webseite" /> : <Create d={q.data} />) : q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />}
  </Screen>;
}
