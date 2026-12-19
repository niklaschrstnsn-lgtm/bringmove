# KI-Assistent – Konzept für die spätere Zusammenführung

> **Führende Planungsgrundlage (Entscheidung des Eigentümers, 17.12.2026):** [`docs/ALL_IN_ONE_GESAMTPLAN.md`](ALL_IN_ONE_GESAMTPLAN.md) mit den zugehörigen `ALL_IN_ONE`-Dateien. Dieses Konzept bleibt für die KI-Anbindung und die Senioren-Ansicht gültig (Gesamtplan, Phase „VERSCHMELZEN a–e“). Wo es abweicht, gilt der Gesamtplan.


Stand: 16.12.2026 · Freigabe der Dokumentation durch den Eigentümer · **Nur Konzept, nichts davon ist gebaut oder eingeschaltet.**

**Ergänzt 17.12.2026 (Wunsch Eigentümer):** Zum Verschmelzen gehören **drei Ansichten in einer App**: Normal, KI-Assistent und die Senioren-Ansicht „Einfach & groß“ (Abschnitt 8).

Die KI ist heute nur ein Prototyp auf dem Branch `prototype/all-in-one` (eigener Chat, nur Beispieldaten). Dieses Dokument beschreibt, **wie** sie später in die echte App kommt. **Wann** das passiert, bestimmt nur der Eigentümer mit dem Codewort **VERSCHMELZEN** (Ablauf: `docs/VERSCHMELZEN.md`). Bis dahin wird nur an der echten App normal weitergearbeitet.

## 1. Grundidee: drei Wege in einer App, der Kunde entscheidet

| | Normaler Modus | KI-Assistent | Einfach & groß (Senioren) |
|---|---|---|---|
| Verfügbarkeit | **immer**, Standard | **freiwillig**, nur nach Zustimmung | **freiwillig**, jederzeit umschaltbar, **funktioniert ohne KI** |
| Bedienung | Formulare, Suche, Angebote vergleichen, Anbieter selbst wählen | Wunsch beschreiben (Text, später evtl. Sprache), KI füllt aus, fragt nach, erklärt | Wenige große Knöpfe, eine Frage pro Bildschirm, 3 Schritte, große Schrift, einfache Sprache (Abschnitt 8) |
| Buchen/Bezahlen | Kunde selbst | **Kunde selbst** – genau wie im normalen Modus | **Kunde selbst** |

- Beim ersten Öffnen (nach der Umstellung) eine Karte „Wie möchtest du BringMove nutzen?“ – Normal ist vorausgewählt, KI-Assistent und „Einfach & groß“ stehen gleichwertig daneben.
- Jederzeit umschaltbar unter Profil → „Ansicht“ (Normal / Einfach & groß) und Profil → „KI-Assistent“ (Einschalten, Ausschalten, Zustimmung widerrufen). Die Ansicht wird auf dem Gerät gespeichert, nicht im Konto.
- Alle drei Wege sind **nur Oberflächen**: Darunter laufen dieselben Aufträge, Angebote, Preise, Codes, Fotos, Fahrerprüfungen und dieselben Server-Regeln. Es gibt keine eigene Datenbank und keine eigenen Preise für eine Ansicht.
- Ist der Assistent aus, gestört oder abgeschaltet, sieht der Kunde die App **genau wie heute**.

## 2. Die Brücke: Die KI füllt nur den vorhandenen Entwurf

Die echte App hat schon einen Anfrage-Entwurf: Typ `Req` in `app/src/lib/draft.ts`, gespeichert mit `saveDraft` aus `app/src/lib/session.tsx`, gelesen in `app/src/app/customer/request.tsx` (dort startet die Anfrage aus dem Entwurf oder aus `?ad=` über `adGuess`).

Der Assistent macht **nichts anderes**, als diesen Entwurf zu füllen (Gegenstand, Kategorie, Größe, Gewicht, Tag, Zeitfenster, Helfer, Etagen, Montage, Anzeigen-Link …). Danach öffnet sich das **normale Formular** vorausgefüllt. Der Kunde prüft, ändert und bucht selbst mit „Zahlungspflichtig buchen“.

Damit gilt:
- Preise, Servicepauschale, Angebote, Zahlung, Stornierung, Erstattung laufen **unverändert** über die bestehenden, getesteten Wege.
- **Die KI bucht, zahlt, storniert, erstattet, sperrt oder entscheidet nie selbst** – auch nicht über Geld, Streitfälle oder Rechtliches. Buchen und Anschreiben bereitet sie nur vor; ausgelöst wird beides erst mit dem Einverständnis des Nutzers (Abschnitt 2a).
- Was die KI vorschlägt, wird vor dem Übernehmen gegen die erlaubten Werte geprüft (Kategorien, Größen, Zeitfenster aus `backend/src/domain.ts`); Unbekanntes wird verworfen, nicht geraten.

## 2a. Einverständnis: Buchen und Anschreiben (Entscheidung des Eigentümers, 17.12.2026)

Die KI darf buchen und andere Nutzer anschreiben – aber **erst, wenn der Nutzer damit einverstanden ist**.

| Aktion | Was die KI tut | Was der Nutzer tut |
|---|---|---|
| **Buchen** (Kaufanfrage senden, Anfrage veröffentlichen, Angebot annehmen, zahlungspflichtig buchen) | bereitet alles vor und zeigt eine Zusammenfassung: Anbieter, Leistung, Termin, Gesamtpreis | drückt den normalen Knopf **jedes Mal selbst** („Zahlungspflichtig buchen“, „Kaufanfrage senden“). Eine Vollmacht für Buchungen gibt es nicht. |
| **Anschreiben** (Fahrer, Monteure, Verkäufer, Händler) | schreibt einen Entwurf | ändert ihn bei Bedarf und gibt ihn **jedes Mal** frei. Die Nachricht geht im Namen des Nutzers raus, mit dem Vermerk „mit Hilfe der BringMove-KI verfasst“; Kontaktdaten werden wie bei jeder Nachricht erkannt (`backend/src/contact.ts`). |
| **Standard-Rückfragen** (später) | sendet feste Vorlagen ohne Zusagen, Preise oder Zahlungen, z. B. „Haben Sie Donnerstag Zeit?“, „Ist der Artikel noch da?“ | erlaubt einzelne Vorlagen vorab im Profil, kann sie jederzeit abschalten; jede gesendete Nachricht wird protokolliert |

- Ohne Einverständnis bleibt alles ein Entwurf: Es wird nichts gesendet und nichts gebucht.
- Technisch: Die KI legt einen Aktionsvorschlag mit genauen Angaben an; ausgeführt wird er nur über den normalen Endpunkt mit der Sitzung des Nutzers, nach dessen Tipp. Ändern sich die Angaben, ist der Vorschlag ungültig.
- Geld auszahlen, Zahlungen freigeben, Erstattungen, Kontosperren, Prüfungen und Streitfälle bleiben immer beim Menschen.
- Offen für den Anwalt: Kennzeichnungspflicht vorab erlaubter KI-Nachrichten (KI-Verordnung).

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
- Mockups: `docs/senioren/uebersicht.jpg` (8 Bildschirme), Quelle `docs/senioren/mockups.html`. Der Eigentümer findet das Design so gut (17.12.2026). Namen, Adressen und Fahrer darin sind Platzhalter, keine echten Daten.
- Erster Entwurf im Prototyp: Seite „Einfach & groß“ (`app/src/prototype/screens/Extras.tsx`, Funktion `Senior`, Branch `prototype/all-in-one`) mit großen Knöpfen, Spracheingabe nach Zustimmung und „Familie hilft mit“. Dort gibt es noch zu viel kleinen Text (Prüfpunkt B3). Für die echte App gelten die Mockups.
- Farben (entschieden 17.12.2026): Die Farben der Mockups bleiben, das Blau wird **nicht** an das App-Blau angeglichen: dunkles Blau `#14467a`, Grün `#1f7a3d` für „Weiter“/Hauptknopf, warmes Orange `#b5520f` für Hilfe, warmer heller Hintergrund `#f6f4ef`.
- Anrede (entschieden 17.12.2026): In der Senioren-Ansicht wird **gesiezt** („Sie“, „Ihre Aufträge“). Der Rest der App bleibt beim „du“.
- **Alles läuft über die App (entschieden 17.12.2026):** keine Telefon-Bestellung, keine Telefon-Hotline, keine Angehörigen-Funktion. Hilfe gibt es nur in der App (Support-Chat und KI-Hilfe).

**Ablauf (8 Bildschirme, siehe Mockups):**
1. **Start:** Begrüßung mit Namen und nur 3 große Knöpfe: „Etwas bringen lassen“, „Meine Aufträge“, „Nochmal wie letztes Mal“. Darunter „Oder einfach sagen, was Sie brauchen“ (Sprechen mit dem Assistenten, Bildschirm 8). Unten fest: „Brauchen Sie Hilfe? Schreiben Sie uns hier in der App“ → öffnet den vorhandenen Support-Chat.
2. **Wie groß ist es?** Klein / Mittel / Groß mit Bild und Alltagsbeispielen (keine Maße, kein Gewicht). Foto optional. Zuordnung auf die vorhandenen Größen aus `backend/src/domain.ts`.
3. **Von wo nach wo?** Abholort „Bei mir zu Hause“ ist vorausgefüllt, das Ziel wird aus gespeicherten Orten mit einem Tipp gewählt (z. B. „Bei Sabine“, Wertstoffhof – gespeicherte Adressen des Kunden, keine eigene Angehörigen-Funktion) oder eingetippt.
4. **Zeitpunkt:** „Heute“ / „Morgen“ / „Anderer Tag“, Zusammenfassung in einem Satz pro Zeile, „Preis etwa 17–24 €“ (vorhandener Richtwert `POST /api/orders/estimate`), Knopf „Fahrer suchen“ = Anfrage veröffentlichen wie in der normalen App.
5. **Anfrage gesendet:** was jetzt passiert, „Sie müssen nichts weiter tun – die App meldet sich, sobald es Angebote gibt“ (vorhandene Benachrichtigungen).
6. **Angebote mit Vorschlag:** „3 Fahrer möchten Ihnen helfen“, oben ein vorgeschlagenes Angebot mit 2–3 Gründen in einfachen Worten, Knöpfe „Dieses Angebot wählen“ und „Alle 3 Angebote ansehen“. Danach der normale Schritt „Zahlungspflichtig buchen“ (gleicher Weg wie in der normalen App).
7. **Fahrer unterwegs:** Uhrzeit groß, Name, Foto, Fahrzeug und Kennzeichen, „Geprüfter Fahrer“, 3 Schritte als Fortschritt, zwei große Knöpfe „Nachricht“ (vorhandener Chat mit dem Fahrer, die App hat keine Anruf-Funktion) und „Hilfe“ (Support-Chat).
8. **Sprechen (KI):** „Sagen Sie einfach, was Sie brauchen“. Der Assistent wiederholt in einem Satz, was er verstanden hat, und stellt immer nur **eine** Rückfrage mit großen Antwortknöpfen. Am Ende öffnet sich die Zusammenfassung aus Bildschirm 4.

**Gestaltungsregeln:**
- Schrift mindestens 18 px, Überschriften ab 30 px. Knöpfe mindestens 64 px hoch, volle Breite. Hoher Kontrast (WCAG AA).
- Ein Bildschirm = eine Frage, genau ein grüner Hauptknopf. Oben immer „Schritt X von 3“ und „Zurück“ als Wort.
- Keine Fachbegriffe („Servicepauschale“, „Slot“, „Matching“, „Welle“), keine Werbung, keine Karte, keine Chat-Blasen, keine Animationen außer dem Bestätigungs-Haken. „Bewegung reduzieren“ wird respektiert.
- Alle Knöpfe mit `accessibilityRole="button"` und klarem Namen (Screenreader, Klicktests).

**Wie die Ansicht auf die echte App abgebildet wird (keine Sonderwege):**
- Die Senioren-Anfrage füllt denselben Anfrage-Entwurf (`Req` in `app/src/lib/draft.ts`, `saveDraft`) wie das normale Formular und der KI-Assistent und bucht über denselben Endpunkt. Angaben, die die Senioren-Ansicht nicht abfragt (Kategorie, Gewicht, Helfer, Etagen), bekommen neutrale Standardwerte oder werden im Zweifel offen gelassen. Das Formular darf nie raten.
- **Mehrere Angebote (entschieden 17.12.2026):** Ein Angebot wird vorgeschlagen und kurz begründet, alle anderen sind mit einem Tipp sichtbar („Alle 3 Angebote ansehen“). Kein automatisches Buchen ohne Tipp des Kunden.
- **Abholcode und Übergabecode** bleiben Pflicht, werden aber groß und einzeln angezeigt („Bitte diese Zahl dem Fahrer sagen“).
- **KI für Senioren (entschieden 17.12.2026: soll sinnvoll eingebaut werden).** Die KI ist in der Senioren-Ansicht eine echte Erleichterung, aber immer freiwillig, nur nach Zustimmung (gleicher Schalter wie im Prototyp) und mit allen Regeln aus Abschnitt 4. Ohne KI funktioniert die Ansicht vollständig mit Knöpfen. Wo die KI hilft:
  1. **Sprechen statt tippen** (Bildschirm 8): Anliegen sagen, die KI füllt den Entwurf und fragt nur nach, was fehlt – eine Frage auf einmal, mit großen Antwortknöpfen.
  2. **Angebote vorschlagen und erklären** (Bildschirm 6): Hervorgehoben wird **ein** passendes Angebot, die KI begründet es in 2–3 einfachen Sätzen (Zeit passt, Helfer dabei, Bewertung). Welches Angebot vorgeschlagen wird, bestimmen feste, nachvollziehbare Regeln (Wunschzeit, Helfer, Bewertung, Preis), nicht die KI. Nur echte Angebote, Vorschlag nur bei mindestens 2 Angeboten, „günstigstes“ nur wenn es stimmt. Der Kunde tippt selbst „Dieses Angebot wählen“ und bestätigt danach zahlungspflichtig. Ohne KI zeigt die Ansicht dasselbe Angebot, nur mit festen Kurztexten statt erklärendem Text.
  3. **Status in einfachen Worten**, auf Wunsch vorgelesen („Ihr Fahrer Thomas ist in etwa 15 Minuten da“).
  4. **Hilfe-Knopf**: Fragen zur Bedienung beantworten („Wo sehe ich meinen Code?“), bei Problemen sofort an einen Menschen im Support-Chat weitergeben.

  Die KI bucht, zahlt, storniert und entscheidet nie selbst; Buchen und Anschreiben bereitet sie nur vor, der Nutzer bestätigt jedes Mal (Abschnitt 2a). Sie gibt keine Adressen, Telefonnummern oder E-Mails an den KI-Anbieter weiter.
- **Nicht geplant (entschieden 17.12.2026):** Angehörigen-Funktion (ansehen, vorschlagen, informieren) und Telefon-Bestellung. Damit entfallen auch die Fragen Einwilligung/Vollmacht und Telefon-Personal. Kann später nur mit neuer Entscheidung des Eigentümers wieder aufgenommen werden.

**Entscheidungen des Eigentümers (17.12.2026):**
1. Anrede: **Sie**.
2. Farben: Mockup-Farben bleiben, Blau wird **nicht** angeglichen.
3. Telefon-Bestellung: **nein** – alles läuft über die App.
4. Angehörige: **nein**, wird weggelassen.
5. Angebotsauswahl: **ein vorgeschlagenes Angebot mit Begründung, alle anderen mit einem Tipp sichtbar**. Die KI soll Senioren sinnvoll helfen (siehe oben).

**Noch offen (vor dem Bau klären):** KI-Anbieter mit AVV, Datenschutzerklärung und Kostenrahmen (Abschnitt 6).

**Wann:** Erst beim Verschmelzen (Codewort **VERSCHMELZEN**, `docs/VERSCHMELZEN.md`, Teil e), zusammen mit dem KI-Assistenten. Bis dahin wird nichts davon in die echte App gebaut.
