/* Editor der eigenen Webseite: links die Bereiche, rechts die Seite, wie Besucher sie sehen. Am Handy umschaltbar. Speichert von allein, online geht nichts. */
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Loading, Screen, Segmented, T, ToastView, Toggle } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { FORMS, SectionTitle, Tool, type FormProps } from '@/components/LocalForms';
import { LocalPreview } from '@/components/LocalPreview';
import { PublishSheet } from '@/components/LocalPublish';
import { C } from '@/lib/theme';
import { get, put } from '@/lib/api';
import { localLive, move, setLocal, type LocalDoc, type LocalMine, type Part } from '@/lib/local';

const ICON: Record<Part, IconName> = { top: 'image', design: 'sliders', about: 'user', hours: 'clock', contact: 'pin', services: 'wrench', highlights: 'star', offers: 'megaphone', gallery: 'camera', social: 'heart', legal: 'doc', google: 'search' };
const NAME = { top: 'Name, Logo und Titelbild', design: 'Farben und Aufbau', legal: 'Impressum', google: 'So findet dich Google' } as const;

function PartRow({ icon, label, sub, onPress, children, first }: { icon: IconName; label: string; sub?: string; onPress: () => void; children?: React.ReactNode; first?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} bearbeiten`} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, opacity: pressed ? 0.6 : 1 })}><Icon name={icon} size={20} color={C.blue} /><View style={{ flex: 1 }}><T w="medium" color={C.navy}>{label}</T>{sub ? <T size={13} color={C.muted}>{sub}</T> : null}</View>{!children && <Icon name="right" size={18} color={C.navySoft} />}</Pressable>{children}
  </View>;
}
function Editor({ data, start }: { data: LocalMine; start: Part | null }) {
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions(), wide = width >= 1000, site = data.site!, o = data.options;
  const [doc, setDoc] = useState<LocalDoc>(site.draft), [part, setPart] = useState<Part | null>(start), [state, setState] = useState<'saved' | 'busy' | 'error'>('saved'), [fail, setFail] = useState(''), [local, setLocalImg] = useState<Record<string, string>>({});
  const [view, setView] = useState<'edit' | 'page'>('edit'), [device, setDevice] = useState<'phone' | 'desktop'>(wide ? 'desktop' : 'phone'), [ask, setAsk] = useState(false), form = useRef<any>(null);
  /* Speichern: kurz nach der letzten Eingabe, immer nur eine Anfrage gleichzeitig, die letzte Fassung gewinnt */
  const latest = useRef(doc), dirty = useRef(false), running = useRef<Promise<void> | null>(null), timer = useRef<any>(null);
  const flush = async (): Promise<void> => { clearTimeout(timer.current); if (running.current) await running.current; if (!dirty.current) return;
    dirty.current = false; setState('busy');
    running.current = put<LocalMine>('/local/mine', { doc: latest.current }).then(r => { setLocal(r); if (!dirty.current) setState('saved'); }, e => { dirty.current = true; setFail(e instanceof Error ? e.message : ''); setState('error'); }).finally(() => { running.current = null; });
    await running.current; };
  const set = (p: Partial<LocalDoc>) => { const n = { ...latest.current, ...p }; latest.current = n; dirty.current = true; setDoc(n); setState('busy'); clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), 600); };
  useEffect(() => () => { void flush(); }, []);
  const open = (p: Part | null) => { setPart(p); setView('edit'); form.current?.scrollTo({ y: 0, animated: false }); }, onDrag = (i: number, by: -1 | 1) => set({ sections: move(doc.sections, i, by) });
  const props: FormProps = { doc, o, issues: site.issues, img: id => id ? local[id] ?? site.images[id] ?? null : null, addImg: (id, url) => setLocalImg(l => ({ ...l, [id]: url })), set };
  const name = (p: Part) => p in NAME ? NAME[p as keyof typeof NAME] : o.sections[p as keyof typeof o.sections].name, Form = part ? FORMS[part] : null, back = () => part ? open(null) : router.canGoBack() ? router.back() : router.replace('/local' as any);
  const count: Partial<Record<Part, number>> = { services: doc.services.length, highlights: doc.highlights.length, offers: doc.offers.length, gallery: doc.gallery.length };
  const publish = async () => { await flush(); if (!dirty.current) setAsk(true); };
  const status = <T size={13} color={state === 'error' ? C.red : C.muted} accessibilityLiveRegion="polite">{state === 'busy' ? 'Speichert …' : state === 'error' ? fail || 'Nicht gespeichert' : 'Entwurf gespeichert'}</T>;
  const button = <Button small={wide} label={site.changed || !site.publishedAt ? 'Veröffentlichen' : 'Alles veröffentlicht'} disabled={!site.changed && !!site.publishedAt && state === 'saved'} onPress={() => void publish()} />;
  const panel = <ScrollView ref={form} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
    {part && Form ? <><Pressable onPress={() => open(null)} accessibilityRole="button" accessibilityLabel="Zurück zur Übersicht" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}><Icon name="back" size={20} /><T w="bold" size={18} color={C.navy}>{name(part)}</T></Pressable>
      <Form key={part} {...props} /><SectionTitle {...props} part={part} />
    </> : <>
      <View><PartRow first icon={ICON.top} label={NAME.top} onPress={() => open('top')} /><PartRow icon={ICON.design} label={NAME.design} sub={o.branches.find(b => b.id === doc.branch)?.name} onPress={() => open('design')} /></View>
      <View><T w="bold" size={16} color={C.navy}>Abschnitte</T><T size={14} color={C.muted}>Mit den Pfeilen verschieben, mit dem Schalter ein- und ausblenden.</T></View>
      <View>{doc.sections.map((s, i) => <PartRow key={s.id} first={!i} icon={ICON[s.id]} label={o.sections[s.id].name} sub={count[s.id] != null ? (count[s.id] ? `${count[s.id]} ${count[s.id] === 1 ? 'Eintrag' : 'Einträge'}` : 'Noch leer') : undefined} onPress={() => open(s.id)}>
        <Tool icon="up" label={`${o.sections[s.id].name} nach oben`} off={!i} onPress={() => onDrag(i, -1)} /><Tool icon="down" label={`${o.sections[s.id].name} nach unten`} off={i === doc.sections.length - 1} onPress={() => onDrag(i, 1)} />
        <Toggle label={`${o.sections[s.id].name} anzeigen`} value={s.on} onChange={on => set({ sections: doc.sections.map(x => x.id === s.id ? { ...x, on } : x) })} /></PartRow>)}</View>
      <View><T w="bold" size={16} color={C.navy}>Pflichtangaben und Google</T><PartRow first icon={ICON.legal} label={NAME.legal} onPress={() => open('legal')} /><PartRow icon={ICON.google} label={NAME.google} onPress={() => open('google')} /></View>
    </>}
  </ScrollView>;
  const devices = <Segmented value={device} onChange={setDevice} options={[{ value: 'desktop', label: 'Computer' }, { value: 'phone', label: 'Handy' }]} />;
  const preview = <LocalPreview html={site.html} url={site.previewUrl} device={device} part={part} onPart={open} scrollKey={view} />;
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.white }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: C.line }}>{wide ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, height: 64, paddingHorizontal: 20 }}>
      <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/local' as any)} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={24} /></Pressable>
      <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{doc.name || 'Meine Webseite'}</T>{status}</View><View style={{ width: 230 }}>{devices}</View><View style={{ width: 200 }}>{button}</View>
    </View> : <HeaderSub title="Webseite bearbeiten" onBack={back} />}</View>
    {site.test && <View style={{ backgroundColor: C.amberBg, paddingHorizontal: 20, paddingVertical: 8 }}><T size={14} color="#5C4100" center>Testseite zum Ausprobieren. Du kannst alles ändern, nichts davon ist echt.</T></View>}
    {wide ? <View style={{ flex: 1, flexDirection: 'row' }}><View style={{ width: 420, borderRightWidth: 1, borderRightColor: C.line }}>{panel}</View><View style={{ flex: 1, backgroundColor: C.greyBg, padding: 20, paddingBottom: 0 }}>{preview}</View></View>
      : <><View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 6 }}><Segmented value={view} onChange={v => { void flush(); setView(v); }} options={[{ value: 'edit', label: 'Bearbeiten' }, { value: 'page', label: 'Vorschau' }]} /></View>
        <View style={{ flex: 1, display: view === 'edit' ? 'flex' : 'none' }}>{panel}</View>{view === 'page' && <View style={{ flex: 1, paddingTop: 10, backgroundColor: C.greyBg }}>{preview}</View>}
        <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 + insets.bottom, gap: 6 }}><View style={{ alignItems: 'center' }}>{status}</View>{button}</View></>}
    <ToastView footer={!wide} />
    <PublishSheet site={site} visible={ask} onClose={() => setAsk(false)} onPart={open} />
  </KeyboardAvoidingView>;
}
export default function EditLocal() {
  const p = useLocalSearchParams<{ part?: string }>().part, q = useQuery({ queryKey: ['local'], queryFn: () => get<LocalMine>('/local/mine'), enabled: localLive() });
  if (q.data?.site) return <Editor data={q.data} start={p && p in FORMS ? p as Part : null} />;
  return <Screen header={<HeaderSub title="Webseite bearbeiten" />}>{q.isLoading ? <Loading /> : <Empty icon="store" title="Noch keine Webseite" text="Leg zuerst eine Seite an."><Button label="Zur Übersicht" onPress={() => router.replace('/local' as any)} /></Empty>}</Screen>;
}
