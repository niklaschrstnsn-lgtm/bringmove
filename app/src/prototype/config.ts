/*
 * BringMove All-in-One – interner Prototyp (nur Beispieldaten, kein Backend).
 * Gebaut nur über demo/build-prototype.mjs (BRINGMOVE_PROTOTYPE_ROOT=1 → eigener Routen-Ordner src/prototype-root, dazu EXPO_PUBLIC_PROTOTYPE=1).
 * Die reguläre App (src/app) enthält keine Prototyp-Seiten; ohne Schalter zeigt der Prototyp-Einstieg nur einen Hinweis.
 */
export const PROTOTYPE_ENABLED = process.env.EXPO_PUBLIC_PROTOTYPE === '1';

/** Basis-Pfad aller Prototyp-Seiten */
export const BASE = '/prototype/all-in-one';
export const p = (path = '') => `${BASE}${path}` as any;

/** Servicepauschale im Prototyp – gleiche Höhe wie im Transport (backend/src/pricing.ts), hier nur zur Anzeige */
export const SERVICE_FEE = 2;
