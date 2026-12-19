# Jarvis für BringMove

Persönlicher Sprachassistent des Inhabers – **kein Teil der Kunden-App** und keine KI-Integration ins Produkt (siehe Regel „VERSCHMELZEN“ in `CLAUDE.md`). Jarvis liest nur, entscheidet und ändert nichts.

## Hauptweg: bringmove.de/console/jarvis.html
- Seite in der Support-Konsole (`backend/console/jarvis.html`, `jarvis.css`, `jarvis.webmanifest`, Bundle `jarvis-app.js` aus `src/console.js`). Menüpunkt „Jarvis“ (Recht `stats.read` = Inhaber/Administration). Anmeldung = Konsolen-Anmeldung, auch per Fingerabdruck („Auf diesem Gerät angemeldet bleiben“ → keine erneute Anmeldung). Auf dem Handy: Chrome → ⋮ → „Zum Startbildschirm hinzufügen“.
- Backend: `backend/src/jarvis.ts` – `GET /api/staff/jarvis/session` (Recht `stats.read`, Audit „Jarvis-Gespräch gestartet“). Ohne `ELEVENLABS_API_KEY` liefert es die Agent-ID, mit Schlüssel eine signierte Verbindung (dann in ElevenLabs „Authentifizierung“ einschalten). `JARVIS_AGENT_ID` überschreibt die Agent-ID.
- Eigene Sicherheits-Header nur für `jarvis.html` (`JARVIS_HEADERS` in `app.ts`: Mikrofon erlaubt, Verbindungen zu ElevenLabs); der Rest der Konsole bleibt bei `microphone=()`.
- Live-Daten: beim Start und über die Werkzeuge `live_lage` (`/api/staff/cockpit`, ohne Namen von Kunden/Fahrern) und `werbung` (`/api/staff/campaigns?days=7`). Laufen im Browser mit der Anmeldung des Inhabers, es gibt keinen zusätzlichen Zugang.
- Audio-Bausteine (Worklets) liegen in `backend/console/jarvis-worklets/` und werden beim Bauen aus den Paketen kopiert (`scripts/copy-worklets.mjs`). Die strenge CSP verbietet `blob:`/`data:`-Skripte, ohne eigene Dateien scheitert das Gespräch mit „Failed to load the rawAudioProcessor worklet module“.
- Bundle neu bauen: `cd jarvis && npm install && npm run build:console`. (kopiert auch die Worklets). Gesprächstest ohne ElevenLabs: `e2e/tests/console/jarvis-gespraech.spec.ts`. Tests: `backend/test/jarvis.test.ts`, `e2e/tests/console/jarvis.spec.ts`.

## ElevenLabs
Agent „Jarvis“ (`agent_8801ma82scgbf8vs9pfrc8g9859x`), Stimme „Julius – Premium Agent“, Deutsch, Zeitzone Berlin. Wissen: die wichtigsten BringMove-Dokumente aus `main` (Wissensdatenbank-Ordner „BringMove (GitHub)“, ohne automatische Aktualisierung – Free-Plan). Werkzeuge `live_lage`, `werbung` (Typ client). Variablen `{{lage}}` (Live-Lage als JSON) und `{{lage_kurz}}` (Begrüßungssatz). Erlaubte Herkunft: bringmove.de, www.bringmove.de (und die alte Netlify-Seite), maximal 1 Gespräch gleichzeitig, 40 pro Tag.

## Alte Netlify-Seite (überholt)
`netlify/functions/app.mjs`, `public/`, `src/jarvis.js` – eigener Passwortschutz, https://jarvis-bringmove.netlify.app. Wird vom Netlify-Teamschutz (Anmeldung beim Netlify-Team) blockiert und ist durch die Konsolen-Seite ersetzt. Prüfung: `node test/gate.test.mjs`.

## Noch offen
- „Jarvis ruft an“: Web-Push mit Tagesbriefing (vorhandenes `webpush.ts` + Job) – kostenlos; echter Telefonanruf nur mit kostenpflichtiger Telefonnummer.
- Gmail und Kalender.
