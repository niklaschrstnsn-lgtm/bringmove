/* BringMove Local: eigene kostenlose Webseite für Geschäfte (Backend: local.ts) */
import { Platform } from 'react-native';
import { isDemo, type Me } from '@/lib/api';
import { queryClient } from '@/lib/session';
import type { Hours } from '@/lib/shops';

/** In Demo und Entwicklung für alle, im Live-Betrieb nur, wenn der Server es freigibt (me.local) */
export const localLive = () => isDemo() || __DEV__ || queryClient.getQueryData<Me>(['me'])?.local === true;

export type SectionId = 'about' | 'hours' | 'contact' | 'services' | 'highlights' | 'offers' | 'gallery' | 'social';
export type SocialId = 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'whatsapp';
export type LocalDoc = {
  branch: string; palette: string; font: string; layout: string; name: string; tagline: string; logo: string | null; cover: string | null; seo: string;
  contact: { street: string; zip: string; city: string; phone: string; email: string; website: string };
  imprint: { company: string; legalForm: string; representative: string; registerCourt: string; registerNo: string; vatId: string };
  hours: Hours; social: Record<SocialId, string>; about: { text: string; image: string | null };
  services: { name: string; text: string }[]; highlights: { name: string; text: string; price: string; image: string | null }[];
  offers: { title: string; text: string; until: string; image: string | null }[]; gallery: { image: string; alt: string }[];
  sections: { id: SectionId; on: boolean; title: string }[];
};
export type LocalBranch = { id: string; name: string; palette: string; font: string; layout: string; highlights: string; tagline: string; ideas: string[]; order: SectionId[] };
export type LocalOptions = {
  branches: LocalBranch[]; palettes: { id: string; name: string; main: string; soft: string }[]; fonts: Record<string, string>; layouts: Record<string, string>;
  sections: Record<SectionId, { name: string; title: string }>; social: Record<SocialId, string>; legalForms: string[]; noRegister: string[]; limits: { services: number; highlights: number; offers: number; gallery: number };
};
type Pair = { now: number; before: number };
export type LocalStats = { visitors: Pair; views: Pair; google: Pair; days: { day: string; n: number }[] };
export type LocalStatus = 'draft' | 'review' | 'live-review' | 'live' | 'paused' | 'rejected' | 'hidden';
export type LocalSite = {
  status: LocalStatus; paused: boolean; test: boolean; reason: string | null; draft: LocalDoc; images: Record<string, string | null>; issues: Record<string, string>; missing: { part: Part; text: string }[];
  changed: boolean; online: boolean; needsReview: boolean; url: string | null; previewUrl: string; publishedAt: number | null; html: string; stats: LocalStats;
};
export type LocalMine = { options: LocalOptions; sample: boolean; site: LocalSite | null };
/** Bereiche im Editor: Abschnitte der Seite und die festen Teile drumherum */
export type Part = SectionId | 'top' | 'design' | 'legal' | 'google';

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
