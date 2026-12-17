/*
 * Matching-Profil der Beispiel-Anbieter (frei erfunden): eigene Preisregel, Nachweise, Benachrichtigungswünsche und feste Strecken.
 * Nur Anbieter, die hier ein Profil haben, nehmen am gegenseitigen Matching teil. Preise entstehen ausschließlich aus der
 * Preisregel des Anbieters – nie aus dem Budget der Kundin.
 */
import type { Slot } from './providers';

export type Pt = { x: number; y: number };
export type PriceRule =
  | { kind: 'transport'; base: number; perKm: number; perFloor: number }
  | { kind: 'hourly'; hourly: number; minHours: number; freeKm: number; perKm: number };
export type Route = { label: string; from: Pt; to: Pt; days: string; slot: Slot };
export type Capability = {
  providerId: string;
  price: PriceRule;
  /** Nachweise: Gewerbe, Betriebshaftpflicht, Identität geprüft */
  proofs: { trade: boolean; liability: boolean; id: boolean };
  /** Benachrichtigungen: höchstens so viele Einladungen pro Tag, Mindestbetrag, sofort oder gesammelt, Pause */
  prefs: { maxPerDay: number; minEarn: number; channel: 'push' | 'digest'; paused: boolean };
  route?: Route;
  /** Anteil pünktlich und ohne Problem erledigter Aufträge (Beispielwert) */
  reliability: number;
  /** am ersten Demo-Tag schon erhaltene Einladungen (Beispielwert, damit das Tageslimit sichtbar wird). Der aktuelle Stand
   *  zählt dazu alle Einladungen des simulierten Tages aus dem Einladungsprotokoll (store.tsx, rounds.ts). */
  sentToday: number;
};

export const CAPABILITIES: Capability[] = [
  // Fahrer mit Transporter (Möbel)
  { providerId: 'drv-sven', price: { kind: 'transport', base: 29, perKm: 1.2, perFloor: 6 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 8, minEarn: 35, channel: 'push', paused: false }, reliability: 0.97, sentToday: 2 },
  { providerId: 'drv-nadine', price: { kind: 'transport', base: 19, perKm: 0.9, perFloor: 5 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 3, minEarn: 25, channel: 'push', paused: false }, reliability: 0.99, sentToday: 1,
    route: { label: 'Arheilgen → Innenstadt', from: { x: 2.0, y: -5.0 }, to: { x: 0.2, y: 0.3 }, days: 'Mo–Fr', slot: '16–18 Uhr' } },
  { providerId: 'drv-kemal', price: { kind: 'transport', base: 24, perKm: 1.0, perFloor: 5 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 5, minEarn: 30, channel: 'push', paused: false }, reliability: 0.95, sentToday: 5 },
  { providerId: 'drv-weber', price: { kind: 'transport', base: 35, perKm: 1.3, perFloor: 8 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 10, minEarn: 45, channel: 'digest', paused: false }, reliability: 0.93, sentToday: 4 },
  { providerId: 'drv-murat', price: { kind: 'transport', base: 5.5, perKm: 0.8, perFloor: 3 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 10, minEarn: 6, channel: 'push', paused: false }, reliability: 0.96, sentToday: 3 },
  { providerId: 'drv-lena', price: { kind: 'transport', base: 4.5, perKm: 0.6, perFloor: 2 }, proofs: { trade: true, liability: false, id: true }, prefs: { maxPerDay: 6, minEarn: 5, channel: 'push', paused: false }, reliability: 0.98, sentToday: 2 },
  { providerId: 'drv-roth', price: { kind: 'transport', base: 27, perKm: 1.1, perFloor: 6 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 6, minEarn: 30, channel: 'push', paused: false }, reliability: 0.94, sentToday: 1 },
  // Monteure und Helfer
  { providerId: 'svc-becker', price: { kind: 'hourly', hourly: 42, minHours: 1, freeKm: 5, perKm: 1 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 4, minEarn: 60, channel: 'push', paused: false }, reliability: 0.97, sentToday: 1 },
  { providerId: 'svc-kraus', price: { kind: 'hourly', hourly: 58, minHours: 2, freeKm: 8, perKm: 1.2 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 2, minEarn: 120, channel: 'digest', paused: false }, reliability: 0.99, sentToday: 0 },
  { providerId: 'svc-yilmaz', price: { kind: 'hourly', hourly: 39, minHours: 1, freeKm: 6, perKm: 0.8 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 4, minEarn: 50, channel: 'push', paused: false }, reliability: 0.95, sentToday: 1 },
  { providerId: 'svc-hoffmann', price: { kind: 'hourly', hourly: 45, minHours: 2, freeKm: 10, perKm: 1 }, proofs: { trade: true, liability: true, id: true }, prefs: { maxPerDay: 5, minEarn: 60, channel: 'digest', paused: false }, reliability: 0.9, sentToday: 0 },
  { providerId: 'svc-ali', price: { kind: 'hourly', hourly: 24, minHours: 1, freeKm: 5, perKm: 0.5 }, proofs: { trade: false, liability: false, id: true }, prefs: { maxPerDay: 5, minEarn: 20, channel: 'push', paused: false }, reliability: 0.96, sentToday: 0 },
];

export const capOf = (id: string) => CAPABILITIES.find(c => c.providerId === id);
