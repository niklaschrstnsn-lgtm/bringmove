/*
 * Zustimmung zu KI und Sprache (nur Prototyp). Beides ist standardmäßig aus („noch nicht gefragt“ zählt wie Nein):
 * - ai:    frei geschriebene oder gesprochene Sätze dürfen zum Einordnen an Claude gehen (ohne Adressen und Grußkartentexte)
 * - voice: Spracheingabe (Sprachdienst) und Vorlesen (Claude)
 * Jederzeit widerrufbar (Menü „Datenschutz & KI“); „Demo zurücksetzen“ löscht auch die Zustimmungen.
 * Gespeichert im Browser unter eigenem Schlüssel, mit derselben 7-Tage-Frist wie die Demo-Daten.
 */
import { useEffect, useState } from 'react';
import { isExpired } from '../persist';

export type Choice = boolean | null;
export type Consent = { ai: Choice; voice: Choice; at: number };
const KEY = 'bringmove.prototype.consent.v1';
const g = globalThis as any;
const empty = (): Consent => ({ ai: null, voice: null, at: Date.now() });

function load(): Consent {
  try {
    const raw = g.localStorage?.getItem(KEY);
    if (raw) { const c = JSON.parse(raw) as Consent; if (!isExpired(c.at, Date.now())) return c; g.localStorage.removeItem(KEY); }
  } catch { /* privat-Modus */ }
  return empty();
}
let current: Consent | null = null;
const get = () => (current ??= load());
const watchers = new Set<(c: Consent) => void>();

export const consent = () => get();
/** Ist Claude in dieser Umgebung überhaupt erreichbar (nur im Claude-Artifact)? */
export const claudePresent = () => !!g.claude?.use;

export function setConsent(key: 'ai' | 'voice', value: boolean) {
  current = { ...get(), [key]: value };
  try { g.localStorage?.setItem(KEY, JSON.stringify(current)); } catch { /* voll */ }
  watchers.forEach(w => w(current!));
}
export function resetConsent() {
  current = empty();
  try { g.localStorage?.removeItem(KEY); } catch { /* egal */ }
  watchers.forEach(w => w(current!));
}
export function onConsent(w: (c: Consent) => void) { watchers.add(w); return () => { watchers.delete(w); }; }

export function useConsent() {
  const [c, setC] = useState<Consent>(get);
  useEffect(() => onConsent(setC), []);
  return c;
}
