/* Die eine Leiste der Startseite (Vorlage des Eigentümers, 31.12.2026): schreiben, sprechen oder fotografieren, die App findet den Weg.
 * Ohne KI: Anzeigen-Link und Transport → Anfrage, „Suche …“ → echte Treffer, Handwerker → Helfer, Notfall und Verbotenes → feste Antwort.
 * Ganze Sätze gehen in den KI-Chat, aber nur, wenn die KI eingeschaltet ist. Die Kamera gibt es nur, wenn Fotos für die KI möglich sind. */
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AlarmNote } from './AiFill';
import { HitList } from './HitList';
import { homeCard } from './HomeHero';
import { MicButton } from './MicButton';
import { useReducedMotion } from './anim';
import { Button, Icon, LinkBtn, Sheet, T } from './ui';
import { type IconName } from './Icon';
import { splitAd } from '@/lib/adfill';
import { keepWish } from '@/lib/ai';
import { pointerFor, type Pointer } from '@/lib/pointer';
import { EasySheet } from './EasySwitch';
import { findIn, type Hit } from '@/lib/find';
import { useGroupsLive } from '@/lib/groups';
import { type Wanted } from '@/lib/kigespraech';
import { sitesLive } from '@/lib/local';
import { useMarketLive } from '@/lib/market';
import { useServicesLive } from '@/lib/services';
import { useSession } from '@/lib/session';
import { shopsLive } from '@/lib/shops';
import { useDictation } from '@/lib/speech';
import { C, F, line, paint } from '@/lib/theme';
import { routeOf } from '@/lib/wish';

/** Beispiel im leeren Feld, wie von Hand geschrieben (Wunsch Eigentümer 31.12.2026): Buchstabe für Buchstabe, kurz stehen lassen,
 *  wieder löschen, nächstes. Steht still, solange run false ist (dann der feste Text) */
function useTyped(words: string[], run: boolean) {
  const [at, setAt] = useState({ word: 0, n: 0, back: false });
  const word = words[at.word % words.length];
  useEffect(() => {
    if (!run) return;
    const full = !at.back && at.n >= word.length, empty = at.back && at.n <= 0;
    const t = setTimeout(() => setAt(a => full ? { ...a, back: true } : empty ? { word: a.word + 1, n: 0, back: false } : { ...a, n: a.n + (a.back ? -1 : 1) }),
      full ? 1600 : empty ? 350 : at.back ? 35 : 75);
    return () => clearTimeout(t);
  }, [run, at, word]);
  return run ? word.slice(0, at.n) : '';
}

type Shown = { say?: string; hits?: Hit[]; links?: { label: string; to: string }[]; transport?: string; alarm?: 'emergency' | 'fraud'; point?: Pointer };

export function OneBar({ onRequest }: { onRequest: (params?: { title?: string; art?: string; ad?: string }) => void }) {
  const { me } = useSession(), mic = useDictation(), { cancel } = mic;
  const [look, setLook] = useState(false);
  const [text, setText] = useState(''), [shown, setShown] = useState<Shown | null>(null), [busy, setBusy] = useState(false), [more, setMore] = useState(false), [here, setHere] = useState(true);
  const market = useMarketLive(), groups = useGroupsLive() && !!me, services = useServicesLive(), shops = shopsLive(), sites = sitesLive(), still = useReducedMotion();
  useFocusEffect(useCallback(() => { setHere(true); return () => { setHere(false); cancel(); }; }, [cancel])); // auf anderen Seiten tippt nichts weiter
  // Nur Beispiele zu Bereichen, die offen sind
  const examples = ['Transport für ein Sofa', 'Umzug nächste Woche', ...(market ? ['Suche ein Fahrrad'] : []), ...(shops || sites ? ['Blumenladen in der Nähe'] : []), ...(services ? ['Handwerker finden'] : [])];
  const typed = useTyped(examples, here && !still && !text && !mic.listening);
  if (!me) return null;
  const ki = !!me.ai?.available && me.ai.on, searchable = market || shops || sites;
  const chat = (wish: string) => { cancel(); keepWish(me.id, wish || null); setText(''); setShown(null); router.push('/customer/ki' as any); };
  const request = (title: string) => { setText(''); setShown(null); onRequest(title ? { title: title.slice(0, 80) } : undefined); };

  async function search(wanted: Wanted, transport?: string) {
    if (wanted.kind === 'helper') {
      if (services) { setText(''); router.push('/helfer/neu' as any); return; }
      setShown({ say: 'Helfer und Handwerker vermitteln wir noch nicht, der Bereich ist noch nicht offen.' }); return;
    }
    if (wanted.kind === 'thing' && !wanted.item) { setShown({ say: 'Wonach suchst du genau?' }); return; }
    setBusy(true); setShown(null);
    const hits = await findIn(wanted, { market, shops, sites, groups });
    setBusy(false);
    const what = wanted.kind === 'group' ? 'Gruppen' : `„${wanted.item}“`;
    setShown({ say: !hits ? 'Die Suche klappt gerade nicht. Versuch es bitte gleich noch einmal.' : hits.length ? `Das haben wir zu ${what} gefunden.` : `Zu ${what} finden wir gerade nichts.`, hits: hits ?? [], transport: transport ?? (wanted.kind === 'thing' ? wanted.item : undefined) });
  }
  function go(value: string) {
    const said = value.trim(); cancel();
    if (!said) { request(''); return; }
    const ad = splitAd(said);
    if (ad) { setText(''); setShown(null); onRequest({ ad: ad.url }); return; }
    const route = routeOf(said), point = route.to === 'stop' ? null : pointerFor(said, { services, market, talk: false, easy: true });
    if (point) { setShown({ say: point.say, point }); return; }
    if (route.to === 'stop') setShown({ say: route.way.say, alarm: route.way.alarm ? (route.way.kind === 'fraud' ? 'fraud' : 'emergency') : undefined, links: route.way.alarm ? [] : route.way.buttons.filter(b => !b.to.startsWith('/customer/anfrage')) });
    else if (route.to === 'search') void search(route.wanted);
    else if (route.to === 'transport') { if (ki && said.split(/\s+/).length > 3) chat(said); else request(route.title); }
    else if (route.sentence && ki) chat(said);
    else if (searchable) void search({ kind: 'thing', item: route.title }, route.title);
    else request(route.title);
  }
  const round = (label: string, icon: IconName, onPress: () => void, filled?: boolean) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? (pressed ? C.fillDark : C.fill) : pressed ? C.soft2 : 'transparent' })}>
    <Icon name={icon} size={filled ? 20 : 24} color={filled ? '#fff' : C.blue} /></Pressable>;

  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, ...homeCard, backgroundColor: C.float, borderRadius: 34, minHeight: 68, paddingLeft: 18, paddingRight: 8 }}>
      <Icon name="search" size={24} color={C.blue} />
      <TextInput value={text} onChangeText={t => { if (mic.listening) cancel(); setText(t); setShown(null); }} onSubmitEditing={() => go(text)} returnKeyType="go" maxLength={600} accessibilityLabel="Was brauchst du?"
        placeholder={mic.listening ? 'Ich höre zu …' : still ? 'z. B. Sofa, Umzug, Hilfe …' : typed} placeholderTextColor={C.muted}
        style={[{ flex: 1, minWidth: 0, marginLeft: 8, fontFamily: F.regular, fontSize: 16.5, color: C.ink, paddingVertical: 18 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      <View style={{ width: 1, height: 32, backgroundColor: C.line }} />
      <MicButton mic={mic} before={text} onText={setText} />
      {text.trim() ? round('Los', 'arrow', () => go(text), true)
        : !!me.ai?.photo && Platform.OS === 'web' ? round('Foto suchen', 'camera', () => { if (!ki) { router.push('/ki-hilfe' as any); return; } keepWish(me.id, null); router.push('/customer/ki?foto=1' as any); }) : null}
    </View>
    {!!mic.problem && <T size={13.5} color={C.red} accessibilityLiveRegion="polite">{mic.problem}</T>}

    {(busy || !!shown) && <View style={{ gap: 9 }} accessibilityLiveRegion="polite">
      {busy && <T size={14.5} color={C.muted}>Einen Moment …</T>}
      {!!shown?.say && <T size={15.5} color={C.navy}>{shown.say}</T>}
      {!!shown?.point?.label && <Button small label={shown.point.label} onPress={() => { if (shown.point!.action === 'easy') setLook(true); else router.push(shown.point!.to as any); }} />}
      {shown?.alarm && <AlarmNote kind={shown.alarm} />}
      {!!shown?.hits && <HitList hits={shown.hits} onOpen={to => router.push(to as any)} />}
      {shown?.links?.map(b => <Button key={b.to} small kind="outline" label={b.label} onPress={() => router.push(b.to as any)} />)}
      {!!shown?.transport && <Button small label={`Transport für „${shown.transport}“ anfragen`} onPress={() => request(shown.transport!)} />}
    </View>}

    {!shown && !busy && <Pressable onPress={() => setMore(true)} accessibilityRole="button" accessibilityLabel="Beispiele für deine Suche" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: paint('#EAF0FD'), borderWidth: 1, borderColor: line('#EAF0FD'), opacity: pressed ? 0.75 : 1 })}>
      <Icon name="help" size={28} color={C.blue} />
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={15.5} color={C.navy}>Beispiele für deine Suche:</T><T size={14} color={C.muted}>{examples.slice(0, 4).map(e => `„${e}“`).join(', ')} …</T></View>
      <Icon name="right" size={20} color={C.blue} />
    </Pressable>}

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22, rowGap: 4 }}>
      <LinkBtn label="Transport selbst anfragen" size={14.5} onPress={() => request(text.trim())} />
      {me.ai?.available && (ki ? <LinkBtn label="KI-Assistent fragen" size={14.5} onPress={() => chat(text.trim())} />
        : <LinkBtn label="KI-Assistent einschalten" size={14.5} onPress={() => router.push('/ki-hilfe' as any)} />)}
    </View>

    <EasySheet visible={look} onClose={() => setLook(false)} />
    <Sheet visible={more} onClose={() => setMore(false)} title="Beispiele">
      {examples.map(e => <Button key={e} small kind="outline" label={e} onPress={() => { setMore(false); setText(e); go(e); }} />)}
    </Sheet>
  </View>;
}
