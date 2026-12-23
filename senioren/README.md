# BringMove Senioren – eigenständige Test-App (Demo)

Eine eigene, einfache App **nur für Kundinnen und Kunden**, gemacht für ältere Menschen mit wenig Smartphone-Erfahrung.
Große Schrift, große Knöpfe, wenig Text, eine Sache pro Bildschirm, Sie-Ansprache.

> **Demo:** Es gibt keine echten Aufträge, Zahlungen oder Nachrichten. Alle Anbieter, Läden und Preise sind erfunden.
> Die App ist **vollständig getrennt** von der normalen BringMove-App: Sie nutzt weder deren Code noch Server, Datenbank oder Schnittstellen.
> Sie wird **nicht** nach `main` übernommen und **nicht** veröffentlicht.

## Starten

**Variante A – ohne Installation (am einfachsten):** Die Datei `dist/bringmove-senioren.html` im Browser öffnen (Doppelklick).
Alles läuft im Browser, der Assistent arbeitet dann als „Einfache Hilfe – ohne KI“.
Die Datei wird mit `npm run build` erzeugt.

**Variante B – mit kleinem Testserver** (nötig für den echten KI-Assistenten):

```bash
cd senioren
npm install
npm start          # → http://127.0.0.1:4320
```

Vom Handy im selben WLAN: `HOST=0.0.0.0 npm start` und dann `http://<IP-des-Rechners>:4320` öffnen.
Die Spracheingabe braucht im Browser meist HTTPS oder `localhost`. Über die WLAN-Adresse geht deshalb oft nur das Tippen.

## KI-Assistent einschalten (optional, kostet Geld)

Der Assistent nutzt **Claude von Anthropic** (Modell `claude-opus-5-6`), sobald der Server Zugangsdaten findet.
Ohne Zugangsdaten läuft eine klar gekennzeichnete einfache Hilfe mit festen Regeln. Sie wird **nie** als KI ausgegeben.

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
SENIOREN_KI=an npm start                 # nach „ant auth login“
# oder: ANTHROPIC_API_KEY=… npm start
```

- Den Schlüssel nie in Dateien, ins Repository oder in einen Chat schreiben, nur in der Umgebung setzen.
- Kosten: Jede Frage ist ein bezahlter Aufruf beim Anthropic-Konto. Der Server bremst auf 20 Fragen pro Minute.
- Datenschutz: Nachrichten und der Stand der Demo (Aufträge, Entwurf, ohne Übergabe-Code) gehen an Anthropic. Die App weist im Chat darauf hin.
  Claude Opus 5.6 braucht beim Anthropic-Konto eine Datenaufbewahrung von 30 Tagen. Mit „Zero Data Retention“ stattdessen
  `SENIOREN_KI_MODEL=claude-opus-5-5` setzen.
- Abschalten: `SENIOREN_KI=aus`.

## Testen

```bash
cd senioren
npm install
npm test
```

- `test/ki-server.test.mjs`: KI-Anbindung mit einer Attrappe statt Anthropic (ohne Netz, ohne Kosten). Geprüft werden Schema, Fehlerfälle, Grenzen und dass der Server nur Demo-Dateien ausliefert.
- `test/pruefung.mjs`: Klickprüfung mit Playwright auf einem Handy-Bildschirm (360 × 780). Sie spielt alle Abläufe und die fünf Assistenten-Beispiele durch und prüft auf jeder Seite Schriftgröße, Kontrast, Knopfgrößen und Beschriftung. Ergebnis in `docs/TESTERGEBNIS.md`, Fotos in `docs/screenshots/`.

Zum Selbst-Ausprobieren: registrieren (Name und E-Mail werden nur auf dem Gerät gespeichert), dann zum Beispiel einen Transport buchen.
Auf der Auftragsseite zeigt „Demo: Kurier losschicken“ den nächsten Schritt.
„Mein Konto → Demo zurücksetzen“ löscht alles wieder.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Rahmen der App |
| `app.js` | Alle Bildschirme, Navigation, Dialoge, Prüfungen, Assistent-Chat, Sprache |
| `app.css` | Gestaltung (Farben #14467a / #1f7a3d / #b5520f, Schrift Atkinson Hyperlegible) |
| `daten.js` | Demo-Daten: Anbieter, Preise, Produkte, Fragen |
| `assistent.js` | Einfache Hilfe ohne KI + Verbindung zum KI-Server |
| `icons.js` | Symbole und Roboter-Zeichen |
| `server.mjs`, `ki.mjs` | Testserver und Claude-Anbindung |
| `build.mjs` | Baut `dist/bringmove-senioren.html` (alles in einer Datei) |
| `docs/BERICHT.md` | Bericht: Bildschirme, Funktionen, Prüfung, offene Punkte |

Schrift: Atkinson Hyperlegible (Braille Institute, SIL Open Font License, `fonts/LICENSE-OFL.txt`).
