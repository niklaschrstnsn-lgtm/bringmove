# Abgleich: Vision „BringMove – Vision und Umsetzungsleitfaden“ und tatsächlicher Stand

**Stand:** 21.12.2026 · **Grundlage:** `main` = `53a90c3` · **Art:** Bestandsaufnahme, nur Dokumentation.

Dieses Dokument trifft **keine** Produkt-, Preis- oder Rechtsentscheidung. Wo es „Vorschlag“ sagt, ist es ein Vorschlag. Beschlossen ist nur, was in `docs/DECISIONS.md` oder in `docs/ALL_IN_ONE_GESAMTPLAN.md` Abschnitt 9 als Beschluss des Eigentümers steht.

Das Visionsdokument selbst liegt nicht im Repository. Der Eigentümer hat es am 21.12.2026 in der Sitzung übergeben. Zitate daraus sind als „Vision §…“ gekennzeichnet.

**Was geprüft wurde:**
- das Visionsdokument, vollständig gelesen;
- `main` `53a90c3`: die Backend-Module unter `backend/src`, die Tabellen in `db.ts` und `migrations.ts`, die App-Routen unter `app/src/app`;
- `docs/ALL_IN_ONE_GESAMTPLAN.md`, `ALL_IN_ONE_MARKTSTART.md`, `DECISIONS.md`, `IDEEN_KURIER_SHOPS_FOTOS.md`;
- die offenen Pull Requests;
- die Screenshots des Seitenrundgangs aus PR #128.

**Was nicht geprüft wurde:** das Live-System auf Render, echte Handys und das Verhalten der Dienste SMS, E-Mail, Zahlung und Karten.

**Bedeutung der Kennzeichen:**
- **vorhanden:** im Code auf `main` umgesetzt, mit Tests;
- **teilweise:** Teile sind da, Wesentliches fehlt;
- **fehlt:** nicht im Code; es kann aber im Prototyp oder in einem Plan stehen;
- **Widerspruch:** Vision, Beschluss und Code passen nicht zusammen;
- **Entscheidung:** braucht eine Entscheidung des Eigentümers.

---

## 0. Was sich heute auf `main` geändert hat

| PR | Inhalt | Stand |
|---|---|---|
| #129 | Marktplatz: Inserieren ohne bestätigte Handynummer, Inserate als Entwurf speichern (`item_drafts`, neue Migration) | am 21.12.2026 in `main` gemergt (`ef2d802`) |
| #130 | `docs/IDEEN_KURIER_SHOPS_FOTOS.md`: Kurier statt Fahrer, drei Abo-Stufen für Läden, Fotoerkennung, nur als Plan | am 21.12.2026 in `main` gemergt (`53a90c3`) |

Beide stammen aus einer anderen Claude-Sitzung. Die offenen PRs in Abschnitt 6 beruhen noch auf `d0537d2`, also auf dem Stand vor diesen Merges.

## 1. Kernaussage

1. Die Vision ist im Repository schon zu großen Teilen **geplant**. `docs/ALL_IN_ONE_GESAMTPLAN.md` ist seit dem Beschluss vom 17.12.2026 (Entscheidung 2) das führende Plandokument. Bereits beschrieben sind dort:
   - das Rosen-Beispiel (4.1);
   - Möbelkauf mit passendem Fahrzeug (4.2);
   - Handwerk (4.3) und Alltagshilfe (4.4);
   - Läden mit Katalog (1.4, Phase 6);
   - eine gemeinsame Vermittlung (3.1);
   - Projekte mit mehreren Teilen (2.1);
   - die Phasen 0 bis 9 (Abschnitt 7).
2. **Neu** gegenüber dem Repository sind diese Punkte der Vision:
   - Abo oder Flex für Unternehmen mit Tarifstufen (Vision §7). #130 enthält dazu einen ersten Vorschlag mit drei Abo-Stufen;
   - das 90-Tage-Gründerprogramm mit Erinnerungen und „Founding Partner – Darmstadt“ (§8);
   - ein Kunden-Gedächtnis der KI mit Einwilligung (§5);
   - Kennzahlen für den Pilot (§9);
   - Botschaften für die Website (§10). Diese setzt PR #121 schon weitgehend um, er ist aber nicht gemergt.
3. **Umgesetzt** sind Transport und Marktplatz, beides nur mit Testzahlung. Noch nicht im Code:
   - Dienstleistungen, Läden mit Shop, ein allgemeines Anbietermodell, eine gemeinsame Vermittlung;
   - die KI für Kunden;
   - Tarife und Abos.

## 2. Abgleichsmatrix

Die Bereiche folgen Vision §4 sowie §14 Punkt 4 (Kunden, Fahrer, Firmen, Marktplatz, Warteliste, Zahlung, KI).

| Bereich (Vision) | Stand | Was es gibt (Fundstelle) | Was fehlt |
|---|---|---|---|
| Kunden: Konto, Anfrage, Buchung, Bewertung, Probleme | **vorhanden** | `auth.ts`, `orders.ts` (Tabellen `orders`, `offers`), `ratings`, `issues.ts`, `cases`, `receipts.ts` | – |
| Transportvermittlung (§4.4) | **vorhanden** | Anfrage → Angebote → „Zahlungspflichtig buchen“ → Abholcode → Live-Standort (`tracking.ts`) → Übergabe; Festpreis-Angebote mit Direktbuchung (`listings.ts`); Benachrichtigung von Fahrern in der Nähe (`notifyNearby`) | Vermittlung mit Runden, Tageslimit und Begründung: nur im Prototyp (Gesamtplan 1.1, Zeile „Matching“) |
| Fahrzeugkapazität passt zum Gegenstand (§3 B) | **vorhanden** | `modes.ts`: Auto, Lastenrad, Fahrrad, zu Fuß mit Größen- und Gewichtsgrenzen; `vehicles.ts`; Fahrer sehen nur passende Aufträge | – |
| Kurierdienste (§4.5), Private liefern (§2) | **teilweise** | Transportarten zu Fuß, Rad und Lastenrad im Fahrerkonto; Prüfung mit Ausweis und Selfie; Kleingewerbe (`trade.ts`) | Rolle heißt „Fahrer“; Plan „Kurier“ in #130 (Abschnitt 3); offen sind Kleingewerbe-Pflicht, Versicherung und Mindestalter für Rad- und Fußkuriere |
| Montage und Möbelaufbau (§4.6) | **teilweise** | Aufbauhilfe als Zusatz des Fahrers (`orders.assembly`) | eigenständiger Monteur, `bookings`, `projects` (Gesamtplan 2.2, Phase 4); Beschluss 4 vom 17.12.: nie beides gleichzeitig |
| Handwerk (§4.7), Alltagshilfe und Reinigung (§3 C, §4.8) | **fehlt** | nur im Prototyp (`prototype/all-in-one`) | Kategorien, Nachweise je Kategorie, Terminbuchung, Stundensatz, Sicherheitsstufen (Gesamtplan Phasen 7 und 8) |
| Lokaler Marktplatz (§4.1) | **vorhanden** | `market.ts`: Biete und Suche, Kategorien mit Angaben, Suchaufträge, Merkliste, Werbepakete, Kauf mit privater oder Plattformzahlung (nur Test), Transport aus Kauf (`linkTransport`), Entwürfe (#129) | echte Zahlung |
| Gewerbliche Anbieter im Marktplatz | **teilweise** | `business.ts`: Händlerprofil mit Pflichtangaben, Prüfung in der Konsole, Inserate als „Händler“ mit Impressum und Widerrufsbelehrung | eigene Shop-Seite |
| Firmen-Shop (§6, §4.2) | **fehlt** | Inserate haben eine Anzahl (1–99, `items.quantity`), aber keinen Katalog | Firmenprofil mit Öffnungszeiten, Standort und Lieferoptionen; Katalog mit Bestand und Aktualität; Bestellverwaltung für Läden; Abholung im Laden; verderbliche Ware |
| Anbindung vorhandener Webseiten und Shops (§4.3, §6) | **fehlt** | nur `adlink.ts`: Übernahme von Angaben aus einem Kleinanzeigen-Link für Transporte | CSV- oder Feed-Import mit Freigabe durch den Laden; KI-Erkennung erst nach VERSCHMELZEN (#130, Abschnitt 2) |
| KI-gestützte Produkterfassung (§6) | **fehlt** | Plan Fotoerkennung (#130, Abschnitt 1) | gehört unter VERSCHMELZEN und braucht eine Kostenfreigabe |
| Unternehmensbereich (§4.10) | **teilweise** | Transportunternehmen mit Team (`company.ts`, `team.ts`, Einladungscodes, Zuteilung von Fahrten) | Firmen für Läden und Dienstleister, Verfügbarkeiten je Firma, Statistik für Firmen, Abrechnung |
| Allgemeines Anbietermodell (Vision §11 Stufe 1) | **fehlt** | jeder Anbieter ist technisch ein Fahrer (`users.role`) | `user_capabilities`, `provider_offerings`, Kategorienbaum (Gesamtplan 2.1, 2.2, Phase 3); ein Konto mit mehreren Rollen erst nach dem Transport-Start (Beschluss 3 vom 17.12.) |
| Abo oder Flex, Tarife (§7) | **fehlt** | – | Tarif- und Vertragsdaten, aktive Zustimmung, wiederkehrende Zahlung (Mollie nicht angeschlossen) |
| 90-Tage-Gründerprogramm (§8) | **fehlt** | Grundlagen vorhanden: Hintergrundaufgaben (`jobs.ts`), E-Mail-Postausgang (`email.ts`, `email_outbox`), Werbe-Erinnerung vor Ablauf als Vorbild | Testzeitraum mit Enddatum, Erinnerungen an Tag 1, 60, 80 und 90, Entscheidung des Unternehmens, Kennzeichen „Founding Partner“ |
| Warteliste | **teilweise** | `waitlist.ts`: Gruppen Kunde, Fahrer, Firma, Markt; Doppel-Opt-in; Auswertung in der Konsole | Gruppen „Anbieter“ (`provider`) und „Laden“ (`shop`) nur in **PR #121 (offen)** |
| Zahlung und Auszahlung (§12) | **teilweise** | `payments.ts`, `marketpay.ts`, `sellerpay.ts`, `payouts.ts`, Belege, Erstattungen; **nur Testmodus**; Mollie Connect nicht angeschlossen | echte Zahlung; die Echtgeld-Sperre für Auszahlungen (R-17) liegt in **PR #126 (offen)** |
| BringMove AI für Kunden (§5) | **fehlt in der App** | `KI_ASSISTENT_PLAN.md`; auf `wip/prototyp-ki-einverstaendnis` der KI-Testkatalog Fassung 12 und die Anbieteranfragen Fassung 6; Prototyp mit Einwilligung; Jarvis (`jarvis.ts`) nur für den Inhaber in der Konsole | Assistent in der App, Bedarfserfassung, Anfragen an Anbieter, Bestätigungen, Eskalation; Regel VERSCHMELZEN (`docs/VERSCHMELZEN.md`); Anbieterwahl D-9 offen |
| Kunden-Gedächtnis mit Einwilligung (§5) | **fehlt** | Datenauskunft und Löschfristen (`privacy.ts`), Einwilligungsversion für die Warteliste | Einwilligung, Ansehen, Ändern und Löschen der gemerkten Angaben, Begrenzung auf das Nötige, Rechtsgrundlage |
| Verbindlichkeit und Kontrolle (§5) | **vorhanden für Transport** | Buchung erst nach Angebot des Fahrers und „Zahlungspflichtig buchen“ durch den Kunden; Verschiebung braucht die Zustimmung des Kunden | für mehrere Anbieter in einem Vorgang (Projekte) fehlt es |
| Darmstadt (§9) | **vorhanden** | Servicegebiet 1 in `service_areas` (Migration 07), PLZ-Daten (`plzdata.ts`), Nachfrage je Gebiet in der Konsole | – |
| Kennzahlen für den Pilot (§9) | **teilweise** | Cockpit (`cockpit.ts`): Umsatz und Aufträge heute und in 7 Tagen, laufende Fahrten, Ereignisse. Statistik in der Konsole (`GET /api/staff/stats`, `staff.ts:508`; Anzeige `backend/console/console.js:564`): Anfragen erstellt, zugestellt, storniert, Stornoquote, abgelaufen ohne Fahrer, Ø Angebote je Anfrage, Umsatz und Provision. Auswertung der Werbung (`campaigns.ts`) | Zeit von der Anfrage bis zur Bestätigung, Fehlerquote, Wiederbestellrate, Zufriedenheit, Zahl der aktiven Händler und Shops |
| Website und Positionierung (§10) | **teilweise** | **PR #121 (offen):** „Alles aus deiner Nähe – gekauft, geliefert, aufgebaut.“, Live- und geplante Funktionen getrennt, neue Seite `/partner/` | Merge und Deploy; die Botschaften aus Vision §10 sind nicht wörtlich übernommen |
| Recht, Sicherheit und Vertrauen (§12) | **teilweise** | `docs/LEGAL_CHECKLIST.md`, `ALL_IN_ONE_RECHT.md`, Anwaltsunterlage (KI-Branch), Konsole mit Rollen, 2FA, Audit, Meldungen | anwaltliche Prüfung, AVV mit Brevo, AGB je Rolle und Kategorie |

## 3. Widersprüche zwischen Vision, Beschlüssen und Code

Alle fünf sind **offen**. Dieses Dokument löst keinen davon auf.

### W-1 – Provision 8 %
- **Vision §7:** „Frühere Gesprächsbeispiele wie 9,90 €, 19,90 € monatlich oder 8 % Provision sind ausdrücklich nur Diskussionswerte, keine beschlossenen Preise.“
- **Beschluss vom 17.12.2026** (`DECISIONS.md`, Gesamtplan 9.3):
  - 8 % auf den Betrag, den der Anbieter erhalten möchte, werden aufgeschlagen;
  - das gilt für Transport, Montage, kombinierte Aufträge und Kurierdienste, **nicht** für den Warenverkauf;
  - die Servicepauschale entfällt.
- **Code:**
  - `backend/src/config.ts`: `PLATFORM_FEE_PERCENT`, Standardwert 10, und `SERVICE_FEE_CENTS`, Standardwert 200. Das Modell ist also 10 % Abzug vom Fahrerpreis plus 2 €.
  - Die App zeigt „Vermittlungsprovision (10 %)“ auf der Abschlussseite, im Verdienst, bei den Festpreis-Angeboten und im Festpreis-Formular (Screenshots in PR #128).
- **Website (PR #121, offen):** zeigt schon 8 %.
- **Zu klären:** Gilt der Beschluss vom 17.12. weiter? Wenn ja, ist das 8-%-Modell im Visionsdokument nicht mehr offen, sondern nur noch nicht umgesetzt (D-4).

### W-2 – Flex-Provision auf Verkäufe
- **Vision §7, Modell B:** BringMove erhält einen Prozentsatz auf Verkäufe.
- **Beschluss vom 06.12.2026, bestätigt in 9.3:** Im Marktplatz zahlt der Käufer 5 %, mindestens 0,50 €. Der Verkäufer erhält den vollen Preis, auch als gewerblicher Händler oder Shop.
- Eine Provision für Läden auf Ware wäre eine **neue** Geschäftsentscheidung. #130 nennt dieselbe Gefahr: Wenn Abo und Gebühren nicht abgestimmt sind, zahlt der Laden doppelt.

### W-3 – Reihenfolge der Umsetzung
- **Vision §11:** Stufe 1 Anbieterfundament, Stufe 2 Shop, Stufe 3 Transport, Stufe 4 Geschäftsmodell, Stufe 5 KI, Stufe 6 Integrationen.
- **Beschluss 6 vom 17.12.2026:** Transport tatsächlich starten, parallel den Prototyp fertigstellen, danach das gemeinsame Backend, dann Montage, weitere Kategorien später.
- **Code:** Transport, also Stufe 3 der Vision, ist am weitesten. Ein Anbieterfundament im Sinne von Stufe 1 gibt es nicht.
- Vision §11 bittet ausdrücklich darum, die Reihenfolge am Repository zu prüfen. Ergebnis: Die Reihenfolge vom 17.12. passt zum tatsächlichen Stand.

### W-4 – Private als Lieferanten und ein Konto mit mehreren Rollen
- **Vision §2:** Privatpersonen übernehmen Lieferungen.
- **Code:** Das geht heute nur mit einem eigenen Fahrerkonto.
- **Beschluss 3 vom 17.12.:** Mehrere Rollen pro Konto erst nach dem Transport-Start.
- **Offen:** Kleingewerbe-Pflicht für gelegentliche Rad- und Fußkuriere (#130, Abschnitt 3).

### W-5 – Botschaft an Händler und tatsächlicher Funktionsumfang
- Die Händlerbotschaft in Vision §9 verspricht einen eigenen Shop und Bestellungen.
- Beides gibt es nicht (Abschnitt 2).
- Vision §9 und §10 verlangen selbst, dass Funktionen, die es noch nicht gibt, nicht als verfügbar beworben werden. Bis zum Shop dürfte die Ansprache nur sagen: Händlerprofil, Inserate im Marktplatz, Lieferung über BringMove.

## 4. Vorschlag für den Darmstadt-Start (MVP)

Das ist ein **Vorschlag**, keine Entscheidung.

| Stufe | Inhalt | Neue Technik |
|---|---|---|
| S1-Pilot (Ziel 28.12.2026, Releaseplan PR #125) | Transport mit Auto, Rad und zu Fuß, Marktplatz, nur Testgeld, nur bekannte Teilnehmer | keine; Voraussetzungen siehe Releaseplan |
| Founding Partner, erste Stufe | Läden legen das vorhandene Händlerprofil an, stellen Ware als Händler-Inserate ein und liefern über BringMove-Kuriere aus. Der Gründer betreut das Onboarding persönlich, die Anmeldung läuft über die Warteliste (Gruppen „Anbieter“ und „Laden“ aus #121) | keine; #121 muss dafür gemergt sein |
| Später, je mit eigener Freigabe | Shop-Seite (AP-4), Shop-Stufe „Start“ (AP-5), Gründerprogramm (AP-6) | siehe Abschnitt 5 |

**Nicht im MVP (Vorschlag):**
- KI für Kunden;
- Handwerk, Reinigung, Alltagshilfe;
- Import fremder Shops;
- bezahlte Tarife;
- weitere Städte.

Das deckt sich mit Gesamtplan Abschnitt 8 („Für den ersten Start zu umfangreich“).

## 5. Priorisierte Arbeitspakete (Vorschlag)

Jedes Paket ist ein kleiner PR auf einem eigenen Branch und braucht eine eigene Freigabe. Neue Migrationen gibt der Eigentümer einzeln frei. Kein Merge, kein Deploy und keine Zahlungsänderung ohne sein ausdrückliches Ja.

| AP | Inhalt | Module und Daten | APIs | Oberfläche | Tests | Risiko | Voraussetzung |
|---|---|---|---|---|---|---|---|
| AP-0 | Offene PRs abschließen (Abschnitt 6) | – | – | – | volle Prüfkette gegen `53a90c3` | gering | Ja des Eigentümers je PR |
| AP-1 | 8-%-Modell umsetzen (D-4) | `pricing.ts`, `config.ts`, `payments.ts`, `payouts.ts`, `receipts.ts`, `refunds.ts` | bestehende Endpunkte für Auftrag, Angebot und Verdienst | Angebot, Festpreis-Formular, Buchung, Abschluss, Verdienst, Belege; Konsole | `flow`, `payments`, `refunds`, `payout-guard`; Klicktests | **Zahlungslogik**: Haltepunkt nach den Regeln | W-1 geklärt; Rundung, Mindestpreis und Belegdarstellung festgelegt (9.3, „noch festzulegen“) |
| AP-2 | Kennzahlen für den Pilot | nur lesende Auswertungen in `cockpit.ts` bzw. der Statistik (`staff.ts`) | `GET /api/staff/cockpit` oder `GET /api/staff/stats` erweitert | Cockpit oder Statistik in der Konsole | Backend-Tests | gering | welche Kennzahlen (Vision §9) |
| AP-3 | „Kurier“ statt „Fahrer“ in der Sprache (#130, 3.1 und 3.2) | nur Texte; `role='driver'` bleibt | – | App, Website, E-Mails | Klicktests mit Textsuche anpassen | gering | Freigabe; Abstimmung mit #121 |
| AP-4 | Händlerprofil wird zur Shop-Seite | neue Felder oder Tabelle für Öffnungszeiten, Standort, Lieferoptionen, Kennzeichen „Founding Partner“ | z. B. `GET /api/shops/:id`, Erweiterung von `PUT /api/market/business` | neue Seite z. B. `market/shop/[id]`; Prüfung in der Konsole | Backend und Klicktest | mittel: **neue Migration** | Freigabe der Migration; Inhalt des Profils |
| AP-5 | Shop-Stufe „Start“ | Katalog mit Bestand; Bestellung beim Laden; Abholung oder Lieferung über `linkTransport` | neue Endpunkte unter eigenem Pfad | Shop, Warenkorb oder Einzelkauf, Bestellverwaltung für den Laden | Kauf → Transport → Übergabe | mittel bis hoch | AP-4; Widerruf und AGB für Läden; verderbliche Ware |
| AP-6 | Gründerprogramm ohne Bezahlung | Tarif- und Testdaten; Erinnerungen über `jobs.ts` und `email.ts` | Auswahl des Tarifs mit aktiver Zustimmung | Bereich für Unternehmen; Konsole | Erinnerungen an Tag 1, 60, 80 und 90; nachweislich nie ein Zahlungsvorgang | mittel | Vision §13 Punkte 4–9 entschieden |
| AP-7 | Gemeinsames Fundament (Gesamtplan Phase 3) | Kategorienbaum, `provider_offerings`, `match_invites`, `provider_prefs`, `matching/` | eigene neue Pfade | – | Paritätstest gegen das heutige Transport-Matching | mittel: Migrationen | nach dem Transport-Start (Beschluss 6) |
| AP-8 | Montage als eigene Kategorie (Phase 4) | `bookings`, `booking_offers`, `projects`, `project_parts` | neue Pfade | Kaufen – Liefern – Aufbauen | Projekt mit getrennten Posten | mittel | AP-7; Versicherung für Montage |
| AP-9 | KI für Kunden (Phase 5, VERSCHMELZEN) | `assistant.ts`, `/api/ai/*`, Einwilligung, Gedächtnis | `/api/ai/*` | Assistent in der App | KI-Testkatalog Fassung 12 | Datenschutz, Kosten | Codewort VERSCHMELZEN vom Eigentümer, Anbieterwahl D-9, AVV |
| AP-10 | Shop-Import (Vision §6, #130 Stufe Pro) | CSV oder Feed → Entwürfe → Freigabe | neue Pfade | Import-Assistent | Dubletten, keine erfundenen Preise | mittel | AP-5 |

**Abhängigkeiten:**
- AP-1 vor jeder neuen Kategorie, damit es nur ein Gebührenmodell gibt;
- AP-4 vor AP-5 vor AP-10;
- AP-7 vor AP-8;
- AP-6 braucht für bezahlte Tarife eine echte Zahlung (Mollie), nicht aber für den Testzeitraum selbst;
- AP-9 braucht VERSCHMELZEN.

## 6. Offene PRs und ihre Abhängigkeiten

| PR | Inhalt | Basis | Abhängigkeit oder Hinweis |
|---|---|---|---|
| #121 | Website „Alles aus deiner Nähe“, `/partner/`, Warteliste mit den Gruppen „Anbieter“ und „Laden“ (Migration `2026-12-19-01`) | `b876a28` | für den Founding-Partner-Weg nötig; Migration läuft beim nächsten Deploy; Backup vorher prüfen |
| #125 | Releaseplan S1-Pilot (Entwurf) | `d0537d2` | nur Doku |
| #126 | R-17: Echtgeld-Sperre für Auszahlungen, ersetzt #115 (Entwurf) | `d0537d2` | **vor jedem Deploy**; berührt Migrationen und muss gegen `53a90c3` geprüft werden (#129 hat eine Migration ergänzt) |
| #127 | Übergabe an ChatGPT (Entwurf) | `d0537d2` | nur Doku; legt `docs/uebergabe/` an wie dieser PR, andere Dateinamen |
| #128 | Seitenkatalog, Klicktest-Workflow, Issue-Vorlagen (Entwurf) | `d0537d2` | enthält die Seitenprüfung (`docs/pruefung/`) |
| #117 | Doku: Löschregeln für Prüfunterlagen und Zählabfrage Altbestand (nur lesen) | `eb0ccac` | Zählung des Altbestands an Prüffotos vor dem Pilot (E-05) |
| #118 | Doku: KI bucht und schreibt nur mit Einverständnis des Nutzers | `eb0ccac` | Grundlage für AP-9 und das Kunden-Gedächtnis |
| #115 | Auszahlungsschutz, durch #126 ersetzt | `eb0ccac` | schließen nach Entscheidung des Eigentümers |

## 7. Zwischenergebnis der Seitenprüfung

Die vollständige Seitenprüfung steht auf dem Branch von PR #128 unter `docs/pruefung/SEITENPRUEFUNG_2026-12-21.md`. Hier nur die Befunde, die diesen Abgleich berühren:

1. **Gebühren:** Abschlussseite, Verdienst, „Meine Angebote“ und Festpreis-Formular zeigen „Vermittlungsprovision (10 %)“, siehe W-1.
2. **Testgeld:** Verdienst und Abschlussseite zeigen Euro-Beträge ohne Hinweis auf Testgeld (R-18, offen).
3. **Bewegung reduzieren:** Die Abschlussanimation `SuccessCheck` (`app/src/components/anim.tsx`) beachtet die Einstellung nicht. Andere Animationen in derselben Datei tun es (`useReducedMotion`).

## 8. Entscheidungen, die vor einer Umsetzung nötig sind

Aus diesem Abgleich:
1. W-1: Gilt der Beschluss vom 17.12. zu 8 %?
2. W-2: Provision für Läden auf Ware oder unveränderte Marktplatz-Regel?
3. W-3: Gilt die Reihenfolge vom 17.12. weiter?
4. Wird #121 gemergt und deployt?

Aus Vision §13, unverändert offen:

5. Welche Funktionen sind beim Darmstadt-Pilot tatsächlich live?
6. Welche Rollen dürfen privat, welche nur gewerblich angeboten werden?
7. Welche Kategorien starten zuerst?
8. Welche Funktionen enthalten Starter, Shop und Business AI?
9. Welche Abo-Preise und Flex-Provisionen gelten?
10. Auf welchen Betrag wird eine Provision berechnet? Für Transport, Montage und Kurier beantwortet das der Beschluss vom 17.12., falls er gilt (W-1).
11. Gilt die 90-Tage-Testphase für alle oder nur für ausgewählte Gründungspartner?
12. Sind während der Testphase auch BringMove-Provisionen ausgesetzt?
13. Welche Funktionen bleiben nach der Testphase kostenlos?
14. Welche externe Shop-Anbindung kommt zuerst?
15. Welche KI-Aktionen brauchen eine vorherige Freigabe durch den Nutzer?
16. Welche Kundendaten darf das Gedächtnis speichern?

Rechtsfragen (Vision §12, `LEGAL_CHECKLIST.md`) sind vor jedem Produktivstart fachlich zu prüfen. Dieses Dokument ist keine Rechtsberatung.
