# KI-Assistent – Konzept für die spätere Zusammenführung

Stand: 16.12.2026 · Freigabe der Dokumentation durch den Eigentümer · **Nur Konzept, nichts davon ist gebaut oder eingeschaltet.**

Die KI ist heute nur ein Prototyp auf dem Branch `prototype/all-in-one` (eigener Chat, nur Beispieldaten). Dieses Dokument beschreibt, **wie** sie später in die echte App kommt. **Wann** das passiert, bestimmt nur der Eigentümer mit dem Codewort **VERSCHMELZEN** (Ablauf: `docs/VERSCHMELZEN.md`). Bis dahin wird nur an der echten App normal weitergearbeitet.

## 1. Grundidee: zwei Wege, der Kunde entscheidet

| | Normaler Modus | KI-Assistent |
|---|---|---|
| Verfügbarkeit | **immer**, Standard | **freiwillig**, nur nach Zustimmung |
| Bedienung | Formulare, Suche, Angebote vergleichen, Anbieter selbst wählen | Wunsch beschreiben (Text, später evtl. Sprache), KI füllt aus, fragt nach, erklärt |
| Buchen/Bezahlen | Kunde selbst | **Kunde selbst** – genau wie im normalen Modus |

- Beim ersten Öffnen (nach der Umstellung) eine Karte „Wie möchtest du BringMove nutzen?“ – Normal ist vorausgewählt, KI steht gleichwertig daneben.
- Jederzeit umschaltbar unter Profil → „KI-Assistent“ (Einschalten, Ausschalten, Zustimmung widerrufen).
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
4. Später, jeweils eigene Entscheidung (Gebühren noch nicht beschlossen): Marktplatz-Hilfe, Montage-Projekte, vereinfachter Modus für ältere Menschen, Sprache/Diktat.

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
