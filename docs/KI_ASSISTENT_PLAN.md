# KI-Assistent – Konzept für die spätere Zusammenführung

Stand: 16.12.2026 · Freigabe der Dokumentation durch den Eigentümer · **Nur Konzept, nichts davon ist gebaut oder eingeschaltet.**

**Ergänzt 17.12.2026 (Wunsch Eigentümer):** Zum Verschmelzen gehören **drei Ansichten in einer App**: Normal, KI-Assistent und die Senioren-Ansicht „Einfach & groß“ (Abschnitt 8).

Die KI ist heute nur ein Prototyp auf dem Branch `prototype/all-in-one` (eigener Chat, nur Beispieldaten). Dieses Dokument beschreibt, **wie** sie später in die echte App kommt. **Wann** das passiert, bestimmt nur der Eigentümer mit dem Codewort **VERSCHMELZEN** (Ablauf: `docs/VERSCHMELZEN.md`). Bis dahin wird nur an der echten App normal weitergearbeitet.

## 1. Grundidee: drei Wege in einer App, der Kunde entscheidet

| | Normaler Modus | KI-Assistent | Einfach & groß (Senioren) |
|---|---|---|---|
| Verfügbarkeit | **immer**, Standard | **freiwillig**, nur nach Zustimmung | **freiwillig**, jederzeit umschaltbar, **funktioniert ohne KI** |
| Bedienung | Formulare, Suche, Angebote vergleichen, Anbieter selbst wählen | Wunsch beschreiben (Text, später evtl. Sprache), KI füllt aus, fragt nach, erklärt | Wenige große Knöpfe, eine Frage pro Bildschirm, 3 Schritte, große Schrift, einfache Sprache (Abschnitt 8) |
| Buchen/Bezahlen | Kunde selbst | **Kunde selbst** – genau wie im normalen Modus | **Kunde selbst** – Angehörige nie |

- Beim ersten Öffnen (nach der Umstellung) eine Karte „Wie möchtest du BringMove nutzen?“ – Normal ist vorausgewählt, KI-Assistent und „Einfach & groß“ stehen gleichwertig daneben.
- Jederzeit umschaltbar unter Profil → „Ansicht“ (Normal / Einfach & groß) und Profil → „KI-Assistent“ (Einschalten, Ausschalten, Zustimmung widerrufen). Die Ansicht wird auf dem Gerät gespeichert, nicht im Konto.
- Alle drei Wege sind **nur Oberflächen**: Darunter laufen dieselben Aufträge, Angebote, Preise, Codes, Fotos, Fahrerprüfungen und dieselben Server-Regeln. Es gibt keine eigene Datenbank und keine eigenen Preise für eine Ansicht.
- Ist der Assistent aus, gestört oder abgeschaltet, sieht der Kunde die App **genau wie heute**.

## 2. Die Brücke: Die KI füllt nur den vorhandenen Entwurf

Die echte App hat schon einen Anfrage-Entwurf: Typ `Req` in `app/src/lib/draft.ts`, gespeichert mit `saveDraft` aus `app/src/lib/session.tsx`, gelesen in `app/src/app/customer/request.tsx` (dort startet die Anfrage aus dem Entwurf oder aus `?ad=` über `adGuess`).

Der Assistent macht **nichts anderes**, als diesen Entwurf zu füllen (Gegenstand, Kategorie, Größe, Gewicht, Tag, Zeitfenster, Helfer, Etagen, Montage, Anzeigen-Link …). Danach öffnet sich das **normale Formular** vorausgefüllt. Der Kunde prüft, ändert und bucht selbst mit „Zahlungspflichtig buchen“.

Damit gilt:
- Preise, Servicepauschale, Angebote, Zahlung, Stornierung, Erstattung laufen **unverändert** über die bestehenden, getesteten Wege.
- **Die KI bucht, zahlt, storniert, erstattet, sperrt oder entscheidet nie selbst** – auch nicht über Geld, Streitfälle oder Rechtliches.
- Was die KI vorschlägt, wird vor dem Übernehmen gegen die erlaubten Werte geprüft (Kategorien, Größen, Zeitfenster aus `backend/src/domain.ts`); Unbekanntes wird verworfen, nicht geraten.

## 3. Ausbaustufen (jede einzeln, jede mit Freigabe des Eigentümers)

1. **Anfrage verstehen** → Entwurf füllen, Rückfragen bei fehlenden Angaben.
2. **Angebote erklären** – nur echte Angebote aus der App, keine erfundenen; Hinweise wie „günstigstes“ nur bei mindestens 2 Angeboten.
3. **Ablauf begleiten** – Auftragsstatus in einfachen Worten.
4. Später, jeweils eigene Entscheidung (Gebühren noch nicht beschlossen): Marktplatz-Hilfe, Montage-Projekte, Sprache/Diktat.

Die Senioren-Ansicht ist **keine KI-Ausbaustufe**, sondern die dritte Ansicht (Abschnitt 8). Sie wird beim Verschmelzen als eigener Teil übernommen (`docs/VERSCHMELZEN.md`, Teil e) und kann mit oder ohne KI genutzt werden.

## 4. Die fünf Sicherheitsmaßnahmen (verbindlich, Eigentümer 16.12.2026)

1. **Keine Datenbankänderungen ohne gesonderte Freigabe.** Jede Migration für den Assistenten (z. B. Zustimmung speichern, Protokoll der KI-Aufrufe) wird dem Eigentümer vorher einzeln vorgelegt. Ohne Ja keine Migration.
2. **Keine Vermischung von Prototyp- und Produktivdaten.** Beispieldaten, Simulationen und Mock-Anbieter des Prototyps kommen nie in die echte App, die echte Datenbank oder die Demo. Prototyp-Routen (`/prototype/*`) werden nicht übernommen. Echte Kundendaten gehen nie in den Prototyp.
3. **KI-Ausfälle dürfen den normalen Buchungsablauf nie beeinträchtigen.** Der Assistent ist ein Zusatz neben dem Formular, nicht davor. Fehler, Zeitüberschreitung, Kostenlimit erreicht oder Schalter aus → freundlicher Hinweis und direkter Weg ins normale Formular (der bisher gefüllte Entwurf bleibt erhalten). Kein Buchungs-, Zahlungs- oder Angebots-Endpunkt hängt von der KI ab.
4. **Jeder KI-Aufruf ist nachvollziehbar und hat ein festes Kostenlimit.** Protokoll je Aufruf (Zeit, Konto, Zweck, Modell, Token/Kosten, Ergebnis ok/Fehler – **ohne** Klartext von Adressen/Telefonnummern), festes Limit pro Aufruf, pro Konto und Tag und gesamt pro Monat; bei Erreichen schaltet sich der Assistent ab, der normale Modus läuft weiter. Sichtbar in der Konsole (Statistik).
5. **Datenschutz, Zustimmung und Widerruf werden technisch getestet** (Pflicht-Tests, siehe `docs/VERSCHMELZEN.md`): ohne Zustimmung kein Aufruf, Widerruf wirkt sofort, keine Adresse/Telefonnummer im gesendeten Text.

## 5. Technik (für später)

- **Server statt App:** Die KI wird nur über den eigenen Server aufgerufen (geplanter Baustein `backend/src/assistant.ts`, Endpunkte unter `/api/ai/*`). Der API-Schlüssel liegt nur in Render, nie in App, Chat oder Repository.
- **Schalter `ASSISTANT_ENABLED`, Standard aus.** Aus = App exakt wie heute, Endpunkte antworten mit 503.
- **Prototyp-Schnittstelle weiterverwenden:** `PrototypeBackend` (`app/src/prototype/adapter.ts` im Prototyp) bekommt eine echte Umsetzung `ApiBackend`, die auf `/api/ai/*` zeigt; `MockBackend` bleibt nur im Prototyp.
- **Antworten prüfen:** nur erlaubte Werte übernehmen (Prinzip `clean()` aus `prototype/ai/llm.ts`).
- **Private Angaben schützen:** Adressen, Telefonnummern, E-Mails vor dem Senden entfernen (`maskPrivate` aus dem Prototyp plus vorhandene Muster aus `backend/src/contact.ts`). Adressen trägt der Kunde selbst ins Formular ein.
- **Drosselung** nur über `backend/src/ratelimit.ts` (`throttle`), keine eigenen Zähler.

## 6. Voraussetzungen, die der Eigentümer klären muss

- Auswahl des KI-Anbieters, Vertrag zur Auftragsverarbeitung (AVV), Serverstandort.
- Ergänzung der Datenschutzerklärung (und ggf. AGB), Text der Zustimmung.
- API-Schlüssel und Kostenrahmen (Monatsbudget).
- Offene Punkte des Prototyps (`docs/PROTOTYP_ALL_IN_ONE.md` auf dem Prototyp-Branch), v. a. Isolation vom Produktions-Paket (T1/T2, „C1“), Zustimmung (Z1), Sprache/Diktat (D3), Beispieldaten (B1).

## 7. Was ausdrücklich nicht übernommen wird

Beispieldaten, simulierte Fahrer/Verkäufer/Shops, Mock-Antworten, Prototyp-Routen und -Schalter (`EXPO_PUBLIC_PROTOTYPE`), Kosten- oder Gebührenmodelle, die der Eigentümer nicht beschlossen hat.

## 8. Senioren-Ansicht „Einfach & groß“ (Wunsch Eigentümer, 17.12.2026)

**Ziel:** Ältere Menschen können BringMove sehr leicht bedienen. Kein Schnickschnack, aber eine echte Erleichterung: etwas abholen und bringen lassen, ohne Fachbegriffe und ohne viele Entscheidungen.

**Vorlagen:**
- Mockups: `docs/senioren/uebersicht.jpg` (6 Bildschirme), Quelle `docs/senioren/mockups.html`. Namen, Adressen, Fahrer und Telefonnummer darin sind Platzhalter, keine echten Daten.
- Erster Entwurf im Prototyp: Seite „Einfach & groß“ (`app/src/prototype/screens/Extras.tsx`, Funktion `Senior`, Branch `prototype/all-in-one`) mit großen Knöpfen, Spracheingabe nach Zustimmung und „Familie hilft mit“. Dort gibt es noch zu viel kleinen Text (Prüfpunkt B3). Für die echte App gelten die Mockups.
- Farben: Der Eigentümer mag die Farben der Mockups (dunkles Blau, Grün für „Weiter/Bestellen“, warmes Orange für Hilfe, warmer heller Hintergrund). Sie passen zum Design-System (`app/src/lib/theme.ts`: Blau, Grün, Orange).

**Ablauf (6 Bildschirme, siehe Mockups):**
1. **Start:** Begrüßung mit Namen und nur 3 große Knöpfe: „Etwas bringen lassen“, „Meine Aufträge“, „Nochmal wie letztes Mal“. Unten fest: „Lieber telefonisch? Wir bestellen für Sie“ mit Telefonnummer.
2. **Wie groß ist es?** Klein / Mittel / Groß mit Bild und Alltagsbeispielen (keine Maße, kein Gewicht). Foto optional. Zuordnung auf die vorhandenen Größen aus `backend/src/domain.ts`.
3. **Von wo nach wo?** Abholort „Bei mir zu Hause“ ist vorausgefüllt, das Ziel wird aus gespeicherten Orten mit einem Tipp gewählt (z. B. Angehörige, Wertstoffhof) oder eingetippt.
4. **Wann und Preis:** „Heute“ / „Morgen“ / „Anderer Tag“, Zusammenfassung in einem Satz pro Zeile, großer Preis. Danach der normale, verbindliche Knopf „Zahlungspflichtig buchen“ (gleicher Weg wie in der normalen App).
5. **Bestätigt:** großes „Bestellt!“, was jetzt passiert, auf Wunsch werden Angehörige informiert.
6. **Fahrer unterwegs:** Uhrzeit groß, Name, Foto, Fahrzeug und Kennzeichen, „Geprüfter Fahrer“, 3 Schritte als Fortschritt, zwei große Knöpfe „Anrufen“ und „Hilfe“.

**Gestaltungsregeln:**
- Schrift mindestens 18 px, Überschriften ab 30 px. Knöpfe mindestens 64 px hoch, volle Breite. Hoher Kontrast (WCAG AA).
- Ein Bildschirm = eine Frage, genau ein grüner Hauptknopf. Oben immer „Schritt X von 3“ und „Zurück“ als Wort.
- Keine Fachbegriffe („Servicepauschale“, „Slot“, „Matching“, „Welle“), keine Werbung, keine Karte, keine Chat-Blasen, keine Animationen außer dem Bestätigungs-Haken. „Bewegung reduzieren“ wird respektiert.
- Alle Knöpfe mit `accessibilityRole="button"` und klarem Namen (Screenreader, Klicktests).

**Wie die Ansicht auf die echte App abgebildet wird (keine Sonderwege):**
- Die Senioren-Anfrage füllt denselben Anfrage-Entwurf (`Req` in `app/src/lib/draft.ts`, `saveDraft`) wie das normale Formular und der KI-Assistent und bucht über denselben Endpunkt. Angaben, die die Senioren-Ansicht nicht abfragt (Kategorie, Gewicht, Helfer, Etagen), bekommen neutrale Standardwerte oder werden im Zweifel offen gelassen. Das Formular darf nie raten.
- **Mehrere Angebote:** Die normale App lässt den Kunden aus mehreren Fahrer-Angeboten wählen. In der Senioren-Ansicht wird das vereinfacht. Wie genau (z. B. ein vorgeschlagenes Angebot mit „Andere Angebote ansehen“), entscheidet der Eigentümer. Kein automatisches Buchen ohne Tipp des Kunden.
- **Abholcode und Übergabecode** bleiben Pflicht, werden aber groß und einzeln angezeigt („Bitte diese Zahl dem Fahrer sagen“).
- **Spracheingabe** nur, wenn der KI-Assistent mit Zustimmung eingeschaltet ist (gleicher Schalter wie im Prototyp). Ohne KI funktioniert die Ansicht vollständig mit Knöpfen.
- **Angehörige** (wie im Prototyp): dürfen mit Einwilligung ansehen und vorschlagen, **nie bezahlen oder bestätigen**. Rechtlich offen: Einwilligung oder Vollmacht (`docs/ALL_IN_ONE_RECHT.md` im Prototyp-Branch).
- **Telefon-Bestellung:** Die Nummer im Mockup ist ein Platzhalter. Ob es einen Telefondienst gibt und wer ihn übernimmt, entscheidet der Eigentümer (Kosten, Personal, Datenschutz).

**Offene Entscheidungen des Eigentümers:**
1. Anrede in der Senioren-Ansicht: „Sie“ (Vorschlag, viele Ältere bevorzugen es) oder „du“ wie im Rest der App.
2. Blau der Mockups an das App-Blau `#1E40AF` angleichen oder das dunklere Blau der Mockups behalten.
3. Wie die Auswahl aus mehreren Angeboten vereinfacht wird (siehe oben).
4. Telefon-Bestellung ja/nein.
5. Angehörigen-Funktion schon beim ersten Schritt oder später.

**Wann:** Erst beim Verschmelzen (Codewort **VERSCHMELZEN**, `docs/VERSCHMELZEN.md`, Teil e), zusammen mit dem KI-Assistenten. Bis dahin wird nichts davon in die echte App gebaut.
