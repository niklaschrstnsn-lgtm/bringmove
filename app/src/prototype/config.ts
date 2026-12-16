/*
 * BringMove All-in-One – interner Prototyp (nur Beispieldaten, kein Backend).
 * Erreichbar nur, wenn beim Build/Start EXPO_PUBLIC_PROTOTYPE=1 gesetzt ist. Ohne Schalter leitet /prototype/* auf / um,
 * damit der Prototyp in der Live-Web-App (bringmove.de/app) nie erscheint.
 */
export const PROTOTYPE_ENABLED = process.env.EXPO_PUBLIC_PROTOTYPE === '1';

/** Basis-Pfad aller Prototyp-Seiten */
export const BASE = '/prototype/all-in-one';
export const p = (path = '') => `${BASE}${path}` as any;

/** Servicepauschale im Prototyp – gleiche Höhe wie im Transport (backend/src/pricing.ts), hier nur zur Anzeige */
export const SERVICE_FEE = 2;
