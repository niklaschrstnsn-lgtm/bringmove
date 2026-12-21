# BringMove als All-in-One-Plattform: Gesamtplan

**Führende Planungsgrundlage** (Entscheidung des Eigentümers, 17.12.2026). `MASTERPLAN.md` und `KI_ASSISTENT_PLAN.md` verweisen hierher.
**Stand:** 17.12.2026 (am selben Tag aktualisiert) · Was genau auf welchem Stand untersucht wurde, steht im **Prüfstand** unten.
**Status:** Planung. Beschlossen sind nur (a) die Entscheidungen des Eigentümers vom 17.12.2026 (Abschnitt 9.1) und (b) die früheren Beschlüsse, auf die dieser Plan aufbaut (Abschnitt 9.2, mit Fundstelle), und (c) das Provisionsmodell vom 17.12.2026 (Abschnitt 9.3). Alles andere ist Vorschlag; nichts aus diesem Plan ist neu gebaut oder aktiviert.
**Zugehörig:** [Konzept](ALL_IN_ONE_KONZEPT.md) · [Marktstart](ALL_IN_ONE_MARKTSTART.md) · [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md) · [Recht & Sicherheit](ALL_IN_ONE_RECHT.md) · Prototyp: `docs/PROTOTYP_ALL_IN_ONE.md` und `docs/PROTOTYP_VERBESSERUNGSPLAN.md` (nur auf dem Branch `prototype/all-in-one`)

**Kennzeichnung:**
- **[Code]** = im Code auf `main` (`bdf67e8`) vorhanden. Das sagt nichts darüber, ob es getestet oder im Live-Betrieb geprüft ist.
- **[Code + Test]** = im Code vorhanden, und im Repo gibt es dafür automatische Backend-Tests (Testdateien in Klammern, Namen ohne `.test.ts`). Ob die Tests jede Einzelheit der Zeile abdecken, wurde **nicht** im Einzelnen geprüft.
- **[Code ungeprüft]** = nur aus der Doku bekannt, im Code nicht selbst nachgesehen.
- **[Betrieb ungeprüft]** = im Code vorhanden, aber nicht im Live-Betrieb geprüft (z. B. ob Nachrichten tatsächlich ankommen).
- **[Sim]** = nur im Prototyp, mit Beispieldaten.
- **[fehlt]** = gibt es nicht.
- **A** = Annahme. **E** = Einschätzung, keine Messung.

### Prüfstand: was tatsächlich untersucht wurde

| Was | Stand | Ergebnis |
|---|---|---|
| Bestandsaufnahme `main` (Code und Doku gelesen) | `b5f3830` | Grundlage von Abschnitt 1 |
| Abgleich mit dem aktuellen `main` | `bdf67e8` (PR #109) | Zwischen `b5f3830` und `bdf67e8` wurde **nur Dokumentation** geändert: Senioren-Ansicht ohne Angehörigen-Funktion und ohne Telefon-Bestellung (`KI_ASSISTENT_PLAN.md`, `VERSCHMELZEN.md`, `docs/senioren/`). **Kein Code geändert**, deshalb gelten die Aussagen über den Code auch für `bdf67e8`. Die Senioren-Entscheidung ist hier eingearbeitet (Abschnitte 1.1, 1.4, 4.4, 7, 9.2). |
| Backend-Integrationstests + Typprüfung | `bdf67e8`, selbst ausgeführt am 17.12.2026 | 178 von 178 bestanden, Typprüfung ohne Fehler |
| App-Lint und -Typprüfung, Demo-Build, Klicktests (e2e) | **nicht** auf `bdf67e8` ausgeführt | Zuletzt grün auf dem Prototyp-Branch. Dessen Basis ist `c8cdfc0`, also **ohne** #104–#109, u. a. ohne `refunds.ts`, `webpush.ts` und deren Klicktests (`rueckforderung.spec.ts`, `refund.spec.ts`). |
| Prototyp | `prototype/all-in-one` bei `769a7ab` | Bestandsaufnahme und 43 Prototyp-Klicktests grün. Spätere Commits auf dem Branch ändern nur Dokumentation. |
| Live-Betrieb auf Render | – | [Betrieb ungeprüft], nur aus der Doku bekannt |

---

## 0. Vorab: ein Widerspruch in der Doku (geklärt am 17.12.2026, siehe Abschnitt 9)

Auf `main` steht in `docs/VERSCHMELZEN.md` (16./17.12., aus einer anderen Sitzung): „Bis dahin: … **keine Änderungen am Branch `prototype/all-in-one`** …“.

Gleichzeitig wurden die Phasen 1–4a auf genau diesem Branch ausdrücklich vom Eigentümer freigegeben. Die direkten Freigaben gelten. Die Regel sollte aber angepasst werden, sonst blockiert sie Phase 4b–6 oder führt in späteren Sitzungen zu Verwirrung. Gemeint ist wohl: Der Branch wird **beim Verschmelzen** nur gelesen.

Außerdem gibt es inzwischen drei Plan-Dokumente nebeneinander:
- `MASTERPLAN.md` (`main`)
- `KI_ASSISTENT_PLAN.md` + `VERSCHMELZEN.md` (`main`)
- `ALL_IN_ONE_*.md` (nur Prototyp-Branch)

Vorschlag: Ein Dokument wird führend, die anderen verweisen darauf (siehe Phase 0 unten).

**Geklärt:** Die Regel in `VERSCHMELZEN.md` gilt nur für das Verschmelzen (Entscheidung 1). Führend ist dieser Gesamtplan mit den `ALL_IN_ONE`-Dateien (Entscheidung 2).

---

## 1. Ist-Zustand

### 1.1 Was es schon gibt

| Bereich | Reguläres Backend + App (`main`) | Prototyp |
|---|---|---|
| Konten & Rollen | **[Code + Test]** (team, company, google, beta, terms) Kunde, Fahrer, Unternehmen (= Fahrerkonto mit Firma), Teamfahrer (`team.ts`), Google-Login, Einladungscode, AGB-Fassungen (`terms.ts`); kein Mehrfachrollen-Konto (Entscheidung 06.12.) | [Sim] Konto mit mehreren Rollen (nur Ansicht) |
| Anbieter prüfen | **[Code + Test]** (trade, modes, staff, listings) Ausweis/Selfie (manuelle Freigabe), Führerschein, Kleingewerbe + Versicherungsbestätigung (`trade.ts`), Fahrzeugkatalog, Transportarten Auto/Lastenrad/Rad/Fuß (`modes.ts`) | [Sim] Nachweise Gewerbe/Haftpflicht für Monteure |
| Gebiet & Zeit | **[Code + Test]** (germany, availability, team) ganz Deutschland per PLZ, Servicegebiete, Einsatzradius, Verfügbarkeit/Abwesenheit, Doppelbuchungsschutz (`slotTaken`), Team-Kapazität | [Sim] Radius, Zeitfenster, Kapazität, feste Strecken |
| Transport | **[Code + Test]** (flow, listings, assembly, issues, refunds, refunds-migration; für die Live-Ortung `tracking.ts` keine eigene Testdatei gefunden) Anfrage → Angebote → Auswahl → „Zahlungspflichtig buchen“ → Abholung mit Code → Live-Ortung (`tracking.ts`) → Übergabe; Festpreis-Angebote + Direktbuchung (`listings.ts`); Montage als Fahrer-Option (`orders.assembly`); Anzeigen-Link (`adlink.ts`); Probleme am Abhol-/Lieferort (`issues.ts`); Erstattungen mit Verantwortung und Stellungnahme (`refunds.ts`) | [Sim] Transport als Projektteil |
| Preise | **[Code + Test]** (payments, flow, modes) 10 % Provision + 2 € Servicepauschale, Mindestpreis, Richtwert (so rechnet der Code; beschlossen ist seit 17.12.2026 das Provisionsmodell 8 %, Abschnitt 9.3, noch nicht umgesetzt) | [Sim] Preisregel je Anbieter (Grundpreis/km/Stockwerk, Stundensatz) |
| Marktplatz | **[Code + Test]** (market, purchaseflow, sellerpay, listing, extras, moderation) Biete/Suche, Kauf v2, private Zahlung, Plattformzahlung im **Testmodus**, Verkäufer-Auszahlung, Händler, Werbung, Suchaufträge, Transport aus Kauf | [Sim] Beispiel-Inserate |
| Zahlung | **[Code + Test, nur Testmodus]** (payments, purchaseflow, sellerpay) `payments.ts`, `marketpay.ts`, Belege; **Mollie Connect nicht angeschlossen** (im Code nachgesehen: `sellerpay.ts` lehnt Auszahlungen mit `PAYMENT_PROVIDER=mollie` ab; `payments.ts` kennt für die Kundenzahlung keinen Mollie-Weg, bei diesem Wert bliebe sie im Testmodus, gekennzeichnet als „Testzahlung“; [Betrieb ungeprüft]) | [Sim] Testbelege, nichts wird bezahlt |
| Kommunikation | **[Code + Test]** (push, webpush, sms, email, limits; [Betrieb ungeprüft]: ob Nachrichten im Live-Betrieb ankommen, nicht selbst geprüft) Chats, Benachrichtigungen, Push (nativ + Web Push neu), SMS/E-Mail über Brevo, Sammel-E-Mail, Kontaktdaten-Hinweis | [Sim] simulierte Nachrichten |
| Vertrauen | **[Code + Test]** (profile, staff, twofactor, moderation) Bewertungen, Vertrauensprofil (`profile.ts`), Meldungen, Support-Fälle, Konsole mit Rollen, Audit, 2FA | [Sim] Begründungen „Warum bekomme ich das?“ |
| Betrieb | **[Code + Test]** (backup, privacy-cleanup, cockpit, campaigns, waitlist, extras, limits) Jobs, Drosselung, Sicherungen, Löschfristen, Datenauskunft, Cockpit, Werbe-Auswertung, Warteliste | – |
| Matching | **[Code + Test, nur Transport]** (availability, modes, flow, push) `notifyNearby` + `fitsSchedule` + `fittingModes`: Fahrer werden informiert, ohne Runden, ohne Tageslimit, ohne Begründung | [Sim] beidseitig, harte Prüfungen, 3 je Runde, 2 Runden, Tageslimit, Team-Protokoll, B1 (Phase 4a) |
| Mehrere Dienstleister | **[Code + Test]** (market, purchaseflow) nur Kauf + Transport (`linkTransport`) | [Sim] Projekt Kauf + Transport + Aufbau, getrennte Verträge |
| Geschäfte (Blumen usw.) | **[fehlt]** | [Sim] Beispiel-Läden, Rosen-Ablauf mit Selbstabholung |
| Dienstleistungen (Reinigung, Garten, Handwerk, Hilfe) | **[fehlt]** | [Sim] Kategorien, Absichten, Beispiel-Anbieter |
| KI | **[fehlt]**, nur Konzept (`KI_ASSISTENT_PLAN.md`) | [Sim] regelbasiert + Claude nur im Artifact nach Zustimmung, Sprache, Vorlesen |
| Senioren-Ansicht | **[fehlt]**, Mockups + Entscheidungen auf `main` (`docs/senioren/`, „Sie“, eigene Farben, alles über die App, keine Angehörigen-Funktion, keine Telefon-Bestellung – PR #109) | [Sim] erster Entwurf (`Extras.tsx`, zeigt noch „Familie hilft mit“; für die echte App gelten die Mockups) |

### 1.2 Was nur Simulation ist
Alles im Prototyp:
- Anbieter, Läden, Produkte, Preise, Antworten (`data/simulation.ts`);
- Uhr, Tageslimits (je Browser), Zahlungen, Belege, Nachrichten;
- die „KI“ ohne Claude (Regeln).

Auf `main` ist die Zahlung echt programmiert, aber nur im Testmodus.

### 1.3 Was doppelt existiert (wichtig für die Architektur)

1. **Drei Auswahl-Logiken im Prototyp:**
   - `ai/proposals.ts`: Kundenseite, Pakete;
   - `ai/matching.ts`: Anbieterseite „Für dich vorgeschlagen“, eigene Punkte 45/25/20/10;
   - `ai/network.ts` + `rounds.ts`: Projekt-Einladungen.

   Dazu kommt eine vierte im Backend (`notifyNearby`). Ziel: **eine** Vermittlungs-Engine.
2. **Zwei Wege zum Möbelkauf mit Lieferung im Prototyp:** Assistent („Kaufen und liefern lassen“ → Order) und Projektformular (→ Projekt mit Teilen).
3. **Zwei Arten Angebot im Anbieterbereich:** offene Anfragen (`sendOffer`) und Einladungen (`answerInvite`).
4. **Montage zweimal:** als Fahrer-Option (`orders.assembly`, echt) und als eigener Monteur-Teil (Sim). Bei einer Zusammenführung darf sie nie doppelt berechnet werden.
5. **Kategorien dreimal:** `domain.ts CATEGORIES` (echt, Format fest wegen Website), Marktplatz-Kategorien `CATEGORY_ATTRS` (echt) und `data/categories.ts` (Sim).
6. **Datenschutz-Filter zweimal:** `contact.ts` (echt) und `persist.ts`/`maskPrivate` (Sim).
7. **UI-Kit doppelt**, bewusst seit Phase 3: `kit/ui.tsx` als Kopie von `components/ui.tsx`.
8. **Zwei Senioren-Entwürfe:** Prototyp vs. Mockups. Laut `main`-Doku gelten die Mockups.
9. **Plan-Doku dreifach**, siehe Abschnitt 0.

### 1.4 Was für die vollständige Plattform fehlt
- **Allgemeines Anbietermodell:** Dienstleister, Helfer, Läden, Firmen anderer Branchen. Heute ist jeder Anbieter technisch ein Fahrer.
- **Fähigkeiten-/Leistungskatalog** mit Regeln je Kategorie: Nachweise, Sperrliste, Preisarten.
- **Allgemeine Bedarfe** außer Transport, Buchungen für Dienstleistungen (Termin, Stundensatz, Kostenvoranschlag, Wiederholung) und Projekte mit mehreren Teilen und Abhängigkeiten.
- **Engine mit Runden, Tageslimit, Protokoll und Begründungen** im Backend, Einladungsprotokoll als Tabelle.
- **Shop-Katalog** mit Bestand und Aktualität, Abholung im Laden, verderbliche Ware.
- **Echte Zahlung:** Mollie Connect mit getrennten Posten je Teil, Auszahlungen an Private und Firmen.
- **Weitere Prüfungen:** Handwerksrolle, Führungszeugnis bei Zugang zu Wohnungen, Versicherung je Kategorie.
- **KI-Dienst** (`assistant.ts`, `/api/ai/*`) und Senioren-Ansicht. Eine Angehörigen-Funktion ist nicht geplant (Entscheidung 17.12.2026, PR #109).
- **Storno, Ersatzanbieter und Teilerstattung je Projektteil** (Prototyp-Phase 5).
- **Recht:** AGB je Rolle/Kategorie, DSFA für Matching, P2B-/§ 312l-Ranking-Transparenz, DAC7.

---

## 2. Zielarchitektur: ein System für alle Anbieter und Kategorien

### 2.1 Kernobjekte

```
Konto ─┬─ Fähigkeiten (Kunde, Verkäufer, Fahrer, Dienstleister, Helfer, Geschäft) je mit Prüfstatus
       └─ Organisation (Firma, Laden) mit Mitgliedern  ← Muster aus companies/team.ts

Kategorie (Baum)  ── Regeln: nötige Nachweise · erlaubte Preisarten · Sperrliste · Sicherheitsstufe ·
                     Vertragsvorlage · Gebührenregel (versioniert) · Matching-Gewichte (versioniert)

Anbieter-Leistung = Fähigkeit × Kategorie
   ├─ Preisregel   (fest | Grundpreis+km | Stundensatz+Mindestzeit | je Stück | „nur Kostenvoranschlag“)
   ├─ Gebiet       (Radius | PLZ-Liste | feste Strecke)          ← area.ts, serviceareas.ts
   ├─ Verfügbarkeit + Kapazität                                  ← availability.ts, teamCapacity
   ├─ Nachweise                                                  ← documents.ts, trade.ts
   └─ Einstellungen (max. Einladungen/Tag, Mindestbetrag, sofort/gesammelt, Pause)

Bedarf (Need)  ── Kategorie, strukturierte Angaben, Zeitfenster, Ort öffentlich = Stadtteil / privat = Adresse
Vorgang (Projekt) ── 1..n Teile mit Abhängigkeiten („Aufbau nach Lieferung“, „Abholung nach Bezahlung im Laden“)
Teil ── Vermittlungslauf → Einladungen (Runden) → Angebote → Wahl der Kundin
     ── Buchung = eigener Vertrag  →  Ausführung (Status, Codes, Ortung)  →  Abschluss
     ── Zahlungsposten · Auszahlung · Beleg · Bewertung · Problem/Erstattung je Teil
```

### 2.2 Abbildung auf Bestehendes (nur additiv, nichts umbauen)

| Teil-Art | Speicherort | Status |
|---|---|---|
| Transport | `orders` + `offers` (unverändert) | echt |
| Marktplatzkauf | `purchases` (unverändert) | echt |
| Kauf woanders | `adUrl` am Transport (unverändert) | echt |
| Dienstleistung | **neu** `bookings` + `booking_offers` | fehlt |
| Ladenkauf | **neu** `shop_orders` (oder später) | fehlt |
| Klammer | **neu** `projects` + `project_parts (kind, ref_id, depends_on)` | fehlt |
| Vermittlung | **neu** `needs`, `match_runs`, `match_invites` (Einladungsprotokoll, Tageslimit), `provider_prefs` | fehlt |
| Fähigkeiten | **neu** `user_capabilities`, `provider_offerings`; `users.role` bleibt Hauptrolle | fehlt; Mehrfachrollen erst nach dem Transport-Start (Entscheidung 3) |

Alles über **neue** Migrationen am Ende von `MIGRATIONS`, jede einzeln vom Eigentümer freigegeben. Neue Endpunkte kommen unter eigenen Pfaden; bestehende bleiben unverändert.

### 2.3 Zusammenspiel in einem Satz
Die Kundin äußert einen Bedarf. Ein **Rezept** (Vorlage, keine KI) zerlegt ihn in Teile. Jeder Teil durchläuft dieselbe Engine. Die Kundin wählt je Teil selbst und bestätigt **einmal**. Daraus entstehen getrennte Verträge mit getrennten Posten, Belegen, Stornos und Bewertungen.

---

## 3. Intelligente Vermittlung in beide Richtungen

### 3.1 Eine Engine, Kategorie-Bausteine
- **Gemeinsamer Ablauf**, den es im Prototyp schon gibt und der portierbar ist (`rounds.ts` ist bewusst eine reine Funktion):
  1. harte Prüfungen;
  2. Gewichtung, nur für die Reihenfolge;
  3. Runde mit höchstens 3 Einladungen;
  4. Frist;
  5. Neuprüfung;
  6. zweite Runde;
  7. B1;
  8. Protokoll mit Gründen;
  9. anonyme Zusammenfassung für die Kundin.
- **Kategorie-Bausteine** liefern nur eigene Prüfungen und die Preisberechnung:
  - Transport: `fittingModes`, Fahrzeug, `fitsSchedule`, `slotTaken`, Mindestpreis, also die heutige Backend-Logik;
  - Montage: Gewerbe + Haftpflicht, Sperrliste Elektro/Wasser/Gas;
  - Handwerk: Handwerksrolle für Anlage-A-Gewerke;
  - Alltagshilfe: Ausweis + Führungszeugnis bei Wohnungszugang;
  - Laden: Produkt vorrätig + Öffnungszeit.
- **Gewichte je Kategorie versioniert.** Bis Pilotdaten da sind, sind sie nicht validierte Annahmen.

### 3.2 Richtung Kunde → Anbieter (Push)
Bedarf → Einladung an höchstens 3 Geeignete je Runde. Die Einladung hat:
- einen Text, nur mit dem, was laut Zustimmung geteilt wird;
- Gründe („Warum bekomme ich das?“);
- einen Preisvorschlag aus der **eigenen** Preisregel des Anbieters;
- eine Frist.

Der Anbieter entscheidet selbst: Angebot oder Absage mit Grund. Er wird nie verpflichtet.

### 3.3 Richtung Anbieter → Bedarf (Pull)
- **„Für dich passend“:** offene Bedarfe, für die der Anbieter alle harten Prüfungen besteht. Gleiche Engine, umgekehrt aufgerufen. Das ersetzt `ai/matching.ts`.
- **Strecken-Treffer:** Ein Fahrer fährt ohnehin A→B, und ein Auftrag liegt auf dem Weg. Im Prototyp gibt es das für Nadine.
- **Anbieter-Angebote** wie die heutigen Festpreis-Angebote (`listings.ts`), verallgemeinert auf Leistungen („Gartenpflege ab 25 €/Std.“). Kundinnen können direkt anfragen, der Anbieter bestätigt.

### 3.4 Komplexe Anfragen mit mehreren Anbietern
- **Rezepte (Daten, keine KI):**
  - „Blumen schicken“ = Ladenprodukt + (Selbstabholung | Lieferung).
  - „Gekauft, liefern + aufbauen“ = Kauf/Link + Transport + Montage.
  - „Umzug“ = Transport + Helfer + optional Endreinigung.
  - „Reparatur“ = Handwerk (+ Material).
- **Abhängigkeiten und Zeitketten:** Der Aufbau ist nur in Zeitfenstern nach der Lieferung möglich, das ist im Prototyp schon gebaut. Dazu kommen Übergaben per Code zwischen den Anbietern.
- **Kein Generalunternehmer:** Jeder Teil ist ein eigener Vertrag. Fällt ein Teil aus, gilt für ihn B1 oder Ersatz (Phase 5). Die anderen Teile bleiben bestehen.
- **Ohne KI vollständig nutzbar:** Rezepte sind Knöpfe und Formulare. Die KI ordnet einen freien Satz höchstens einem Rezept zu und füllt den Entwurf. Das Ergebnis wird mit `clean()` gegen erlaubte Werte geprüft. Preise, Verträge, Zahlung und Sicherheit bestimmt sie nie (wie in `KI_ASSISTENT_PLAN.md`).

---

## 4. Beispielabläufe

Jeder Schritt ist markiert: **[Code]** gibt es im Code auf `main` (ob getestet: siehe Tabelle 1.1 und Prüfstand), **[Sim]** nur im Prototyp, **[fehlt]** gar nicht.

### 4.1 Rosen kaufen und liefern lassen
1. **Eingabe:** klassisch über „Blumen verschicken“ (Strauß, Budget, Empfänger, Termin) oder per KI aus dem Satz „20 rote Rosen für meine Mutter, heute, 40 €“ [Sim, KI nur nach Zustimmung].
2. **Rezept „Blumen schicken“:** Ladenprodukt + Übergabe. Zuerst prüft BringMove, ob ein Laden ≤ 2 km von der Kundin entfernt ist; dann fragt es: „Selbst abholen oder liefern lassen?“ [Sim].
3. **Laden-Teil:** Nur Läden mit gepflegtem Produkt, Bestand und Öffnungszeit. Preise kommen aus dem Laden, nie erfunden [fehlt: Shop-Katalog].
4. **Liefer-Teil:** Engine mit Transportarten. XS/S kann Rad oder Lastenrad (`modes.ts` [Code]). Zeitfenster nach der Fertigstellung im Laden [fehlt: Abhängigkeit Laden→Fahrer].
5. **Wahl + einmal bestätigen:** zwei Posten. Ware → Laden, mit einer noch offenen Ladengebühr; der Warenverkauf ist nicht Teil des 8-%-Modells (9.3). Lieferung → Fahrer, 8 % auf den Fahrerbetrag, keine Servicepauschale (Provisionsmodell, Abschnitt 9.3; der Code rechnet noch 10 % + 2 € [Code für Transport]).
6. **Ausführung:** Der Laden meldet „fertig“, der Fahrer holt mit Code ab und übergibt an die Empfängerin. Der Grußkartentext wird nicht dauerhaft gespeichert [Sim].
7. **Fehlerfälle:** Empfängerin nicht da, Strauß welk, Laden ausverkauft → Ersatz oder Teilerstattung je Teil [fehlt, Phase 5].
8. **Offen:** Empfängerdaten (Telefon nur an den Fahrer?), Haftung für verderbliche Ware, Wirtschaftlichkeit kleiner Aufträge.

### 4.2 Möbel über Kleinanzeigen kaufen und transportieren
1. „Online gekauft? Link einfügen“: `adGuess` schlägt Bezeichnung, Kategorie und Größe vor, ohne die Anzeige abzurufen [Code].
2. Angaben: Stockwerk, Aufzug, Gewicht, Helfer, Zeitfenster, Richtwert [Code].
3. Fahrer bekommen die Anfrage über `notifyNearby` [Code], künftig über Runden mit Tageslimit [Sim → Backend].
4. Angebote → Auswahl → „Zahlungspflichtig buchen“ [Code, Zahlung im Testmodus].
5. **Optional Aufbau:**
   - **heute** als Fahrer-Option (+15 € je Seite im Richtwert) [Code];
   - **künftig** als eigener Monteur-Teil im Projekt [Sim, Phase 4a]. Es gilt eine Regel: entweder das eine oder das andere, nie beides.
6. Abholung mit Code, Ortung, Übergabe, Bewertung [Code]. Verkäufer nicht da → `issues.ts` (neuer Termin oder kostenlos stornieren) [Code].
7. Die Kaufzahlung läuft außerhalb von BringMove, also ohne Käuferschutz, und muss klar gekennzeichnet sein. Beim Kauf auf dem BringMove-Marktplatz laufen dagegen `purchases` + `linkTransport` + eine gemeinsame Zahlung [Code, Testmodus].

### 4.3 Handwerker für eine Reparatur
1. Eingabe: Was ist kaputt, Fotos, Ort (nur Stadtteil öffentlich), Wunschzeitraum. Die KI darf auf Wunsch nachfragen („Tropft es oder läuft es?“) [fehlt].
2. **Kategorie-Regel:** Ist die Arbeit zulassungspflichtig (z. B. Elektro, Gas/Wasser = Anlage A)? Dann nur Betriebe mit geprüfter Handwerksrolle. Einfache Arbeiten wie „Tür hängt“ dürfen auch Helfer mit Gewerbe machen. Die Sperrliste kann niemand übersteuern, auch die KI nicht [fehlt im Backend, Sperrliste nur Sim].
3. **Preisart:** Oft ist ein Festpreis vorab nicht seriös. Es gibt drei Wege: Festpreis, Stundensatz mit Obergrenze oder „Kostenvoranschlag nach Besichtigung“ (eigener Zwischenschritt mit optional bezahltem Besichtigungstermin) [fehlt].
4. Engine-Runden → Angebote mit Termin → Wahl → Bestätigung. Material wird getrennt ausgewiesen [fehlt].
5. Ausführung, Abnahme durch die Kundin, Fotos. Die Gewährleistung liegt beim Betrieb; BringMove vermittelt nur [fehlt].
6. **Offen:** Gebührenmodell (Provision lässt sich bei hohen Werten schwer durchsetzen, ein Abo wäre eine Alternative), Haftung für „geprüft“-Etiketten, Umgehung nach dem ersten Kontakt.

### 4.4 Private Alltagshilfe
1. Eingabe in der Normal- oder Senioren-Ansicht: Einkaufen begleiten, Arzttermin, Glühbirne wechseln. Eine Angehörigen-Funktion ist **nicht geplant**, Hilfe gibt es innerhalb der App über den Support-Chat und die KI-Hilfe (Entscheidung zur Senioren-Ansicht, 17.12.2026, PR #109) [Mockups auf `main`].
2. **Sicherheitsstufe hoch:**
   - geprüfte Identität;
   - Führungszeugnis bei Zugang zur Wohnung;
   - keine Bargeld- und Bankgeschäfte;
   - Kontaktperson im Notfall;
   - Ende des Termins wird bestätigt [fehlt].
3. **Abgrenzung:** Nachbarschaftshilfe vs. gewerblich, Minijob-Frage, Versicherung der Helfer. Muss vor dem Start rechtlich geklärt sein.
4. Engine mit Vorrang für Nähe, Bewertung und Zuverlässigkeit. Wiederkehrende Termine mit derselben Person sind ausdrücklich erlaubt [fehlt].
5. Zahlung über die Plattform: sehr geringe oder gar keine Gebühr für Private. Die Kundin zahlt ggf. eine kleine Schutzgebühr (A).
6. **Offen:** Personal für den Notfall. Die Fragen Vollmacht/Einwilligung für Angehörige und Telefon-Bestellung entfallen (PR #109); sie kommen nur mit einer neuen Entscheidung des Eigentümers wieder auf.

### 4.5 Ein Unternehmen erhält automatisch einen Vermittlungsvorschlag
Beispiel: Reinigungsfirma „X“ (Organisation mit 3 Mitarbeitenden).
- **Leistung:** Endreinigung, Preis je m² oder Stunde.
- **Gebiet:** Darmstadt + 15 km.
- **Kapazität:** 3 Termine pro Tag.
- **Mindestauftrag:** 80 €.
- **Benachrichtigung:** gesammelt.

1. Eine Kundin legt ein Umzugsprojekt an: Transport + Helfer + **Endreinigung**.
2. Die Engine prüft die Firma: Kategorie, Gebiet, Zeitfenster, freie Kapazität, Tageslimit, Mindestbetrag. Sie besteht → Einladung in Runde 1 [Logik Sim, Backend fehlt].
3. Die Firma bekommt den Vorschlag gebündelt (sofort oder gesammelt, wie eingestellt). Er enthält:
   - Stadtteil, Wohnungsgröße, Datum;
   - die Begründung;
   - den Preisvorschlag aus **ihrer** Preisregel;
   - die Frist.

   Name und Adresse der Kundin sieht die Firma erst nach der Buchung.
4. Die Firma sendet ein Angebot. Innerhalb der Firma wird später eine Mitarbeiterin zugewiesen (Muster `orders.assigned_driver_id` [Code] → verallgemeinern).
5. Gebucht → Vertrag zwischen Kundin und Firma. Die Firma sieht ihre Einnahmen; die Gebühr ist noch nicht festgelegt.
6. Sagt die Firma ab, steht der Grund im Team-Protokoll, und sie wird für diesen Teil nicht erneut gefragt [Sim].

---

## 5. Technische Architektur

### 5.1 Weiterverwenden (unverändert)
- Auth und Team
- Prüfungen: `documents`, `trade`, `vehicles`, `modes`
- Gebiete: `area`, `serviceareas`, `plz`
- Verfügbarkeit: `availability`
- Transport: `orders` / `offers` / `listings` / `pricing` / `issues` / `refunds` / `tracking`
- Marktplatz: `market`, `marketpay`, `sellerpay`
- Kommunikation: `messaging`, `webpush`, `email`
- Vertrauen: `profile`
- Betrieb: `ratelimit`, `jobs`, `privacy`, `contact`, Konsole/`staff`/`cockpit`

### 5.2 Zusammenführen
| Heute | Ziel |
|---|---|
| `notifyNearby` + `fitsSchedule` + `fittingModes` + `slotTaken` (Backend) und `network.ts` / `rounds.ts` / `matching.ts` / `proposals.ts` (Prototyp) | **ein Modul** `backend/src/matching/` (Engine + Kategorie-Bausteine). Transport wird der erste Baustein. Zuerst ein **Paritätstest**: Für Transport kommt dasselbe heraus wie heute, erst danach werden Runden und Tageslimit eingeschaltet. |
| Prototyp: zwei Wege zu „Kaufen und liefern“ | ein Rezept, zwei Oberflächen (Assistent und Formular) |
| `orders.assembly` vs. Monteur-Teil | „entweder–oder“: Fahrer mit Aufbauhilfe **oder** eigener Monteur, nie beides gebucht und berechnet (Entscheidung 4) |
| drei Kategorienlisten | ein Kategorienbaum. `domain.ts CATEGORIES` bleibt im Format, weil die Website ihn per Regex liest, und wird daraus abgeleitet oder bleibt eine Teilmenge. |
| `contact.ts` + `maskPrivate` | ein Datenschutz-Filter im Backend, gleiche Muster in der App |

### 5.3 Prototyp, Backend und KI langfristig
- **Prototyp:** bleibt Spielwiese und Testfeld für Abläufe, nie Produktion. Reine Logik (`rounds.ts`, Prüf- und Preisfunktionen, `providerView`) ist so geschrieben, dass sie **Datei für Datei** ins Backend übernommen werden kann: ohne React, mit Tests.
- **Schnittstelle:** `PrototypeBackend` → `MockBackend` (nur Prototyp) und später `ApiBackend` (echte Endpunkte in einer Testumgebung).
- **KI:** nur serverseitig (`assistant.ts`, Schalter `ASSISTANT_ENABLED` aus, Kostenlimit, Protokoll), wie in `KI_ASSISTENT_PLAN.md` festgelegt. Sie füllt nur Entwürfe. Der Ablauf `VERSCHMELZEN` bleibt der einzige Weg in die App.
- **Skalierung (ehrliche Grenze):** `node:sqlite` und **ein** Render-Dienst reichen für den Pilot und mehrere Städte (E). Für viele Städte mit Live-Ortung und Matching-Jobs braucht es später eine Server-Datenbank (z. B. Postgres) und mehrere Instanzen. Das jetzt umzubauen wäre zu früh; die neuen Tabellen sollten aber ohne SQLite-Sonderwege entworfen werden.

---

## 6. Geschäftsmodell (bestehende Beschlüsse und neue Optionen)

**Bereits beschlossen** – dieser Plan beschließt hier nichts Neues; Fundstellen in Abschnitt 9:
- Transport, Montage, kombinierte Aufträge und Kurierdienste: **8 % Provision auf den Anbieterbetrag**, auf den Anbieterpreis aufgeschlagen; keine Servicepauschale; bei kombinierten Aufträgen 8 % je Anbieterbetrag (Provisionsmodell vom 17.12.2026, 9.3). Im Code noch nicht umgesetzt.
  - *Bisheriges Modell, abgelöst:* 10 % vom Fahrerpreis + 2 € Servicepauschale (frühere Beschlüsse, 9.2); bei Projekten 2 € einmal je Projekt und nur mit Transport (Entscheidung 5, 9.1).
- Marktplatz (unverändert, nicht Teil des 8-%-Modells; gilt auch für gewerbliche Händler und Shops): Käufer zahlt 5 %, mindestens 0,50 €; private Zahlung kostenlos; die bestehenden Regeln für gewerbliche Verkäufer gelten weiter (frühere Beschlüsse 06.12.2026, 9.2).
- Werbepakete für Inserate (unverändert; früherer Beschluss 06.12.2026, ergänzt 07.12.2026, 9.2).

Alles Weitere in diesem Abschnitt sind Optionen. Weitere neue Dienstleistungskategorien können 8 % als Grundmodell erhalten (9.3), sofern sie nicht zum unveränderten Marktplatzgeschäft gehören; die abweichenden Möglichkeiten unten kommen nur durch eine bewusste Geschäftsentscheidung des Eigentümers in Betracht. Der Verkauf von Waren (Marktplatz, gewerbliche Händler, Shops) ist vom 8-%-Modell ausgenommen.

**Optionen**, alle Zahlen A, Rechenbeispiele in [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md):

| Quelle | Möglichkeit | Fairness-Gedanke |
|---|---|---|
| Dienstleistungen (Montage, Reinigung, Garten) | Grundmodell 8 % auf den Anbieterbetrag (9.3; für Montage beschlossen). Abweichende Provision oder Obergrenze je Auftrag nur per Geschäftsentscheidung | nur bei Buchung, nie für eine Einladung |
| Handwerk | Grundmodell 8 % (9.3). Alternative nur per Geschäftsentscheidung: Monatsabo ohne Provision | nie beides gleichzeitig (keine Doppelbelastung) |
| Private Helfer | Grundmodell 8 % (9.3). Geringere Gebühr oder eine kleine Schutzgebühr der Kundin nur per Geschäftsentscheidung | Private sollen nicht wie Betriebe zahlen |
| Läden | Ware: **nicht Teil des 8-%-Modells**; der Warenverkauf folgt unverändert den bestehenden Marktplatz-Regeln (Käufergebühr 5 %, mindestens 0,50 €; bestehende Regeln für gewerbliche Verkäufer; Werbepakete). Die frühere Option „Provision auf Ware oder Abo“ bleibt eine nicht entschiedene Option. Lieferung über BringMove: 8 % auf den Betrag des Lieferdienstleisters (9.3); das ändert die Gebührenregel für die Ware nicht | der Laden sieht vorher, was er erhält |
| Unternehmen | Paket mit Team, Belegen, Statistik (Abo) | erst, wenn sie messbar Aufträge bekommen |
| Projekte | **Beschlossen (9.3):** 8 % jeweils auf die betreffenden Anbieterbeträge, keine Servicepauschale; ein Marktplatzkauf im Projekt (auch bei gewerblichen Händlern und Shops) folgt unverändert der Marktplatz-Regel. *Bisher (Entscheidung 5, abgelöst):* 2 € Servicepauschale einmal je Projekt, nur mit Transport | keine doppelte Berechnung aus Provision und Pauschale |
| Werbung/Hervorhebung | bestehend, später für Anbieterprofile | immer als „Anzeige“ gekennzeichnet; die Rangfolge der Vermittlung ist nicht käuflich |

**Grundsätze für eine nachvollziehbare Preisgestaltung:**
- Die Kundin sieht vor der Buchung den Gesamtpreis mit allen Gebühren.
- Der Anbieter sieht vor seinem Angebot, was er erhält.
- Keine versteckten Gebühren und keine Gebühr auf Trinkgeld.
- Gebühren sind versioniert, damit alte Buchungen ihre Regeln behalten.
- Endgültige Werte erst nach Messung von Kosten (Zahlung, Support, Schäden) und Umgehung. Das gilt für Abweichungen vom 8-%-Grundmodell und für Optionen beim Warenverkauf; das Grundmodell selbst ist eine Geschäftsentscheidung des Eigentümers (9.3), seine rechnerischen Folgen stehen in [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md), Abschnitt 4.

---

## 7. Entwicklung in Phasen

Jede Phase wird einzeln freigegeben; Migrationen gibt der Eigentümer einzeln frei.

| Phase | Inhalt | Kostentreiber | Risiko |
|---|---|---|---|
| **0 Klären** (ohne Code) | ~~führendes Plan-Dokument; VERSCHMELZEN-Regel; Mehrfachrollen; Montage entweder–oder; Servicepauschale je Projekt~~ entschieden am 17.12.2026 (Abschnitt 9.1; Servicepauschale inzwischen abgelöst durch das Provisionsmodell, 9.3); offen: Termine mit Anwalt, Steuerberater, Makler | Beratung (Kosten unbekannt) | gering |
| **1 Transport live** (läuft auf `main`) | Mollie anschließen, Testphase, erste echte Aufträge in einer Stadt | Mollie-Gebühren, SMS | Liquidität |
| **2 Prototyp fertig validieren** | 4b (nur nach Freigabe), 5 (Storno, Ersatz, Teilerstattung je Teil), 6 (Senioren nach Mockups) | gering | gering |
| **3 Fundament im Backend** (Schalter aus) | Kategorienbaum, `provider_offerings`, `matching/` mit Transport-Baustein + Paritätstest, `match_invites`, `provider_prefs`; danach Runden und Tageslimit für Transport | Entwicklungszeit | mittel (Migrationen) |
| **4 Erste Nicht-Transport-Kategorie: Montage** | `projects` / `project_parts`, `bookings`, Kauf + Transport + Aufbau echt, getrennte Posten | Versicherung Montage | mittel |
| **5 VERSCHMELZEN a–e** | KI-Assistent und Senioren-Ansicht nach bestehendem Plan | KI-Kosten (Budget des Eigentümers), AVV | mittel (Datenschutz) |
| **6 Läden + Lieferung** | Händler-Onboarding, Produkte mit Aktualität, Abholung im Laden | Vertrieb vor Ort | hoch (kleine Margen) |
| **7 Dienstleistungen** | Reinigung, Garten, einfache Reparaturen; danach zulassungspflichtiges Handwerk mit Nachweisprüfung | Prüfaufwand | mittel–hoch |
| **8 Alltagshilfe** | Sicherheitsstufe hoch, Führungszeugnis, Notfallkontakt (keine Angehörigen-Funktion, PR #109) | Prüfung, Support | hoch (Sicherheit) |
| **9 Skalierung** | weitere Städte, Server-Datenbank, Routing, mehrere Instanzen | Hosting | technisch |

**Querschnitt in jeder Phase:**
- DSFA für Matching und Standort;
- Ranking-Transparenz (§ 312l BGB, P2B);
- Löschfristen;
- Tests wie bisher (Backend, App, Demo-Bundle, Klicktests);
- kein Prototyp-Code in der Produktion.

---

## 8. Kritische Prüfung

**Technisch schwierig:**
- **„Jeder lokale Bedarf“** lässt sich nicht offen lösen. Freitext ohne Rezept führt zu falschen Zuordnungen. Lösung: Rezepte und Kategorien als Daten, die KI ordnet nur zu; bei Unklarheit fragt sie nach oder geht ins Formular.
- **Koordination mehrerer Anbieter:** Verspätet sich der Fahrer, wartet der Monteur. Wer trägt die Wartezeit, und wer storniert was? Das braucht feste Regeln (Prototyp-Phase 5), bevor es echt wird.
- **Vier Auswahl-Logiken** müssen zu einer werden, ohne das funktionierende Transport-Matching zu verschlechtern. Deshalb zuerst der Paritätstest.
- **Skalierung:** SQLite und eine Instanz sind eine bewusste, aber endliche Wahl.

**Wirtschaftlich riskant:**
- **Dichte:** Jede Kategorie braucht in jeder Stadt genug Anbieter. Viele Kategorien gleichzeitig verdünnen die Liquidität. Das ist das größte Risiko.
- **Kleine Aufträge** (Blumen, Kurier) tragen Zahlungs- und Supportkosten kaum. Mit 8 % ist ein einzelner kleiner Kurierauftrag bei den angenommenen Kosten rechnerisch negativ ([Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md), Abschnitt 4).
- **Umgehung** bei wiederkehrenden Leistungen (Reinigung, Garten, Alltagshilfe): Nach dem ersten Termin buchen viele direkt.
- **Support** wächst mit jeder Kategorie, und das Team ist klein.

**Rechtlich und Vertrauen:**
- **Plattformarbeits-Richtlinie:** Preisvorschläge, Ranking und Einladungen könnten als Kontrolle gelten.
- **KI-Verordnung und Art. 22 DSGVO:** Nicht-Einladung als automatisierte Entscheidung?
- **Weitere Regeln:** Handwerksordnung, Schwarzarbeit/Minijob, ZAG (Geld nur über Mollie), DAC7.
- **Vermittler-Rolle:** Beim Bündeln darf BringMove nicht zum Generalunternehmer werden.
- **Senioren:** Zugang zu Wohnungen Älterer ist das höchste Vertrauensrisiko.

**Für den ersten Start zu umfangreich:** Restaurants, Lebensmittel, zulassungspflichtiges Handwerk, Alltagshilfe für Ältere, mehrere Städte gleichzeitig und KI als Pflicht.

**Vorgeschlagene Reihenfolge, ohne die Vision zu beschneiden:** Erst Transport echt, dann **Kaufen – Liefern – Aufbauen** als erster Beweis für Vorgänge mit mehreren Anbietern. Die Architektur (Kategorienbaum, eine Engine, Projekte mit Teilen) wird **ab Phase 3 allgemein** gebaut, auch wenn anfangs nur Transport und Montage darauf laufen. Jede weitere Kategorie ist dann im Wesentlichen ein neuer Kategorie-Baustein (Prüfungen, Preisart, Vertragsvorlage) und kein Neubau. Sie wird freigeschaltet, wenn die Freigabekriterien aus [Marktstart](ALL_IN_ONE_MARKTSTART.md) erfüllt sind (Liquidität, Deckungsbeitrag, Support, Recht, Versicherung).

---

## 9. Beschlüsse

### 9.1 Entscheidungen des Eigentümers vom 17.12.2026

| Nr. | Entscheidung |
|---|---|
| 1 | **Prototyp-Branch:** Die Regel in `VERSCHMELZEN.md` („keine Änderungen am Branch `prototype/all-in-one`“) gilt nur für das Verschmelzen selbst. Bis dahin wird am Prototyp gemäß den bisherigen Freigaben weitergearbeitet. |
| 2 | **Planungsgrundlage:** Die `ALL_IN_ONE`-Dateien mit diesem Gesamtplan sind führend. `MASTERPLAN.md` und `KI_ASSISTENT_PLAN.md` verweisen darauf. |
| 3 | **Mehrere Rollen pro Konto:** später – erst nach dem tatsächlichen Transport-Start integrieren. Vorher kein Umbau. |
| 4 | **Montage:** Die Kundschaft wählt zwischen „Fahrer mit Aufbauhilfe“ und „eigenständiger Monteur“. Beide Leistungen dürfen nicht gleichzeitig gebucht und berechnet werden. |
| 5 | **Servicepauschale:** 2 € einmal pro Projekt, unabhängig von der Anzahl der Teile – und nur, wenn tatsächlich ein Transport über BringMove vermittelt wird. Projekt ohne Transport (z. B. Kauf + Selbstabholung + eigenständiger Monteur): keine Servicepauschale. **Abgelöst durch das Provisionsmodell (9.3):** keine Servicepauschale mehr; bei kombinierten Aufträgen 8 % je Anbieterbetrag. |
| 6 | **Reihenfolge:** (1) Transport tatsächlich starten · (2) parallel den Prototyp fertigstellen (Phase 4b, 5, 6) · (3) danach das gemeinsame Backend-Fundament · (4) Montage als erste neue Kategorie · (5) weitere Kategorien später. |
| 7 | **Stellungnahmefrist bei Rückforderungen an Fahrer:** Standardfrist **7 Kalendertage** für die Stellungnahme des Fahrers, bevor das Team über eine Rückforderung endgültig entscheidet. **Im Code noch nicht als Standard umgesetzt:** Seit PR #104 trägt das Team die Frist je Fall ein (`statementDays`), die Einstellung `CLAIM_STATEMENT_DAYS` ist leer. Umsetzungsregeln am 21.12.2026 festgelegt (Zählweise bis 23:59 Uhr des 7. Folgetags, nur verlängern, fester Wert im Code, keine neue Frist nach Widerspruch – `DECISIONS.md`); die technische Umsetzung braucht eine eigene Freigabe. Die Fahrerklausel bleibt anwaltlich zu prüfen (`HUMAN_TASKS.md` H-21, `LEGAL_CHECKLIST.md` R-14). |

### 9.2 Frühere Beschlüsse, auf die dieser Plan aufbaut

Gültig, soweit nicht als abgelöst gekennzeichnet; sie werden hier nur aufgeführt, nicht neu beschlossen.

| Datum | Beschluss | Fundstelle |
|---|---|---|
| vor 11/2026, 01.12. und 06.12.2026 | Transport: 10 % Vermittlungsprovision vom Fahrerpreis; Servicepauschale 2 € im Kundenpreis. **Abgelöst durch das Provisionsmodell (9.3)**; im Code noch aktiv | `DECISIONS.md` |
| 06.12.2026 | Marktplatz mit BringMove-Zahlung: Käufer zahlt 5 % Servicegebühr, mind. 0,50 €; Verkäufer erhält den vollen Preis; private Zahlung gebührenfrei (vom Eigentümer an den CEO-Chat übertragen). Durch 9.3 ausdrücklich nicht berührt, auch nicht für gewerbliche Händler und Shops | `DECISIONS.md` |
| 06.12.2026, ergänzt 07.12.2026 | Werbepakete für Inserate (Hochschieben, Hervorheben, Top-Anzeige) mit Erstattungsregeln | `DECISIONS.md` |
| 06.12.2026 | Kein Mehrfachrollen-Umbau (durch Entscheidung 3 bestätigt: erst nach dem Transport-Start) | `CLAUDE.md` |
| 17.12.2026 (PR #109) | Senioren-Ansicht: „Sie“, Mockup-Farben, alles läuft über die App, keine Angehörigen-Funktion, keine Telefon-Bestellung | `KI_ASSISTENT_PLAN.md`, Abschnitt 8 |

### 9.3 Provisionsmodell (Beschluss des Eigentümers, 17.12.2026)

Löst die bisherigen Transportgebühren (10 % vom Fahrerpreis + 2,00 € Servicepauschale, 9.2) und Entscheidung 5 (9.1) ab. **Im Code noch nicht umgesetzt:** `backend/src/pricing.ts` rechnet weiter 10 % + 2,00 €. Die Umsetzung braucht einen eigenen Plan und eine eigene Freigabe.

| Punkt | Festlegung |
|---|---|
| Grundprinzip | BringMove erhält 8 % Provision auf den Betrag, den der Anbieter erhalten möchte. Die Provision wird automatisch auf den Anbieterpreis aufgeschlagen. |
| Geltungsbereich | Transport, Montage, kombinierte Aufträge und Kurierdienste. Weitere neue Dienstleistungskategorien können 8 % als Grundmodell erhalten, sofern sie nicht zum unveränderten Marktplatzgeschäft gehören; abweichende Kategorie-Provisionen nur durch eine bewusste Geschäftsentscheidung. |
| Ausgenommen | Der Verkauf von Waren über den Marktplatz, auch durch gewerbliche Händler und Shops. Dafür gelten unverändert die bestehende Käufergebühr von 5 % (mindestens 0,50 €), die bestehenden Regeln für gewerbliche Verkäufer und die bestehenden Werbepakete (siehe Zeile „Marktplatz“). |
| Shop mit Lieferung | Bietet ein Shop eine Lieferung über BringMove an, gilt für den Lieferdienstleister die 8-%-Provision auf seinen Betrag. Die Gebührenregel für den Warenverkauf ändert sich dadurch nicht. |
| Servicepauschale | Entfällt. Die bisherige Servicepauschale von 2,00 € im Transport wird durch die Provision ersetzt. Keine zusätzliche Servicepauschale, keine doppelte Berechnung. |
| Kombinierte Aufträge | Die Provision wird jeweils auf die betreffenden Anbieterbeträge berechnet (je Teil 8 %). |
| Transparenz | Der Kunde sieht vor der Buchung den vollständigen Endpreis; beim Bezahlen tauchen keine unerwarteten Zusatzgebühren auf. Der Anbieter sieht vor der Annahme, welchen Betrag er erhält. |
| Automatische Berechnung | Trägt der Anbieter seinen gewünschten Betrag ein, berechnet BringMove die Provision und zeigt den vollständigen Kunden-Endpreis an. |
| Marktplatz | **Unverändert, auch für gewerbliche Händler und Shops:** Käufer zahlt 5 %, mindestens 0,50 €; Verkäufer erhält den vollen Preis; private Zahlung gebührenfrei; bestehende Regeln für gewerbliche Verkäufer unverändert; Werbepakete unverändert. |

**Beispiel:** Anbieter möchte erhalten 100,00 € · Provision 8 % = 8,00 € · Kunden-Endpreis 108,00 € · Anbieter erhält 100,00 € · BringMove erhält 8,00 € vor Zahlungsgebühren, Steuern und sonstigen Kosten.

**Beispiel kombinierter Auftrag** (Beträge zur Veranschaulichung): Marktplatzkauf 80 € (Käufer zahlt 84,00 € nach Marktplatz-Regel) + Transport 45 € (Kunde zahlt 48,60 €) + Montage 60 € (Kunde zahlt 64,80 €) = 197,40 € Endpreis. Verkäufer erhält 80 €, Fahrer 45 €, Monteur 60 €.

**Unterschied zum bisherigen Modell:** Bisher wurden 10 % vom Fahrerpreis abgezogen (der Fahrer erhielt 90 %), und der Kunde zahlte zusätzlich 2,00 €. Künftig erhält der Anbieter den vollen gewünschten Betrag, und der Kunde zahlt Anbieterbetrag + 8 %.

**Für die Umsetzung festgelegt (21.12.2026, `DECISIONS.md`):** kaufmännische Rundung auf den Cent; Modell beim Anlegen des Auftrags festgelegt; Mindestpreis für den Anbieterbetrag; anteilige Erstattung der Provision; Kundenbeleg nur mit Endpreis; Aktivierung nach dem Pilot, vor dem Start mit echtem Geld. Umsatzsteuer und Belegform bleiben beim Steuerberater offen (E-12). Rechnerische Folgen mit den bisherigen Annahmen: [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md), Abschnitt 4.

**Arbeitsregel:** Vor jeder Änderung einen konkreten Arbeitsplan vorlegen und die Freigabe abwarten. Keine eigenmächtigen Umbauten, keine Überschreibung bestehender Funktionen, keine ungefragten Merges oder Deployments.

**Nächste Schritte (jeder einzeln freizugeben):** A – diese Entscheidungen dokumentieren · B – Montage-Wahl und Preisanzeige nach dem 8-%-Modell (Anbieterbetrag, Provision, Endpreis) im Prototyp (bis 17.12.2026: „Servicepauschale je Projekt“, abgelöst durch 9.3) · C – Phase 4b (eine Vermittlungslogik für alle Anbieterarten).
