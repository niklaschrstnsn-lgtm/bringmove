// Ergänzt app.json: Für den Web-Start unter bringmove.de/app wird die App mit EXPO_BASE_URL=/app exportiert.
// Ohne Variable bleibt alles wie in app.json (Handy-App, Browser-Demo).
import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: { ...config.experiments, ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
