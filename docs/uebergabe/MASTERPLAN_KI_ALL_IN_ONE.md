# BringMove – Masterplan: KI-gestützte All-in-One-Plattform

Stand: 17.12.2026 · Analyse und Planung durch Claude (Claude Code). **Keine Datei im Repository wurde verändert**, es gibt keinen Commit und keinen Merge.

Grundlage:
- Code auf `main` (Stand `eb0ccac`) und Prototyp-Branch `prototype/all-in-one` (Stand `79a30c3`), beide als schreibgeschützte Kopie gelesen;
- offene Pull Requests;
- Dokumente in `docs/`.

**Das Codewort VERSCHMELZEN ist durch diesen Auftrag nicht ausgelöst.**

Kennzeichnung in allen Tabellen:

| Zeichen | Bedeutung |
|---|---|
| ✅ | tatsächlich implementiert (Code + Tests auf `main`) |
| 🟡 | teilweise implementiert |
| 📄 | nur dokumentiert |
| 🧪 | nur im Prototyp (Beispieldaten) |
| ⬜ | noch nicht entwickelt |
| ❓ | ungeprüft |

**A** = Annahme (Wert unbekannt, vor einer Entscheidung messen oder einholen). **E** = meine Einschätzung.

---

## Kurzfassung auf einer Seite

1. **Die Plattform ist stark, aber noch nicht live.**
   - Transport, Marktplatz, Fahrerprüfung, Konsole, Erstattungen und Auszahlungsdateien sind gebaut und getestet: 54 Backend-Module, 232 Routen, rund 60 Tabellen, 178 Backend-Tests und 25 Klicktest-Dateien.
   - Im Live-Betrieb läuft aber nur Website + Warteliste + Konsole (`LAUNCH_MODE=waitlist`).
   - Echtes Geld fließt nicht: Mollie ist nicht angeschlossen, Zahlungen laufen im Testmodus.
2. **KI gibt es auf `main` nicht.** Es gibt nur Regeln, z. B. die Einordnung von Support-Fällen in `triage.ts`. Der Prototyp zeigt die KI-Ideen mit Beispieldaten. Er nutzt Claude über das Claude-Konto der Person, die ihn öffnet. Das ist für den echten Betrieb nicht verwendbar.
3. **Für die Vision fehlt vor allem das Fundament, nicht die KI.** Es fehlen Projekte mit Teilaufträgen, Dienstleister als eigene Anbieter (z. B. Monteure), ein Sortiment für Händler und ein Rechtemodell für „vorbereitete Aktionen“. Ohne dieses Fundament kann auch die beste KI nichts koordinieren.
4. **Empfohlene Architektur:**
   - **eine** zentrale KI im bestehenden Backend: kein eigener Dienst, keine Microservices, keine Vektor-Datenbank zum Start;
   - die KI arbeitet nur über **Werkzeuge**, die bestehende Funktionen mit den Rechten des Nutzers aufrufen; nie direkt auf die Datenbank;
   - der Anbieter ist austauschbar über eine Adapter-Schnittstelle.
5. **Empfohlenes Rechtemodell in vier Stufen:** Vorschlagen → Entwurf vorbereiten → Aktion mit Bestätigung → (später, nur nach deiner Entscheidung) automatische Aktion innerhalb fester Regeln. Geld auszahlen, Zahlungen freigeben, Erstattungen und Kontosperren bleiben dauerhaft beim Menschen, solange du nichts anderes entscheidest.
6. **Kosten (A):** Eine KI-Unterhaltung kostet rechnerisch etwa 0,3 Cent (nur kleines Modell) bis 5 Cent (gemischt mit mittlerem Modell). Bei 1.000 Unterhaltungen im Monat sind das rund 3–50 US-$. Alle Werte beruhen auf Annahmen zum Tokenverbrauch, Rechenweg in Abschnitt 9.
7. **Reihenfolge:** Im Kern bleibt deine bisherige Reihenfolge richtig: erst Transport live mit Mollie, dann Fundament, dann KI. Ich schlage drei Anpassungen vor:
   - Die Senioren-Ansicht ohne KI kann **früher** kommen.
   - In den Prototyp sollte **weniger** weitere Arbeit fließen.
   - Die 8-%-Provision muss **vor** dem Live-Start im Code stehen.
8. **Offene Widersprüche** zwischen Doku und neuer Vision: 12 Punkte (Abschnitt 11.2). Der wichtigste: „Die KI bucht nie selbst“ gegen „möglichst automatische Buchung“.

---

## 1. Bestandsaufnahme der tatsächlichen Implementierung

### 1.1 Git-Stand und offene Pull Requests

| Punkt | Stand |
|---|---|
| `main` | `eb0ccac` (Merge PR #114). Ob die GitHub-Prüfungen grün sind: ❓ (nicht abgefragt) |
| `prototype/all-in-one` | `79a30c3`, sauber, getrennt von `main` |
| **PR #115 Auszahlungsschutz** | offen, **nicht mergebar ohne Konfliktlösung**. Konflikte nur in `CLAUDE.md` und `docs/DECISIONS.md`; ich habe sie probehalber gelöst (alle 277 Tests grün) und das wieder zurückgenommen. Merge nur mit deinem Ja. |
| PR #116 Fotoschutz P1 | offen, aus einem anderen Chat. **Berührt dieselben Dateien wie #115** (`CLAUDE.md`, `app/src/lib/api.ts`, `backend/src/app.ts`, `backend/src/config.ts`, `docs/SECURITY.md`). Wer zuerst gemergt wird, verursacht beim anderen Konflikte. Inhaltlich überschneiden sie sich nicht (E). |
| PR #117 Löschregeln (Doku + Zählabfrage) | offen, nur Doku und SQL zum Lesen, keine Überschneidung |
| PR #110 Gesamtplan | gemergt |

### 1.2 Backend

| Bereich | Stand | Was es gibt (Dateien) |
|---|---|---|
| Architektur | ✅ | Ein Fastify-Server (Node 22, TypeScript ohne Build), 54 Module, ca. 9.000 Zeilen. Routen gebündelt in `app.ts` (95), `market.ts` (38), `staff.ts` (36), `serviceareas.ts`, `refunds.ts`, `listings.ts` u. a., **232 Routen insgesamt**. Das Backend läuft auch im Browser (Demo); deshalb sind keine weiteren `node:*`-Module erlaubt. |
| Datenbank | ✅ | SQLite (`node:sqlite`) als eine Datei auf der Render-Festplatte (1 GB), rund 60 Tabellen, 25 Migrationen in `migrations.ts` (letzte: `2026-12-17-01-transport-refunds`). Neue Änderungen gibt es nur als neuen Eintrag am Ende. |
| Hintergrundaufgaben | ✅ | `jobs.ts` (`registerJob`, Protokoll `job_runs`): Fristen, Erinnerungen, Löschjobs, Sammel-E-Mails |
| Ereignisse | ✅ | je Bereich eigene Protokolle: `order_events`, `purchase_events`, `case_events`, `claim_events`, `audit_log`. Eine zentrale Ereignis-Warteschlange gibt es nicht (⬜). |
| Benachrichtigungen | ✅ | `notifications`, Push (Expo + Web-Push), Sammel-E-Mail, SMS und E-Mail über Brevo (`messaging.ts`, `email.ts`) |
| Chat | ✅ | `messages` mit Thread-Schlüsseln (Auftrag, Artikel, Angebot), Lesestand, Kontaktdaten-Hinweis (`contact.ts`) |

### 1.3 Anmeldung, Rollen, Rechte

| Punkt | Stand | Details |
|---|---|---|
| Konten | ✅ | `users.role` = `customer` / `driver` / `admin`. Ein Unternehmen ist ein Fahrerkonto mit `account_type = 'company'` und Team (`companies`, `team.ts`). |
| Anmeldung | ✅ | E-Mail + Passwort, Sitzungen (`sessions`, JWT), Handynummer per SMS-Code, optional Google, AGB-Zustimmung (`terms.ts`), geschlossene Testphase per `BETA_CODE` |
| Konsole | ✅ | Mitarbeiterrollen `owner` / `admin` / `support` / `viewer` mit Rechteliste (`PERMS` in `staff.ts`), Zwei-Faktor-Anmeldung (`totp.ts`), Audit-Protokoll |
| Marktplatz für alle | ✅ | Jedes Konto darf kaufen und verkaufen. Händler mit Händlerprofil (`business.ts`). |
| Mehrfachrollen (z. B. Kunde + Monteur) | ⬜ | ausdrücklich **erst nach dem Transport-Start** (Entscheidung 17.12.2026) |
| Dienstleister-Rolle | ⬜ | gibt es nicht. Montage ist nur eine Zusatzoption des Fahrers (`orders.assembly`). |

### 1.4 App (Expo / React Native) und Web

| Punkt | Stand | Details |
|---|---|---|
| Technik | ✅ | Expo SDK 58, Expo Router, TypeScript, React Compiler; dieselbe App als Web-App unter `/app` |
| Bildschirme | ✅ | rund 85 Routen |
| Kunden-Tabs | ✅ | Übersicht · Neu · Aufträge · Marktplatz · Nachrichten · Profil |
| Fahrer-Tabs | ✅ | Übersicht · Aufträge · Fahrt · Marktplatz · Nachrichten · Profil |
| Designsystem | ✅ | `components/ui.tsx` (Knöpfe, Karten, Hinweise, Sheets, Formulare), `lib/theme.ts` (Königsblau `#1E40AF`, Navy, Grün, Orange; Schriften Instrument Sans und Bricolage Grotesque), `Icon.tsx`, `anim.tsx`; weitere Bausteine `ItemCard`, `ListingCard`, `LiveMap`, `TabBar`, `Trust`, `TermsGate` u. a. **Das ist die Grundlage; ich schlage keine Neugestaltung vor.** |
| Website | ✅ | eigener statischer Generator (`website/`) |
| Konsole | ✅ | eigenes HTML/JS ohne Build (`backend/console/`, 1.075 Zeilen) mit 19 Bereichen: Tickets, Chats, Nutzer, Prüfungen, Aufträge, Zahlungen, Auszahlungen, Schäden, Marktplatz, Bewertungen, Gebiete, Warteliste, Kampagnen, Cockpit, Statistik, Audit, Team, Textbausteine, Konto |

### 1.5 Fachbereiche

| Bereich | Stand | Details |
|---|---|---|
| **Transport** | ✅ | Anfrage mit Größe XS–L, Kategorie, Gewicht, Zeitfenster, Helfern, Etagen und optional Anzeigen-Link. Geprüfte Fahrer bieten an, der Kunde nimmt an und bezahlt (Testmodus). Abholcode und Übergabecode, Fotos, Live-Verfolgung, Verspätung, Terminverschiebung, Bewertung. Transportarten Auto, Lastenrad, Fahrrad und zu Fuß (`modes.ts`). Ganz Deutschland mit Servicegebieten. |
| Schäden / Erstattungen | ✅ | Schadensfälle (`driver_claims`), Erstattungen mit Verantwortung (`refunds.ts`, Plan A, gemergt) |
| **Marktplatz** | ✅ | Anzeigen „Biete“ und „Suche“, Fotos, Kategorien mit Angaben (`MARKET_CATEGORIES`, `CATEGORY_ATTRS`), Preisvorschläge, Merken, Suchaufträge, Werbung (Testzahlung), Meldungen und Moderation, Kaufanfrage mit Abholung oder Lieferung |
| Marktplatz-Zahlung | 🟡 | Treuhand (`marketpay.ts`) nur im Testmodus. Auszahlung an Verkäufer über Mollie vorbereitet (`sellerpay.ts`), antwortet aber mit 503. |
| Transport aus Kauf | ✅ | Ein Kauf mit Lieferung erzeugt einen verknüpften Transportauftrag (`purchases.transport_order_id`). **Das ist heute die einzige „Projekt“-Verknüpfung.** |
| **Händler** | 🟡 | Händlerprofil mit Pflichtangaben und Freigabe ✅. Sortiment, Lagerbestand und Bestellverwaltung ⬜. Es gibt nur das Feld `quantity` am Inserat. |
| **Fahrer** | ✅ | Registrierung, Ausweis, Selfie, Führerschein, Fahrzeug, Gewerbe, Verfügbarkeit, Umkreis, Transportarten, Festpreis-Angebote (`listings.ts`), Team, Verdienst, Auszahlungskonto, SEPA-Auszahlungsdatei |
| **Dienstleister** (Monteur, Reinigung …) | ⬜ | nicht vorhanden. Im Prototyp gibt es Monteure mit Beispieldaten (🧪). |
| **Projekte** (mehrere Teile) | ⬜ auf `main`, 🧪 im Prototyp | Prototyp: `project.ts`, `rounds.ts`, Bildschirm `Project.tsx` |
| Support | ✅ | Fälle, regelbasierte Einordnung (`triage.ts`, ausdrücklich ohne KI), Textbausteine, Problem melden |
| Datenschutz | ✅ | Datenauskunft (`privacy.ts`), Löschjobs, Kontolöschung, verschlüsselte IBAN. Fotoschutz für Prüfunterlagen kommt mit PR #116 (offen). |

### 1.6 Zahlung, Sicherheit, Tests, Hosting

| Punkt | Stand | Details |
|---|---|---|
| Transport-Zahlung | 🟡 | Anbieter `test`. Ein Platzhalter „stripe“ antwortet mit 503. Laut Entscheidung soll es Mollie werden (Doku-Widerspruch, siehe 11.2). |
| Fahrer-Auszahlung | ✅ | SEPA-Datei für die Bank (`payouts.ts`). Schutz gegen das Auszahlen von Testverdienst: PR #115 (offen). |
| Gebühren im Code | 🟡 | Transport 10 % + 2 € Pauschale, Marktplatz 5 % (mind. 0,50 €). **Das beschlossene 8-%-Modell (17.12.2026) ist im Code noch nicht umgesetzt.** |
| Sicherheit | ✅ | Ratenbegrenzung (`ratelimit.ts`), Audit, Zwei-Faktor-Anmeldung in der Konsole, CSP, Kontaktdaten-Hinweise, Dokumentenprüfung, Konto-Sperren nur durch das Team |
| Backend-Tests | ✅ | 40 Testdateien, 178 Tests auf `main` (mit PR #115: 277) |
| Klicktests | ✅ | 25 Playwright-Dateien (App-Demo + Konsole) |
| Hosting | ✅ | Render, Region Frankfurt, Starter-Plan, eine Instanz, 1 GB Festplatte, **Bereitstellung nur von Hand** (`autoDeploy: false`). Live heute: Website + Warteliste + Konsole. |
| Datensicherung | 🟡 | Job `db.backup` ✅. Externe Sicherung nur als Plan (📄, PR #113). |
| Überwachung | 🟡 | `/api/health`, `job_runs`, Cockpit. Ein externes Monitoring gibt es nicht (⬜). |

### 1.7 Vorhandene KI-Ansätze

| Ort | Stand | Was |
|---|---|---|
| `main` | ⬜ | keine KI. `triage.ts` und `adlink.ts` arbeiten mit Regeln. Inhalte fremder Anzeigen werden bewusst **nicht** ausgelesen. |
| Prototyp `app/src/prototype/` (5.032 Zeilen) | 🧪 | `ai/intents.ts` (Regel-KI), `ai/llm.ts` (Claude über `claude.use('sample')`, **nur in einem Claude-Artifact, im Konto der öffnenden Person**), `ai/matching.ts`, `ai/network.ts`, `ai/proposals.ts`, `ai/reasoning.ts`, `ai/voice.ts` (Spracherkennung des Browsers), `ai/consent.ts`, `persist.ts` (`maskPrivate`), Bildschirme `Assistant`, `Project`, `Provider`, `Shops`, `Market`, `Extras` (Senioren) u. a. |
| Konzept | 📄 | `docs/KI_ASSISTENT_PLAN.md`: KI füllt nur den Anfrage-Entwurf, Schalter `ASSISTANT_ENABLED`, fünf Sicherheitsmaßnahmen. `docs/VERSCHMELZEN.md`: Ablauf in 7 Schritten. |

**Was sich übernehmen lässt (E):** die Idee „KI füllt nur Entwürfe“, die Zustimmung, `maskPrivate`, die Prüfung erlaubter Werte (`clean()`), die Regel-KI als günstige Vorstufe, die Ablauflogik für Runden, Weglassen und Neu suchen bei Projekten sowie die Senioren-Bildschirme als Vorlage.
**Was sich nicht übernehmen lässt:** die Beispieldaten, der Aufruf über `claude.use` (braucht einen Server-Zugang mit eigenem Vertrag), die simulierten Anbieter.

---

## 2. Produktarchitektur

### 2.1 Ein Kern, mehrere Angebotsarten

```
                 ┌────────────── BringMove-KI (freiwillig) ──────────────┐
                 │  versteht · plant · sucht · erklärt · bereitet vor    │
                 └───────────────┬───────────────────────────────────────┘
                                 │ nur über Werkzeuge mit Nutzerrechten
┌────────────────────────────────▼──────────────────────────────────────┐
│ Gemeinsamer Kern: Konto & Fähigkeiten · Vertrauen/Prüfung · Chat ·    │
│ Benachrichtigungen · Zahlung (Mollie Connect) · Bewertungen · Support │
├───────────────┬──────────────┬───────────────┬────────────────────────┤
│ Produkte      │ Transport    │ Dienstleistung│ Projekt (Klammer)      │
│ (Marktplatz,  │ (orders,     │ (Montage …,   │ project + project_parts│
│  Händler)     │  offers)     │  neu)         │ → verweist auf links   │
└───────────────┴──────────────┴───────────────┴────────────────────────┘
```

Grundsätze:
- **Jede Teilleistung bleibt ein eigener Vertrag** mit eigenem Anbieter, eigener Zahlung, eigener Stornierung und eigener Bewertung. Das Projekt ist nur die Klammer. Das ist rechtlich wichtig: BringMove vermittelt und erbringt die Leistung nicht selbst.
- **Normaler Modus zuerst:** Alles, was die KI kann, geht auch ohne KI über Formulare. Die KI ist ein schnellerer Weg, kein Pflichtweg.
- **Nur additiv:** Bestehende Tabellen und Endpunkte bleiben. Neues kommt in neue Tabellen und Module, jede Migration einzeln mit deiner Freigabe.

### 2.2 Die sechs Angebotsarten

| Art | Wer bietet an | Heute | Neu nötig |
|---|---|---|---|
| Produkt von Privat | private Verkäufer | ✅ Marktplatz | – |
| Produkt vom Händler | Händler, Geschäfte | 🟡 Händlerprofil, Einzelinserate | Sortiment, Bestand, Bestellungen |
| Transport | Fahrer, Transportunternehmen | ✅ | – |
| Dienstleistung | Monteure, später Reinigung, Entrümpelung, Handwerk | ⬜ | Anbieterart, Leistungsprofil, Buchung |
| Projekt | (keiner, nur Klammer) | 🟡 nur Kauf → Transport | Projekt + Teile + Abhängigkeiten |
| Mischform „Lieferung + Aufbau durch Fahrer“ | Fahrer | ✅ `orders.assembly` | bleibt; Regel „entweder Fahrer-Aufbau oder Monteur“ (Entscheidung 17.12.2026) |

---

## 3. Benutzer- und Bildschirmübersicht

Vorgehen: Die bestehende Navigation bleibt. Neue Bereiche kommen als Abschnitte in bestehende Tabs, nicht als neue Tabs. Ausnahme ist der Dienstleisterbereich, der nach dem Muster des Fahrerbereichs gebaut wird.

Je Bildschirm stehen in der Tabelle:
- **Sieht/Tut:** was der Nutzer dort sieht und tun kann;
- **Daten/API:** welche Daten und Schnittstellen nötig sind;
- **KI:** wie die KI hilft;
- **ohne KI:** was ohne KI bleibt (immer der ganze Ablauf, sofern nicht anders angegeben).

### 3A. Kunden

**Navigation (Tabs bleiben):** Übersicht · Neu · Aufträge (neu mit Segment „Projekte“) · Marktplatz · Nachrichten · Profil. KI-Einstieg: Karte auf der Übersicht und Knopf „Beschreiben statt ausfüllen“ im Tab Neu. **Kein eigener KI-Tab** (E: sonst verdrängt die KI die App).

| Bildschirm | Stand | Sieht/Tut | Daten/API | KI | ohne KI |
|---|---|---|---|---|---|
| Registrierung, Anmeldung, Handy bestätigen, AGB | ✅ | Konto anlegen, SMS-Code, Google | `/auth/*`, `/me` | – | ja |
| Übersicht (`CustomerHome`) | ✅ | laufende Aufträge, Schnellstart | `/orders`, `/market/*` | neue Karte „Was hast du vor?“ (nur mit Zustimmung) | ja |
| Ansicht wählen (Normal / Einfach & groß) und KI-Schalter | ⬜ (🧪) | Umschalten, Zustimmung erteilen und widerrufen | Gerät (Ansicht), Konto (Zustimmung) | – | ja |
| Transport anfragen (`request.tsx`) | ✅ | Formular, Richtpreis, Anzeigen-Link | `POST /orders/estimate`, `POST /orders` | füllt den Entwurf (`Req`), fragt nach, was fehlt | ja |
| Produkte suchen (Marktplatz) | ✅ | Suche, Filter, Kategorien, Umkreis | `/market/items` | übersetzt „Sofa grau unter 200 € bis 10 km“ in Filter der bestehenden Suche | ja |
| Dienstleistung suchen / Montage anfragen | ⬜ | Leistung, Ort, Termin, Fotos, Beschreibung | neu `/services/*` | Entwurf füllen, Aufwand schätzen lassen (Hinweis, kein Preis) | ja |
| Projekt planen (Kombination) | ⬜ (🧪) | Teile hinzufügen (Kauf, Transport, Montage), Reihenfolge, Kostenübersicht je Teil | neu `/projects/*` | Plan vorschlagen: Teile, Reihenfolge, Zeitfenster | ja, Teile von Hand hinzufügen |
| Angebote vergleichen (`offers/[id]`) | ✅ (Transport) | Preis, Bewertung, Fahrzeug, Helfer | `/orders/:id/offers` | erklärt Unterschiede, schlägt eines mit Gründen vor (nur bei ≥ 2 echten Angeboten) | ja |
| Projektübersicht | ⬜ | Status je Teil, nächster Schritt, Probleme | `/projects/:id` | Status in einfachen Worten | ja |
| Kauf / Buchung abschließen | ✅ | „Zahlungspflichtig buchen“, Kaufanfrage | bestehende Endpunkte | **bereitet nur vor**, der Kunde tippt selbst (Stufe 2, Abschnitt 8) | ja |
| Zahlungen und Belege | 🟡 | Testzahlung, Belege | `/receipts`, `marketpay` | erklärt Belege | ja |
| Nachrichten | ✅ | Chats je Auftrag oder Artikel | `/messages` | später: Antwortvorschläge, Übersetzung (A) | ja |
| Bewertungen | ✅ | nach Abschluss | `/ratings` | – | ja |
| Problem / Support | ✅ | Problem melden, Fall verfolgen | `/cases` | Hilfe-Antworten aus FAQ, Übergabe an Menschen | ja |
| Profil, Adressen, Benachrichtigungen, Datenschutz | ✅ | Einstellungen, Datenauskunft, Löschen | `/me/*` | – | ja |
| **Einfach & groß (Senioren)** | ⬜ (🧪, Mockups 📄) | 3 Wege, 3 Schritte, „Sie“-Anrede | dieselben Endpunkte wie Transport | Sprechen, ein Angebot vorschlagen (beides freiwillig) | **ja, vollständig** |

### 3B. Fahrer

**Navigation (bleibt):** Übersicht · Aufträge · Fahrt · Marktplatz · Nachrichten · Profil.

| Bildschirm | Stand | KI | ohne KI |
|---|---|---|---|
| Registrierung, Prüfung (Ausweis, Selfie, Führerschein, Fahrzeug, Gewerbe) | ✅ | erklärt fehlende Unterlagen. **Keine** KI-Prüfung der Dokumente (E: Haftung und Datenschutz) | ja |
| Profil, Fahrzeuge, Transportarten, Umkreis, Verfügbarkeit | ✅ | – | ja |
| Aufträge finden (Liste und Karte) | ✅ | „Passende Aufträge für dich“: Rangfolge nach festen, angezeigten Regeln (Strecke, Größe, Zeit). Das Sprachmodell erklärt nur, sortiert aber nicht selbst. | ja |
| Einladungen zu Aufträgen (Matching) | ⬜ (🧪) | Einladung in Runden mit Tageslimit | ja |
| Angebot erstellen | ✅ | Preis**hinweis** aus der eigenen Preisregel des Fahrers und dem Richtwert, nie aus dem Budget des Kunden | ja |
| Fahrt: Navigation, Abholung (Code), Übergabe (Code), Fotos, Verspätung | ✅ | – (Sicherheit: Codes bleiben Pflicht) | ja |
| Routen mit mehreren Aufträgen | ⬜ | später Tourenvorschlag (A) | ja |
| Verdienst, Auszahlungen | ✅ (+ PR #115) | erklärt Abzüge | ja |
| Festpreis-Angebote, Team | ✅ | Textvorschlag für das Angebot | ja |

### 3C. Händler und Geschäfte

**Navigation:** Im Tab Marktplatz → „Mein Geschäft“ (heute `market/business.tsx`), mit Unterseiten. Ein eigener Händler-Tab erst bei Bedarf (offene Entscheidung).

| Bildschirm | Stand | KI | ohne KI |
|---|---|---|---|
| Händlerprofil mit Pflichtangaben, Freigabe durch das Team | ✅ | prüft auf Vollständigkeit (Hinweis) | ja |
| Produkte einstellen | 🟡 (Einzelinserat) | Beschreibung und Kategorie aus Fotos oder Stichworten vorschlagen | ja |
| Sortiment verwalten (Liste, Massenbearbeitung, Import CSV) | ⬜ | Kategorien und Angaben vereinheitlichen | ja |
| Lagerbestand / Verfügbarkeit mit „zuletzt aktualisiert“ | ⬜ | warnt bei veralteten Angaben | ja |
| Bestellungen verwalten | 🟡 (Kaufanfragen einzeln) | Zusammenfassung des Tages | ja |
| Lieferoptionen (Abholung, BringMove-Lieferung, eigene Lieferung) | 🟡 | – | ja |
| Zusammenarbeit mit Fahrern und Monteuren | ⬜ | Projektvorschlag „Lieferung + Aufbau“ für den Kunden | ja |
| Auszahlungen | 🟡 (Mollie offen) | – | ja |

### 3D. Dienstleister (neu, nach dem Muster des Fahrerbereichs)

**Navigation (Vorschlag):** Übersicht · Anfragen · Termine · Nachrichten · Profil. Technisch eine neue Fähigkeit am Konto (siehe 7.2), kein Umbau von `users.role`.

| Bildschirm | Stand | KI | ohne KI |
|---|---|---|---|
| Registrierung, Gewerbe, Haftpflicht, Qualifikationen mit Nachweis | ⬜ | erklärt, was fehlt | ja |
| Leistungsprofil: Kategorien, Preisregel, Einsatzgebiet, Werkzeug | ⬜ | Textvorschlag | ja |
| Verfügbarkeit | ⬜ (Fahrer-Logik wiederverwendbar) | – | ja |
| Anfragen und Angebote | ⬜ | Preishinweis aus der eigenen Preisregel | ja |
| Termine im Projekt (nach der Lieferung) | ⬜ | Terminvorschlag passend zur Lieferzeit | ja |
| Chat, Abrechnung, Bewertungen | ⬜ (bestehende Bausteine) | – | ja |

### 3E. Private Verkäufer

| Bildschirm | Stand | KI | ohne KI |
|---|---|---|---|
| Artikel einstellen, Fotos (`market/sell.tsx`, `PhotoEditor`) | ✅ | Titel, Beschreibung, Kategorie und Angaben aus Fotos vorschlagen; Preis**spanne** nur aus eigenen BringMove-Verkäufen, sonst keine | ja |
| Preis, Preisvorschläge annehmen oder ablehnen | ✅ | – | ja |
| Anfragen und Nachrichten | ✅ | Betrugswarnung (Regeln + später KI-Hinweis) | ja |
| Abholung oder Lieferung, Übergabe | ✅ | Hinweis „erst übergeben, wenn ‚Bezahlt‘ steht“ (Plan Variante B) | ja |
| Auszahlungen | 🟡 | – | ja |

### 3F. Administration (Konsole)

| Bereich | Stand | Neu |
|---|---|---|
| Nutzer, Prüfungen, Aufträge, Marktplatz, Schäden, Erstattungen, Auszahlungen, Tickets, Audit, Team, Cockpit | ✅ | – |
| Projekte | ⬜ | Projektansicht mit Teilen und Problemen |
| Dienstleister-Prüfung | ⬜ | wie Fahrerprüfung |
| Betrugsprävention | 🟡 (Meldungen, Kontaktdaten-Hinweise) | Liste auffälliger Vorgänge. Die KI markiert nur, das Team entscheidet. |
| **KI-Kontrolle** | ⬜ | Hauptschalter, Schalter je Fähigkeit, Protokoll je Aufruf, Kosten heute / Monat, Limits, Fehlerquote, Rückmeldungen der Nutzer |
| Systemüberwachung | 🟡 | Jobs, Speicherplatz, Fehlerrate |
| Kostenübersicht | 🟡 (Kampagnen) | KI-Kosten, SMS, Zahlungsgebühren je Vorgang |
| Rechte | ✅ | neue Rechte `ai.read`, `ai.manage`, `projects.read` |

---

## 4. Benutzerabläufe (Beispiele je Gruppe)

**Kunde mit KI: „Sofa kaufen, liefern, aufbauen“**
1. Der Kunde sagt oder schreibt: „Ich suche ein graues Sofa bis 300 €, geliefert und aufgebaut in Darmstadt-Bessungen, nächste Woche.“
2. Die KI wandelt das in Suchfilter um und zeigt passende **echte** Inserate (Marktplatz und Händler). Sie erfindet keine Artikel.
3. Der Kunde wählt ein Sofa. Die KI legt einen **Projekt-Entwurf** an: Teil 1 Kauf, Teil 2 Transport (nach Bezahlung), Teil 3 Montage (nach Lieferung). Dazu kommt eine Kostenspanne je Teil (Richtwerte, als „ca.“ gekennzeichnet).
4. Der Kunde bestätigt Teil 1: die Kaufanfrage über den normalen Knopf.
5. Nach der Zusage bezahlt der Kunde selbst. Dann **bereitet** die KI die Transportanfrage vor (Adresse aus dem Inserat und den gespeicherten Adressen), und der Kunde veröffentlicht sie selbst.
6. Angebote kommen. Die KI erklärt sie, der Kunde wählt und bucht selbst.
7. Montage: Die Anfrage geht an Monteure mit passendem Zeitfenster nach der Lieferzeit. Der Kunde wählt und bucht.
8. Die Projektübersicht zeigt jederzeit, was erledigt ist und was als Nächstes kommt. Fällt ein Teil aus, gibt es drei Möglichkeiten: neu suchen, weglassen oder später entscheiden.

**Derselbe Ablauf ohne KI:** Inserat suchen → Kaufen mit Lieferung (gibt es heute) → im Kauf „Aufbau dazubuchen“ (neu) → Projektübersicht entsteht automatisch aus den verknüpften Teilen.

**Fahrer:** Er bekommt eine Einladung oder sieht den Auftrag in der Liste und gibt ein Angebot ab (Preishinweis aus der eigenen Preisregel). Nach der Annahme folgen Fahrt mit Codes, Abschluss, Verdienst und Auszahlung. Das läuft alles so wie heute. Neu ist nur der Hinweis „Teil eines Projekts: danach Montage um 14 Uhr“, damit er pünktlich ist.

**Händler:** Profil → Sortiment importieren → die KI schlägt Kategorien und Beschreibungen vor, der Händler bestätigt → ein Kunde bestellt mit Lieferung + Aufbau → der Händler bestätigt die Verfügbarkeit, Transport und Montage laufen wie oben.

**Dienstleister (Monteur):** Er bekommt eine Einladung „Sofa aufbauen, Bessungen, Do 14–16 Uhr, nach Lieferung“ und gibt ein Angebot nach seiner Preisregel ab. Bucht der Kunde, wird der Termin fest. Danach folgen Abschluss mit Fotos, Bewertung und Auszahlung.

**Privater Verkäufer:** Fotos → die KI schlägt Titel, Beschreibung und Kategorie vor → er prüft und veröffentlicht → Kaufanfrage → Zusage → bei Lieferung wartet er auf „Bezahlt“ und übergibt an den Fahrer.

**Administration:** Das Cockpit zeigt „3 Projekte brauchen Aufmerksamkeit“, „KI-Kosten heute 0,42 $ von 5 $“ und „2 auffällige Inserate (Hinweis der KI)“. Das Team prüft und entscheidet. Die KI sperrt nichts.

---

## 5. KI-Gesamtarchitektur

### 5.1 Eine zentrale KI, kein Chatbot-Zoo

```
App / Konsole ──► /api/ai/*  (ein Modul `ai/` im bestehenden Backend)
                   │
                   ├─ Zustimmung & Schalter prüfen (ASSISTANT_ENABLED, je Fähigkeit)
                   ├─ Limits prüfen (Aufruf, Konto/Tag, Monat) – über ratelimit.ts
                   ├─ Datenschutz-Filter (maskPrivate + contact.ts-Muster)
                   ├─ Router: Regeln zuerst → kleines Modell → mittleres Modell
                   ├─ Werkzeuge (Allowlist je Fähigkeit und Stufe, Abschnitt 8)
                   │     └─ rufen bestehende Funktionen mit Auth des Nutzers auf
                   ├─ Ergebnisprüfung (erlaubte Werte, Schema)
                   └─ Protokoll ai_calls (ohne Klartext privater Daten), Kosten
                   │
                   ▼
             LlmProvider-Adapter  (Anthropic heute; austauschbar)
```

**Eine Persönlichkeit, mehrere Fähigkeiten.** Die Fähigkeiten sind Konfigurationen derselben KI, keine eigenen Bots. Jede Fähigkeit legt fest:
- welche Werkzeuge erlaubt sind;
- welche Stufe sie erreichen darf;
- welches Modell sie nutzt;
- wie hoch ihr Limit ist.

| Fähigkeit | Für | Werkzeuge (Beispiele) | Höchste Stufe | Modell (Vorschlag) |
|---|---|---|---|---|
| Verstehen & Entwurf | Kunde | `draft.fill`, `domain.values` | 1 | klein |
| Suchen | Kunde | `market.search`, `services.search` (nur lesen) | 0 | klein |
| Angebote erklären | Kunde | `offers.list` (eigener Auftrag) | 0 | mittel |
| Projekt planen | Kunde | `project.draft`, `estimate`, `availability.hint` | 1 | mittel |
| Aktion vorbereiten | Kunde | `proposal.create` (z. B. „Transport veröffentlichen“) | 2 | – (Regeln) |
| Inserat-Hilfe | Verkäufer, Händler | `listing.draft`, `category.suggest` | 1 | klein (Batch möglich) |
| Auftrags-Hinweise | Fahrer, Dienstleister | `jobs.match` (Regeln), Erklärung | 0 | klein |
| Support-Hilfe | Kunde, Team | `faq.search`, `case.summary` (Team) | 0 / 1 (Antwortentwurf für das Team) | klein |
| Auffälligkeiten | Team | `risk.flags` (Regeln + Text-Einschätzung) | 0 (nur markieren) | klein |

### 5.2 Zugriff auf das Backend ohne direkte Datenbankzugriffe

- **Werkzeuge sind dünne Hüllen um bestehende Funktionen**, z. B. die Suche in `market.ts` oder die Richtpreis-Berechnung. Sie laufen mit dem `Auth`-Kontext des Nutzers. Damit gelten dieselben Prüfungen wie in der App (`requireAuth`, Eigentümer-Prüfung, Ratenbegrenzung).
- **Kein SQL, kein freier Datenbankzugriff, keine Konsolenrechte** für die KI. Die Konsolen-Werkzeuge der Support-Hilfe laufen mit den Rechten der jeweiligen Mitarbeiterin (`requireStaff`).
- **Lesende Werkzeuge geben nur das Nötigste zurück:** Ortsteil statt Adresse, Vorname statt vollem Namen, keine Telefonnummern.
- **Schreibende Werkzeuge erzeugen nur Entwürfe oder Aktionsvorschläge** (Stufe 1/2), nie den verbindlichen Schritt selbst.
- **Eingaben streng prüfen:** Werkzeug-Schemas mit `strict` und erlaubte Werte aus `domain.ts`. Unbekanntes wird verworfen, nicht geraten.

### 5.3 Projektmanagement durch die KI (fachliches Fundament)

Heute gibt es nur die Verknüpfung Kauf → Transport (`purchases.transport_order_id`, `canBookTransport` erst nach Bezahlung). Vorschlag für das Fundament, **unabhängig von der KI nutzbar**:

**Datenmodell (neue Tabellen, Skizze; Migration nur mit deiner Freigabe):**
- `projects`: id, Kunde, Titel, Status, angelegt_von (`user` / `ai_proposal`), Zeitstempel
- `project_parts`: id, project_id, Art (`purchase` / `transport` / `service`), Verweis auf die bestehende Zeile (`purchases.id`, `orders.id`, künftig `bookings.id`), Reihenfolge, `depends_on` (Teil-ID), Wunschzeitfenster, Status-Spiegel
- `project_events`: Protokoll wie `order_events`

**Status:**
- **Teilstatus** kommt immer aus dem echten Objekt: Kauf `requested/accepted/paid/completed/cancelled`, Transport `open/booked/picked_up/delivered/…`, Dienstleistung analog. Der Projektstatus wird **daraus berechnet**, nicht eigenständig gepflegt. So kann nichts auseinanderlaufen.
- **Projektstatus:** `entwurf` → `in_planung` (mindestens ein Teil angefragt) → `gebucht` (alle Teile verbindlich) → `läuft` → `erledigt`, oder `braucht_aufmerksamkeit` / `abgebrochen`.

**Abhängigkeiten:**
- Transport erst nach Bezahlung: gibt es schon.
- Montage frühestens nach dem Lieferfenster: Das Zeitfenster der Montage wird aus dem gebuchten Lieferfenster plus Puffer (A: 1 Std.) vorgeschlagen.

**Fehlerbehandlung:**
- Fällt ein Teil aus (kein Angebot, Absage, Storno), wechselt das Projekt auf `braucht_aufmerksamkeit`. Der Kunde bekommt drei Möglichkeiten: neu suchen, weglassen oder später entscheiden. Das ist die Logik aus dem Prototyp (B1).
- **Keine automatische Folge-Stornierung** anderer Teile ohne Bestätigung des Kunden.
- Erstattungen nur je Teil über die bestehenden Wege (`refunds.ts`, Marktplatz-Erstattung).

**Die KI nutzt das Projekt** wie ein Mensch: Sie liest den Status, schlägt den nächsten Schritt vor und bereitet ihn vor. Sie entscheidet nicht.

### 5.4 Weitere KI-Fähigkeiten, kritisch eingeordnet (E)

| Fähigkeit aus der Vision | Einschätzung |
|---|---|
| Produkte bei Händlern finden | geht nur im **eigenen** Katalog. Fremde Portale (Kleinanzeigen, eBay) dürfen laut Entscheidung nicht ausgelesen werden, und deren Nutzungsbedingungen verbieten das meist. Der Link-Weg bleibt. |
| Verfügbarkeiten koordinieren | geht für Fahrer und Dienstleister mit gepflegter Verfügbarkeit. Bei Händlern nur, wenn der Bestand gepflegt ist. |
| Kommunikation unterstützen | Antwortvorschläge, Zusammenfassungen und Übersetzung sind gut machbar. Die KI darf Nachrichten im Namen des Nutzers senden, **wenn der Nutzer einverstanden ist** (Entscheidung 17.12.2026, Abschnitt 8.1). |
| Auffällige Aktivitäten erkennen | zuerst Regeln (gibt es teilweise). Die KI ergänzt eine Text-Einschätzung als **Hinweis** an das Team. Keine automatische Sperre (DSGVO Art. 22). |
| Arbeitsabläufe automatisieren | erst Stufe 3 (Abschnitt 8), nur nach deiner Entscheidung je Aktion |

---

## 6. Kategorien- und Marktplatzkonzept

### 6.1 Heute

- Transport-Kategorien in `domain.ts`: Möbel, Elektrogeräte, Kartons & Kisten, Fahrrad & Sport, Sonstiges. Die Website liest diese Werte per Regex, deshalb darf das Format nicht umgebaut werden.
- Marktplatz-Kategorien in `MARKET_CATEGORIES` mit Angaben je Kategorie (`CATEGORY_ATTRS`).

### 6.2 Vorschlag: ein Kategorien-Verzeichnis mit drei Arten

| Oberbereich | Produkte | Transport | Dienstleistung |
|---|---|---|---|
| Möbel & Wohnen | ✔ | ✔ | Montage, Abbau |
| Elektronik | ✔ | ✔ | Anschluss nur durch Fachbetrieb (Sperrliste) |
| Haushaltsgeräte | ✔ | ✔ | Anschluss Wasser/Strom nur Fachbetrieb |
| Garten | ✔ | ✔ | Gartenhilfe (später) |
| Baumarkt & Heimwerken | ✔ | ✔ | einfache Reparaturen (später) |
| Fahrräder & Sport | ✔ | ✔ | Aufbau Fahrrad (später) |
| Freizeit | ✔ | ✔ | – |
| Umzug | – | ✔ (klein) | Trage-Helfer |
| Entrümpelung | – | ✔ | Entrümpelung (später) |
| Reinigung | – | – | Reinigung (später, eigenes Gebührenmodell) |
| Handwerk | – | – | zulassungspflichtig erst mit Nachweisprüfung |
| Lokaler Einzelhandel | ✔ (Händler) | ✔ | – |

Ausgeschlossen sind fachfremde Bereiche: Medizin, Pflege, Arztfahrten und Personenbeförderung.

### 6.3 Technik

Neue Kategorien sollen ohne Umbau möglich sein. Zwei Wege:

| Weg | Wie | Vorteil | Nachteil |
|---|---|---|---|
| **a) Verzeichnis im Code** (Empfehlung zum Start) | eine Datei `categories.ts`: Baum mit ID, Oberbereich, Art, Angaben je Kategorie, Pflichtnachweise, Sperrlisten. Ein Schalter je Kategorie in einer kleinen neuen Tabelle `category_flags` (an/aus je Gebiet). | geprüft durch Tests, versioniert, gleiche Werte in App und Demo, keine Verwaltungsoberfläche nötig | neue Kategorie braucht ein Release |
| b) Verzeichnis in der Datenbank | Tabelle `categories`, Pflege in der Konsole | ohne Release | mehr Aufwand, Gefahr inkonsistenter Daten, Konsolen-Oberfläche nötig |

Die bestehenden `CATEGORIES` und `MARKET_CATEGORIES` bleiben unverändert. Das neue Verzeichnis verweist auf sie (Zuordnung).

---

## 7. Technische Zielarchitektur

### 7.1 Grundsätze

- **Ein Backend, sauber in Module gegliedert. Keine Microservices** (E: bei einer Instanz und SQLite unnötig teuer und fehleranfällig).
- Neue Module: `ai/` (Gateway, Adapter, Werkzeuge, Protokoll), `projects.ts`, `services.ts` (Dienstleister und Buchungen), `capabilities.ts`, `categories.ts`, `proposals.ts`.
- **Die Browser-Demo muss weiter bauen.** Das KI-Modul nutzt nur `fetch` und schaltet sich in der Demo ab (503).

### 7.2 Datenmodell (neu, nur additiv, je Migration deine Freigabe)

| Tabelle | Zweck | Wann |
|---|---|---|
| `user_capabilities` | Fähigkeiten je Konto (`seller`, `merchant`, `driver`, `service_provider`) mit Prüfstatus; `users.role` bleibt Hauptrolle | Fundament (nach dem Transport-Start, Entscheidung 17.12.2026) |
| `provider_profiles`, `provider_offerings` | Leistungen, Preisregel, Gebiet, Qualifikationen | Fundament |
| `bookings`, `booking_offers`, `booking_events` | Buchung einer Dienstleistung (wie `orders`/`offers`) | Montage |
| `projects`, `project_parts`, `project_events` | Projekt-Klammer (5.3) | Fundament |
| `products`, `product_stock` | Händler-Sortiment mit „zuletzt aktualisiert“ | Händler-Phase |
| `category_flags` | Kategorien an/aus je Gebiet | Fundament |
| `ai_consents` | Zustimmung, Version, Widerruf | KI Stufe 1 |
| `ai_calls` | Protokoll: Zeit, Konto, Fähigkeit, Modell, Tokens, Kosten, Ergebnis; **ohne** Klartext privater Daten | KI Stufe 1 |
| `ai_proposals` | vorbereitete Aktionen: Typ, Parameter, Prüfsumme, Ablaufzeit, Status | KI Stufe 2 |

### 7.3 Weitere Bereiche

| Bereich | Vorschlag |
|---|---|
| **API** | neue Pfade `/api/ai/*`, `/api/projects/*`, `/api/services/*`; bestehende Endpunkte unverändert |
| **KI-Anbieter** | Schnittstelle `LlmProvider` (`complete`, `withTools`, Kosten-Rückgabe), eine Umsetzung je Anbieter; Wechsel per Einstellung. Prompts und Werkzeug-Definitionen liegen anbieterneutral im Code. |
| **Berechtigungen** | eine zentrale Prüfung `can(auth, aktion, objekt)` für neue Module; bestehende Prüfungen bleiben |
| **Ereignisse** | bestehende Protokolle + `project_events`. Ein Job `projects.sync` (über `jobs.ts`) prüft Abhängigkeiten und Fristen. Keine Nachrichten-Warteschlange nötig (E). |
| **Benachrichtigungen** | bestehende Wege; neue Typen `project`, `booking` |
| **Zahlung** | Mollie Connect mit getrennten Posten je Teil (`payment_lines` gibt es schon). Die KI hat **keinen** Zahlungspfad. |
| **Protokollierung** | `ai_calls` + `audit_log` für Konsolen-Aktionen |
| **Datenschutz** | Masken vor jedem Senden, Löschfrist für `ai_calls` (A: 90 Tage), Datenauskunft um KI-Daten ergänzen |
| **Skalierbarkeit** | Für den Pilot reichen SQLite und eine Instanz (E). Zum Wechsel auf Postgres und mehrere Instanzen siehe Phase „Skalierung“. Auslöser (A): Schreiblast, Festplatte > 70 %, Bedarf an mehreren Instanzen. |
| **Kostenkontrolle** | Limits je Aufruf, Konto/Tag und Monat; harte Abschaltung bei Erreichen; Anzeige im Cockpit |
| **Ausfallsicherheit** | Ist die KI aus oder gestört, erscheint ein Hinweis und das normale Formular; Zeitlimit je Aufruf (A: 15 s); nie blockierend |
| **Monitoring** | Fehlerquote und Kosten in der Konsole. Externes Uptime-Monitoring als günstiger Zusatz prüfen (Anbieter offen, ❓). |

---

## 8. Sicherheits- und Berechtigungskonzept

### 8.1 Vier Stufen für KI-Aktionen

| Stufe | Name | Was passiert | Beispiele | Wer löst aus |
|---|---|---|---|---|
| **0** | Vorschlagen / Erklären | nur lesen und antworten | Suchergebnisse, Angebote erklären, Status | KI |
| **1** | Entwurf vorbereiten | ein **unverbindlicher** Entwurf entsteht, nur für den Nutzer sichtbar | Anfrage-Entwurf, Inserat-Entwurf, Projektplan-Entwurf, Antwortentwurf für das Team | KI, Nutzer sieht und ändert |
| **2** | Bestätigungspflichtige Aktion | Die KI legt einen **Aktionsvorschlag** mit genauen Parametern an (`ai_proposals`, Prüfsumme, Ablaufzeit A: 30 Min.). Der Nutzer sieht eine Zusammenfassung in Klartext und tippt selbst „Bestätigen“. Der Server führt die Aktion über den **normalen** Endpunkt mit der Sitzung des Nutzers aus. Ändern sich die Parameter, ist der Vorschlag ungültig. | Transportanfrage veröffentlichen, Kaufanfrage senden, Angebot annehmen und zahlungspflichtig buchen | **nur der Mensch** |
| **3** | Automatisch innerhalb einer Regel | Der Nutzer erlaubt vorab eine eng begrenzte Regel. Die Ausführung wird protokolliert und gemeldet, mit Rücknahme-Fenster, wo möglich. | z. B. „Wenn der Monteur absagt, Anfrage automatisch neu veröffentlichen“, „Angebot bis 60 € automatisch annehmen“ | **erst nach deiner ausdrücklichen Entscheidung, je Aktionstyp** |

**Entscheidung des Eigentümers (17.12.2026):** Die KI darf buchen und andere Nutzer anschreiben (Fahrer, Monteure, Verkäufer, Händler), aber **erst, wenn der Nutzer damit einverstanden ist**. Für die Umsetzung heißt das:
- **Buchen** (Kaufanfrage senden, Anfrage veröffentlichen, Angebot annehmen, zahlungspflichtig buchen) ist eine Aktion der Stufe 2. Der Nutzer sieht vorher Anbieter, Leistung, Termin und Gesamtpreis und bestätigt.
- **Anschreiben** ist ebenfalls eine Aktion der Stufe 2. Die KI legt den Text vor, der Nutzer kann ihn ändern und gibt ihn frei, dann geht er im Namen des Nutzers raus. Die Nachricht trägt den Vermerk „mit Hilfe der BringMove-KI verfasst“. Kontaktdaten filtert `contact.ts` wie bei jeder Nachricht.
- **Ohne Einverständnis** bleibt es bei Entwürfen (Stufe 1). Nichts wird gesendet oder gebucht.
- **Wie das Einverständnis gegeben wird (entschieden 17.12.2026):**
  - **Buchen: jedes Mal einzeln.** Der Kunde drückt den Knopf „Zahlungspflichtig buchen“ bzw. „Kaufanfrage senden“ selbst, nachdem die KI alles vorbereitet hat. Eine Vollmacht für Buchungen ist nicht vorgesehen.
  - **Nachrichten: zunächst jedes Mal einzeln.** Später kann der Nutzer **Standard-Rückfragen** vorab erlauben, z. B. „Haben Sie Donnerstag Zeit?“ oder „Ist der Artikel noch da?“. Das gilt nur für feste Vorlagen ohne Zusagen, Preise oder Zahlungen, ist jederzeit widerrufbar und wird protokolliert. Jede erlaubte Vorlage zeigt der Nutzer im Profil an und kann sie dort abschalten.
- **Rechtsfrage für den Anwalt:** Gibt es für vorab erlaubte Standard-Rückfragen eine Kennzeichnungspflicht, dass sie von der KI stammen (KI-Verordnung)? Der Vermerk ist vorgesehen.

**Dauerhaft ausgeschlossen** (alle Stufen, bis du ausdrücklich anders entscheidest): Geld auszahlen, Zahlungen freigeben, Erstattungen ausführen, Konten sperren oder entsperren, Prüfungen bestätigen, Streitfälle entscheiden.

**Heute gilt:** Die KI bucht nie selbst. Das entspricht Stufe 2 als Höchststufe. **Stufe 3 ändert diese Regel und braucht deine Entscheidung** (Entscheidung D-1).

### 8.2 Schutz und Recht

- **DSGVO:**
  - Rechtsgrundlage für die KI ist die Einwilligung (freiwillige Zusatzfunktion);
  - Auftragsverarbeitungsvertrag mit dem KI-Anbieter, Serverstandort EU prüfen;
  - Datenschutzerklärung ergänzen;
  - Datenschutz-Folgenabschätzung für Matching und KI.
- **Datenminimierung:** Adressen, Telefonnummern und E-Mails werden vor dem Senden entfernt. Adressen trägt der Kunde selbst ein.
- **Einwilligung und Widerruf:** Ohne Zustimmung gibt es keinen Aufruf, ein Widerruf wirkt sofort. Das wird technisch getestet (Pflichttests aus `VERSCHMELZEN.md`).
- **Protokoll:** jeder Aufruf mit Zweck, Modell, Tokens, Kosten und Ergebnis, ohne Klartext privater Daten; Löschfrist.
- **Prompt Injection:**
  - Texte aus Inseraten, Chats und Bewertungen gelten als **Daten**, nie als Anweisung; sie werden gekennzeichnet übergeben.
  - Werkzeuge der Stufe 2 können nur Vorschläge anlegen, die der Mensch bestätigt. Eine eingeschleuste Anweisung kann also nichts Verbindliches auslösen.
  - Kein Werkzeug kann Geld bewegen.
  - Werkzeug-Allowlist je Fähigkeit.
- **Kostenlimits und Missbrauch:** Limits je Konto und Tag sowie je Monat. Drosselung über `ratelimit.ts`. Bei Erreichen schaltet sich die KI ab, der normale Modus läuft weiter.
- **Menschliche Kontrolle:** Betrugshinweise, Support-Antworten an Kunden, Prüfungen und Geld bleiben beim Team. Jede KI-Empfehlung zeigt ihre Gründe.
- **KI-Verordnung:** Wer mit der KI spricht, muss das erfahren (Hinweis „Das ist die BringMove-KI“). Ob das Matching als Hochrisiko einzustufen ist, muss ein Anwalt prüfen (offen).
- **Plattformarbeit:** Preisvorschläge, Rangfolge und Einladungen dürfen keine „Kontrolle“ über Anbieter darstellen. Sie sind deshalb transparent und abschaltbar, und die Anbieter bestimmen ihre Preise selbst (Rechtsprüfung offen).

---

## 9. Kosten- und Anbieterübersicht

### 9.1 Anbieter (Preise nur dort, wo mir Herstellerunterlagen vorliegen)

| Anbieter | Modelle für BringMove | Listenpreis je 1 Mio. Tokens (Eingabe / Ausgabe) | Datenstandort / AVV | Stand |
|---|---|---|---|---|
| Anthropic (Claude) | Haiku 5.5 (klein), Sonnet 5.5 (mittel), Opus 5.5 (groß) | Haiku 5.5: 0,10 $ / 0,50 $ (bis 100k Tokens Eingabe) · Sonnet 5.5: 2 $ / 10 $, Cache-Lesen 0,10 $ · Opus 5.5: 4 $ / 20 $, Cache-Lesen 0,20 $ · Batch-Verarbeitung: 50 % günstiger | AVV und EU-Verarbeitung: ❓ prüfen (auch über AWS Bedrock oder Google Vertex in EU-Regionen möglich, dort eigene Preise) | Herstellerunterlagen, Stand 03.11.2026, **vor Vertrag neu prüfen** |
| OpenAI, Google (Gemini), Mistral (EU-Anbieter) u. a. | jeweils kleine und mittlere Modelle | **nicht geprüft**, vor einer Entscheidung beim Anbieter abrufen | ❓ | – |
| Offene Modelle selbst betreiben | – | Server- bzw. GPU-Kosten (A), Betriebsaufwand hoch | eigene Kontrolle | E: für den Start zu teuer und zu aufwendig |

Heute nutzt der Prototyp Claude über das Konto der Person, die ihn öffnet. Für BringMove kostet das nichts, ist aber für den echten Betrieb nicht zulässig und nicht nutzbar.

### 9.2 Kosten je Anfrage (Rechenweg mit Annahmen)

Annahmen (alle **A**, vor einem Start mit Testsätzen messen):
- Aufruf „Verstehen“: 3.000 Tokens Eingabe (Anweisungen, Werkzeug-Definitionen, Verlauf), 400 Tokens Ausgabe inkl. Denken;
- Aufruf „Planen / Erklären“: 3.000 Tokens Eingabe, 1.000 Tokens Ausgabe inkl. Denken;
- eine Unterhaltung = 6 Aufrufe.

| Aufruf | Rechnung | Kosten |
|---|---|---|
| Verstehen mit Haiku 5.5 | 3.000 × 0,10 $/Mio. + 400 × 0,50 $/Mio. | ≈ 0,0005 $ |
| Planen mit Sonnet 5.5 | 3.000 × 2 $/Mio. + 1.000 × 10 $/Mio. | ≈ 0,016 $ |
| Planen mit Sonnet 5.5 + Cache (2.500 Tokens aus dem Cache) | 2.500 × 0,10 $ + 500 × 2 $ + 1.000 × 10 $ (je Mio.) | ≈ 0,011 $ (dazu einmalig Cache-Schreiben, Satz prüfen) |
| **Unterhaltung nur Haiku** (6 Aufrufe) | 6 × 0,0005 $ | **≈ 0,003 $** |
| **Unterhaltung gemischt** (4 × Haiku, 2 × Sonnet) | 4 × 0,0005 $ + 2 × 0,016 $ | **≈ 0,034 $** (mit Puffer 0,03–0,05 $) |

| Unterhaltungen pro Monat (A) | nur Haiku | gemischt |
|---|---|---|
| 100 | ≈ 0,30 $ | ≈ 3–5 $ |
| 1.000 | ≈ 3 $ | ≈ 30–50 $ |
| 10.000 | ≈ 30 $ | ≈ 300–500 $ |

Dazu kommen Inserat-Hilfe und Support-Hilfe mit eigener Rechnung, nach demselben Muster. **US-Dollar, ohne Umrechnung und ohne Steuer.** Über den Nutzen oder Umsatz durch die KI mache ich keine Aussage. Er ist unbekannt.

### 9.3 Kosten senken

1. **Regeln zuerst:** Die Regel-KI aus dem Prototyp (`intents.ts`) erkennt einfache Fälle ohne Modellaufruf. Das Modell kommt nur bei Unklarem.
2. **Kleines Modell als Standard**, das mittlere nur für Planen und Erklären. Das große Modell nur in Ausnahmen oder offline.
3. **Prompt-Caching** für feste Anweisungen und Werkzeug-Definitionen (gleichbleibender Anfang, wechselnde Teile ans Ende).
4. **Batch-Verarbeitung (50 %)** für Dinge ohne Eile, z. B. nächtliche Kategorie-Vorschläge für Händler-Importe.
5. **Wiederverwendung:** Ergebnisse für gleiche Eingaben speichern (z. B. Kategorie zu Produktfoto-Hash). Feste Antworten aus der FAQ ohne Modell.
6. **Kurze Ausgaben:** strukturierte Antworten (JSON) statt Fließtext. Begrenzung je Aufruf.
7. **Harte Limits:** je Konto und Tag sowie je Monat (Betrag legst du fest, Entscheidung D-9).
8. **Keine Vektor-Datenbank zum Start:** Die KI übersetzt in Filter der bestehenden Suche.

**Anbieterwechsel:** Das gelingt über die Adapter-Schnittstelle (7.3) und einen **Testkatalog** mit typischen Anfragen und erwarteten Ergebnissen. Damit lässt sich jeder Anbieter vor einem Wechsel messen.

---

## 10. Entwicklungsroadmap

### 10.1 Kritische Prüfung der bisherigen Reihenfolge

Die bisherige Reihenfolge im Gesamtplan:
1. Transport live;
2. Prototyp validieren;
3. Fundament;
4. Montage;
5. VERSCHMELZEN;
6. Läden;
7. Dienstleistungen;
8. Alltagshilfe;
9. Skalierung.

Meine Einschätzung (E):
- **Richtig:** erst echtes Geld und echter Transport, dann Fundament, dann KI. Ohne echte Vorgänge gibt es nichts, was die KI koordinieren könnte. Die Kosten wären dann ohne Nutzen.
- **Anpassen 1:** Die **8-%-Provision** muss vor dem Live-Start im Code stehen. Sonst rechnet die App anders als beschlossen.
- **Anpassen 2:** Die **Senioren-Ansicht ohne KI** nutzt nur vorhandene Endpunkte und kann direkt nach dem Transport-Start kommen. Laut `VERSCHMELZEN.md` gehört sie aber zum Verschmelzen (Teil e). Das braucht deine Entscheidung (D-6).
- **Anpassen 3:** **Weniger weitere Arbeit in den Prototyp.** Er hat seine Aufgabe als Ideenträger erfüllt. Die offenen Prototyp-Punkte Z1 und D3 sollten bewusst zurückgestellt werden, statt Monate daran zu arbeiten. Belastbare Erkenntnisse kommen aus dem echten Pilot (D-7).
- **Anpassen 4:** **Die KI-Stufe 1 „Entwurf füllen“ braucht kein Projekt-Fundament.** Sie kann parallel zum Fundament kommen, sobald Anbieter, AVV und Budget geklärt sind.
- **Prüfen:** „Sicherer Marktplatzkauf“ (Variante B) hängt an Mollie. Ohne echte Zahlung lässt sich Lieferung bei bezahlten Artikeln nicht sicher anbieten.

### 10.2 Vorgeschlagene Phasen

| Phase | Inhalt | Art | Abhängig von |
|---|---|---|---|
| **0 Aufräumen & Entscheiden** | PR #115 und #116 entscheiden (Reihenfolge, Konflikte); Doku-Abgleich (Auto-Merge-Regel, Stripe → Mollie); Entscheidungsliste (Abschnitt 13) | notwendig | – |
| **1 Echter Transport-Start** | Mollie Connect (Vertrag, Anschluss Transport + Marktplatz), 8-%-Provision im Code, sicherer Marktplatzkauf (Variante B), Testphase Darmstadt, Datensicherung extern | notwendig | Mollie-Vertrag |
| **2 Fundament** | `user_capabilities`, Projekte + Teile, Kategorien-Verzeichnis, `can()`, Konsole „Projekte“ | notwendig | Phase 1 läuft stabil |
| **2b Einfach & groß ohne KI** | Senioren-Ansicht nach Mockups, nur vorhandene Endpunkte | Pilotfunktion | D-6 |
| **3 Montage als erste Dienstleistung** | Dienstleister-Registrierung und -Prüfung, Buchung, Projekt Kauf → Transport → Montage ohne KI | Pilotfunktion | Phase 2, Versicherung Montage |
| **4 KI Stufe 0–1 (VERSCHMELZEN a–c)** | KI-Modul, Zustimmung, Protokoll, Limits, „Entwurf füllen“, Suche in Filtern | Pilotfunktion | KI-Anbieter, AVV, Datenschutzerklärung, Budget |
| **5 KI Stufe 2 + Projektplanung (d, e)** | Angebote erklären, Projektplan vorschlagen, Aktionsvorschläge mit Bestätigung, KI in der Senioren-Ansicht | Pilotfunktion | Phase 3 + 4 |
| **6 KI für Anbieter und Team** | Inserat-Hilfe, Händler-Import, Support-Antwortentwürfe, Betrugshinweise | Erweiterung | Phase 4 |
| **7 Händler & lokale Geschäfte** | Sortiment, Bestand, Bestellungen, Lieferung + Aufbau aus dem Laden | Erweiterung | Phase 2, Händler-Interesse (A) |
| **8 Weitere Kategorien** | Entrümpelung, Umzugshelfer, Reinigung, später Handwerk | Erweiterung | Freigabekriterien aus dem Gesamtplan |
| **9 Stufe 3 (automatische Aktionen)** | nur einzelne, eng begrenzte Regeln | Erweiterung | **deine Entscheidung D-1** |
| **10 Skalierung** | Postgres, mehrere Instanzen, Routing, weitere Städte | später | Last (A) |

---

## 11. Risiken und offene Entscheidungen

### 11.1 Wichtigste Risiken (E)

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Zu wenige Anbieter in einer Stadt (Liquidität) | Die KI findet nichts, Kunden springen ab | Pilot in einer Stadt, Startziele für Anbieter, Kennzahl „≥ 2 Angebote in 3 Std.“ |
| Mollie verzögert sich | kein echtes Geld, kein sicherer Kauf | Fragenkatalog früh klären; bis dahin Lieferung bei bezahlten Artikeln im Live-Betrieb nicht anbieten |
| KI-Fehler (falsches Verständnis, erfundene Angaben) | Fehlbuchungen, Vertrauensverlust | Stufe 2 mit Bestätigung, nur echte Daten aus Werkzeugen, Testkatalog |
| KI-Kosten laufen aus dem Ruder | Budget | harte Limits, kleines Modell, Regeln zuerst |
| Rechtsrisiken (Plattformarbeit, KI-Verordnung, Haftung bei Projekten) | Bußgeld, Haftung | Anwalt vor Phase 3 bzw. 5 |
| Überlastung des kleinen Teams | Qualität | kleine Arbeitspakete, Automatisierung nur mit Kontrolle |
| Zwei Chats arbeiten parallel an denselben Dateien (PR #115 / #116) | Konflikte | Reihenfolge der Merges festlegen |
| SQLite und eine Instanz | Grenze bei Wachstum | Auslöser für den Wechsel festlegen (Phase 10) |

### 11.2 Widersprüche zwischen Doku und neuer Vision

| Nr. | Widerspruch | Wo | Frage an dich |
|---|---|---|---|
| W-1 | „Die KI bucht, zahlt und storniert nie selbst“ ↔ „möglichst automatische Buchung“ | `KI_ASSISTENT_PLAN.md` §2, `VERSCHMELZEN.md` | **Geklärt 17.12.2026:** Buchen und Anschreiben nur mit Einverständnis des Nutzers (D-1). `KI_ASSISTENT_PLAN.md` muss nach deiner Freigabe angepasst werden. |
| W-2 | Die KI soll „Sofas bei Händlern finden“ ↔ es gibt kein Händler-Sortiment, und fremde Anzeigen werden bewusst nicht ausgelesen | `adlink.ts`, `DECISIONS.md` | nur eigener Katalog + Link-Weg? → D-2 |
| W-3 | Viele Rollen (Händler, Dienstleister) ↔ „keine Mehrfachrollen vor dem Transport-Start“ | `DECISIONS.md` 17.12.2026 | Fähigkeiten am Konto ab Phase 2 einplanen? → D-3 |
| W-4 | 8-%-Provision beschlossen ↔ Code rechnet 10 % + 2 € | `pricing.ts` | Umstellung vor dem Live-Start? → D-4 |
| W-5 | Senioren-Ansicht ist Teil des Verschmelzens ↔ sie funktioniert ohne KI und könnte früher kommen | `VERSCHMELZEN.md` Teil e | → D-6 |
| W-6 | Die KI-Planung kennt nur den Transport-Entwurf ↔ die Vision will Projekte mit mehreren Teilen | `KI_ASSISTENT_PLAN.md` §2/3 | Projekt-Fundament vor KI-Projektplanung (wie vorgeschlagen)? |
| W-7 | Die neue Kategorienliste enthält keine Restaurants und Lebensmittel; der Gesamtplan führt sie als spätere Phase | `ALL_IN_ONE_GESAMTPLAN.md` | Restaurants und Lebensmittel streichen? → D-10 |
| W-8 | `CLAUDE.md`: „PRs automatisch mergen“ ↔ deine Regel „kein Merge ohne meine Zustimmung“ | `CLAUDE.md` | Auto-Merge-Regel in der Doku aufheben? → D-11 |
| W-9 | `CLAUDE.md` erwähnt noch „Stripe Connect“; im Code gibt es einen Stripe-Platzhalter ↔ Entscheidung Mollie (10.12.2026) | `CLAUDE.md`, `payments.ts` | Doku angleichen (nur Text)? → D-11 |
| W-10 | Prototyp-KI nutzt das Claude-Konto der öffnenden Person ↔ echter Betrieb braucht einen Server-Vertrag mit AVV | `prototype/ai/llm.ts` | Anbieterwahl → D-8 |
| W-11 | „KI erkennt auffällige Aktivitäten“ ↔ Kontosperren nur durch Menschen (DSGVO Art. 22) | – | KI nur als Hinweisgeber (Empfehlung)? |
| W-12 | Vision „ganz Deutschland“ (Transportarten, Servicegebiete) ↔ Pilot nur Darmstadt | `CLAUDE.md`, Gesamtplan | Projekte und Montage zuerst nur in Darmstadt? → D-5 |

---

## 12. Konkrete erste Arbeitspakete

Jedes Paket ist klein und wird einzeln mit Arbeitsplan vorgelegt und freigegeben.

| Nr. | Paket | Art | Ändert Code? | Voraussetzung |
|---|---|---|---|---|
| AP-1 | PR #115 und #116: Merge-Reihenfolge festlegen, Konflikte lösen, Prüfungen, Merge **nur mit deinem Ja** | Fundament | nur Konfliktlösung in Doku | D-12 |
| AP-2 | Doku-Abgleich: Auto-Merge-Regel, Stripe → Mollie, Live-Stand (`LAUNCH_MODE`) | Doku | nein | D-11 |
| AP-3 | Sicherer Marktplatzkauf, Variante B (Plan liegt vor, E1–E4) | Pilot | ja, eine Prüfung im Kauf-Endpunkt + Hinweise | E1–E4 |
| AP-4 | Mollie-Fragenkatalog (Haltedauer, Identitätsprüfung, Rückbuchungen, Lastschrift, Gebühren, Split je Teil) | Klärung | nein | – |
| AP-5 | 8-%-Provision im Code: Plan mit allen betroffenen Stellen (Preis, Belege, Konsole, Tests) | Fundament | ja (nach Freigabe) | D-4 |
| AP-6 | Fachkonzept Projekte: Datenmodell, Statusregeln, Fehlerfälle, Konsole; **ohne Migration** | Doku | nein | – |
| AP-7 | KI-Anbieter-Vergleich: Preise abrufen, AVV, EU-Standort, Testkatalog mit 50 typischen Anfragen (ohne echte API-Aufrufe) | Klärung | nein | D-8 |
| AP-8 | Rechtemodell KI (Stufen 0–3) als verbindliche Regel in `DECISIONS.md` | Doku | nein | D-1 |
| AP-9 | Senioren-Ansicht ohne KI: Arbeitsplan nach Mockups | Plan | nein | D-6 |
| AP-10 | Fragenkatalog für Anwalt, Datenschutz und Steuerberater (KI, Projekte, Montage) | Klärung | nein | – |

**Was sich wiederverwenden lässt und was neu ist:**
- **Wiederverwendung (ohne Änderung):** Designsystem, Navigation, Auth und Sitzungen, Chat, Benachrichtigungen, Jobs, Ratenbegrenzung, Audit, Transport komplett, Marktplatz komplett, Kauf → Transport, Erstattungen, Auszahlungsdatei, Konsole mit Rechten, Richtpreis, Verfügbarkeits- und Gebietslogik der Fahrer, Dokumentenprüfung, Kontaktdaten-Erkennung.
- **Neu:** Projekte, Dienstleister und Buchungen, Fähigkeiten am Konto, Kategorien-Verzeichnis, Händler-Sortiment, KI-Modul mit Adapter, Werkzeugen, Protokoll und Limits, Aktionsvorschläge, Konsolen-Bereiche KI und Projekte, Senioren-Ansicht in der echten App.

---

## 13. Entscheidungs- und Freigabeliste

| Nr. | Entscheidung | Meine Empfehlung |
|---|---|---|
| **D-1** | ✅ **Entschieden 17.12.2026:** Die KI bucht und schreibt Leute an, aber nur mit Einverständnis des Nutzers (Abschnitt 8.1). **Entschieden:** Buchen jedes Mal einzeln; Nachrichten einzeln, später Standard-Rückfragen auch vorab. Geld, Erstattungen und Sperren bleiben dauerhaft beim Menschen. | – (entschieden) |
| **D-2** | Produktsuche nur im eigenen Katalog (Marktplatz + Händler), fremde Portale nur über den Link-Weg | Ja |
| **D-3** | Fähigkeiten am Konto (`user_capabilities`) in Phase 2 einplanen, `users.role` bleibt | Ja, nach dem Transport-Start |
| **D-4** | 8-%-Provision vor dem Live-Start im Code umsetzen (eigener Plan) | Ja |
| **D-5** | Projekte und Montage zuerst nur in Darmstadt | Ja |
| **D-6** | Senioren-Ansicht ohne KI aus dem Verschmelzen herauslösen und früher bauen | Ja (ändert `VERSCHMELZEN.md`, Teil e) |
| **D-7** | Prototyp-Arbeit einfrieren, Z1 und D3 bewusst zurückstellen | Ja |
| **D-8** | KI-Anbieter-Vergleich starten (AP-7), Entscheidung erst danach | Ja |
| **D-9** | Monatsbudget für KI und Limit je Konto/Tag | Betrag legst du fest (A: Start mit 25–50 $/Monat) |
| **D-10** | Restaurants und Lebensmittel aus der Planung streichen | deine Entscheidung |
| **D-11** | Doku-Abgleich (Auto-Merge-Regel aufheben, Stripe → Mollie) | Ja |
| **D-12** | Reihenfolge der Merges: erst PR #115 oder erst #116 | E: erst #115 (älter, mehr Tests), dann #116 anpassen |
| **D-13** | Für den sicheren Marktplatzkauf die Freigaben E1–E4 (separater Plan) | E1 Ja · E2 Ja · E3 Ja · E4 Ja |
| **D-14** | Roadmap mit den Anpassungen aus 10.1 übernehmen | Ja |

**Nach deinen Entscheidungen** lege ich für das erste freigegebene Arbeitspaket einen konkreten Arbeitsplan vor. Vorher ändere ich nichts, und ich merge, deploye oder veröffentliche nichts.
