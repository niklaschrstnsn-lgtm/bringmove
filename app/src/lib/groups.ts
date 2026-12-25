/* Gruppen für Orte und Hochschulen (Backend: groups.ts, docs/GRUPPEN.md) */
import { useQuery } from '@tanstack/react-query';
import { get, isDemo } from '@/lib/api';
import { queryClient, useSession } from '@/lib/session';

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

export type Group = { id: string; name: string; kind: 'place' | 'campus'; about: string; join: 'open' | 'request'; members: number; state: 'active' | 'pending' | null; admin: boolean; waiting: number };
export type GroupPerson = { id: string; name: string; admin: boolean; initials: string; avatarUrl: string | null };
export type GroupPost = { id: string; kind: PostKind; text: string; at: number; replies: number; mine: boolean; canDelete: boolean; author: GroupPerson };
export type GroupReply = { id: string; text: string; at: number; mine: boolean; canDelete: boolean; author: GroupPerson };
export type PostKind = 'transport' | 'moving' | 'ride' | 'general';
export const KINDS: { value: PostKind; label: string; hint: string }[] = [
  { value: 'transport', label: 'Gemeinsam transportieren', hint: 'Zum Beispiel: Ich fahre am Samstag zum Möbelhaus und habe noch Platz im Transporter.' },
  { value: 'moving', label: 'Umzugshilfe', hint: 'Zum Beispiel: Ich ziehe am 1. März nach Bessungen und suche zwei Leute, die beim Tragen helfen.' },
  { value: 'ride', label: 'Fahrt teilen', hint: 'Zum Beispiel: Ich fahre freitags um 16 Uhr nach Frankfurt und nehme jemanden mit.' },
  { value: 'general', label: 'Allgemein', hint: 'Zum Beispiel: Wo gibt es günstige Umzugskartons?' },
];
export const kindLabel = (k: PostKind) => KINDS.find(x => x.value === k)?.label ?? 'Allgemein';
export const RULES = [
  'Seid freundlich und helft euch gegenseitig.',
  'Schreibt keine Adressen, Telefonnummern oder Links in die Gruppe.',
  'Bietet hier keine bezahlten Lieferungen an. Dafür gibt es Aufträge bei BringMove.',
  'Mitfahrten sprecht ihr privat untereinander ab. BringMove selbst fährt keine Personen.',
  'Meldet Beiträge, die nicht in Ordnung sind. Unser Team schaut sie sich an.',
];
export const memberText = (n: number) => (n === 0 ? 'Noch keine Mitglieder' : n === 1 ? '1 Mitglied' : `${n} Mitglieder`);
export const replyText = (n: number) => (n === 0 ? 'Antworten' : n === 1 ? '1 Antwort' : `${n} Antworten`);
