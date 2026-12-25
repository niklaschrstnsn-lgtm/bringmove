/* Gruppen für Orte und Hochschulen (Backend: groups.ts, docs/GRUPPEN.md) */
import { useSyncExternalStore } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get, isDemo } from '@/lib/api';
import { queryClient, useSession } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { easy, watchEasy } from '@/lib/theme';

/** In Demo und Entwicklung an (zum Nachstellen von „noch aus“: bringmove.preview.groups = 0), live nur mit GROUPS=on (meta.groups). Nicht für Geschäftskonten */
const live = (meta?: { groups?: boolean }) => {
  if (!isDemo() && !__DEV__) return meta?.groups === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.groups') !== '0'; } catch { return true; }
};
export const groupsLive = () => live(queryClient.getQueryData<{ groups?: boolean }>(['meta']));
export function useGroupsLive() {
  const { me } = useSession(), meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ groups?: boolean }>('/meta'), staleTime: 3600_000 });
  return live(meta.data) && !me?.shopAccount;
}

/** Leiste der Kunden mit „Community“ und rundem Plus (nicht in der einfachen Ansicht, nicht mit Marktplatz) */
export function useCommunityBar() {
  const { me } = useSession(), live = useGroupsLive(), big = useSyncExternalStore(watchEasy, () => easy.on, () => false);
  return live && me?.role === 'customer' && !big && !marketLive();
}

export type Group = { id: string; name: string; kind: 'place' | 'campus'; about: string; cover: string; coverUrl: string | null; join: 'open' | 'request'; members: number; state: 'active' | 'pending' | null; admin: boolean; waiting: number };
export type GroupPerson = { id: string; name: string; admin: boolean; initials: string; avatarUrl: string | null };
export type GroupPost = { id: string; kind: string; title: string; topic: string; photos: string[]; likes: number; liked: boolean; text: string; at: number; replies: number; mine: boolean; canDelete: boolean; author: GroupPerson; place: string; near: boolean };
/** Beitrag mit seiner Gruppe (Bereich Community, eigene Beiträge, einzelner Beitrag). member = selbst in der Gruppe */
export type FeedPost = GroupPost & { group: { id: string; name: string }; member: boolean };
export type GroupReply = { id: string; text: string; at: number; mine: boolean; canDelete: boolean; author: GroupPerson };
export type PostKind = 'offer' | 'wanted' | 'gift' | 'help';
export const MAX_PHOTOS = 5, TITLE_MAX = 80, TEXT_MAX = 500;
export const KINDS: { value: PostKind; label: string; title: string; hint: string }[] = [
  { value: 'offer', label: 'Angebot', title: 'z. B. Platz im Transporter am Samstag', hint: 'Zum Beispiel: Ich fahre am Samstag zum Möbelhaus und habe noch Platz im Transporter.' },
  { value: 'wanted', label: 'Gesuch', title: 'z. B. Schreibtisch gesucht', hint: 'Zum Beispiel: Ich suche einen Schreibtisch, höchstens 1,20 Meter breit.' },
  { value: 'gift', label: 'Verschenken', title: 'z. B. Schreibtisch zu verschenken', hint: 'Zum Beispiel: Ich verschenke einen Schreibtisch. Er ist zerlegt und passt in ein Auto.' },
  { value: 'help', label: 'Hilfe', title: 'z. B. Umzugshilfe am 1. März', hint: 'Zum Beispiel: Ich ziehe am 1. März um und suche zwei Leute, die beim Tragen helfen.' },
];
/** Etikett am Beitrag */
export const KIND_TAG: Record<string, { label: string; bg: string; color: string }> = { wanted: { label: 'Gesucht', bg: '#CFF6D4', color: '#176B30' }, gift: { label: 'Zu verschenken', bg: '#E2ECFE', color: '#0A3FC4' }, offer: { label: 'Angebot', bg: '#E2ECFE', color: '#0A3FC4' }, help: { label: 'Hilfe', bg: '#FDEBD7', color: '#8A4306' } };
/** Kategorie, freiwillig. Die ersten drei gab es anfangs als Art des Beitrags */
export const TOPICS: { value: string; label: string }[] = [
  { value: '', label: 'Keine Kategorie' }, { value: 'transport', label: 'Gemeinsam transportieren' }, { value: 'moving', label: 'Umzugshilfe' }, { value: 'ride', label: 'Fahrt teilen' }, { value: 'furniture', label: 'Möbel' }, { value: 'household', label: 'Haushalt' },
  { value: 'electronics', label: 'Elektronik' }, { value: 'bike', label: 'Fahrrad' }, { value: 'clothes', label: 'Kleidung' }, { value: 'kids', label: 'Kinder' }, { value: 'study', label: 'Studium' }, { value: 'other', label: 'Sonstiges' },
];
export const topicLabel = (t: string) => (t ? TOPICS.find(x => x.value === t)?.label ?? '' : '');
/** Auch Beiträge aus der ersten Fassung (transport, moving, ride, general) bekommen eine Bezeichnung */
export const kindLabel = (k: string) => KINDS.find(x => x.value === k)?.label ?? (topicLabel(k) || 'Allgemein');
/** Mitgelieferte Titelbilder (backend/src/groups.ts, PRESETS). Admins können ein eigenes Foto nehmen */
export const COVERS: Record<string, { label: string; image: ImageSourcePropType }> = {
  schloss: { label: 'Schloss', image: require('@/assets/images/gruppen/schloss.jpg') }, verschenken: { label: 'Möbel und Kartons', image: require('@/assets/images/gruppen/verschenken.jpg') },
  buecher: { label: 'Bücher', image: require('@/assets/images/gruppen/buecher.jpg') }, schreibtisch: { label: 'Schreibtisch', image: require('@/assets/images/gruppen/schreibtisch.jpg') }, cafe: { label: 'Café', image: require('@/assets/images/gruppen/cafe.jpg') },
  strasse: { label: 'Straße', image: require('@/assets/images/gruppen/strasse.jpg') }, laeden: { label: 'Läden', image: require('@/assets/images/gruppen/laeden.jpg') }, fahrrad: { label: 'Fahrrad', image: require('@/assets/images/gruppen/fahrrad.jpg') },
  unterwegs: { label: 'Zu Fuß unterwegs', image: require('@/assets/images/gruppen/unterwegs.jpg') }, transport: { label: 'Transporter', image: require('@/assets/images/gruppen/transport.jpg') },
};
export const coverOf = (g: { cover: string; coverUrl: string | null }): ImageSourcePropType => (g.coverUrl ? { uri: g.coverUrl } : (COVERS[g.cover] ?? COVERS.strasse!).image);
/** Suche ohne Rücksicht auf Groß- und Kleinschreibung, in Name und Beschreibung */
export const matches = (g: Group, q: string) => { const t = `${g.name} ${g.about}`.toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => t.includes(w)); };
export const RULES = [
  'Seid freundlich und helft euch gegenseitig.',
  'Schreibt keine Adressen, Telefonnummern oder Links in die Gruppe. Dafür gibt es private Nachrichten.',
  'Bietet hier keine bezahlten Lieferungen an. Dafür gibt es Aufträge bei BringMove.',
  'Fotografiert nur den Gegenstand, keine Personen, Hausnummern oder Kennzeichen.',
  'Mitfahrten sprecht ihr privat untereinander ab. BringMove selbst fährt keine Personen.',
  'Meldet Beiträge, die nicht in Ordnung sind. Unser Team schaut sie sich an.',
];
export const memberText = (n: number) => (n === 0 ? 'Noch keine Mitglieder' : n === 1 ? '1 Mitglied' : `${n} Mitglieder`);
export const replyText = (n: number) => (n === 0 ? 'Antworten' : n === 1 ? '1 Antwort' : `${n} Antworten`);
export const likeText = (n: number) => (n === 0 ? 'Gefällt mir' : `Gefällt mir · ${n}`);

/* ---------- Bereich Community ---------- */
/** Orte für Beiträge mit ungefährem Mittelpunkt (gleiche Liste wie backend/src/domain.ts, DISTRICTS) */
const SPOTS: [string, number, number][] = [['Darmstadt-Mitte', 49.8728, 8.6512], ['Darmstadt-Bessungen', 49.8597, 8.6533], ['Darmstadt-Ost', 49.8711, 8.6772], ['Darmstadt-Kranichstein', 49.8986, 8.6764], ['Darmstadt-Arheilgen', 49.9161, 8.645], ['Darmstadt-Nord', 49.889, 8.642], ['Darmstadt-West', 49.868, 8.625], ['Darmstadt-Eberstadt', 49.817, 8.635], ['Griesheim', 49.8634, 8.565], ['Pfungstadt', 49.8056, 8.6036]];
export const PLACES = ['Darmstadt', ...SPOTS.map(s => s[0])];
export const ALL_PLACES = 'Darmstadt und Umgebung';
/** Nächster Ort zur Position. Weiter als 12 km weg: null. Rechnet nur auf dem Gerät */
export function nearestPlace(lat: number, lng: number): string | null {
  const km = ([, a, b]: [string, number, number]) => Math.hypot((lat - a) * 111, (lng - b) * 72), best = SPOTS.reduce((x, y) => (km(y) < km(x) ? y : x));
  return km(best) <= 12 ? best[0] : null;
}
export type Feed = 'gift' | 'trade' | 'help' | 'mine';
export const FEEDS: Record<Feed, { title: string; kind: PostKind; empty: string }> = {
  gift: { title: 'Verschenken', kind: 'gift', empty: 'Gerade verschenkt niemand etwas.' }, trade: { title: 'Kaufen & Verkaufen', kind: 'offer', empty: 'Gerade gibt es keine Angebote und Gesuche.' },
  help: { title: 'Hilfe & Unterstützung', kind: 'help', empty: 'Gerade sucht niemand Hilfe.' }, mine: { title: 'Meine Beiträge', kind: 'offer', empty: 'Du hast noch nichts geschrieben.' },
};
/** Gewählter Ort im Bereich Community („“ = alle), gilt bis zum Schließen der App */
let place = '';
const watchers = new Set<() => void>();
export const setPlace = (p: string) => { place = p; watchers.forEach(f => f()); };
export const usePlace = () => useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => place, () => '');
/** Größte zuerst; die Gruppe zum gewählten Ort steht ganz oben */
export const popular = (list: Group[], at: string) => { const word = at.split('-').pop()!.toLowerCase(), near = (g: Group) => (at && g.name.toLowerCase().includes(word) ? 1 : 0); return [...list].sort((a, b) => near(b) - near(a) || b.members - a.members); };
