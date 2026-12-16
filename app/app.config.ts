// Ergänzt app.json: Für den Web-Start unter bringmove.de/app wird die App mit EXPO_BASE_URL=/app exportiert.
// Ohne Variable bleibt alles wie in app.json (Handy-App, Browser-Demo).
// BRINGMOVE_PROTOTYPE_ROOT=1 (nur demo/build-prototype.mjs): eigener Routen-Ordner src/prototype-root für den
// isolierten All-in-One-Prototyp – ohne Wurzel-Layout, Anmeldemodul und Seiten der regulären App. Ohne Variable
// ändert sich nichts. Zusammen mit dem Produktions-Schalter EXPO_BASE_URL bricht der Bau ab.
import type { ConfigContext, ExpoConfig } from 'expo/config';

const PROTOTYPE_ROOT = process.env.BRINGMOVE_PROTOTYPE_ROOT === '1';
if (PROTOTYPE_ROOT && process.env.EXPO_BASE_URL) throw new Error('BRINGMOVE_PROTOTYPE_ROOT darf nicht zusammen mit EXPO_BASE_URL (Produktions-Build) gesetzt sein.');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ...(PROTOTYPE_ROOT ? { extra: { ...config.extra, router: { ...config.extra?.router, root: 'src/prototype-root' } } } : {}),
  experiments: { ...config.experiments, ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
