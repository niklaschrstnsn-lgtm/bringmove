# BringMove All-in-One – isolierter Prototyp

Interner, klickbarer Prototyp unter `/prototype/all-in-one`. Nur Beispieldaten, nichts wird bestellt, gebucht oder bezahlt.
Planung, Wirtschaft und Recht: `docs/ALL_IN_ONE_{KONZEPT,MARKTSTART,WIRTSCHAFT,RECHT}.md`.

## Isolation (Phase 5)
- Code nur in neuen Ordnern: `app/src/prototype/` (Logik, Bildschirme) und `app/src/app/prototype/all-in-one/` (dünne Routen).
- Sichtbar nur mit `EXPO_PUBLIC_PROTOTYPE=1` (sonst Umleitung auf `/`). Der normale App-Build enthält ihn nicht.
- Keine Imports von `lib/api`, `lib/session` oder `lib/hooks`: keine Verbindung zum Backend, zu Tabellen, Zahlungen oder Konten.
- Daten nur im Browser (`localStorage`, Schlüssel `bringmove.prototype.v1`), „Demo zurücksetzen“ im Menü löscht sie.
- Spätere Anbindung über die Schnittstelle `PrototypeBackend` (`adapter.ts`). Heute gibt es nur `MockBackend`, eine Verbindung ist nicht aktiviert.

## Was man ausprobieren kann
| Bereich | Wo | Ausbaustufe |
|---|---|---|
| KI-Assistent mit Rückfragen, Abwägen („Ich habe kurz nachgedacht“), Meinung ändern im Gespräch | Start → Eingabe oder Beispiel | je nach Anliegen |
| Rosen-Ablauf: fragt **vor** dem Fahrer, ob du selbst abholst, wenn ein Laden ≤ 2 km entfernt ist; dann ohne Fahrer, Liefergebühr und Servicepauschale | Beispiel „20 rote Rosen …“ | später |
| **Kaufen – Liefern – Aufbauen** als Projekt: Einladungen an Fahrer und Monteure in Wellen, Angebote, eigene Wahl, ein Bestätigen, getrennte Verträge und Belege | Start → Karte „Marktstart Darmstadt“, Inserat „Liefern und aufbauen lassen“, Menü | Marktstart Darmstadt |
| Gegenseitiges Matching: Einladungen im Anbieterbereich (Text, Gründe, Preis aus eigener Regel, „Kein Interesse“ mit Grund, Tageslimit), Matching-Einstellungen | Anbieter → Konto wechseln (Schnellwahl zeigt Eingeladene) | Marktstart Darmstadt |
| Alle Beteiligten simuliert: Laden, Fahrer, Monteur reagieren selbst und schreiben Nachrichten; Schalter „Beteiligte automatisch simulieren“ | Auftrag, Projekt, Perspektiven, Menü | – |
| Sprechen (nach Zustimmung): Mikrofon auf Start und im Assistenten, Text erscheint live und wird nach dem Sprechen gesendet; „Antworten vorlesen“; Menü „Datenschutz & KI“ | Mikrofon-Knopf, Lautsprecher oben rechts | – |
| Pilot-Kennzahlen, Einnahmen je Kategorie, Senior-Modus, Konto mit mehreren Rollen | Menü (☰ auf Start) | Marktstart / Zielbild |

## Sprechen und Verstehen (nur im Prototyp)
- **Zustimmung zuerst** (`ai/consent.ts`, `components/Consent.tsx`): Claude und Sprache sind standardmäßig aus. Im Assistenten fragt eine Karte „Darf Claude deine Sätze verstehen?“ mit gleichwertigem „Ohne KI weitermachen“; bis zur Entscheidung geht nichts an Claude. Das Mikrofon fragt beim ersten Tipp „Spracheingabe nutzen?“. Wer Nein sagt, sieht keine Mikrofone mehr. Beides lässt sich im Menü unter „Datenschutz & KI“ jederzeit widerrufen; die Senior-Ansicht nutzt denselben Schalter. „Demo zurücksetzen“ löscht auch die Zustimmungen.
- **Spracheingabe** (`ai/voice.ts`): nach Zustimmung im Claude-Artifact die Diktierfunktion der Seite (`claude.use('dictation')`), sonst die Spracherkennung des Browsers. Gibt es beides nicht, setzt der Knopf auf Start ein Beispiel ein.
- **Verstehen im Hintergrund** (`ai/llm.ts`): nach Zustimmung ordnet Claude (`claude.use('sample')`, im Konto der Person, die den Prototyp öffnet) freie oder gesprochene Sätze einer Absicht und den Angaben zu („verstanden mit Claude“). Läden, Produkte, Preise und Anbieter kommen nur aus den Beispieldaten; die Antwort wird gegen erlaubte Werte geprüft (`clean()`). Ohne Claude übernehmen die Regeln (`ai/intents.ts`, `adapter.ts`).
- **Vorlesen** über `claude.use('tts')`, nur nach Zustimmung zur Spracheingabe, nur im Artifact, Lautsprecher standardmäßig aus.

### Welche Daten wohin gehen
| Was | Wohin | Wann |
|---|---|---|
| Frei geschriebener oder gesprochener Satz (Adressen und Postleitzahlen vorher entfernt), bisherige Angaben (Adresse und freie Texte wie die Grußkarte nur als „[angegeben]“), offene Frage, Liste der Absichten | Claude (`claude.use('sample')`) im Konto der Person, die das Artifact öffnet | Nur im Artifact, nur nach Zustimmung, nicht beim Antippen eines Knopfs. Antworten auf Adress- und Freitextfragen (z. B. Grußkarte) gehen nie an Claude. |
| Gesprochene Sprache (Audio) | Artifact: Diktierfunktion der Claude-Seite. Normaler Browser: Spracherkennung des Browsers (Chrome/Edge: Google bzw. Microsoft) | Nur nach Zustimmung und Tipp auf das Mikrofon. Wer die Audiodaten verarbeitet und ob sie dort gespeichert werden, ist für die Diktierfunktion nicht dokumentiert – **offene Frage (D3)**. Der Prototyp selbst speichert keine Aufnahmen. |
| Antworttexte zum Vorlesen (ohne Adressen) | Claude (`claude.use('tts')`) | Nur nach Zustimmung, nur im Artifact, nur bei eingeschaltetem Lautsprecher. |
| Bestellungen, Projekte, Anbieter-Einstellungen, Zustimmungen | Bleiben im Browser (`localStorage`), **ohne Hausnummern und ohne Grußkartentexte** (`persist.ts`) | Automatisch gelöscht 7 Tage nach dem Anlegen, sofort mit „Demo zurücksetzen“. Kein Server, keine Datenbank, keine echten Anbieter. |

Grenzen: Die Adress-Erkennung in freien Sätzen arbeitet mit Mustern (Straßenname mit Endung wie „-straße/-weg“ und Hausnummer, Postleitzahlen). Ungewöhnliche Schreibweisen („Am Markt 3“ ohne PLZ) erkennt sie nicht sicher; deshalb gehen Antworten auf die Adressfrage grundsätzlich nicht an Claude.

## Regeln, die der Prototyp einhält
- Preise nur aus der Preisregel des Anbieters (`data/capabilities.ts`, `ai/network.ts`), nie aus dem Budget der Kundin.
- Vergleichs-Etiketten („Empfehlung“, „Günstigste“) nur bei mindestens zwei echten Optionen.
- Harte Prüfungen vor jeder Einladung: Fähigkeit, Fahrzeug, Nachweise (Montage nur mit Gewerbe und Betriebshaftpflicht), Gebiet bzw. Strecke, Zeitfenster, Pause, Kapazität, Tageslimit, Mindestbetrag. Aussortierte Anbieter stehen mit Grund im Protokoll („nur für das Team“).
- Niemand wird automatisch verpflichtet. Kostenpflichtiges braucht „Zahlungspflichtig buchen (Test)“.
- Gebühren außerhalb des Transports sind nicht festgelegt: Die Kundin sieht „BringMove-Gebühr: noch nicht festgelegt“ ohne Betrag; die 12 % Montage erscheinen nur in der internen Beispielrechnung als **Annahme – nicht beschlossen**.
- Angehörige im Senior-Modus dürfen ansehen und vorschlagen, nie bezahlen oder bestätigen.

## Bauen, ansehen, testen
```bash
node demo/build-prototype.mjs                       # baut demo/prototype-dist (braucht npm install in app/)
node e2e/scripts/serve-prototype.mjs 4320           # http://localhost:4320/prototype/all-in-one
cd e2e && npx playwright test -c prototype.config.ts --trace off   # Regeltests + Klicktests (Port 4320)
```
Tests: `e2e/tests/prototype/rules.spec.ts` (Matching, Tageslimit, Preisregel, Nachweise, Selbstabholung, Antwortzuordnung, offene Gebühr, Speicherfrist, Speichern ohne Hausnummer und Grußtext, Datensparsamkeit gegenüber Claude) und `flows.spec.ts` (Rosen mit Selbstabholung, Umentscheiden, automatische Beteiligte, Projekt mit getrennten Verträgen, Einladung annehmen und absagen, Status-Etiketten, KI-Zustimmung, Sprach-Zustimmung). Die Klicktests prüfen, dass der Prototyp selbst keine Anfragen an fremde Server stellt. Echte Claude-Aufrufe, echtes Diktat und Vorlesen laufen in den Tests nicht. Zwei Tests nutzen eine Nachbildung von `window.claude` und prüfen damit: ohne Zustimmung kein Aufruf, keine Adresse und kein Grußkartentext im gesendeten Text, Widerruf wirkt, Mikrofon erst nach Zustimmung.

## Wichtige Dateien
`store.tsx` (Zustand, Abläufe, Simulation) · `adapter.ts` (Schnittstelle, Rückfragen, Antwortzuordnung) · `ai/intents.ts` (Absichten) · `ai/proposals.ts` (Vorschläge, Selbstabholung) · `ai/reasoning.ts` (Abwägen) · `ai/network.ts` + `data/capabilities.ts` (gegenseitiges Matching) · `project.ts` (Projekte, Teile, Belege) · `ai/voice.ts`, `ai/llm.ts` (Sprechen, Verstehen) · `screens/*` (Bildschirme).

## Offene Punkte aus der Prüfung vom 16.12.2026
Gefunden; Stand je Zeile. Nicht als erledigt markierte Punkte sind offen. Behebung erst nach Freigabe des Verbesserungsplans (`docs/PROTOTYP_VERBESSERUNGSPLAN.md`).

| Nr. | Bereich | Befund |
|---|---|---|
| D1 | Datenschutz | **Erledigt (Phase 2).** Auf Start und im Assistenten kein Hinweis vor der ersten Nutzung von Mikrofon bzw. Claude; Quelle erst während des Zuhörens, „verstanden mit Claude“ erst danach. |
| D2 | Datenschutz | **Erledigt (Phase 2).** Der Senior-Schalter „Spracheingabe erlauben“ gilt nur in der Senior-Ansicht. |
| D3 | Datenschutz | Wer das Diktat-Audio verarbeitet und ob es gespeichert wird, ist nicht dokumentiert (offene Frage). |
| D4 | Datenschutz | **Erledigt (Phase 2).** An Claude gehen alle bisherigen Angaben mit (auch Adresse, Grußkartentext); Vorlesen kann die Adresse enthalten. |
| D5 | Datenschutz | **Erledigt (Phase 2).** Adressen und Grußkartentexte bleiben ohne Frist im Browser, bis „Demo zurücksetzen“. |
| S1 | Simulation | **Erledigt (Phase 1).** Selbst abgegebene Angebote (Anbieter-Rolle) haben im Projekt kein „Simuliert“-Etikett. |
| S2 | Simulation | **Erledigt (Phase 1).** Erfolgsmeldung „… haben den Auftrag jetzt in ihrem Anbieterbereich“ klingt nach echter Benachrichtigung. |
| S3 | Simulation | **Erledigt (Phase 1).** „N Fahrer können heute liefern“ klingt nach echter Verfügbarkeit und stimmt nicht, wenn „Morgen“ gewählt ist. |
| Z1 | Aufträge/Zahlung | Keine Stornierung, Teilerstattung, Absage nach Buchung oder Ersatzanbieter. |
| Z2 | Aufträge/Zahlung | **Erledigt (Phase 1).** Belegkarten tragen selbst keinen Vermerk „Test – keine Zahlung“. |
| Z3 | Aufträge/Zahlung | Der Kauf-Teil wird nie ein Auftrag mit Status. |
| Z4 | Aufträge/Zahlung | **Erledigt (Phase 1).** Montage: Gebühr (Annahme 12 %, **nicht beschlossen**) steckt im Monteurpreis und ist für die Kundin nicht als eigener Bestandteil sichtbar. |
| Z5 | Aufträge/Zahlung | Die Simulation läuft immer erfolgreich durch, kein Störfall. |
| M1 | Matching | Regeltext „zweite Welle nach 30 Minuten“, Code lädt erst nach, wenn alle geantwortet haben. |
| M2 | Matching | Einladungen der zweiten Welle zählen nicht zum Tageslimit und werden nicht neu geprüft (Pause, Kapazität). |
| M3 | Matching | Gewichtung (Nähe 30, Bewertung 25 …) ist eine unbegründete Annahme. |
| B1 | Bedienbarkeit | Bekommt ein Teil kein Angebot, bleibt das Projekt hängen (kein Weglassen, keine neue Suche). |
| B2 | Bedienbarkeit | Nach der Buchung kein Fahrer- oder Monteurwechsel. |
| B3 | Bedienbarkeit | Viel Schrift in 12–12,5 pt, Fachbegriffe („Welle“, „Matching“, „Servicepauschale“). |
| T1 | Technik | Die Prototyp-Seiten laden über `ui.tsx`/`Start.tsx` das echte Anmeldemodul mit (fragt `/me` nur mit Anmeldung). |
| T2 | Technik | Bei einem Merge käme der Prototyp-Code ins Bundle der regulären App (nur per Weiterleitung gesperrt). |
| T3 | Technik | Nicht automatisch getestet: Claude, Diktat, Vorlesen, Strecken-Fahrer, zweite Welle im Klickablauf, Senior-Ansicht mit Angehörigen. |
