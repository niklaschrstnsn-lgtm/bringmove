/* Laden einrichten (app/shop/start.tsx): Angaben, Regeln je Schritt und der Zwischenstand auf diesem Gerät.
 * Die Regeln sind dieselben wie im Backend (business.ts parse, shops.ts parseHours) – hier nur früher, direkt am Feld. */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { BusinessOwn } from './api';
import { readSetup, writeSetup } from './setupstore';
import { NO_REGISTER } from './company';
import { DAYS, type Day, type Hours } from './shops';
import { zipOk } from './places';

/** Eine Öffnungszeit für mehrere Tage: einmal eingeben, Tage antippen */
export type Times = { from: string; to: string; pause: boolean; from2: string; to2: string; days: Day[] };
export type Setup = { name: string; category: string; about: string; delivery: boolean;
  street: string; zip: string; city: string; email: string; phone: string; website: string; times: Times[];
  company: string; legalForm: string; representative: string; registerCourt: string; registerNo: string; vatId: string; smallBusiness: boolean; withdrawal: string; terms: string };
export type SetupKey = 'hello' | 'shop' | 'contact' | 'hours' | 'legal' | 'check';
export const SETUP: SetupKey[] = ['hello', 'shop', 'contact', 'hours', 'legal', 'check'];
/** Der Willkommensbildschirm zählt nicht als Schritt */
export const SETUP_STEPS = SETUP.length - 1;

export const newTimes = (): Times => ({ from: '09:00', to: '18:00', pause: false, from2: '14:00', to2: '18:00', days: [] });
export const emptySetup = (): Setup => ({ name: '', category: '', about: '', delivery: false, street: '', zip: '', city: '', email: '', phone: '', website: '', times: [newTimes()],
  company: '', legalForm: '', representative: '', registerCourt: '', registerNo: '', vatId: '', smallBusiness: false, withdrawal: '', terms: '' });
/** Schon gesendete Angaben zum Geschäft übernehmen, damit niemand etwas zweimal eintippt */
export function fromBusiness(f: Setup, d?: BusinessOwn): Setup {
  const p = d?.profile, x = p ?? d?.draft; if (!x) return f;
  return { ...f, name: f.name || x.name.slice(0, 60), company: x.name, legalForm: x.legalForm, street: x.street ?? '', zip: x.zip ?? '', city: x.city ?? '', vatId: x.vatId ?? '', registerCourt: x.registerCourt ?? '', registerNo: x.registerNo ?? '',
    ...(p ? { email: p.email, phone: p.phone, representative: p.representative, smallBusiness: p.smallBusiness, withdrawal: p.withdrawal, terms: p.terms ?? '' } : {}) };
}
export const businessBody = (f: Setup) => ({ name: f.company.trim(), legalForm: f.legalForm, street: f.street.trim(), zip: f.zip, city: f.city.trim(), email: f.email.trim(), phone: f.phone.trim(), representative: f.representative.trim(),
  registerCourt: NO_REGISTER.includes(f.legalForm) ? '' : f.registerCourt.trim(), registerNo: NO_REGISTER.includes(f.legalForm) ? '' : f.registerNo.trim(), vatId: f.smallBusiness ? '' : f.vatId.trim(), smallBusiness: f.smallBusiness, withdrawal: f.withdrawal.trim(), terms: f.terms.trim() });
/** Liegt genau das schon beim Team? Dann nicht noch einmal senden: Jede Änderung startet die Prüfung neu */
export function sameBusiness(f: Setup, d?: BusinessOwn): boolean {
  const p = d?.profile as Record<string, unknown> | undefined; if (!p || d!.status === 'rejected') return false;
  return Object.entries(businessBody(f)).every(([k, v]) => (p[k] || '') === (v || ''));
}

/** „9“, „9:30“ und „9.30“ werden zu „09:00“ und „09:30“ */
export function clock(v: string): string {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(v.trim()); if (!m) return v.trim();
  return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
}
const mins = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) : NaN;
export function timesProblem(t: Times): string | null {
  const list = [t.from, t.to, ...(t.pause ? [t.from2, t.to2] : [])].map(x => mins(clock(x)));
  if (list.some(Number.isNaN)) return 'Bitte Zeiten wie 09:00 angeben.';
  return list.every((m, i) => !i || m > list[i - 1]) ? null : 'Die Zeiten passen nicht zusammen.';
}
export function toHours(list: Times[]): Hours {
  const out: Hours = {};
  for (const [d] of DAYS) { const t = list.find(x => x.days.includes(d)); if (t) out[d] = [[clock(t.from), clock(t.to)], ...(t.pause ? [[clock(t.from2), clock(t.to2)] as [string, string]] : [])]; }
  return out;
}

export type Problems = Partial<Record<keyof Setup, string>>;
/** Was in diesem Schritt noch fehlt, je Feld */
export function problems(key: SetupKey, f: Setup): Problems {
  const e: Problems = {};
  if (key === 'shop') {
    if (f.name.trim().length < 2) e.name = 'Bitte gib deinem Laden einen Namen.'; else if (f.name.trim().length > 60) e.name = 'Höchstens 60 Zeichen.';
    if (!f.category) e.category = 'Bitte wähle eine Kategorie.';
    if (f.about.trim().length > 600) e.about = 'Höchstens 600 Zeichen.';
  }
  if (key === 'contact') {
    if (f.street.trim().length < 5 || !/\d/.test(f.street)) e.street = 'Bitte Straße und Hausnummer angeben.';
    if (!zipOk(f.zip)) e.zip = 'Fünf Ziffern'; if (f.city.trim().length < 2) e.city = 'Bitte den Ort angeben.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Bitte eine gültige E-Mail-Adresse angeben.';
    if (f.phone.replace(/\D/g, '').length < 8) e.phone = 'Bitte eine Telefonnummer angeben.';
    if (f.website.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(f.website.trim())) e.website = 'Bitte mit https:// angeben.';
  }
  if (key === 'hours') { const bad = f.times.find(t => t.days.length && timesProblem(t)); if (bad) e.times = timesProblem(bad)!; }
  if (key === 'legal') {
    if (f.company.trim().length < 2) e.company = 'Bitte den Namen der Firma angeben.';
    if (!f.legalForm) e.legalForm = 'Bitte wähle die Rechtsform.';
    if (f.representative.trim().length < 3) e.representative = 'Bitte Name und Funktion angeben.';
    if (f.legalForm && !NO_REGISTER.includes(f.legalForm)) { if (!f.registerCourt.trim()) e.registerCourt = 'Bitte das Registergericht angeben.'; if (!f.registerNo.trim()) e.registerNo = 'Bitte die Registernummer angeben.'; }
    if (!f.smallBusiness && !/^DE\d{9}$/.test(f.vatId.toUpperCase().replace(/\s/g, ''))) e.vatId = f.vatId.trim() ? 'Die Nummer sieht so aus: DE123456789.' : 'Bitte die Nummer angeben oder unten „Kleinunternehmer“ wählen.';
    if (f.withdrawal.trim().length < 80) e.withdrawal = 'Bitte den vollständigen Text einfügen.'; else if (f.withdrawal.trim().length > 6000) e.withdrawal = 'Höchstens 6.000 Zeichen.';
  }
  return e;
}
/** Meldet der Server doch noch etwas, führt sie zum passenden Schritt */
export function stepFor(code: string, message: string): SetupKey | null {
  if (code === 'hours') return 'hours';
  if (code === 'contact_blocked') return 'shop'; // Telefonnummer oder E-Mail im Namen oder in der Beschreibung
  if (code === 'zip_city' || code === 'website' || /E-Mail|Telefon|Anschrift|PLZ/.test(message)) return 'contact';
  if (/Rechtsform|Register|USt|Widerruf/.test(message)) return 'legal';
  return /Kategorie/.test(message) ? 'shop' : null;
}

/* ---------- Zwischenstand (lib/setupstore.ts) ---------- */
type Saved = { f: Setup; step: number };
export async function loadSetup(uid: string): Promise<Saved | null> {
  const x = await readSetup(uid) as { f?: Partial<Setup>; step?: number } | null;
  return x && typeof x.step === 'number' && Array.isArray(x.f?.times) && x.f.times.length ? { f: { ...emptySetup(), ...x.f }, step: Math.min(Math.max(1, x.step), SETUP_STEPS) } : null;
}
export function saveSetup(uid: string, { f, step }: Saved) { const { withdrawal, terms, ...rest } = f; return writeSetup(uid, { f: rest, step }, { withdrawal, terms }); }
/** Angefangene Einrichtung (undefined = wird noch gelesen) */
export function useSavedSetup(uid: string): Saved | null | undefined {
  const [s, set] = useState<Saved | null | undefined>(undefined);
  useFocusEffect(useCallback(() => { let on = true; void loadSetup(uid).then(x => { if (on) set(x); }); return () => { on = false; }; }, [uid])); // auch beim Zurückkommen neu lesen
  return s;
}
