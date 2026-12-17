# BringMove All-in-One – isolierter Prototyp

Interner, klickbarer Prototyp unter `/prototype/all-in-one`. Nur Beispieldaten, nichts wird bestellt, gebucht oder bezahlt.
Planung, Wirtschaft und Recht: `docs/ALL_IN_ONE_{KONZEPT,MARKTSTART,WIRTSCHAFT,RECHT}.md`.

## Isolation (Phase 5, technische Trennung seit Phase 3 des Verbesserungsplans)
- **Eigener Einstieg:** Der Prototyp wird mit eigenem Routen-Ordner `app/src/prototype-root/` gebaut (Schalter `BRINGMOVE_PROTOTYPE_ROOT=1`, nur in `demo/build-prototype.mjs`, ausgewertet in `app/app.config.ts`). Er hat ein eigenes Wurzel-Layout (`prototype-root/_layout.tsx`: Schriften, Safe-Area, Prototyp-Speicher) – **ohne** Wurzel-Layout der regulären App, ohne Anmeldemodul (`SessionProvider`), Nutzungsbedingungen-Sperre, Update-Prüfung, Push und API. Die Seiten der regulären App sind nicht im Prototyp-Paket.
- **Reguläre App unverändert:** `app/src/app/` enthält keine Prototyp-Seiten mehr. Ohne Schalter ist die Expo-Konfiguration unverändert; Schalter zusammen mit `EXPO_BASE_URL` (Produktions-Build) bricht ab.
- Code nur in neuen Ordnern: `app/src/prototype/` (Logik, Bildschirme, eigenes Kit `kit/ui.tsx` + `kit/Logo.tsx`) und `app/src/prototype-root/` (Wurzel-Layout + dünne Routen). Erlaubte App-Module: nur `lib/theme`, `lib/format`, `components/anim`, `components/Icon` (geprüft in `isolation.spec.ts`).
- Zusätzlich `EXPO_PUBLIC_PROTOTYPE=1` (sonst zeigt der Einstieg nur einen Hinweis) und `EXPO_PUBLIC_API_URL=http://api.invalid` als zweite Sicherung (keine Garantie; heute nutzt kein Modul im Paket diese Adresse).
- Daten nur im Browser (`localStorage`, Schlüssel `bringmove.prototype.v1`, Zustimmungen `bringmove.prototype.consent.v1`), „Demo zurücksetzen“ im Menü löscht sie.
- Spätere Anbindung über die Schnittstelle `PrototypeBackend` (`adapter.ts`). Heute gibt es nur `MockBackend`, eine Verbindung ist nicht aktiviert. Die spätere echte KI-Anbindung läuft weiter über `ai/llm.ts`/`ai/voice.ts` (heute `window.claude` im Artifact, nur nach Zustimmung).

## Was man ausprobieren kann
| Bereich | Wo | Ausbaustufe |
|---|---|---|
| KI-Assistent mit Rückfragen, Abwägen („Ich habe kurz nachgedacht“), Meinung ändern im Gespräch | Start → Eingabe oder Beispiel | je nach Anliegen |
| Rosen-Ablauf: fragt **vor** dem Fahrer, ob du selbst abholst, wenn ein Laden ≤ 2 km entfernt ist; dann ohne Fahrer, Liefergebühr und Servicepauschale | Beispiel „20 rote Rosen …“ | später |
| **Kaufen – Liefern – Aufbauen** als Projekt: Zustimmung „Was Anbieter sehen“, Einladungen an Fahrer und Monteure in höchstens 2 Runden mit 30-Minuten-Frist (Knopf „30 Minuten weiter (Simulation)“), verspätete Angebote, eigene Wahl, Teil weglassen / erneut suchen / später entscheiden, ein Bestätigen, getrennte Verträge und Belege, Team-Protokoll | Start → Karte „Marktstart Darmstadt“, Inserat „Liefern und aufbauen lassen“, Menü | Marktstart Darmstadt |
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
| Projektanfrage an eingeladene (simulierte) Anbieter: Artikel, Stadtteile von Abholung und Ziel, Tag und Zeitfenster, Stockwerk/Aufzug, beim Aufbau die Dauer. **Nicht:** Name, Straße, Hausnummer, PLZ, Telefon, E-Mail, Budget | Nur in den Anbieterbereich des Prototyps (`providerView` in `project.ts`) | Nur nach der Zustimmung im Projektformular bzw. bei „Erneut suchen“. Abgesichert durch `rounds.spec.ts` („Datenschutz: Anbieter sehen …“) und den Klicktest „Anbieter: Einladung ohne Adresse“. |
| Bestellungen, Projekte, Anbieter-Einstellungen, Zustimmungen | Bleiben im Browser (`localStorage`), **ohne Hausnummern und ohne Grußkartentexte** (`persist.ts`) | Automatisch gelöscht 7 Tage nach dem Anlegen, sofort mit „Demo zurücksetzen“. Kein Server, keine Datenbank, keine echten Anbieter. |

Grenzen: Die Adress-Erkennung in freien Sätzen arbeitet mit Mustern (Straßenname mit Endung wie „-straße/-weg“ und Hausnummer, Postleitzahlen). Ungewöhnliche Schreibweisen („Am Markt 3“ ohne PLZ) erkennt sie nicht sicher; deshalb gehen Antworten auf die Adressfrage grundsätzlich nicht an Claude.

## Regeln, die der Prototyp einhält
- Preise nur aus der Preisregel des Anbieters (`data/capabilities.ts`, `ai/network.ts`), nie aus dem Budget der Kundin.
- Vergleichs-Etiketten („Empfehlung“, „Günstigste“) nur bei mindestens zwei echten Optionen.
- Harte Prüfungen vor jeder Einladung: Fähigkeit, Fahrzeug, Nachweise (Montage nur mit Gewerbe und Betriebshaftpflicht), Gebiet bzw. Strecke, Zeitfenster, Pause, Kapazität, Tageslimit, Mindestbetrag. Aussortierte Anbieter stehen mit Grund im Protokoll („nur für das Team“).
- **Vermittlungsrunden (Phase 4a, Entscheidung 17.12.2026, `rounds.ts`):** vor jeder Einladung die ausdrückliche Zustimmung der Kundin (auch bei „Erneut suchen“); je Runde höchstens 3 Einladungen, nur wer alle harten Prüfungen besteht – nie aufgefüllt, keine feste Mindestpunktzahl; Runde 2 nur bei weniger als 2 Angeboten, sofort wenn alle geantwortet haben, sonst nach 30 Minuten; vor Runde 2 werden alle neu geprüft (Pause, Kapazität, Tageslimit, Zeitfenster), jede Einladung zählt zum Tageslimit des Kalendertags; höchstens 2 Runden je Suche; niemand wird für denselben Teil zweimal eingeladen (auch nicht bei erneuter Suche, verspäteten Antworten oder an einem neuen Tag); verspätete Angebote gehen ein und sind wählbar, bis gebucht ist, und sind als „Verspätet eingegangen“ markiert. Eine neue Suche (anderer Tag/Zeitfenster) schließt die offenen Einladungen der alten.
- **Kundensicht anonym:** Nicht-Eingeladene erscheinen nur als Zahl je Gruppe (z. B. „1 × nimmt gerade keine weiteren Anfragen an“); persönliche Einstellungen (Pause, Tageslimit, Kapazität, Mindestbetrag) sind zusammengefasst. Namen und Gründe nur im „Team-Protokoll (nur für das BringMove-Team)“.
- **B1:** Hat sich nach 2 Runden niemand gemeldet, wählt die Kundin: erneut suchen, Teil weglassen (kein Auftrag, kein Vertrag, kein Preisanteil; rückgängig bis zur Buchung) oder später entscheiden. Der Rest bleibt buchbar.
- **Gewichtung (M3):** Nähe/Strecke 30 · Bewertung 25 · Zuverlässigkeit 20 · Preis 15 · Nachweise 10 bleibt vorläufig und ist eine **nicht validierte Annahme**. Sie entscheidet nur die Reihenfolge unter den Geeigneten, nie, ob jemand eingeladen werden darf. Vor einem echten Start mit Daten aus dem Pilot (Antwortquote, Buchungsquote, Problemfälle) festlegen.
- Antworten der simulierten Anbieter: `data/simulation.ts` (z. B. Weber antwortet verspätet, Roth und Kraus sagen ab, Yılmaz schweigt) – nur Beispiel-Verhalten.
- **Bekannte Einschränkungen (Phase 4a, bewusst so belassen):**
  - *Tageslimit je Browser:* Das Einladungsprotokoll liegt im `localStorage`; Projekte in anderen Browsern oder nach „Demo zurücksetzen“ zählen nicht mit. Im Backend wäre das eine gemeinsame Zählung.
  - *Simulierte Uhr:* Fristen laufen über `clockMin` (Knopf „30 Minuten weiter (Simulation)“) und werden alle 5 Sekunden sowie bei jeder Aktion geprüft. Im Backend wäre das eine Hintergrundaufgabe über `jobs.ts`.
  - *Erneute Suche kann erfolglos bleiben:* Weil niemand für denselben Teil zweimal eingeladen wird, findet eine neue Suche oft nur wenige oder keine Anbieter (dann erneut B1). Eine neue Suche schließt außerdem die offenen Einladungen der alten; verspätete Angebote zum alten Termin gehen danach nicht mehr ein.
- Niemand wird automatisch verpflichtet. Kostenpflichtiges braucht „Zahlungspflichtig buchen (Test)“.
- Gebühren außerhalb des Transports sind nicht festgelegt: Die Kundin sieht „BringMove-Gebühr: noch nicht festgelegt“ ohne Betrag; die 12 % Montage erscheinen nur in der internen Beispielrechnung als **Annahme – nicht beschlossen**.
- Angehörige im Senior-Modus dürfen ansehen und vorschlagen, nie bezahlen oder bestätigen.

## KI-Einverständnis (Entscheidung des Eigentümers, 17.12.2026)
Die KI bucht und schreibt Leute erst an, wenn du einverstanden bist („Buchen einzeln“):

| Was | Regel im Prototyp |
|---|---|
| **Buchen** | Der Assistent bereitet die Buchung vor („Von der KI vorbereitet … ich buche nie selbst“). Gebucht wird nur über „Zahlungspflichtig buchen (Test)“. Eine Vollmacht zum Buchen gibt es nicht, der Schalter „Buchen ohne dich – nicht möglich“ ist gesperrt. |
| **Anschreiben** | Auf der Auftragsseite schlägt die KI Rückfragen vor („Die KI würde nachfragen“: Freigeben und senden · Bearbeiten · Verwerfen) oder schreibt einen Entwurf („Nachricht mit KI vorbereiten“). Gesendet wird genau der Text, den du freigibst, mit dem Hinweis „mit Hilfe der BringMove-KI verfasst“. Kontaktdaten im Entwurf (Telefon, E-Mail, IBAN, Messenger) lösen einen Hinweis aus, blockieren aber nicht. |
| **Standard-Rückfragen** | Drei feste Vorlagen ohne Zusage, Preis, Zahlung oder Kontaktdaten (Fahrer: Ankunftszeit · Verkäufer: Artikel noch da · Monteur: Vorbereitung). Unter „KI & Einverständnis“ einzeln erlaubbar (Standard: aus), jederzeit widerrufbar. Erlaubte Vorlagen gehen einmal je Auftrag automatisch raus, gekennzeichnet „automatisch gesendet – von dir erlaubt“. |
| **Geld und Sperren** | Buchen, Preise, Zahlungen, Erstattungen, Auszahlungen, Sperren, Prüfungen und Streitfälle lassen sich nie erlauben (`NEVER_AUTO`). |

- **Protokoll „Was die KI für dich getan hat“:** Uhrzeit, Art und Empfänger bzw. Vorlage – **nie der Nachrichtentext**. Höchstens 50 Einträge.
- **Simuliert:** Es bekommt niemand Echtes eine Nachricht; die Antworten der Beteiligten kommen nach ca. 1,4 s aus `replyFor`. Die KI-Texte sind feste Vorlagen bzw. `draftFor`, kein Aufruf an Claude.
- **Speichern:** Erlaubnisse und Protokoll stehen im normalen Prototyp-Speicher (`bringmove.prototype.v1`), verfallen mit ihm nach 7 Tagen und sind nach „Demo zurücksetzen“ weg. Deine eigenen Nachrichten werden ohne Hausnummern gespeichert (`stripMessage` in `persist.ts`).
- **Wo:** Regeln `ai/messages.ts` · Zustand und automatisches Senden `store.tsx` (`sendMessage`, `discardSuggestion`, `setAiAllow`, `logAi`, `pendingTemplates`) · Vorschläge und Entwurf `components/AiMessages.tsx` (Auftragsseite → „Nachrichten“) · Seite `screens/Ai.tsx` (Route `/ai`, verlinkt im Prototyp-Menü und unter „Mein Konto“) · Buchung `screens/Assistant.tsx` (`ConfirmSheet`). Der Marktplatz-Kauf ohne KI (`TestOrderSheet.tsx`) ist unverändert.
- **Tests:** `consent.spec.ts` (ohne Tippen nichts gesendet/gebucht, bearbeiteter Entwurf geht genau so raus, Kontakt-Hinweis, Verwerfen, erlaubte Vorlage automatisch, Widerruf, Protokoll ohne Text, Zurücksetzen) und in `rules.spec.ts` die Regeln der Vorlagen und das Speichern ohne Hausnummer.
- **Die echte App bekommt keine KI.** Dafür sind das Codewort VERSCHMELZEN des Eigentümers, ein KI-Anbieter, ein Vertrag zur Auftragsverarbeitung, ein Schlüssel und ein Budget nötig (`docs/uebergabe/UEBERGABE_KI_EINVERSTAENDNIS.md`, Abschnitt 8).

## Bauen, ansehen, testen
```bash
node demo/build-prototype.mjs                       # baut demo/prototype-dist (braucht npm install in app/)
node e2e/scripts/serve-prototype.mjs 4320           # http://localhost:4320/prototype/all-in-one
cd e2e && npx playwright test -c prototype.config.ts --trace off   # Regeltests + Klicktests (Port 4320)
```
Tests: `e2e/tests/prototype/rounds.spec.ts` (Phase 4a: höchstens 3 je Runde, nie aufgefüllt, keine Einladung ohne Zustimmung, Runde 2 nach 30 Minuten bzw. sofort, keine Runde 2 bei 2 Angeboten, Neuprüfung mit Pause/Kapazität/Tageslimit, Tageslimit je Kalendertag inkl. Runde 2, höchstens 2 Runden, keine Doppel-Einladung bei Runde 2/verspäteter Antwort/erneuter Suche/Tageswechsel, Antworten nur auf eigene offene Einladung, weggelassener Teil ohne Preisanteil, anonyme Zusammenfassung, Datenschutzversprechen der Zustimmung), `rules.spec.ts` (Matching, Tageslimit, Preisregel, Nachweise, Selbstabholung, Antwortzuordnung, offene Gebühr, Speicherfrist, Speichern ohne Hausnummer und Grußtext, Datensparsamkeit gegenüber Claude) und `flows.spec.ts` (Rosen mit Selbstabholung, Umentscheiden, automatische Beteiligte, Projekt mit Zustimmung, zwei Runden, verspätetem Angebot und getrennten Verträgen, B1 mit verspätetem Angebot und weggelassenem Aufbau (nur Kauf und Transport gebucht), erneut suchen nur mit Zustimmung, keine zweite Suche für denselben Artikel und Tag, Einladung ohne Adresse annehmen und absagen, Status-Etiketten, KI-Zustimmung, Sprach-Zustimmung). Die Klicktests prüfen, dass der Prototyp selbst keine Anfragen an fremde Server stellt. Echte Claude-Aufrufe, echtes Diktat und Vorlesen laufen in den Tests nicht. Zwei Tests nutzen eine Nachbildung von `window.claude` und prüfen damit: ohne Zustimmung kein Aufruf, keine Adresse und kein Grußkartentext im gesendeten Text, Widerruf wirkt, Mikrofon erst nach Zustimmung.
Dazu (Phase 3): `isolation.spec.ts` – Importgrenze (alle erreichbaren Dateien), Paketprüfung (kein `bringmove.token`, `/api`, Google, Kartenkacheln, Push), Browser-Rundgang über alle 24 Seiten ohne und mit **künstlichem** Test-Token mit Netzwerküberwachung aller Anfragearten (nur der eigene Testserver erlaubt, kein `/api`, kein `api.invalid`) und Speicherprüfung (nur `bringmove.prototype.*`, Token bleibt unangetastet und landet nirgends). `prodguard.spec.ts` – nur das Prototyp-Bauskript setzt die Schalter, die reguläre App enthält und importiert keine Prototyp-Dateien, Expo-Konfiguration ohne Schalter unverändert, und ein echter Web-Export mit dem Befehl aus `scripts/build-prod.sh` enthält keine Prototyp-Spur. Alle Klicktests schlagen auch bei `/api`- oder `api.invalid`-Anfragen fehl.

## Wichtige Dateien
`store.tsx` (Zustand, Abläufe, Simulation) · `adapter.ts` (Schnittstelle, Rückfragen, Antwortzuordnung) · `ai/intents.ts` (Absichten) · `ai/proposals.ts` (Vorschläge, Selbstabholung) · `ai/reasoning.ts` (Abwägen) · `ai/network.ts` + `data/capabilities.ts` (gegenseitiges Matching, harte Prüfungen, Gewichtung) · `rounds.ts` (Vermittlungsrunden, Frist, Tageslimit, B1 – reine Funktionen) · `data/simulation.ts` (Antwortverhalten der Beispiel-Anbieter) · `project.ts` (Projekte, Teile, Belege, `SHARED_INFO`/`NOT_SHARED_INFO`, `providerView`) · `ai/voice.ts`, `ai/llm.ts` (Sprechen, Verstehen) · `screens/*` (Bildschirme).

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
| M1 | Matching | **Erledigt (Phase 4a).** Regeltext „zweite Welle nach 30 Minuten“, Code lädt erst nach, wenn alle geantwortet haben. Jetzt: sofort bei allen Antworten, sonst nach 30 Minuten (simulierte Uhr). |
| M2 | Matching | **Erledigt (Phase 4a).** Einladungen der zweiten Welle zählen nicht zum Tageslimit und werden nicht neu geprüft (Pause, Kapazität). Jetzt: Neuprüfung vor jeder Runde, Einladungsprotokoll je Kalendertag. |
| M3 | Matching | **Dokumentiert (Phase 4a).** Gewichtung (Nähe 30, Bewertung 25 …) ist eine unbegründete Annahme. Bleibt vorläufig, als „nicht validierte Annahme“ in Ansicht und Doku gekennzeichnet; Festlegung offen. |
| B1 | Bedienbarkeit | **Erledigt (Phase 4a).** Bekommt ein Teil kein Angebot, bleibt das Projekt hängen (kein Weglassen, keine neue Suche). Jetzt: erneut suchen, weglassen, später entscheiden. |
| B2 | Bedienbarkeit | Nach der Buchung kein Fahrer- oder Monteurwechsel. |
| B3 | Bedienbarkeit | Viel Schrift in 12–12,5 pt, Fachbegriffe („Welle“, „Matching“, „Servicepauschale“). Teilweise: „Welle“ heißt seit Phase 4a überall „Runde“. |
| T1 | Technik | Die Prototyp-Seiten laden über `ui.tsx`/`Start.tsx` das echte Anmeldemodul mit (fragt `/me` nur mit Anmeldung). **Erledigt (Phase 3):** eigenes Kit und eigener Einstieg `app/src/prototype-root/` ohne Wurzel-Layout der App; geprüft mit künstlichem Token und Netzwerküberwachung. |
| T2 | Technik | Bei einem Merge käme der Prototyp-Code ins Bundle der regulären App (nur per Weiterleitung gesperrt). **Entschärft (Phase 3):** Prototyp-Seiten liegen nicht mehr in `app/src/app`; der Produktions-Export enthält nachweislich keine Prototyp-Spur (`prodguard.spec.ts`). Regel bleibt: kein Merge nach `main` ohne Entscheidung. |
| T3 | Technik | Nicht automatisch getestet: Claude, Diktat, Vorlesen, Strecken-Fahrer, Senior-Ansicht mit Angehörigen. (Zweite Runde im Klickablauf: seit Phase 4a getestet.) |
