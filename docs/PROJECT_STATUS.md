# BringMove – Projektstand & Bestandsaufnahme

> **Achtung:** Diese Bestandsaufnahme ist vom 06.12.2026. Der aktuelle Stand steht in `docs/UEBERGABE.md` (22.12.2026).

Stand: 06.12.2026 · Pflege: CEO-Sitzung (Claude Code). Diese Datei ist der Einstieg für jede neue Sitzung – zusammen mit `CLAUDE.md`, `HUMAN_TASKS.md`, `docs/ROADMAP.md` und dem langfristigen Plan `docs/MASTERPLAN.md` (Kauf-/Verkaufs-/Transportplattform, freigegeben 06.12.2026).

## Wiederaufnahme in einer neuen Sitzung
1. `CLAUDE.md` (Arbeitsregeln, Zusammenarbeit mit den anderen Chats) und diese Datei lesen.
2. `HUMAN_TASKS.md` prüfen: Hat der Eigentümer etwas erledigt? → Status anpassen, freigegebene Arbeit fortsetzen.
3. `docs/ROADMAP.md`: nächsten offenen Punkt der höchsten Priorität nehmen.
4. Vor jedem Abschluss: Prüfkette aus `CLAUDE.md` (Backend-Tests, App-Lint/Typecheck, Demo-Bundle, Klicktests `cd e2e && npm run e2e`).
5. Ergebnis hier unter „Verlauf“ eintragen, `docs/DECISIONS.md` bei Grundsatzentscheidungen ergänzen.

## Architektur (kurz)
| Teil | Technik | Inhalt |
|---|---|---|
| `app/` | Expo SDK 58, Expo Router, TypeScript | Kunden- und Fahrerbereich (iOS/Android/Web) |
| `backend/` | Node ≥ 22.13, Fastify, `node:sqlite` | API, Auftragslogik, Codes, SMS, Push, Chat, Support-Fälle, Auszahlungen, E-Mail |
| `backend/console/` | HTML/CSS/JS ohne Build | **Support-Konsole** für Mitarbeitende (`/console/`) |
| `website/` | statischer Generator (eigener Chat) | Landingpages, Fahrer-Recruiting, Warteliste |
| `backend/demo/` | esbuild-Bundle | Backend läuft im Browser für die Artifact-Demo |

Datenmodell (SQLite): `users` (Rolle customer/driver/admin), `drivers`, `sessions`, `orders`, `offers`, `order_photos`, `order_events` (Auftragsprotokoll), `delays`, `ratings`, `messages`/`thread_reads` (Chat), `cases`/`case_events`/`case_photos`/`case_notes` (Support), `notifications`, `push_tokens`, `payout_accounts`/`payouts`, `email_tokens`/`email_outbox`, `sms_outbox`, `waitlist`, `staff` (Mitarbeiterrollen), `audit_log`.

## Funktionsstand
✅ = umgesetzt und getestet · 🟡 = teilweise / simuliert · ❌ = fehlt

### Kunde
| Funktion | Stand | Anmerkung |
|---|---|---|
| Registrierung, Login, Sitzungsverwaltung, Konto löschen | ✅ | Löschen gesperrt bei laufendem Auftrag |
| Telefon per SMS-Code, Identitätsprüfung | 🟡 | SMS ohne Twilio nur im Postausgang; Identität manuell durch Support (Konsole) |
| E-Mail bestätigen, Passwort vergessen | ✅ | App-Teil aus PR #2 |
| Auftrag erstellen (Artikel, Foto, Kategorie, Größe S/M/L, Warenwert ≤ 100 €, Adressen, Zeitfenster, Hinweise) | ✅ | Servicegebiet Darmstadt (642xx, Griesheim, Pfungstadt) |
| Gewicht (Einschätzung), Helferbedarf, Stockwerk/Aufzug, Anzeigen-Link | ✅ | 01.12./06.12.2026; Maße und Aufbau-Service fehlen noch |
| Angebote erhalten, vergleichen, annehmen | ✅ | Fahrer setzen den Preis (5–500 €), Preisspanne als Hinweis |
| Chat mit Fahrer (auftragsbezogen), Support-Chat | ✅ | |
| Status, Live-Standort des Fahrers | ✅ | Standort nur während aktiver Fahrt |
| Abholcode (Verkäufer per SMS), Übergabecode, Pflichtfotos | ✅ | 3 Fehlversuche → gesperrt |
| Verspätung bestätigen/ablehnen, Stornierung | ✅ | |
| Bewertung (beidseitig, sichtbar nach beiden oder 14 Tagen) | ✅ | |
| Problem melden (Support-Fall mit Fotos, Rückfrage/Antwort) | ✅ | |
| Bezahlung durch den Kunden | ❌ | Zahlungsanbieter offen → `HUMAN_TASKS.md` H-01 |
| Belege (Kunde: Preis · Fahrer/Unternehmen: Preis, Provision, Verdienst), teilen/drucken | ✅ | 30.11.2026 – ausdrücklich **keine Rechnung** |
| Rechnungen | ❌ | hängt an Zahlungsanbieter und Rechtsform (H-01, H-07) |

### Fahrer (privat)
| Funktion | Stand | Anmerkung |
|---|---|---|
| Onboarding (Ausweis, Selfie, Fahrzeug), Prüfung durch Support | ✅ | manuelle Prüfung in der Konsole |
| Online/Offline, Live-Selfie-Pflicht, Neuprüfung bei Fahrzeugwechsel | ✅ | |
| Markt (Stadtteile vor Annahme), Angebote abgeben/zurückziehen | ✅ | |
| Abholung/Übergabe mit Codes und Fotos, Navigation, Verspätung, Storno | ✅ | |
| Verdienst, Provision 10 %, Auszahlungskonto (IBAN verschlüsselt), Auszahlung per SEPA-Datei | ✅ | |
| Einsatzgebiet (Stadtteil + Umkreis), Markt nach Umkreis | ✅ | 01.12.2026; Verfügbarkeit/Fähigkeiten fehlen noch |
| Preisempfehlung (Größe, Strecke, Helfer, Stockwerke) und Mindestpreis gegen Dumping | ✅ | 06.12.2026 (`priceHintFor`/`minPriceFor` in `orders.ts`) |

### Warteliste (Vorstart)
- Vier Gruppen getrennt gespeichert und gezählt: Kunde, Fahrer, Transportunternehmen, Marktplatz (11.12.2026). Double-Opt-in-Mail je Eintrag, Einwilligung nur für die Start-Benachrichtigung (keine Werbe-Einwilligung). Vorauswahl über `?rolle=`. Website-Klicktests wieder vollständig grün (veralteter Ablauf-Tab-Test entfernt, Tests wählen die Rolle selbst, da die Startseite keine Vorauswahl hat).

### Datenschutz
| Funktion | Stand | Anmerkung |
|---|---|---|
| Datenauskunft (Art. 15/20 DSGVO) als JSON: Profil → „Datenschutz & meine Daten“ → „Meine Daten herunterladen“ | ✅ | 06.12.2026, `GET /api/me/export` (`backend/src/privacy.ts`), ohne Passwort-Hash/Codes/IBAN, Dritte nur mit Vorname + Initial, 1× pro 5 Min. |

### Marktplatz (Phase 2, MVP mit privater Zahlung – 06.12.2026)
| Funktion | Stand | Anmerkung |
|---|---|---|
| Inserate einstellen/bearbeiten/verlängern/löschen, „Anderweitig verkauft“ (1–10 Fotos, 15 Kategorien, Zustand, Festpreis/VB/zu verschenken, Stadtteil, Größe, Abholung und/oder Lieferung mit BringMove) | ✅ | `backend/src/market.ts`, Tabellen `items`, `item_images`; App `app/src/app/market/sell.tsx`; nur mit bestätigter Handynummer; max. 30 aktive, 10 neue pro Tag; Laufzeit 60 Tage |
| Suchen & Stöbern (auch ohne Anmeldung): Text, Kategorie, Sortierung, „Lieferung möglich“, „Zu verschenken“ | ✅ | `GET /api/market/items`; Volltext vorerst in JS (später FTS5) |
| Merkliste, Nachricht an Verkäufer (Thread `item:<id>:<käufer>`), Preisvorschlag (48 h, max. 3/Tag) | ✅ | |
| Kaufanfrage mit **privater Zahlung** (Pflicht-Bestätigung „ohne Käuferschutz“), Verkäufer nimmt an (Artikel reserviert, andere Anfragen abgelehnt) → „Übergeben und bezahlt“ → verkauft; Storno beidseitig; Bewertung beidseitig | ✅ | `purchases`, `purchase_events`, `purchase_ratings`; App `market/purchase/[id].tsx`, `market/mine.tsx` |
| Transport zum Kauf: „Transport buchen“ füllt den Buchungsassistenten (Titel, Kategorie, Größe, Stadtteil, Wert) | ✅ | `customer/request.tsx?item=<id>`; Fahrer kassiert kein Geld für den Verkäufer |
| Verkäuferprofil (Vorname + Initial, Abzeichen, Verkäufe, Bewertungen) | ✅ | `market/seller/[id].tsx` |
| Moderation: verbotene Artikel abgelehnt, Kontaktdaten/Links → „In Prüfung“, 3 Meldungen → Prüfung; Konsole `#/market` (Freigeben/Entfernen mit Grund an Verkäufer, Audit) | ✅ | Rechte `market.read` (ab Nur lesen), `market.moderate` (ab Support) |
| Datenauskunft und Konto-Löschung berücksichtigen den Marktplatz | ✅ | `marketExport`, `onAccountDeleted` |
| Filter in der App: Preis von/bis, Zustand, Stadtteil + Umkreis, Sortierung „Nähe“ | ✅ | 06.12.2026 |
| Suchaufträge: Suche speichern, Benachrichtigung bei neuen Treffern (max. 1×/Std.), „Meine Suchaufträge“ mit Zähler „neu“ | ✅ | 06.12.2026, `saved_searches` in `market.ts`, App `market/searches.tsx` |
| Hinweis bei Kontaktdaten im Marktplatz-Chat (Telefon, E-Mail, IBAN, Messenger) | ✅ | 06.12.2026, nur Hinweis (`contact.ts`) |
| Plattformzahlung (Testmodus), Händler | 🟡 | gebaut, echtes Geld erst mit Stripe Connect; gemeinsame Abbuchung Artikel + Transport fehlt |

### Unternehmen, Helfer
| Funktion | Stand | Anmerkung |
|---|---|---|
| Registrierung Transportunternehmen (Firmenprofil, Nachweise, Angebote unter Firmennamen, Auszahlung an Firma) | ✅ | PR #2 (Feature-Chat), im Branch der Support-Konsole enthalten. Modell: Fahrerkonto mit `drivers.account_type = 'company'` + Tabelle `companies` |
| Mitarbeiter, Fahrzeuge, Teamzuordnung, Unternehmens-Dashboard | ❌ | vom Eigentümer zurückgestellt („noch nicht“) |
| Firmenprüfung in der Support-Konsole (Firmendaten, Gewerbenachweis, Freigabe) | ✅ | 30.11.2026 |
| Helfer im Angebot: Fahrer gibt an, wie viele Helfer er mitbringt („inkl. X Helfer“), Kunde sieht Abweichung zum Wunsch, Beleg nennt Helfer | ✅ | 06.12.2026 (`offers.helpers`) |
| Helfer als eigene Rolle (Profil, Zuordnung, Vergütung) | ❌ | Roadmap P2 – Konzept in `docs/ROADMAP.md` |

### Betrieb / Support / Admin
| Funktion | Stand | Anmerkung |
|---|---|---|
| **Support-Konsole** (`/console/`): Anmeldung für Mitarbeitende, Rollen Inhaber/Administration/Support/Nur lesen | ✅ | neu (30.11.2026) |
| Tickets: Liste, Filter, Priorität, Zuweisung, Rückfrage, Abschluss, Wiedereröffnen, interne Notizen | ✅ | neu |
| Support-Chat beantworten, Fahrer- und Identitätsprüfung, Nutzer- und Auftragsansicht, Auszahlungen, Team, Audit-Protokoll | ✅ | neu |
| Statistik (Umsatz, Provision, Aufträge, Stornoquote, Angebote je Anfrage, Bewertungen; 7/30/90 Tage, Diagramm + Tabelle) | ✅ | 30.11.2026, ab Administration |
| Textbausteine für Support-Chat und Ticket-Rückfragen (Kategorien, `{vorname}`, Verwaltung ab Administration, Audit) | ✅ | 06.12.2026 (`backend/src/snippets.ts`) |
| Selfie-Warteschlange („Selfie in Prüfung“, Vergleich mit Ausweisfoto) | ✅ | 01.12.2026, Klicktest 06.12.2026 |
| Moderation: Bewertungstext ausblenden (Sterne zählen weiter), Konto sperren/entsperren (nicht bei laufender Fahrt, beendet Sitzungen, zieht offene Angebote zurück) | ✅ | 30.11.2026, Audit-Protokoll |
| Automatische Ticket-Einordnung (Kategorie → passende Textbausteine zuerst, Start-Priorität; Gefahr/Betrug = dringend) | ✅ | 06.12.2026, `triage.ts` |
| Hintergrundaufgaben mit Protokoll (Fristen, Marktplatz, Suchaufträge, Sammel-E-Mail) und Ansicht unter Statistik → Betrieb | ✅ | 06.12.2026, `jobs.ts` |
| Servicegebiete als Tabelle (Darmstadt = Gebiet 1), Pausieren durch den Inhaber | ✅ | 06.12.2026, `serviceareas.ts` |
| Gutscheine, Konfiguration im Admin | ❌ | Roadmap P3 |
| KI-Support | ❌ | Roadmap P3 – Konzept vorhanden, braucht Freigabe (Kosten) |
| Warteliste (Website-Chat) – in der Konsole ansehen, filtern, CSV-Export, Löschen (DSGVO), Start-Mail mit Vorab-Zählung | ✅ | Konsole ab Administration |

### Infrastruktur
| Thema | Stand |
|---|---|
| Hosting, Domain-Anbindung, HTTPS | ❌ – `HUMAN_TASKS.md` H-02 |
| SMS (Twilio), E-Mail (Brevo), Push (EAS) | 🟡 Code fertig, Konten/Schlüssel fehlen – H-03, H-04, H-05. Sammel-E-Mail für Konten ohne Push ist fertig |
| Foto-Metadaten (GPS, Gerät) werden beim Hochladen entfernt (JPEG/PNG/WebP, Drehung bleibt) | ✅ 06.12.2026, `images.ts`; Größenvarianten und Objektspeicher fehlen (H-15) |
| Browser-Demo (Artifact) | ✅ |
| Test auf echtem Gerät | ❌ – H-06 |

## Tests (letzter Lauf: 06.12.2026)
| Prüfung | Ergebnis |
|---|---|
| `cd backend && npm test` | 77/77 bestanden (neu: `test/extras.test.ts` – Suchaufträge, Hintergrundaufgaben, Sammel-E-Mail, Kontaktdaten-Hinweis, Foto-Metadaten, Servicegebiete, Mindestpreis, Ticket-Einordnung); davor 69/69 (u. a. Marktplatz inkl. Transport aus Kauf `test/market.test.ts`, kompletter Auftrag, Storno, Zahlung, Belege, Konsole inkl. Rechte, Helfer im Angebot, Datenauskunft, Textbausteine – `test/phase0.test.ts`) |
| **Klicktests `cd e2e && npm run e2e`** (Playwright, baut die Demo; Konsole gegen echtes Backend mit frischer DB) | **19/19** in ~2,5 min: Suchauftrag mit Filtern speichern → neuer Treffer per Benachrichtigung → Chat-Hinweis bei Telefonnummer, Konsole Hintergrundaufgaben + Servicegebiet pausieren, Marktplatz-Zahlung über BringMove (Testmodus: bezahlen → übergeben → Erhalt gibt Auszahlung frei), Händlerprofil anlegen (App) und freigeben (Konsole), Marktplatz-Transport aus Kauf (Verkäufer gibt Abholadresse frei → Käufer bucht ohne Abtippen), Marktplatz-Streitfall in der Konsole, Marktplatz (verkaufen → suchen → merken → Preis vorschlagen → annehmen → Kaufanfrage privat → reservieren → verkauft → beidseitig bewerten), Konsole Marktplatz-Moderation, Kunde, Fahrer, Transportunternehmen, Gesamtablauf (Anfrage mit Helfern → Angebot „inkl. 1 Helfer“ → Abholung/Übergabe mit Code und Fotos → Bewertung → Beleg 54,00 € inkl. 2,00 € Servicepauschale), Festpreis-Angebot (anlegen → anschreiben → direkt buchen → bestätigen), Bildschirm-Durchlauf Kunde/Fahrer (Datenauskunft-Download, Hilfe, Benachrichtigungen, Support-Chat, Anfrage zurückziehen, Verdienst, Auszahlungskonto, Fahrzeug, Einsatzgebiet), Konsole (Selfie-Warteschlange, Textbausteine, Team, Support-Rechte, Handy-Breite) |
| `cd backend && npx tsc --noEmit` | ohne Fehler |
| Demo-Bundle `node demo/build.mjs` | baut |
| Support-Konsole Klicktest (Playwright, Desktop 1360 px + Handy 390 px) | Anmeldung (falsch/richtig), Ticket prüfen/Priorität/Notiz/Rückfrage, Chat-Antwort, XSS-Text wird wörtlich angezeigt, Prüfungen, Nutzer, Aufträge, Auszahlungen, Mitarbeiter anlegen, Audit, Support-Rolle sieht keine Admin-Bereiche, kein horizontales Scrollen am Handy |
| App (`npm run lint && npm run typecheck`) | ohne Fehler (Stand inkl. PR #2) |
| Klicktest Belege (App-Demo, Handy 390 px) | Kunde: Menü → Meine Aufträge → abgeschlossener Auftrag → „Beleg ansehen“ zeigt Preis ohne Provision · Fahrer: Verdienst → Fahrt antippen → Beleg mit 10 % Provision und Verdienst |
| Klicktest Statistik/Moderation (Konsole) | Statistik mit Hover-Tooltip und Zeitraumwechsel, Bewertungstext ausblenden/Filter „Ausgeblendet“, Konto sperren mit Grund |
| Klicktest Firmenprüfung | Unternehmen registriert mit Nachweisen → Konsole zeigt Firmendaten und 4 Unterlagen (mit Anmeldung geladen), öffentlicher Link liefert 404, Freigabe funktioniert |

## Bekannte Fehler / Risiken
| # | Beschreibung | Priorität | Status |
|---|---|---|---|
| B-1 | Im Entwicklungsmodus ohne `ADMIN_KEY` waren `/api/admin/*` offen – gefährlich, falls `NODE_ENV=production` auf dem Server vergessen wird (Hinweis Feature-Chat). | hoch | **Erledigt 30.11.2026:** nur noch mit `DEV_OPEN_ADMIN=true`; Server startet nicht mit https-`PUBLIC_URL` im Entwicklungsmodus; Test |
| B-2 | Badge-Zahlen in der Konsolen-Navigation aktualisieren sich erst beim nächsten Öffnen der Übersicht. | niedrig | **Erledigt 06.12.2026:** bei jedem Seitenwechsel und jede Minute im Hintergrund |
| B-3 | App wurde nie auf einem echten Gerät getestet. | hoch vor Store-Start | H-06 |
| B-4 | Ausweis-, Selfie- und Gewerbenachweis-Fotos waren nicht gespeichert bzw. öffentlich abrufbar → Prüfung war blind. | hoch | **Erledigt 30.11.2026:** Zuordnung (PR #2), Kunden-Ausweisfotos ebenfalls gespeichert, öffentlicher Abruf gesperrt (404), Anzeige nur ab Administration über `/api/staff/files/:id`, Abruf im Audit; getestet |

## Verlauf
- **17.12.2026 (CEO-Chat, Fotoschutz P1, PR #116)** – Neu hochgeladene Ausweis-, Führerschein-, Selfie- und Gewerbefotos werden ab dem ersten Moment privat gespeichert (`PRIVATE_DIR`, nie unter `/uploads/`, kein Link). Nie eingereichte neue Prüffotos werden nach 24 h gelöscht, Kontolöschung entfernt neue Prüfunterlagen. Altbestand wird weder verschoben noch gelöscht (Vorgabe Eigentümer). Plan Priorität 2 + Migrationsplan: `docs/FOTOSCHUTZ_ANALYSE.md` Abschnitt 11/12. Nicht gemergt/deployt.
- **17.12.2026 (CEO-Chat)** – **Push-Mitteilungen in der Web-App** (bringmove.de/app): Einschalten unter Profil → Benachrichtigungen, Hinweis für Fahrer auf der Startseite und für Kunden beim Warten auf Angebote; Server verschlüsselt nach Web-Push-Standard, ohne Fremdanbieter-Konto oder neuen Schlüssel. Tab-Leiste am Computer so breit wie der Inhalt, Marktplatz-Suchfeld auf kleinen Handys nicht mehr abgeschnitten. Datenschutz-Entwurf um Browser-Mitteilungen ergänzt (Website-Text noch nicht, Eigentümer/Anwalt). Backend 178/178.
- **16.12.2026 (CEO-Chat, Plan A)** – Transport-Erstattungen neu (`refunds.ts`): Teilerstattungen, Verantwortung je Erstattung (Standard „ungeklärt“), Rückforderung mit Prüfung/Widerspruch statt stiller Verrechnung, Auszahlungen je Fahrt zugeordnet, Belege/Statistik/Cockpit/Export mit tatsächlichem Stand, Altfälle per Migration ohne Kontostand-Änderung. Backend 170/170, Klicktests 35/35. PR offen, kein Merge/Deploy (Vorgabe Eigentümer). Nachtrag: Stellungnahme mit Frist vor der Entscheidung (Frist je Fall vom Team, keine feste Vorgabe), Fotos als Belege, Verlauf mit Zeitstempeln, Widerspruch → erneute Prüfung (Tabellen `claim_statements`, `claim_events`).
- **10.12.2026 (CEO-Chat, 8, Nacht)** – Merkliste erfährt Preissenkungen; Cockpit zeigt fehlgeschlagene Hintergrundaufgaben (z. B. Datensicherung) und erinnert an die Zwei-Faktor-Anmeldung; HUMAN_TASKS H-19 (2FA einschalten), H-20 (Sicherung außerhalb des Servers). Backend 138/138, Klicktests 29/29.
- **10.12.2026 (CEO-Chat, 7, Nacht)** – Bildschirm-Rundgang (Kunde, Fahrer, Marktplatz, 390 px). Behoben: 30 klickbare Elemente ohne Button-Rolle (Screenreader, u. a. Profil „Ändern“, Filter-Chips, Fotos entfernen, Sheet schließen – jetzt mit Beschriftung bzw. Auswahlstatus), lange E-Mail-Adressen brachen im Profil mitten im Wort um, Verkaufen-Hinweis nannte nur private Zahlung. Klicktests 30/30.
- **10.12.2026 (CEO-Chat, 6, Nacht)** – Gesprächspartner im Chat melden (mit Nachrichten als Beleg für das Team). Behoben: Senden-Knopf im Chat ohne Button-Rolle (Screenreader), Marktplatz-Chat zeigte Transport-Schnellantworten („Bitte klingeln.“). Backend 137/137, Klicktests 29/29.
- **10.12.2026 (CEO-Chat, 5, Nacht)** – Zwei-Faktor-Anmeldung für die Konsole (Authenticator-App, freiwillig, Inhaber kann zurücksetzen). Backend 136/136, Klicktests 29/29.
- **10.12.2026 (CEO-Chat, 4, Nacht)** – Spam-Schutz (Nachrichten, Uploads, Inserate, Preisvorschläge, Kaufanfragen, Registrierung), tägliche Datensicherung der Datenbank (7 Tage), automatische Prüfungen bei GitHub. Backend 133/133, Klicktests 28/28.
- **10.12.2026 (CEO-Chat, 3)** – Kaufablauf nach dem Verkauf geprüft und ergänzt: Zahlungsfrist 48 h bei Zahlung über BringMove (Erinnerung, danach Artikel wieder frei), Erinnerung einen Tag vor dem automatischen Abschluss, Teilerstattung im Streitfall (Konsole), Kaufbeleg für Käufer und Verkäufer. Backend 130/130, Klicktests 28/28.
- **10.12.2026 (CEO-Chat, 2)** – Fehler „App springt auf alte Version“ behoben: Web-App-HTML wird nie mehr zwischengespeichert (`no-store`), die App prüft beim Start und bei Rückkehr in den Tab, ob ein neueres Paket ausgeliefert wird, und lädt dann einmal neu. Backend 126/126, Klicktests 28/28.
- **10.12.2026 (CEO-Chat)** – Zahlungsanbieter: **Mollie** statt Stripe (Stripe hat abgelehnt, H-01). **Verkäufer-Auszahlung** (Testmodus, für Mollie vorbereitet): Auszahlungskonto, Auszahlung bei Abschluss, wartende Beträge nach Einrichtung, Seite „Verkaufserlöse“, Konto löschen nur ohne offene Erlöse. **Merkliste** wird bei „verkauft“ und „nicht mehr verfügbar“ benachrichtigt. Typfehler aus der Werbe-Auswertung behoben, Backend-Typprüfung in die Prüfkette. Backend 125/125, Klicktests 28/28.
- **09.12.2026 (CEO-Chat, 2)** – Werbung für Inserate wird **direkt nach dem Veröffentlichen** angeboten (Sheet „Dein Inserat ist online“: Hochschieben/Hervorheben/Top-Anzeige, Top vorausgewählt, „Nein danke“). Schrift in „Testzahlung“-Hinweisen repariert. Backend 121/121, Klicktests 28/28.
- **09.12.2026 (CEO-Chat)** – Neues Demo-Artifact „BringMove App“ (https://claude.ai/artifact/59RuLSV7o6174ZSXBJ1DCB). **Werbe-Auswertung** in der Konsole („Werbung“): Wartelisten-Einträge je Plattform/Kampagne, Werbeausgaben eintragen, Kosten pro Eintrag mit Ampel nach Werbeplan, Werbe-Link-Baukasten; anonyme Zählung bleibt bei Löschungen richtig. Backend 121/121, Klicktests 28/28.
- **07.12.2026 (CEO-Chat, 8)** – **Cockpit fürs Handy** (Wunsch Inhaber): Konsole → „Cockpit“ mit Live-Lage (Fahrer online, offene Anfragen, unterwegs, Fahrten heute), Kennzahlen heute und 7 Tage (Einnahmen BringMove, vermittelter Umsatz, Anfragen, Zustellungen, neue Kunden/Fahrer, Marktplatz), „Wartet auf dich“ (Prüfungen, Tickets, Meldungen, Streitfälle, Auszahlungen, Anfragen ohne Angebot), Servicegebiete per Knopf pausieren/freischalten, Schnellzugriff und Ereignis-Liste; aktualisiert sich alle 30 s. Als App auf den Startbildschirm legbar (Manifest, Symbol), „angemeldet bleiben“ beim Login. Backend 97/97, Klicktests 26/26.
- **07.12.2026 (CEO-Chat, 7)** – **Ganz Deutschland:** PLZ-Datenbank mit allen 8.155 Zustell-PLZ, Ort und Mittelpunkt (`backend/src/plz.ts`, Daten `plzdata.ts` aus GeoNames CC BY 4.0 + OSM-PLZ-Liste, `docs/DATENQUELLEN.md`). `place(zip)` in `domain.ts` ersetzt direkte `DISTRICTS`-Zugriffe (DISTRICTS bleibt für Darmstädter Stadtteilnamen). Neue Städte in der Konsole unter **„Gebiete & Nachfrage“**: Ort suchen oder Umkreis um eine PLZ, Vorschau, anlegen (pausiert), freischalten, pausieren, löschen (Inhaber). **Nachfrage-Übersicht** je Ort: Warteliste Kunden/Fahrer, Fahrer mit Standort, PLZ-Abfragen aus der App (Tabelle `area_interest`, nur gekürzter Hash). **Fahrer-Einsatzgebiet** per PLZ überall in Deutschland mit **Umkreis-Karte** (`components/RadiusMap.tsx`: OSM-Kacheln, Kreis, Orte und PLZ-Punkte aus der eigenen Datenbank; neuer Umkreis 50 km). **Marktplatz**: Umkreis um jede PLZ mit Karte (bis 100 km), Inserat mit PLZ statt Stadtteil. Auftrag und Lieferadresse prüfen die PLZ per `GET /api/places/:zip`. Migration `2026-12-07-05`. Backend 95/95, Klicktests 25/25.
- **07.12.2026 (CEO-Chat, 6)** – Push-Mitteilungen mit Foto des Gegenstands (neues Angebot, neue Anfrage in der Nähe, Direktbuchung, Angebot angenommen) und Knöpfen: Chat „Antworten“ mit Texteingabe, neues Angebot „Annehmen“ (öffnet die Bestätigung) / „Alle vergleichen“, Direktbuchung „Bestätigen“, Verspätung „Passt“ / „Passt nicht“, Übergabe „Code zeigen“, neue Anfrage „Angebot abgeben“. Erst auf echten Geräten mit Store-Build sichtbar (H-05). Backend 89/89.
- **07.12.2026 (CEO-Chat, 5)** – Alle E-Mails neu gestaltet: dunkler Markenkopf, farbige Statuszeile mit Symbol und Akzentleiste je Anlass (grün erledigt, blau Info, orange Hinweis, rot Sicherheit), Auftragsübersicht, „So geht es weiter“-Schritte, Hilfe-Kasten, mobil optimiert. Jede Ereignis-Mail hat jetzt einen Knopf direkt zur passenden App-Seite. Neue Ereignis-Mails: Direktbuchung, Fahrt zugeteilt (Team), Fahrer steht fest, neuer Termin, Erstattung, nicht mehr im Team. Vorschau `npm run email:preview` zeigt alle 30 Mails. Backend 88/88, Klicktests 22/22.
- **07.12.2026 (CEO-Chat, 4)** – Punkte aus dem Rundgang umgesetzt: **Team für Unternehmen** (`backend/src/team.ts`: Einladungscode, Beitritt, Fahrten zuweisen, Kapazität = 1 + einsatzbereite Teamfahrer pro Zeitfenster; Vertragspartner, Verdienst und Auszahlung bleiben beim Firmenkonto; App `driver/team.tsx`, `driver/join.tsx`, Teamfahrer-Startseite), **Abbau/Aufbau** als Zusatz bei Möbeln (`orders.assembly`, Preis- und Mindestpreis-Aufschlag), **Registrierung** sagt, was fehlt, statt grauem Knopf, **E-Mail-Bestätigung** in der Demo direkt per Knopf (Entwicklungs-Token ohne Mailversand), **Hinweise** verschwinden beim Seitenwechsel statt Titel/Zurück zu verdecken. Wackeliger Test der Top-Anzeigen-Rotation behoben (feste Reihenfolge, stündlich weiterrückendes Fenster). Migrationen `2026-12-07-03/04`. Backend 87/87, Klicktests 22/22.
- **07.12.2026 (CEO-Chat, 3)** – Verfügbarkeit für Fahrer (feste Zeiten je Wochentag, Abwesenheit) und kritischer Rundgang als Kunde, Fahrer und Unternehmen. Gefunden und behoben: Doppelbuchung im selben Zeitfenster möglich; bei mehreren Fahrten zeigte „Meine Fahrt“ die zuletzt bestätigte statt der nächsten; bestätigte Fahrt für morgen hieß „Auf dem Weg zur Abholung“ und blendete Online-Schalter und neue Aufträge aus (jetzt „Geplante Fahrt“, Standort erst am Tag der Fahrt); Direktbuchungen bei online-Fahrern nicht auf der Startseite; „0 Fahrerangebot(e)“; neuer Fahrer mit „0,0“-Sternen statt „Neu bei BringMove“; leere graue Bildfläche bei Aufträgen ohne Foto; Firmenname mit doppelter Rechtsform; leere Überschrift „Bewertungen“ über dem Menü. Backend 84/84, Klicktests 20/20.
- **07.12.2026 (CEO-Chat, 2)** – Marktplatz ist jetzt ein echter Tab für Kunden und Fahrer (`customer/(tabs)/market.tsx`, `driver/(tabs)/market.tsx`, gemeinsamer Bildschirm `app/src/screens/Market.tsx`): die untere Leiste bleibt sichtbar. Gäste öffnen weiter `/market`. Alle Links (Startseite, Profil, Menü, Suchtreffer) laufen über `marketPath(me)`. Klicktest prüft die sichtbare Leiste. Backend 82/82, Klicktests 20/20.
- **07.12.2026 (CEO-Chat)** – Werbung fertig geregelt: anteilige Erstattung bei Entfernung durch das Team (`refundPromotions`, in `removeItem`), Beleg je Kauf (`GET /api/market/promotions/:id/receipt`, App `market/receipt/[id].tsx`, Liste „Deine Käufe“ im Inserat), Erinnerung einen Tag vor Ablauf (Job `market.promotions`, `remindPromotions`), höchstens 3 Top-Anzeigen oben, stündlich wechselnd (`pickTops`, `TOP_SLOTS`). Konsole zeigt Erstattungen, Umsatz abzüglich Erstattungen. Migration `2026-12-07-01`. Backend 82/82, Klicktests 20/20.
- **06.12.2026 (10, CEO-Chat)** – Marktplatz-Liste aufgeräumt: Lieferung, Verschenken, Angebote/Gesuche und Privat/Händler stehen jetzt unter „Filter“ (mit Zähler), damit die Anzeigen ohne Scrollen sichtbar sind. Konsolen-Klicktest „Moderation“ prüft nur noch die eigenen Inserate (andere Tests laufen parallel in derselben Datenbank). Backend 81/81, Klicktests 20/20.
- **06.12.2026 (9, CEO-Chat)** – Anzeigen wie bei großen Kleinanzeigen-Portalen: **mehrere Fotos auf einmal** wählen (bis 10, Reihenfolge der Auswahl), jedes Foto **drehen, zuschneiden** (Original/Quadrat/4:3/3:4, Ausschnitt), **Titelbild**, verschieben, entfernen; Fotos werden vor dem Hochladen auf max. 1600 px verkleinert (`app/src/lib/photos.ts` mit `expo-image-manipulator`, `components/PhotoEditor.tsx`). **Biete/Suche** (Gesuche ohne Pflichtfoto, Budget optional, nur Nachricht), **Angaben je Kategorie** (Maße B×H×T, Marke, Modell, Material, Farbe, „funktioniert“, Rahmen-/Reifengröße …), Anzahl, Tausch, Gewicht (wird in die Transportbuchung übernommen, „Schwer“ schlägt 1 Helfer vor), Titel-Zähler. **Werbung**: Hochschieben 1,99 €, Hervorheben 2,99 €, Top-Anzeige 4,99 € (Testzahlung, `promoteItem` in `market.ts`, Tabelle `item_promotions`), Konsole Marktplatz → „Werbung“ mit Umsatz 30 Tage. Filter „Alles/Angebote/Gesuche“, Gesuch aufgeben unter dem Verkaufen-Knopf. Verlängern erst ab 7 Tage vor Ablauf. Migration `2026-12-06-08`. Backend 81/81, Klicktests 20/20.
- **06.12.2026 (8, CEO-Chat)** – Alles umgesetzt, was ohne Anbindungen ging: Suchaufträge mit Benachrichtigung, Marktplatz-Filter in der App (Preis, Zustand, Umkreis, Nähe), Kontaktdaten-Hinweis im Marktplatz-Chat, Hintergrundaufgaben (`jobs.ts`, Server jede Minute, sonst bei Anfragen höchstens alle 30 s; Protokoll in `job_runs`), Servicegebiete als Tabelle, Foto-Metadaten entfernen, Preisempfehlung mit Strecke + Mindestpreis, Sammel-E-Mail für Konten ohne Push, automatische Ticket-Einordnung, Konsolen-Zahlen aktualisieren sich selbst (B-2). Glocke auf der Kunden-Startseite hat jetzt Button-Rolle. Migration `2026-12-06-07`. Backend 77/77, Klicktests 19/19.
- **06.12.2026 (7, CEO-Chat)** – Plattformzahlung im Marktplatz, **nur Testmodus** (Audit Schritt 8): Käufer wählt „Über BringMove bezahlen“ (Standard) oder „Privat“. Gebühr 5 %, mind. 0,50 € (`marketFeeCents` in `pricing.ts`, beim Kauf festgeschrieben), Verkäufer erhält den vollen Preis. `backend/src/marketpay.ts` (Tabellen `market_payments`, `payment_lines`): Zahlung nach der Zusage, Geld wird zurückgehalten, Abschluss (Erhalt, Zustellung, 3 Tage ohne Einspruch, Team) gibt die Auszahlung frei; Storno, abgelaufene Reservierung oder Team-Storno erstatten alles. Transport hat weiter seine eigene Zahlung und erscheint als Position in der Zahlungsübersicht des Kaufs. Überall „Testzahlung“, kein echtes Geld. Konsole zeigt Zahlung/Auszahlung bei Käufen. Auszahlung an Verkäufer und eine gemeinsame Abbuchung Artikel+Transport erst mit Stripe Connect. Backend 69/69, Klicktests 17/17.
- **06.12.2026 (6, CEO-Chat)** – Rollen & gewerbliche Verkäufer (Audit Schritte 6+7): Jedes Konto (auch Fahrer/Unternehmen) erreicht den Marktplatz über das Profil; Mehrfachrollen bewusst später (`docs/DECISIONS.md`). Händlerprofil `backend/src/business.ts` (Tabelle `business_sellers`, Pflichtangaben, Prüfung in der Konsole → Marktplatz → „Händler“, Recht `market.business` ab Administration, jede Änderung neu geprüft). Freigegebene Händler: Inserate mit „Händler“, Impressum und Widerrufsbelehrung (`items.is_business`), Filter „Privat/Händler“ (`sellerType`), Privatinserate mit Hinweis „kein Widerrufsrecht“ [RECHT R-13]. App: `market/business.tsx`, `components/BusinessInfo.tsx`. Listenzeilen (`Row`) haben jetzt Button-Rolle. Backend 68/68, Klicktests 16/16.
- **06.12.2026 (5, CEO-Chat)** – Fundament (Audit Schritt 5): Drosselungen in der Datenbank statt im Speicher (`backend/src/ratelimit.ts`, Tabelle `rate_hits`, Schlüssel gehasht) für E-Mail-Abläufe, Datenauskunft und Konsolen-Anmeldung. **Neu: Schutz vor Passwort-Raten beim App-Login** (10 Fehlversuche je Adresse bzw. 50 je Client in 15 Min. → `locked`). Marktplatz-Chats in eigener Tabelle `item_threads` (eine Abfrage statt LIKE über alle Nachrichten), Suche komplett in SQL über `items.search_text` mit Seiten (`limit`/`offset`), Sortierung in SQL, erstes Bild und Merkliste per Unterabfrage (kein N+1). Umkreis/Nähe weiter nach dem Laden (max. 1000 Treffer). FTS5 bewusst nicht: sql.js in der Demo hat es nicht. Backend 67/67.
- **06.12.2026 (4, CEO-Chat)** – Transport aus Kauf (Audit Schritt 3): Verkäufer gibt im Kauf die Abholadresse frei (`POST /api/market/purchases/:id/pickup`, nur Käufer + Fahrer sehen sie), Käufer bucht den Transport mit `POST /api/orders {purchaseId}` – Gegenstand, Abholadresse und bestätigte Verkäufer-Handynummer (Abholcode-SMS) kommen vom Server, nicht vom Käufer. Verknüpfung `orders.purchase_id` / `purchases.transport_order_id`; Auftragsereignisse (`orderListeners` in `orders.ts`) erscheinen im Kaufverlauf, Zustellung zählt als „Artikel erhalten“, Reservierung läuft während eines Transports nicht ab, Storno/Ablauf erlaubt neue Buchung. App: Formular „Abholadresse angeben“, Transportkarte im Kauf, Buchungsassistent mit festem Gegenstand/Abholung. Backend 66/66, Klicktests 14/14.
- **06.12.2026 (3, CEO-Chat)** – Marktplatz gehärtet (Audit Schritte 1, 2, 4): geordnete Migrationen `backend/src/migrations.ts` (Tabelle `schema_migrations`), Kaufablauf v2 (Verkäufer bestätigt „übergeben und bezahlt“, Käufer „erhalten“; beide → verkauft, einseitig → nach 3 Tagen ohne Einspruch; Reservierung 7 Tage mit Erinnerung; „Problem melden“ → Streitfall, Team entscheidet in der Konsole), bestätigte Handynummer nur einmal pro Konto, Meldungen ohne Konto blenden nichts mehr aus (Drosselung in der DB, `trustProxy` in Produktion), Chat zum Inserat nur mit bestätigter Nummer und nur für verfügbare Inserate, gesperrte/gelöschte Verkäufer unsichtbar, reservierte Inserate gesperrt, Verkäuferprofil nur für echte Verkäufer, Nutzer melden. Konsole: Streitfälle, laufende Käufe, gemeldete Nutzer. App: Fehlerzustände, Fotos einzeln behalten, Ablauf-Erinnerung. Backend 65/65, Klicktests 13/13.
- **06.12.2026 (2, CEO-Chat)** – **Marktplatz-MVP (Masterplan Phase 2) mit privater Zahlung**: Inserate, Suche, Merkliste, Chat, Preisvorschläge, Kaufanfragen mit Reservierung, Bewertungen, Verkäuferprofil, Meldungen und Moderation (Konsole `#/market`), Transport zum Kauf vorausgefüllt. Einstiege: Startseite (Gäste + Kunden), Menü, Profil → „Mein Marktplatz“. Karten (`Card` mit `onPress`) und Auswahllisten haben jetzt Button-Rolle. Backend 63/63, Klicktests 12/12. Keine echten Anbindungen.
- **06.12.2026 (CEO-Chat)** – Masterplan Kauf/Verkauf/Transport (`docs/MASTERPLAN.md`) erstellt und freigegeben; Entscheidungen in `docs/DECISIONS.md` (Reihenfolge: erst Transport-Start, Provision 10 %, Marktplatz-Käufergebühr 5 % mind. 0,50 €, eine gemeinsame Zahlung, **keine Warenwert-Obergrenze** – `MAX_VALUE_CENTS = 0`, App/Website/FAQ angepasst). Neu: Helfer im Angebot, Datenauskunft, Textbausteine in der Konsole, Klicktest-Ordner `e2e/`. Bildschirm-Durchlauf – behoben: offene Anfrage ohne Angebote ließ sich nicht zurückziehen; Datenauskunft war unter „Benachrichtigungen“ versteckt (jetzt „Datenschutz & meine Daten“), dort führte „Konto löschen“ Fahrer ins Kundenprofil; Datenschutztext zu Prüfunterlagen veraltet; Support-Chat bot „Bitte klingeln“ an; Hilfe sagte „Zahlungen in Kürze“; Zurück-Pfeil, Glocke, Link-Buttons, Fotokacheln und Sterne ohne Button-Rolle (Screenreader). Backend 58/58, Klicktests 10/10.
- **01.12.2026 (5)** – Tragehilfe (0–2 Helfer, Stockwerk/Aufzug je Adresse, Preisspanne) und Einsatzgebiet für Fahrer/Firmen (Stadtteil + Umkreis 2–25 km, Markt nach Umkreis mit Entfernung, Benachrichtigung bei neuen und wieder frei gewordenen Aufträgen nur im Umkreis, optional auch offline). Fahrer-Navigation mit Live-Karte. Testkonten des Eigentümers in der Demo. Backend 42/42.
- **01.12.2026 (4)** – Live-Verfolgung: echte Karte (OpenStreetMap-Kacheln, ohne Schlüssel, Handy + Web), Fahrer mit Richtung, gefahrene Strecke, Restzeit und -km, Straßenname vom Handy-Geocoder, Standort alle 5 s. Optional `ORS_API_KEY` für Fahrzeit über echte Straßen. Demo simuliert die Fahrt (deutlich markiert).
- **01.12.2026 (3)** – Kompletter Klick-Durchlauf Fahrer und Transportunternehmen gegen das echte Backend (Registrierung → Prüfung → online → Angebot → Abholung mit Code und Fotos → Übergabe → Bewertung → Bankkonto → Auszahlung → Beleg; Unternehmen bis online). Behoben: Führerschein fehlte im Onboarding (jetzt Pflicht: Vorder-/Rückseite, Prüfunterlage, in der Konsole sichtbar, DB-Migration), Eingabefelder ohne Screenreader-Beschriftung, falsche Meldung „1–2 Werktage“ bei sofortiger Freigabe. Backend 38/38.
- **01.12.2026 (2)** – E-Mails neu gestaltet (App-Farben, Logo, Übersichtstabelle, Hinweisbox, Vorschauzeile, Fußzeile mit Kontakt/Datenschutz/Impressum); neue E-Mails zu App-Ereignissen über `notify` (wichtige immer, sonst nur ohne Abbestellung); Vorschau `npm run email:preview`. Versand braucht Brevo (H-04).
- **01.12.2026** – Konsole: Warteschlange „Selfie in Prüfung“ (neues Selfie neben Ausweisfoto und vorherigem Selfie, Bestätigen/Ablehnen mit Grund, ab Administration, Audit). Backend-Tests 38/38.
- **01.12.2026** – Nur noch eine Sitzung arbeitet (Website-Chat hat übernommen, App-, Feature- und CEO-Chat gestoppt; offene Branches: `feature-echte-pruefung`, `ccr-ca750cd2-rz6a5r` mit PR #5). Neu: **Profilbild für Kunden** – `POST /api/me/avatar {uploadId}` / `DELETE /api/me/avatar` (nur Kunden), `avatarUrl` in `/api/me`, Spalte `users.avatar_upload`, wird beim Konto-Löschen entfernt; App: Profil mit Kamera-Knopf (Foto aufnehmen, Mediathek, entfernen, quadratischer Zuschnitt). Tests `test/avatar.test.ts`, Klicktest im Web-Export.
- **30.11.2026 (5)** – Admin-Bereich lokal nur noch mit `DEV_OPEN_ADMIN=true` offen, Startschutz gegen vergessenes `NODE_ENV=production`; Warteliste in der Konsole.
- **30.11.2026 (4)** – Konsole: Statistik-Seite, Bewertungs-Moderation, Kontosperre (Backend: gesperrte Konten können sich nicht anmelden).
- **30.11.2026 (3)** – Belege für Kunden und Fahrer (`backend/src/receipts.ts`, `app/src/app/receipt/[id].tsx`), Links aus Auftragsdetail und Verdienst-Liste.
- **30.11.2026 (2)** – PR #2 (Unternehmen, Passwort vergessen) in den Konsolen-Branch übernommen; Firmenprüfung und Prüfunterlagen in der Konsole; Prüfunterlagen nicht mehr öffentlich; Kunden-Ausweisfotos werden gespeichert.
- **30.11.2026** – Bestandsaufnahme; Support-Konsole mit Rollen, Tickets, Notizen, Chat, Prüfungen, Audit (Backend `staff.ts`, Oberfläche `backend/console/`, Tests `test/staff.test.ts`); Wissensbasis `docs/` und `HUMAN_TASKS.md` angelegt.
