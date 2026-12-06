#!/usr/bin/env bash
# Produktions-Build für einen Server (z. B. Render): Backend, Web-App unter /app, Website.
# Aufruf aus dem Repo-Wurzelordner: bash scripts/build-prod.sh
# WEBSITE_DRAFT=true baut die Website ohne Freigabeprüfung (nur für einen nicht öffentlichen Testlauf).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "› Backend: Abhängigkeiten"
(cd backend && npm ci --omit=dev --no-audit --no-fund)

echo "› Web-App: Export unter /app (API auf derselben Domain)"
(cd app && npm ci --no-audit --no-fund && EXPO_OFFLINE=1 EXPO_BASE_URL=/app EXPO_PUBLIC_API_URL=same-origin npx expo export -p web --output-dir dist)

echo "› Website"
if [ "${WEBSITE_DRAFT:-false}" = "true" ]; then
  (cd website && node build.mjs)
else
  # Bricht ab, solange Impressum/Datenschutz/AGB noch Platzhalter enthalten
  (cd website && node build.mjs --release)
fi
echo "✓ Build fertig"
