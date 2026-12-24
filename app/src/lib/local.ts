/* BringMove Local: eigene kostenlose Webseite für Geschäfte (Backend: local.ts) */
import { Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get, isDemo, type Me } from '@/lib/api';
import { queryClient } from '@/lib/session';
import type { Hours } from '@/lib/shops';

/** In Demo und Entwicklung für alle, im Live-Betrieb nur, wenn der Server es freigibt (me.local) */
export function localLive(): boolean {
  if (!isDemo() && !__DEV__) return queryClient.getQueryData<Me>(['me'])?.local === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.local') !== '0'; } catch { return true; } // zum Nachstellen von „noch aus“
}
/** Dürfen Besucher die Seiten der Geschäfte in der App sehen? Wie localLive, dazu alle, sobald sie offiziell an sind (meta.local) */
const metaLive = (local?: boolean) => !isDemo() && !__DEV__ && local === true;
export const sitesLive = () => localLive() || metaLive(queryClient.getQueryData<{ local?: boolean }>(['meta'])?.local);
export function useSitesLive() { const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ local?: boolean }>('/meta'), staleTime: 3600_000 }); return localLive() || metaLive(meta.data?.local); }

export type SectionId = 'about' | 'hours' | 'contact' | 'services' | 'highlights' | 'offers' | 'gallery' | 'social';
export type SocialId = 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'whatsapp';
export type ActionId = 'call' | 'whatsapp' | 'mail' | 'route';
export type LocalDoc = {
  branch: string; palette: string; font: string; layout: string; name: string; headline: string; tagline: string; action: { kind: ActionId; label: string }; closing: string; perks: { text: string; icon: string }[]; logo: string | null; cover: string | null; seo: string;
  contact: { street: string; zip: string; city: string; phone: string; email: string; website: string };
  imprint: { company: string; legalForm: string; representative: string; registerCourt: string; registerNo: string; vatId: string };
  hours: Hours; social: Record<SocialId, string>; about: { text: string; image: string | null };
  services: { name: string; text: string; image: string | null }[]; highlights: { name: string; text: string; price: string; image: string | null }[];
  offers: { title: string; text: string; until: string; image: string | null }[]; gallery: { image: string; alt: string }[];
  sections: { id: SectionId; on: boolean; title: string }[];
};
export type LocalBranch = { id: string; name: string; palette: string; font: string; layout: string; icon: string; headline: string; services: string; highlights: string; tagline: string; closing: string; ideas: string[]; perks: { text: string; icon: string }[]; order: SectionId[] };
export type LocalOptions = {
  branches: LocalBranch[]; palettes: { id: string; name: string; main: string; soft: string; btn: string; on: string; deep: string; ban?: string; hero: 'dark' | 'light' }[]; fonts: Record<string, string>; layouts: Record<string, string>;
  sections: Record<SectionId, { name: string; title: string }>; social: Record<SocialId, string>; legalForms: string[]; noRegister: string[]; limits: { services: number; highlights: number; offers: number; gallery: number; perks: number };
  actions: Record<ActionId, string>; actionLabels: Record<ActionId, string>; icons: Record<string, string>;
};
type Pair = { now: number; before: number };
export type LocalStats = { visitors: Pair; views: Pair; google: Pair; days: { day: string; n: number }[]; today: { visitors: number; views: number }; followers: number; /** Aufrufe in den letzten 30 Minuten */ live: number; at: number; sources: { id: string; n: number }[]; taps: Record<ActionId, number> };
export const SOURCE: Record<string, string> = { google: 'Google', app: 'BringMove-App', bringmove: 'BringMove-Webseite', social: 'Instagram, Facebook und Co.', search: 'Andere Suchmaschinen', direct: 'Direkt, zum Beispiel über einen Link', other: 'Andere Webseiten' };
export const TAPS: Record<ActionId, string> = { call: 'Anrufen', route: 'Route', whatsapp: 'WhatsApp', mail: 'E-Mail' };
export type LocalStatus = 'draft' | 'review' | 'live-review' | 'live' | 'paused' | 'rejected' | 'hidden';
export type LocalSite = {
  status: LocalStatus; paused: boolean; test: boolean; reason: string | null; draft: LocalDoc; images: Record<string, string | null>; issues: Record<string, string>; missing: { part: Part; text: string }[];
  changed: boolean; online: boolean; needsReview: boolean; url: string | null; previewUrl: string; publishedAt: number | null; html: string; stats: LocalStats;
};
export type LocalMine = { options: LocalOptions; sample: boolean; site: LocalSite | null; suggest?: { name: string; zip: string; branch: string } };
/** Öffentliche Seite eines Geschäfts, wie sie Kunden in der App sehen */
export type SiteCard = { slug: string; name: string; branch: string; place: string; city: string; tagline: string; image: string | null; logo: string | null; open: { open: boolean; label: string } | null; test: boolean; followers: number; following: boolean; mine: boolean };
export type SitePage = SiteCard & { share: string | null; html: string };
/** Bereiche im Editor: Abschnitte der Seite und die festen Teile drumherum */
export type Part = SectionId | 'top' | 'design' | 'perks' | 'closing' | 'legal' | 'google';

export const STATUS: Record<LocalStatus, { label: string; tone: 'green' | 'grey' | 'orange'; text: string }> = {
  draft: { label: 'Entwurf', tone: 'grey', text: 'Deine Seite ist noch nicht online. Nur du siehst sie.' },
  review: { label: 'Wird geprüft', tone: 'orange', text: 'Unser Team schaut sich deine Angaben an. Danach geht die Seite online und du bekommst eine Nachricht.' },
  'live-review': { label: 'Online, Änderung wird geprüft', tone: 'orange', text: 'Name, Adresse oder Impressum haben sich geändert. Bis zur Prüfung bleibt die bisherige Fassung online.' },
  live: { label: 'Online', tone: 'green', text: 'Jeder kann deine Seite besuchen.' },
  paused: { label: 'Ausgeschaltet', tone: 'grey', text: 'Besucher sehen einen Hinweis, dass deine Seite gerade Pause macht.' },
  rejected: { label: 'Bitte ändern', tone: 'orange', text: 'Unser Team hat etwas gefunden, das du noch ändern musst.' },
  hidden: { label: 'Vom Team ausgeblendet', tone: 'orange', text: 'Besucher sehen deine Seite gerade nicht. Melde dich beim Support, wenn du Fragen hast.' },
};
export const move = <X,>(list: X[], i: number, by: -1 | 1) => { const l = [...list], j = i + by; if (j < 0 || j >= l.length) return list; [l[i], l[j]] = [l[j], l[i]]; return l; };
export const setLocal = (d: LocalMine) => queryClient.setQueryData(['local'], d);
/** Logos sind oft durchsichtig. Als JPEG würde der Hintergrund schwarz, deshalb im Browser vorher auf Weiß setzen */
export function onWhite(uri: string): Promise<string> {
  if (Platform.OS !== 'web') return Promise.resolve(uri);
  return new Promise((res, rej) => {
    const g = globalThis as any, img = new g.Image();
    img.onload = () => { const s = Math.min(1, 800 / Math.max(img.width, img.height)), c = g.document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.9)); };
    img.onerror = () => rej(new Error('Das Bild konnte nicht gelesen werden.')); img.src = uri;
  });
}
