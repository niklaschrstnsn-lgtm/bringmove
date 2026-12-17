# BringMove All-in-One – Konzept und Zielarchitektur

**Stand:** 16.12.2026 · **Status:** Entwurf zur Diskussion, nichts davon ist in der bestehenden App aktiviert.
**Zugehörig:** [Marktstart](ALL_IN_ONE_MARKTSTART.md) · [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md) · [Recht & Sicherheit](ALL_IN_ONE_RECHT.md)

> **Hinweis (17.12.2026):** Führende Planungsgrundlage ist der [Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md) mit den Entscheidungen des Eigentümers (Abschnitt 9) und der beschlossenen Reihenfolge. Dieses Konzept bleibt als Hintergrund gültig; wo es abweicht, gilt der Gesamtplan.

Kennzeichnung: **A** = Annahme (unbekannt, vor Entscheidungen messen oder einholen). **E** = Einschätzung, keine Messung.

---

## 1. Vision und Leitgedanke

Kunden beschreiben, was sie brauchen. BringMove verbindet sie mit den passenden Anbietern: private Verkäufer, Händler, Fahrer, private Helfer, Dienstleister, Handwerker, Geschäfte, Restaurants und Unternehmen. Auch ein Anliegen mit mehreren Beteiligten kann so als ein Vorgang laufen.

Langfristig umfasst die Plattform alle diese Bereiche. Keiner ist aus der Vision gestrichen:

| Bereich | Inhalt |
|---|---|
| Marktplatz | private und gewerbliche Produkte, neu und gebraucht, Gesuche |
| Transport & Lieferung | Kurier, Möbel und Großes, Einkäufe, zu Fuß, Fahrrad, Lastenrad, Auto, Transporter |
| Dienstleistungen & Handwerk | Montage, Reinigung, Garten, Umzug, zulassungspflichtiges Handwerk mit Nachweis |
| Private Helfer & Fahrer | Nebenverdienst mit klaren Grenzen (Gewerbe, Versicherung, erlaubte Tätigkeiten) |
| Geschäfte & Restaurants | Blumen, Getränke, Einzelhandel, Möbelhäuser, Verleih, Restaurants, Lebensmittel |
| Kunden- und Anbieterassistenz | Anliegen verstehen, passende Angebote zeigen, Anbieter beim Angebot unterstützen |
| Gegenseitiges Matching | BringMove sucht aktiv für beide Seiten und lädt passende Anbieter ein |
| Projekte | mehrere Anbieter in einem Vorgang (z. B. Kaufen, Liefern, Aufbauen; Feier) |
| Barrierefreiheit & Senior-Funktionen | große Schrift, einfache Sprache, Hilfe innerhalb der App (Support-Chat, KI-Hilfe) |

**Was die Vision nicht ist:** ein bewiesenes Geschäftsmodell. Ob die Bereiche wirtschaftlich tragen, wird je Kategorie gemessen. Neue Bereiche werden nur nach festen Kriterien aktiviert (siehe Marktstart, Abschnitt 6).

---

## 2. Architekturgrundsätze

1. **Ein Kern, viele Bereiche.** Identität, Vertrauen, Kommunikation, Vorgänge und Matching gibt es nur einmal. Jede Kategorie hat aber eigene Regeln, Verträge, Gebühren und eine eigene Freigabe über einen **Kategorie-Schalter**.
2. **Nur additiv.** Neue Tabellen kommen ausschließlich über neue Einträge am Ende von `MIGRATIONS` (`backend/src/migrations.ts`). Bestehende Tabellen, Endpunkte und Abläufe bleiben unverändert.
3. **Vermittler, nicht Leistungserbringer.** Jede Teilleistung ist ein eigener Vertrag zwischen Kunde und Anbieter. Sie hat eine eigene Zahlung, einen eigenen Beleg, eine eigene Stornierung und eine eigene Bewertung. BringMove koordiniert nur.
4. **KI schlägt vor, Regeln entscheiden, Menschen bestätigen.** Ein Sprachmodell versteht und erklärt. Was angeboten wird, kommt immer aus Daten. Was zulässig ist, entscheiden feste Regeln. Alles Verbindliche bestätigt ein Mensch.
5. **Datensparsam je Rolle.** Jede Rolle sieht nur, was sie für ihren Teil braucht. Vor der Beauftragung sehen Anbieter nur Ortsteil, ungefähre Größe und Zeitfenster.
6. **Nachvollziehbar.** Jede Matching-Entscheidung, jede Gebühr und jede Statusänderung wird mit Grund protokolliert.

---

## 3. Bausteine: Zielbild, heutige Vorbilder, Marktstart

| Baustein | Langfristiges Zielbild | Heute vorhanden (bleibt unverändert) | Zum Marktstart |
|---|---|---|---|
| Identität & Rollen | Ein Konto mit mehreren **Fähigkeiten**, je mit Prüfstatus. Rechte über eine zentrale Prüfung `can(nutzer, aktion, objekt)`. Organisationen mit Mitgliedern. | `users.role` (`customer`/`driver`/`admin`), `companies`, `team.ts`. Der Marktplatz steht schon allen Konten offen. | Bestehende Rollen. Mehrfachrollen erst nach dem tatsächlichen Transport-Start, vorher kein Umbau (entschieden 17.12.2026, [Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.1, Nr. 3). |
| Anbieterprofil & Möglichkeiten | Leistungen und Produkte mit eigener Preisregel, Qualifikationen mit Nachweis, Fahrzeuge, Werkzeug, Gebiet, Zeiten, regelmäßige Strecken, Grenzen, Benachrichtigungswünsche | `modes.ts`, `availability.ts`, `vehicles.ts`, `driver_documents`, `trade.ts`, `profile.ts` | Fahrer wie heute. Monteure als neue Anbietergruppe. |
| Katalog | Inserate und Shop-Sortiment mit **Quelle und Aktualisierungszeit**. Veraltete Angaben gelten nicht als verfügbar. | `items`, `item_images`, `CATEGORY_ATTRS`, `business_sellers` | Marktplatz privat und gewerblich |
| Bedarf & Matching | Bedarf → harte Prüfungen → Gewichtung → Einladung in Wellen → Protokoll. Menschliche Aufsicht in der Konsole. | `notifyNearby`, `fitsSchedule`, `fittingModes`, `slotTaken` | Regelbasiert für Fahrer und Monteure, ohne Sprachmodell |
| Vorgänge & Projekte | Projekt als Klammer und Teile mit Verweis auf bestehende Aufträge, Käufe oder künftige Buchungen. Abhängigkeiten zwischen Teilen. | Transport aus Kauf (`linkTransport`, `purchaseId`) | Kauf + Transport + Montage |
| Zahlung & Abrechnung | Ein Bezahlvorgang für den Kunden, intern getrennte Zahlungsposten je Teil (Split). Gebührenregeln je Kategorie, versioniert. Seit 17.12.2026 für Transport, Montage, kombinierte Aufträge, Kurier und weitere neue Dienstleistungskategorien: 8 % Provision auf den Anbieterbetrag, keine Servicepauschale ([Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.3). Warenverkauf über den Marktplatz, auch durch gewerbliche Händler und Shops, unverändert (5 %, mind. 0,50 €; bestehende Händlerregeln; Werbepakete). Belege je Teil. | `payments.ts`, `marketpay.ts` + `payment_lines`, `sellerpay.ts`, `receipts.ts`, `pricing.ts` | Nur bestehende Abläufe |
| Kommunikation | Gemeinsame Threads und ein Postfach. Neue Thread-Arten (`need:…`, `project:…`), neue Benachrichtigungstypen, zentrale Drosselung, Nutzer-Einstellungen. | `messages` (Thread-Schlüssel), `notifications`, Push-Kategorien, `email.ts`, `ratelimit.ts` | Bestehend |
| Vertrauen & Sicherheit | Prüfstufen je Fähigkeit, Nachweise, Meldungen, Fälle, Audit. Sperrliste für regulierte Tätigkeiten. | `documents.ts`, `reports`, `cases`, `audit_log`, `contact.ts` | Bestehend, dazu Prüfregeln für Monteure |
| KI-Dienst | Serverseitiger Zugang zum Sprachmodell, Werkzeuge nur auf echte Daten, Testkatalog, Protokoll, Kostenbremse je Gespräch | – | **Aus.** Geführtes Formular, KI erst nach Belegen aus Handvermittlung. |
| Barrierefreiheit & Senior | Im Design-System: Schriftgröße, Kontrast, einfache Sprache, große Schaltflächen. Keine Angehörigen-Funktion (entschieden 17.12.2026, PR #109). | `ui.tsx`, `accessibilityRole` | Grundlagen |
| Datenschutz | Datenminimierung, Löschfristen, Datenschutz-Folgenabschätzung, „Warum sehe ich das?“ | `privacy.ts`, Löschjobs, `forgetLocation` | Bestehend |
| Kennzahlen | Liquidität, Deckungsbeitrag und Umgehung je Kategorie | `cockpit.ts`, `campaigns.ts` | Pilot-Kennzahlen |

---

## 4. Datenmodell-Skizze (später, nur als neue Tabellen)

Die Skizzen sind Vorschläge für spätere Migrationen. Sie wurden **nicht** angelegt.

```text
user_capabilities   (user_id, capability: seller|driver|service|helper|shop_member, status: pending|approved|paused|rejected,
                     verified_at, details JSON)            -- users.role bleibt Hauptrolle
organisations       (id, kind: shop|company|rental, name, legal_info JSON)   -- Vorbild: companies
organisation_members(org_id, user_id, role: owner|staff)                     -- Vorbild: team.ts

provider_offerings  (id, provider_id, kind: service|product, title, price_rule JSON, source, updated_at)
provider_qualifications(provider_id, code, evidence_upload_id, status, checked_by, checked_at)
provider_areas      (provider_id, zip|lat/lng, radius_km)
provider_routes     (provider_id, from, to, weekdays, time_from, time_to, max_detour_km)
notification_prefs  (user_id, topics JSON, max_per_day, quiet_from, quiet_to, min_score, digest BOOL)

needs               (id, customer_id, kind, required_skill, qualification, size, weight, qty, from, to,
                     window_from, window_to, budget_cents NULL, share_consent BOOL, status, created_at)
matches             (need_id, provider_id, score, factors JSON, reasons JSON, blockers JSON,
                     status: found|invited|viewed|offered|declined|expired|chosen|booked, wave, created_at)
match_notifications (match_id, channel, sent_at, suppressed_reason NULL)     -- Spam-Schutz nachvollziehbar

projects            (id, customer_id, title, budget_cents NULL, status, created_at)
project_parts       (project_id, kind: purchase|transport|assembly|booking, ref_id, depends_on NULL, status)
bookings            (id, kind, customer_id, provider_id, price_cents, fee_cents, status, …)  -- für Nicht-Transport
fee_rules           (category, version, model JSON, valid_from)             -- Transport bleibt in pricing.ts
```

`project_parts.ref_id` zeigt auf **bestehende** Datensätze (`purchases`, `orders`), ohne sie zu verändern. Neue Leistungen wie Montage oder Shop-Bestellungen bekommen eigene `bookings`.

---

## 5. Gegenseitiges Matching (Kernfunktion)

### 5.1 Grundsatz
Ein Treffer ist nur eine **Einladung**.
- Anbieter entscheiden selbst: ansehen, Angebot abgeben, Kontakt aufnehmen oder ablehnen.
- Kunden entscheiden selbst, wen sie beauftragen.
- Kosten entstehen erst nach ausdrücklicher Bestätigung („zahlungspflichtig buchen“).
- Preise, Produkte und Verfügbarkeiten stammen nur aus den Angaben der Anbieter. Fehlt ein Preis, steht dort „Preis nennt der Anbieter im Angebot“.

### 5.2 Ablauf
1. **Bedarf:** Der Kunde beschreibt sein Anliegen und stimmt zu, dass passende Anbieter es unverbindlich sehen dürfen. Ohne diese Zustimmung wird niemand eingeladen.
2. **Harte Prüfungen.** Wer eine davon nicht erfüllt, wird nicht eingeladen; der Grund wird protokolliert.
   - Qualifikation und rechtliche Voraussetzung (Sperrliste regulierter Tätigkeiten)
   - Fahrzeug passt zu Größe, Gewicht und Strecke (Fuß und Rad mit Sicherheitsgrenzen wie in `modes.ts`)
   - Einsatzgebiet oder hinterlegte Strecke
   - Verfügbarkeit im Zeitfenster
   - freie Kapazität
   - Wunsch- und Grenzwerte des Anbieters (z. B. Mindestauftragswert)
   - Benachrichtigungseinstellungen
3. **Gewichtung** (0–100, Startwerte A):

   | Faktor | Punkte |
   |---|---|
   | Fähigkeit / Leistung | 25 |
   | Entfernung bzw. Umweg | 15 |
   | Zeit / Verfügbarkeit | 15 |
   | Preis zum Budget (aus der Preisregel des Anbieters) | 15 |
   | Zuverlässigkeit & Bewertung | 15 |
   | Fahrzeug / Kapazität | 10 |
   | gewünschte Ausführungszeit | 5 |

   Private und gewerbliche Anbieter werden gleich gewichtet. Neue Anbieter bekommen eine kleine, offen gekennzeichnete Startchance (Rotation), damit nicht immer dieselben Aufträge bekommen.
4. **Einladung in Wellen:**
   - Nur ab einer Mindest-Passung (Startwert A: 70).
   - Zuerst die 3 Besten. Reagiert innerhalb einer Frist (A) niemand, kommt die nächste Welle.
5. **Spam-Schutz:**
   - Tageslimit und Ruhezeiten je Anbieter.
   - Keine Doppelmeldung, auf Wunsch gesammelte Meldungen.
   - „Solche Vorschläge nicht mehr“.
   - „Warum bekomme ich das?“ an jeder Meldung.
6. **Strecken-Vermittlung:** Abholung und Ziel liegen im Korridor einer hinterlegten Strecke (Abstand zur Linie, Richtung stimmt, Umweg im Rahmen). Die Meldung nennt den Umweg in km und den möglichen Verdienst nach der eigenen Preisregel.
7. **Entscheidung des Kunden:** Der Kunde vergleicht die echten Angebote und wählt aus. Danach folgt die Buchung mit Endpreis und ausdrücklicher Bestätigung.

### 5.3 Formulierungen (Beispiele)
- **Fahrer:** „Wir haben einen Auftrag gefunden, der zu dir passen könnte. Ein Kunde benötigt Unterstützung bei einem Transport in deiner Nähe. Möchtest du dir den Auftrag ansehen und ein Angebot abgeben?“
- **Dienstleister:** „Wir haben jemanden gefunden, der deine Hilfe gebrauchen könnte. Eine Kundin in deiner Nähe sucht Unterstützung bei einer Möbelmontage. Möchtest du Kontakt aufnehmen und ein Angebot abgeben?“
- **Strecke:** „Du bist morgen ohnehin in Richtung Frankfurt unterwegs. Wir haben einen passenden Auftrag auf deiner Strecke gefunden. Möchtest du damit zusätzlich Geld verdienen?“
- **Privater Verkäufer:** „Jemand sucht genau das, was du anbietest.“
- **Unternehmen:** „Freie Kapazität heute 14–16 Uhr: 2 passende Aufträge.“
- **Kunde:** „BringMove sucht für dich: 7 geprüft · 3 eingeladen · 2 Angebote.“

### 5.4 Grenzen und Schutz
- Nur **registrierte** Anbieter mit Einwilligung werden eingeladen. Nicht angemeldete Geschäfte werden nicht angeschrieben (UWG).
- Die Gewichtung wird offen erklärt (Ranking-Transparenz nach § 312l BGB und P2B-Verordnung).
- Eine Nicht-Einladung ist kein Ausschluss: Anbieter können offene Bedarfe auch selbst durchsuchen.
- Ob das Matching nach der KI-Verordnung oder der Plattformarbeits-Richtlinie besondere Pflichten auslöst, ist offen (siehe [Recht](ALL_IN_ONE_RECHT.md)).

---

## 6. KI-Funktionen: Rolle und Grenzen

| Funktion | Darf | Darf nicht |
|---|---|---|
| Kunden-Assistenz | Anliegen verstehen, Rückfragen stellen, echte Angebote zusammenfassen, Vor- und Nachteile erklären | Preise, Verfügbarkeiten oder Lieferzeiten behaupten, die nicht in den Daten stehen; buchen; zur Eile drängen |
| Anbieter-Assistenz | Passende Bedarfe erklären, Angebotspreis aus der eigenen Preisregel vorschlagen, Profil-Lücken nennen | Preise aus dem Kundenbudget ableiten; Angebote ohne Zustimmung abgeben |
| Matching | Rangfolge nach offengelegten Faktoren | Harte Regeln übersteuern; regulierte Tätigkeiten an Unqualifizierte geben |
| „Drei Alternativen“ | Nur zeigen, wenn mindestens zwei echte Optionen existieren | Alternativen erfinden, um drei zu füllen |

Vor dem Einsatz eines Sprachmodells braucht es:
- einen Testkatalog mit echten Formulierungen,
- ein Gesprächsprotokoll mit Löschfrist,
- eine Kostenbremse je Gespräch,
- den Hinweis, dass eine KI antwortet (Transparenzpflicht),
- einen Weg zu einem Menschen.

---

## 7. Projekte mit mehreren Anbietern

- Ein Projekt ist eine **Klammer**: Teilaufgaben mit Anbieter, Angebot, Preis, Termin, Status und Abhängigkeiten.
- Jede Teilaufgabe wird bei Buchung ein **eigener Einzelvertrag** mit eigener Zahlung, eigenem Beleg und eigener Stornierung.
- Fällt ein Teil aus, weist BringMove auf abhängige Teile hin und sucht auf Wunsch Ersatz. Andere Teile werden nicht automatisch storniert.
- Anbieter sehen nur ihre eigene Teilaufgabe.
- **Gebühren:** je Teil nach der Regel seiner Kategorie, nie doppelt für dieselbe Leistung. Der Kunde sieht vor der Buchung den Gesamtpreis und die Aufteilung. Seit 17.12.2026: je Teil 8 % auf den betreffenden Anbieterbetrag (Transport, Montage, Kurier), keine Servicepauschale; ein Marktplatzkauf folgt unverändert der Marktplatz-Regel (5 %, mind. 0,50 €), auch bei gewerblichen Händlern und Shops. Liefert ein Shop über BringMove, gilt 8 % für die Lieferung; die Regel für die Ware bleibt.

---

## 8. Senior-Funktionen und Barrierefreiheit

- **Teil derselben App**, kein Extra-Programm. Barrierefreiheit ist Grundlage für alle Nutzer.
- **Einstellungen:** Schrift größer, Schaltflächen groß, hoher Kontrast, einfache Sprache, eine Frage pro Schritt, Hilfe immer sichtbar.
- **Sprache:** Spracheingabe und Vorlesen sind optional und standardmäßig aus, mit Hinweis, wohin die Audiodaten gehen. Die eingebaute Spracherkennung mancher Browser sendet Audio an deren Server. Alles bleibt per Tippen bedienbar.
- **Keine Angehörigen-Funktion** (entschieden 17.12.2026, PR #109): Alles läuft über die App, Hilfe gibt es über den Support-Chat und die KI-Hilfe (`KI_ASSISTENT_PLAN.md`, Abschnitt 8).
- **Sicherheit:** Kein Zugang zu Wohnungen durch ungeprüfte Personen. Für Dienste im Haushalt später mit erweitertem Prüfstatus (z. B. Führungszeugnis).

---

## 9. Kritische Entscheidungsmatrix (E)

Skala: ●●● hoch · ●● mittel · ● niedrig. Bei Technik und Recht bedeutet ●●● „schwer“ bzw. „riskant“.

**Status**
- **V** = nur in der Architektur vorbereitet
- **P** = im Prototyp gezeigt
- **S** = Marktstart (nach gesonderter Freigabe; bundesweit, Start zuerst dort, wo sich die meisten Interessenten eintragen – Entscheidung 13.12.2026)
- **L** = später, nach den Freigabekriterien

| Kategorie / Funktion | Kundennutzen | Anbieterinteresse | Technik | Recht | Wirtschaft | Abhängig von | Status |
|---|---|---|---|---|---|---|---|
| Marktplatz privat | ●●● | ●●● | ● (vorhanden) | ●● | ● allein | – | P · S |
| Marktplatz gewerblich (Gebrauchtmöbel) | ●● | ●● | ● (vorhanden) | ●● | ●● | Händler-Gewinnung | P · S |
| Transport groß | ●●● | ●● | ● (vorhanden) | ●●● | ●● | Fahrerdichte | P · S |
| Montage | ●●● | ●● | ●● | ●● | ●● | Transport, Versicherung | P · S |
| Kauf + Transport + Montage als Vorgang | ●●● | ●● | ●● | ●● | ●●● | alle drei | P · S |
| Gegenseitiges Matching (Fahrer, Monteure) | ●● | ●●● | ●● | ●●● | ●● | Anbieterprofile | P · S (regelbasiert) |
| Kurier klein / Besorgungen | ●● | ●● | ●● | ●● | ● | Dichte, Touren | P · L |
| Kleine Umzüge | ●● | ●● | ●● | ●●● | ●●● je Auftrag | Transport, Helfer | P · L |
| Verleih + Party-Projekte | ●● | ●● | ●●● | ●● | ●● | Projekte, Transport | P · L |
| Blumen / Geschenke | ●● | ● | ●●● | ● | ●● | Shop-Daten, Fahrer | P · L |
| Getränke | ●● | ● | ●● | ●● | ● | Party, Auto | P · L |
| Lokaler Einzelhandel | ●● | ● | ●●● | ●● | ●● | Shop-Daten | P · L |
| Restaurants | ●● | ● | ●●● | ●● | ● | Spitzenzeiten | P · L (ggf. Partner) |
| Lebensmittel | ●● | ● | ●●● | ●● | ● | Kommissionierung | P · L (zuletzt) |
| Reinigung / Garten | ●●● | ●● | ●● | ●●● | ● bei Provision | Abo-Modell | P · L |
| Handwerk (zulassungspflichtig) | ●●● | ●● | ●● | ●●● | ●● | Nachweisprüfung | P · L |
| Private Alltagshilfe | ●●● | ●● | ●● | ●●● | ● | Sicherheit | P · L |
| KI-Assistent (Sprachmodell) | ●● | – | ●●● | ●● | laufende Kosten | Datenqualität | P · L |
| „Drei Alternativen“ | ●● | ● | ●● | ●● | ● | echte Angebote | P · L |
| Projekte mit mehreren Anbietern | ●●● | ● | ●●● | ●● | ●●● | Vorgangs-Klammer | P · S (3 Teile) · L |
| Strecken-Matching | ● | ●● | ●●● | ●● | ● | Dichte, Routing | P · L |
| Barrierefreiheit (Design-System) | ●●● | – | ●● | ●● (BFSG) | – | – | P · S |
| Senior-Modus (ohne Angehörigen-Funktion) | ●●● | – | ●● | ●● | – | – | P · L |
| Mehrfachrollen | ●● | ●●● | ●●● | ●● | ● | Transport-Start (entschieden 17.12.2026) | V · P · L |
| Werbung / Hervorhebungen | ● | ●● | ● (vorhanden) | ●● | ● | Reichweite | V · L |
| Geschäftspakete (Abo) | – | ●● | ●● | ●● | ●● | belegter Nutzen | V · L |

---

## 10. Spätere Anbindung an die bestehende Plattform

Jeder Schritt braucht eine eigene Freigabe des Eigentümers:
1. Neue Tabellen per **neuer** Migration; Kategorie-Schalter standardmäßig aus.
2. Neue Endpunkte unter eigenem Pfad (`/api/aio/*`); bestehende Endpunkte bleiben unverändert.
3. Der Prototyp nutzt die Schnittstelle `PrototypeBackend` (`app/src/prototype/adapter.ts`). Eine `ApiBackend`-Umsetzung lässt ihn später gegen echte Endpunkte in einer Testumgebung laufen.
4. Aktivierung je Kategorie und Gebiet erst nach den Freigabekriterien ([Marktstart](ALL_IN_ONE_MARKTSTART.md)) und der Rechtsprüfung ([Recht](ALL_IN_ONE_RECHT.md)).

## 11. Offene Entscheidungen des Eigentümers
1. Startablauf „Kaufen – Liefern – Aufbauen“. Das Startgebiet ist dabei nicht offen: BringMove kommt bundesweit, gestartet wird zuerst dort, wo sich die meisten Interessenten eintragen (Entscheidung 13.12.2026).
2. Gebührenmodelle außerhalb des Transports. Bis zur Messung gelten sie nur als Annahmen. **Entschieden am 17.12.2026:** 8-%-Provisionsmodell für Transport, Montage, kombinierte Aufträge und Kurier, als Grundmodell auch für weitere neue Dienstleistungskategorien ([Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.3); Abweichungen je Kategorie nur per Geschäftsentscheidung. Nicht für den Warenverkauf über den Marktplatz (privat, gewerbliche Händler, Shops): dort bleibt alles unverändert, Shop-Gebühren für Waren bleiben offen.
3. Mehrfachrollen: **Entschieden am 17.12.2026:** erst nach dem tatsächlichen Transport-Start integrieren, vorher kein Umbau; bis dahin gilt die Festlegung „kein Mehrfachrollen-Umbau“ (`CLAUDE.md`) weiter ([Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.1, Nr. 3).
4. Zeitpunkt und Budget für Makler, Anwalt und Steuerberater.
