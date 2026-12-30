/* Helfer & Handwerker (Backend: services.ts, docs/HELFER.md): Möbelaufbau, Tragehilfe, Gartenhilfe */
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { IconName } from '@/components/Icon';

export type ServiceKind = 'assembly' | 'carry' | 'garden';
export const SERVICE_KINDS: { value: ServiceKind; label: string; icon: IconName; title: string; hint: string }[] = [
  { value: 'assembly', label: 'Möbelaufbau', icon: 'wrench', title: 'z. B. Kleiderschrank aufbauen', hint: 'z. B. Schrank mit drei Türen, 2 Meter breit, Anleitung ist da.' },
  { value: 'carry', label: 'Tragehilfe', icon: 'boxes', title: 'z. B. Sofa in den 3. Stock tragen', hint: 'z. B. Dreisitzer, dritter Stock, kein Aufzug.' },
  { value: 'garden', label: 'Gartenhilfe', icon: 'sprout', title: 'z. B. Hecke schneiden', hint: 'z. B. Hecke, 8 Meter lang und mannshoch. Schere ist da.' },
];
export const kindOf = (k: string) => SERVICE_KINDS.find(x => x.value === k) ?? SERVICE_KINDS[0]!;
export type Helper = { id: string; name: string; company: string | null; initials: string; avatarUrl: string | null; about: string; rating: number | null; ratingCount: number; done: number; rides: number; phone?: string | null };
export type ServiceOffer = { id: string; price: number; note: string; status: 'pending' | 'accepted' | 'declined' | 'withdrawn'; at: number };
export type ServiceJob = {
  id: string; role: 'customer' | 'driver'; kind: ServiceKind; kindLabel: string; title: string; details: string; people: number; zip: string; place: string; street: string | null; date: string; slot: string; when: string;
  status: 'open' | 'booked' | 'done' | 'cancelled' | 'expired' | 'gone'; createdAt: number; photos: string[]; price?: number | null; finishedAt?: number | null; autoDoneAt?: number | null; cancelledBy?: 'customer' | 'helper' | 'team' | null; reason?: string | null; rating?: { stars: number; comment: string } | null; thread: string | null;
  /** nur Kunde */ offers?: (ServiceOffer & { helper: Helper; thread: string })[]; helper?: Helper | null;
  /** nur Helfer */ km?: number | null; booked?: boolean; customer?: { name: string; phone?: string | null }; myOffer?: ServiceOffer | null;
};
export type HelperProfile = { active: boolean; skills: ServiceKind[]; about: string; confirmed: boolean; zip: string | null; place: string | null; radius: number; card: Helper | null };

/** Live entscheidet der Schalter in der Konsole (meta.services). Nicht für Geschäftskonten und Teamfahrer */
export function useServicesLive() {
  const { me } = useSession(), meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ services?: boolean }>('/meta'), staleTime: 3600_000 });
  return meta.data?.services === true && !me?.shopAccount && !me?.employer;
}
export const useMyJobs = (on = true) => useQuery({ queryKey: ['services', 'mine'], queryFn: () => get<ServiceJob[]>('/services/mine'), enabled: on, refetchInterval: 15_000 });
export const useServiceMarket = (on = true) => useQuery({ queryKey: ['services', 'market'], queryFn: () => get<{ ready: boolean; open: ServiceJob[]; mine: ServiceJob[] }>('/services/market'), enabled: on, refetchInterval: 15_000 });
export const useJob = (id: string) => useQuery({ queryKey: ['services', 'job', id], queryFn: () => get<ServiceJob>(`/services/jobs/${id}`), refetchInterval: 6000 });

export const offersText = (n: number) => (n === 0 ? 'Noch keine Angebote' : n === 1 ? '1 Angebot' : `${n} Angebote`);
/** Stand in einem Wort, für beide Seiten */
export function jobState(j: ServiceJob): { label: string; tone: 'green' | 'blue' | 'orange' | 'grey' } {
  if (j.status === 'booked') return j.finishedAt ? (j.role === 'customer' ? { label: 'Bitte bestätigen', tone: 'orange' } : { label: 'Wartet auf Bestätigung', tone: 'orange' }) : { label: 'Gebucht', tone: 'green' };
  if (j.status === 'done') return { label: 'Erledigt', tone: 'green' };
  if (j.status === 'open') return j.role === 'customer' ? { label: offersText(j.offers?.length ?? 0), tone: j.offers?.length ? 'orange' : 'blue' } : j.myOffer?.status === 'pending' ? { label: 'Angebot abgegeben', tone: 'blue' } : { label: 'Neu', tone: 'orange' };
  return { label: j.status === 'expired' ? 'Abgelaufen' : j.status === 'gone' ? 'Vergeben' : 'Abgesagt', tone: 'grey' };
}
