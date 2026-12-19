# Jarvis für BringMove

Persönlicher Sprachassistent des Inhabers – **kein Teil der BringMove-App** und keine KI-Integration ins Produkt (siehe Regel „VERSCHMELZEN“ in `CLAUDE.md`). Dieser Ordner berührt `app/`, `backend/` und `website/` nicht.

- **Seite:** https://jarvis-bringmove.netlify.app (Netlify-Projekt `jarvis-bringmove`), auf dem Handy über Chrome → ⋮ → „Zum Startbildschirm hinzufügen“.
- **Stimme & Gehirn:** ElevenLabs-Agent „Jarvis“ (`agent_8801ma82scgbf8vs9pfrc8g9859x`), Stimme „Julius – Premium Agent“, Deutsch, Zeitzone Berlin. Wissen: die wichtigsten BringMove-Dokumente aus diesem Repository (Wissensdatenbank-Ordner „BringMove (GitHub)“, aus `main` geladen, ohne automatische Aktualisierung).
- **Schutz:** `netlify/functions/app.mjs`. Beim ersten Aufruf legt der Inhaber selbst ein Passwort fest (nur scrypt-Hash in Netlify Blobs, Store `jarvis`). Danach ist die Seite nur nach Anmeldung erreichbar (Cookie 180 Tage, 8 Fehlversuche / 15 Min.). Die Agent-ID steht erst nach der Anmeldung im HTML. Zusätzlich nimmt der Agent nur Verbindungen von `jarvis-bringmove.netlify.app` an, maximal 1 gleichzeitig und 40 pro Tag.
- **Passwort zurücksetzen:** Im Netlify-Projekt unter Blobs den Eintrag `auth` im Store `jarvis` löschen, danach erneut festlegen.

## Entwickeln & veröffentlichen
```bash
cd jarvis
npm install
npm run build            # baut public/jarvis.js
node test/gate.test.mjs  # prüft den Passwortschutz
npx netlify deploy --prod --site jarvis-bringmove --dir public --functions netlify/functions --no-build
```

## Noch offen
- Live-Zahlen (Cockpit, Warteliste) als Werkzeug für Jarvis – braucht einen eigenen, nur lesenden Zugang zur Konsole.
- Wissensdatenbank aktualisieren, wenn sich die Dokumente stark ändern (Free-Plan von ElevenLabs hat keine automatische Aktualisierung).
