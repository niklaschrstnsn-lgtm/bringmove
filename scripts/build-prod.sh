#!/usr/bin/env bash
# Produktions-Build für einen Server (z. B. Render): Backend, Web-App unter /app, Website.
# Aufruf aus dem Repo-Wurzelordner: bash scripts/build-prod.sh
# LAUNCH_MODE=waitlist: nur Website + Warteliste + Konsole (Vorstart), Freigabeprüfung nur für Impressum/Datenschutz.
# Testphase: LAUNCH_MODE=waitlist + WEBAPP_DIR=../app/dist + BETA_CODE=… → Website bleibt Vorstart, /app zeigt „startet bald“ und öffnet nur mit Zugangscode (backend/src/appgate.ts).
# Offen für alle: LAUNCH_MODE=open + WEBAPP_DIR=../app/dist, ohne BETA_CODE → Website mit „App öffnen“, ohne AGB, Testzahlung wird benannt.
# WEBSITE_DRAFT=true baut die Website ohne Freigabeprüfung (nur für einen nicht öffentlichen Testlauf).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "› Backend: Abhängigkeiten"
(cd backend && npm ci --omit=dev --no-audit --no-fund)

if [ "${LAUNCH_MODE:-}" = "waitlist" ] && [ -z "${WEBAPP_DIR:-}" ]; then
  echo "› Wartelisten-Start: Web-App wird nicht gebaut (WEBAPP_DIR leer lassen, WEB_APP_URL leer)"
else
  (cd app && npm ci --no-audit --no-fund)
  if [ -n "${APP_HOST:-}" ] && [ -n "${SHOP_HOST:-}" ]; then
    # Eigene Adressen (backend/src/hosts.ts): ein Bau für beide, die App liegt dort ganz oben
    echo "› Web-App: Export für $APP_HOST und $SHOP_HOST"
    (cd app && EXPO_OFFLINE=1 EXPO_PUBLIC_API_URL=same-origin npx expo export -p web --output-dir dist)
  else
    echo "› Web-App: Export unter /app (API auf derselben Domain)"
    (cd app && EXPO_OFFLINE=1 EXPO_BASE_URL=/app EXPO_PUBLIC_API_URL=same-origin npx expo export -p web --output-dir dist)
    # Geschäfte: gleiche App unter /laden. Alles unter /app übernimmt eine installierte BringMove-App, Geschäfte sollen am PC im Browser bleiben
    echo "› Bereich für Geschäfte: Export unter /laden"
    (cd app && EXPO_OFFLINE=1 EXPO_BASE_URL=/laden EXPO_PUBLIC_API_URL=same-origin npx expo export -p web --output-dir dist-laden)
  fi
fi

echo "› Website"
if [ "${WEBSITE_DRAFT:-false}" = "true" ]; then
  (cd website && node build.mjs)
else
  # Bricht ab, solange Impressum/Datenschutz/AGB noch Platzhalter enthalten
  (cd website && node build.mjs --release)
fi
echo "✓ Build fertig"
