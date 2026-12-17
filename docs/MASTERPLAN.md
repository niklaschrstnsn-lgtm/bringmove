# BringMove – Masterplan: Erweiterung zur Kauf-, Verkaufs- und Transportplattform

> **Führende Planungsgrundlage (Entscheidung des Eigentümers, 17.12.2026):** [`docs/ALL_IN_ONE_GESAMTPLAN.md`](ALL_IN_ONE_GESAMTPLAN.md) mit den zugehörigen `ALL_IN_ONE`-Dateien. Dieser Masterplan bleibt als Grundlage für Transport und Marktplatz gültig. Wo es abweicht, gilt der Gesamtplan.


Stand: 06.12.2026 · Erstellt im Plan-Modus (es wurde nichts am Repository verändert) · Grundlage: Code auf `main` (Commit f3c2ef8), `CLAUDE.md`, `docs/*`, `HUMAN_TASKS.md`.

**Kennzeichnung in diesem Dokument**
- **[VORHANDEN]** = im Code nachgewiesen
- **[GEPLANT]** = Vorschlag dieses Plans
- **[ENTSCHEIDEN]** = muss der Eigentümer entscheiden
- **[RECHT]** = muss ein Anwalt oder Steuerberater abschließend klären
- **[ANNAHME]** = Annahme, die vor der Umsetzung geprüft werden muss (vor allem Preise und Anbieterbedingungen; Stand meines Wissens, nicht live geprüft)

> **Entscheidungen des Eigentümers zum Plan (06.12.2026):**
> 1. Reihenfolge wie empfohlen: erst Transport-Start (Phase 0), dann Fundament → Marktplatz (private Zahlung) → Transport aus Kauf → Plattformzahlung → Händler → Monetarisierung.
> 2. Transport bleibt bei **10 %** Provision + 2 € Servicepauschale (kein Wechsel auf 15 %).
> 3. Marktplatz mit BringMove-Zahlung (vom CEO-Chat entschieden): **Käufer zahlt 5 % Servicegebühr, mindestens 0,50 €**, im Endpreis enthalten; Verkäufer erhält den vollen Preis. Private Zahlung: keine Gebühr. Händler-Provision später separat.
> 4. Artikel und Transport werden **zusammen in einer Zahlung** bezahlt (zwei Positionen, getrennt abgerechnet).
> 5. **Keine Warenwert-Obergrenze** mehr (`MAX_VALUE_CENTS = 0`); Nutzer sind selbst verantwortlich, Hinweis in App/FAQ. Haftungsregelung in den AGB → Anwalt (H-08).
> Die Stellen in Abschnitt 16 sind damit beantwortet; die übrigen offenen Punkte gelten weiter.

---

## 1. Executive Summary

BringMove ist heute ein **funktionsfähiger Transport-Vermittlungsdienst für Darmstadt** mit Kunden-App (Expo, Web/iOS/Android), Fahrer- und Unternehmensbereich, Support-Konsole, Website und Browser-Demo. Der Code ist kompakt (Backend ca. 3.900 Zeilen, 30–40 Integrationstests) und sauber geschnitten. Ein **Marktplatz (Inserate, Kauf, Verkäuferkonten) gibt es noch nicht.**

**Wichtigste Befunde:**
1. **Ein Konto hat genau eine Rolle** (`users.role` = customer/driver/admin, die Rolle steht auch im Token). Ein Fahrer kann nicht buchen, ein Kunde nicht fahren. Für „ein Konto, mehrere Rollen“ ist das die größte Umstellung. Sie muss als Erstes kommen.
2. **Namenskonflikte:** `orders` sind Transportaufträge und `listings` sind Festpreis-Angebote der Fahrer. Marktplatz-Inserate und Kaufbestellungen brauchen eigene, eindeutige Namen. Sonst gibt es Verwechslungen in Code, API und bei den Absprachen mit dem Website-Chat.
3. **Zahlung:** Es gibt eine austauschbare Schnittstelle (`payments.ts`, Status vorgemerkt → eingezogen → freigegeben/erstattet), aber nur den Testmodus. Fahrer werden per **SEPA-Sammeldatei vom eigenen Geschäftskonto** ausgezahlt. Mit echtem Kundengeld wäre das genau die Geldverwahrung, die BringMove vermeiden muss (ZAG). Mit Stripe Connect müssen Auszahlungen über den Anbieter laufen.
4. **Zeitfenster bis 14 Tage im Voraus und Kartenvormerkung:** Bei Stripe verfällt eine Kartenvormerkung normalerweise nach etwa 7 Tagen [ANNAHME]. Das aktuelle Modell „bei Annahme vormerken, bei Übergabe einziehen“ passt dann nicht für alle Termine. Hier ist eine Ablaufentscheidung nötig (Abschnitt 9).
5. **Die Technik reicht für Darmstadt:** SQLite, Fastify und ein einzelner Render-Server genügen für den Start und auch für einen lokalen Marktplatz. Es fehlen geordnete Migrationen, Objektspeicher für Bilder, Hintergrundjobs und ein Suchindex. Diese vier Dinge gehören ins Fundament.

**Empfehlung zur Reihenfolge [ENTSCHEIDEN]:** Zuerst den **Transport-Start** abschließen (deine Aufgaben 1–4, Stripe, Twilio, Render). Er ist fast fertig, und sonst wartet er viele Monate auf den Marktplatz. Danach in dieser Reihenfolge: Fundament (Mehrfachrollen, Migrationen, Bilder, Jobs) → Marktplatz mit privater Zahlung → Plattformzahlung → Kauf und Transport verbinden → Händler → Monetarisierung → Trust & Safety ausbauen. Geschätzter Gesamtaufwand: **115–180 Personentage** (Abschnitt 18).

---

## 2. Technische Bestandsaufnahme

| Bereich | Stand [VORHANDEN] | Bewertung |
|---|---|---|
| Struktur | Monorepo: `app/` (Expo SDK 58, Expo Router, TS, React Compiler, React Query), `backend/` (Node ≥ 22.13 mit `--experimental-strip-types`, Fastify 5, `node:sqlite`), `backend/console/` (Vanilla-JS-Konsole), `website/` (statischer Generator), `backend/demo/` (Backend als Browser-Bundle mit sql.js), `prototype/` (alt) | gut geschnitten, wenig Abhängigkeiten |
| Datenbank | SQLite, Schema in `db.ts` als `CREATE TABLE IF NOT EXISTS` und **Ad-hoc-Migrationen per `PRAGMA table_info`** bei jedem Start; Tabellen werden bei CHECK-Änderungen neu angelegt | 🟡 keine Versionierung, kein Rollback; wird bei mehr Tabellen fehleranfällig |
| Authentifizierung | scrypt-Passwörter, eigenes HS256-JWT **plus** serverseitige `sessions` (Widerruf wirkt sofort), Sitzungsliste, E-Mail-Bestätigung, Passwort vergessen, SMS-Code (5 Versuche) | ✅ solide; 🟡 keine Drosselung beim Kunden-Login, kein 2FA (Konsole) |
| Rollen | `users.role` ∈ customer/driver/admin; `drivers.account_type` individual/company; Mitarbeiterrollen getrennt in `staff` (owner/admin/support/viewer) | 🟡 eine Rolle je Konto; Staff-Modell gut |
| Kunde | Auftrag (Kategorie, S/M/L, Warenwert ≤ 100 €, Gewicht, Anzeigen-Link, Helfer 0–2, Stockwerk/Aufzug, Zeitfenster bis 14 Tage), Angebote, Annahme, Storno, Codes, Tracking, Bewertung, Belege, Problem melden, Adressbuch, Profilbild | ✅ |
| Fahrer/Unternehmen | Onboarding (Ausweis, Führerschein, Selfie, Fahrzeugkatalog), Prüfung, Live-Selfie, Einsatzgebiet mit Umkreis, Markt, Angebote, Abhol-/Übergabecode mit Fotos, Verspätung, Abholung/Übergabe nicht möglich, Festpreis-Angebote, Verdienst, IBAN verschlüsselt, Auszahlung | ✅ |
| Nachrichten | `messages` mit Thread-Schlüssel (`order:…`, `support:…`, `listing:<id>:<kunde>`), `thread_reads`, `notifications` (90 Tage), Push über Expo, E-Mail (Brevo vorbereitet), SMS (Twilio vorbereitet, sonst Postausgang) | ✅; 🟡 kein Spam-Schutz, keine Meldefunktion für Nachrichten |
| Admin | Support-Konsole: Tickets, Notizen, Zuweisung, Chat, Prüfungen (Fahrer, Identität, Unternehmen, **Selfie-Warteschlange ist bereits da**: `console.js` Zeilen 140–144), Nutzer, Aufträge, Zahlungen + Erstattung, Auszahlungen + SEPA-XML, Statistik, Bewertungsmoderation, Sperre, Warteliste, Team, Audit | ✅ |
| Sicherheit | Rollenprüfung je Endpunkt, Prüfunterlagen nur über die Konsole, CSP in der Konsole, Audit, Startschutz bei Fehlkonfiguration | 🟡 übrige Uploads öffentlich unter `/uploads/`, keine EXIF-Bereinigung, keine allgemeine Drosselung |
| Karten/Tracking | OSM-Kacheln, Standort alle 5 s nur während der Fahrt, `ride_track` wird danach gelöscht, optional ORS-Routing | ✅ |
| Zahlung | `payments.ts` mit Provider-Schnittstelle, nur `test`; `pricing.ts` (Servicepauschale 2 €), Provision 10 % über ENV | 🟡 kein echter Anbieter, Gebühren nur über ENV |
| Tests | `backend/test/*.test.ts` (node:test, ca. 56 Testfälle in 13 Dateien, In-Memory-DB), App: Lint + Typecheck; **keine E2E-Tests im Repository** (Playwright-Klicktests bisher nur manuell) | 🟡 |
| Deployment | `render.yaml` (Frankfurt, Starter, 1 GB Disk, generierte Geheimnisse), `scripts/build-prod.sh` (Website-Build bricht bei Rechtstext-Platzhaltern ab) | ✅ vorbereitet, noch nicht live |
| Externe Dienste | Twilio, Brevo, Expo Push, ORS: alle per `fetch` und optional; Stripe: nur Platzhalter | ✅ austauschbar |
| Besonderheit | Das Backend muss **im Browser laufen** (Demo): nur `node:crypto` über Shims, keine anderen `node:*`-Module, keine Nicht-ASCII-Zeichen in Regex-Literalen | ⚠️ schränkt Bibliotheken ein (kein Stripe-SDK, kein `sharp` im Kernpfad) |

**Abweichungen zwischen Doku und Code:**
- In `CLAUDE.md` steht die Selfie-Warteschlange als offen. Sie ist aber umgesetzt (Konsole und `PROJECT_STATUS.md` vom 01.12.). Deine Aufgabe 4 ist damit vermutlich schon erledigt; ich prüfe das im Klicktest.
- In `docs/DECISIONS.md` steht noch „keine Kundengebühr“. Seit 01.12.2026 gilt laut `CLAUDE.md` aber die Servicepauschale von 2 €.
- Die App-Farben (`theme.ts`: blue #1351E8, navy #0B1F5B, orange #D9661F) weichen von der neuen Designvorgabe ab (Cobalt #1C47C4, Ink #10285F, Kupfer #B5622B).

---

## 3. Bestehende und fehlende Funktionen

### A. Vorhanden und funktionsfähig [VORHANDEN]
- Registrierung/Login/Logout, Sitzungen, Konto löschen (gesperrt bei laufendem Auftrag), Passwort ändern/vergessen, E-Mail-Bestätigung, Telefon per SMS-Code, Identitätsprüfung (manuell), AGB-Zustimmung mit Zeitstempel
- Transport komplett: Anfrage → Angebote → Annahme → Abholcode (6-stellig, gehasht, 3 Versuche) → Fotos → Übergabecode → Bewertung (beidseitig, verdeckt bis beide oder 14 Tage)
- Festpreis-Angebote der Fahrer mit Direktbuchung; Fahrzeugkatalog; Einsatzgebiet; Tragehilfe; Gewicht; Anzeigen-Link
- Abholung/Übergabe nicht möglich (neuer Termin oder kostenloses Storno), Verspätung, Fahrer-Storno (Auftrag wird wieder geöffnet)
- Live-Tracking mit Datensparsamkeit
- Chat (Auftrag, Support, Festpreis-Angebot), Benachrichtigungen, E-Mail-Vorlagen, Push
- Unternehmen (Firmenprofil, Nachweise, Auszahlung an Firma)
- Support-Konsole mit Rollen, Audit, Statistik, Moderation, Sperren, Warteliste, Selfie-Warteschlange
- Belege (ausdrücklich keine Rechnungen), Verdienst, IBAN verschlüsselt, SEPA-XML
- Render-Blueprint, Produktions-Build, Startschutz

### B. Vorhanden, aber unvollständig oder verbesserungsbedürftig
| Punkt | Problem | Plan |
|---|---|---|
| Rollen | eine Rolle je Konto, Rolle im JWT | Phase 1: `user_roles` |
| Migrationen | Ad-hoc bei jedem Start | Phase 1: versionierte Migrationen |
| Zahlung | nur Testmodus; SEPA-Auszahlung vom eigenen Konto | Phase 3: Stripe Connect, SEPA nur noch für Altfälle bzw. abschalten |
| Gebühren | `PLATFORM_FEE_PERCENT`/`SERVICE_FEE_CENTS` als ENV | Phase 6: `fee_rules` mit Verlauf |
| Uploads | öffentlich abrufbar, keine Größenvarianten, keine EXIF-Bereinigung, lokale 1-GB-Disk | Phase 1: Objektspeicher, signierte URLs, EXIF entfernen |
| Verbotene Gegenstände | ein Regex auf den Titel (`PROHIBITED`, Format nicht umbauen, die Website liest es) | Phase 2: zusätzlich Kategorie-Regeln und Moderationswarteschlange; Regex bleibt |
| Servicegebiet | fest in `DISTRICTS` (Format nicht umbauen) | Phase 1: `service_areas` als Quelle; `DISTRICTS` bleibt als Darmstadt-Konstante |
| Ablauf/Erinnerungen | `expireOrders()` läuft nur bei Anfragen | Phase 1: Job-Runner |
| Drosselung | nur Passwort vergessen, SMS, Konsole | Phase 1/7: allgemein (Login, Uploads, Nachrichten, Inserate) |
| Meldungen | nur Support-Fälle zu Aufträgen | Phase 7: Melde- und Moderationssystem (DSA) |
| E2E-Tests | fehlen im Repository | Phase 0 (deine Aufgabe 1) |
| Helfer im Angebot | Kunde gibt Helfer an, das Angebot sagt nichts dazu | Phase 0 (deine Aufgabe 3) |
| DSGVO-Export | fehlt | Phase 0 (deine Aufgabe 3) |
| Design-Tokens | weichen von der neuen Vorgabe ab | Phase 1 (nur Tokens) bzw. mit dem Marktplatz-UI |

### C. Noch nicht vorhanden
Marktplatz (Inserate, Kategorien und Attribute, Bilder, Suche, Filter, Merkliste, Suchaufträge, Preisverhandlung, Reservierung), Kaufbestellungen, private/plattformgestützte Kaufzahlung, Verkäuferprofile und -bewertungen, Händlerkonten (Dashboard, Import, Statistiken, Abos, Rechnungen), Gebührenregeln, Hervorheben/Pushen, Abonnements, Werbung, DSA-Meldeverfahren, Risikoflags, Mehrfachkonto-Erkennung, Streitfälle, Rechnungen, DAC7-Meldedaten, 2FA, Objektspeicher, Suchindex, Monitoring/Backups.

### Technische Risiken und Konflikte
| # | Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|---|
| T-1 | Umstellung auf Mehrfachrollen berührt fast alle `requireAuth(req, role)`-Aufrufe und die App-Navigation | hoch | Rückwärtskompatibel: `users.role` bleibt als „Hauptrolle“, neue Prüfung `requireRole()` liest `user_roles`; Tests zuerst |
| T-2 | Namen `orders`/`listings` sind belegt | mittel | Neue Tabellen mit eindeutigem Präfix (Abschnitt 7) |
| T-3 | Browser-Demo verbietet `node:*` und native Pakete | mittel | Stripe per `fetch`, Bildverarbeitung hinter einer Schnittstelle (Server: `sharp` oder Dienst; Demo: Bild unverändert) |
| T-4 | SQLite auf einem einzelnen Server | Ausfall = Stillstand; kein horizontales Skalieren | reicht für Darmstadt; Backups (Litestream o. ä.) und ein Repository-Layer, damit später Postgres möglich ist |
| T-5 | 1 GB Disk für Fotos | voll nach einigen tausend Inseraten | Objektspeicher (S3-kompatibel, EU) |
| T-6 | Kartenvormerkung verfällt vor Terminen bis 14 Tage | Zahlung schlägt fehl | Abschnitt 9: Einzug bei Bestätigung und Freigabe nach Übergabe, oder Vormerkung erst kurz vor dem Termin |
| T-7 | SEPA-Auszahlung vom eigenen Konto bei echtem Geld | regulatorisch problematisch [RECHT] | Auszahlung nur über den Zahlungsanbieter |
| T-8 | Bereichstrennung mit dem Website-Chat (`website/`, Fahrzeugkatalog, Festpreis-Angebote) | Merge-Konflikte | Marktplatz-Bereiche vorher ansagen; `app.ts`/`db.ts` nur ergänzen |
| T-9 | Format von `DISTRICTS`, `CATEGORIES` usw. wird per Regex gelesen | Website bricht | Marktplatz-Kategorien in eigener Tabelle, Transport-`CATEGORIES` unverändert |
| T-10 | Fehlender Suchindex | langsame Suche | SQLite FTS5 (auf dem Server vorhanden [ANNAHME]; in sql.js für die Demo prüfen, sonst LIKE als Ersatz) |

---

## 4. Zielarchitektur

**Grundsatz:** kein Umbau zu Microservices. **Modularer Monolith** auf dem bestehenden Stack, ein Server bei Render, klare Module mit eigenem Routen-Registrierer (das Muster gibt es schon: `registerListingRoutes`, `staff.ts`).

```
backend/src/
  core/        db.ts, migrations/, auth.ts, roles.ts, config.ts, jobs.ts, storage.ts, ratelimit.ts, audit.ts
  identity/    users, verification (E-Mail, Telefon, Ident), sessions, privacy (Export/Löschen)
  market/      categories.ts, items.ts (Inserate), search.ts, favorites.ts, saved-searches.ts, offers (Preisvorschläge)
  commerce/    purchases.ts (Kaufbestellungen), disputes.ts, invoices.ts
  transport/   orders.ts, listings.ts (Festpreis), vehicles.ts, area.ts, tracking.ts, issues.ts  ← bestehender Code, nur verschoben
  payments/    provider.ts (test|stripe), payments.ts, payouts.ts, fees.ts, ledger.ts, webhooks.ts
  business/    company.ts, merchants.ts, subscriptions.ts, import.ts
  promo/       boosts.ts, ads.ts
  trust/       reports.ts, moderation.ts, risk.ts, dsa.ts
  messaging/   threads.ts, notifications.ts, email.ts, sms.ts, push.ts
  staff/       staff.ts (Konsole) + neue Bereiche
```
[GEPLANT] Verschieben ohne Verhaltensänderung, damit die bestehenden Tests unverändert grün bleiben. Das kann auch später geschehen; wichtig ist, dass **neue** Module so angelegt werden.

| Baustein | Empfehlung | Begründung |
|---|---|---|
| API | REST unter `/api/v1/…` für neue Endpunkte, bestehende `/api/…` bleiben | Kompatibilität mit App und Website |
| Datenbank | SQLite (WAL) bis zu einer klaren Schwelle (z. B. > 50 Schreibzugriffe/s oder mehrere Server nötig), dann Postgres | günstig, schnell, bereits getestet [ENTSCHEIDEN: Schwelle] |
| Migrationen | `schema_migrations` + nummerierte Dateien, jede Migration in einer Transaktion, Test „leere DB“ und „DB von heute“ | Ersatz für die Ad-hoc-Prüfungen |
| Dateien | Objektspeicher S3-kompatibel in der EU (z. B. Cloudflare R2 mit EU-Jurisdiktion, Hetzner Object Storage, Scaleway) [ENTSCHEIDEN]; private Dateien nur über signierte, kurzlebige URLs | Platz, Datenschutz |
| Bilder | Upload → Prüfung (Typ, Größe) → **EXIF/GPS entfernen** → Varianten 320/800/1600 px WebP; Server: `sharp` [ANNAHME: auf Render installierbar]; Demo: unverändert | Privatsphäre (Fotos aus der Wohnung) |
| Suche | SQLite FTS5 auf Titel, Beschreibung, Kategorie und Attribute; Filter per Index; Umkreis per Bounding-Box und Haversine | ausreichend für eine Region; später Meilisearch/Typesense |
| Hintergrundjobs | Tabelle `jobs` (Typ, Daten, fällig ab, Versuche, Status) + Intervall-Runner im Serverprozess; im Demo-Bundle manuell ausgelöst | kein Redis nötig |
| Benachrichtigungen | bestehendes `notify` erweitern: Kanal-Einstellungen je Typ, Ausgang über `jobs` mit Wiederholungen | Zuverlässigkeit |
| Zahlung | Provider-Schnittstelle bleibt; Stripe per REST/`fetch`; **Webhooks** mit Signaturprüfung (HMAC über `node:crypto`), idempotent | Demo-tauglich |
| Karten | OSM-Kacheln (Nutzungsbedingungen beachten, bei Last eigener Kachelanbieter [ENTSCHEIDEN]), Geocoding: PLZ-Mittelpunkte + optional ORS/Photon | ohne Schlüssel startfähig |
| Monitoring | strukturierte Logs (Fastify/pino), `/api/health` mit DB-Prüfung, Fehlerdienst (z. B. Sentry EU oder selbst gehostetes GlitchTip) [ENTSCHEIDEN], Uptime-Check | |
| Backups | stündlich bzw. laufend (Litestream o. ä.) in einen zweiten, verschlüsselten Bucket, 30 Tage Aufbewahrung, **monatlicher Wiederherstellungstest** | einzige Datenkopie heute: Render-Disk |
| Fehlerbehandlung | `HttpError`-Muster beibehalten; Fehler-IDs im Log; Zahlungsfehler nie still verschlucken | |
| Expansion | `service_areas` (Stadt, PLZ-Liste, aktiv), alle Abfragen nach Gebiet filterbar; Darmstadt = Gebiet 1 | Deutschland später ohne Umbau |

---

## 5. Rollen- und Berechtigungsmodell

### Nutzerrollen (ein Konto, mehrere Rollen) [GEPLANT]
| Rolle | Wer | Aktivierung | Voraussetzungen |
|---|---|---|---|
| `buyer` | jeder | automatisch bei Registrierung | E-Mail bestätigt; zum Kaufen über BringMove zusätzlich Telefon |
| `seller_private` | jeder | „Verkaufen“ antippen | Telefon bestätigt; für Plattformzahlung Konto beim Zahlungsanbieter (KYC dort) |
| `seller_business` | Händler | Antrag | Firmendaten, Nachweis, Impressum, USt-Angaben, Prüfung durch Team |
| `transport_customer` | jeder | automatisch | Telefon + Identität (wie heute) |
| `driver` | Privatfahrer | Onboarding | wie heute: Ausweis, Führerschein, Selfie, Fahrzeug, Prüfung |
| `transport_company` | Transportunternehmen | Onboarding | wie heute (`companies`) |

Tabelle `user_roles(user_id, role, status: pending|active|suspended|rejected, verified_at, reason)`. `users.role` bleibt zunächst als Hauptrolle für die Kompatibilität. Das Token enthält **keine** Rolle mehr; die Rollen werden je Anfrage geladen, damit Sperren und Rollenwechsel sofort wirken.

**Rollenwechsel in der App:** Ein Konto mit `driver` bekommt einen Schalter „Fahrermodus“ (wie bei Uber Driver bzw. Bolt). Die Kunden- und Marktplatz-Ansicht ist immer da.

### Berechtigungen (Auszug)
| Aktion | Bedingung |
|---|---|
| Inserat erstellen | `seller_private` aktiv oder `seller_business` aktiv; nicht gesperrt; Limit pro Tag (Spam) |
| Gewerbliches Inserat | `seller_business` aktiv, Pflichtangaben vollständig |
| Kauf mit BringMove-Zahlung | `buyer`, Telefon bestätigt |
| Transport anfragen | `transport_customer` (Telefon + Identität) |
| Angebot auf Transport | `driver`/`transport_company` aktiv, online, Selfie ok (wie heute) |
| eigenes Inserat/Auftrag ansehen und ändern | Eigentümer; Käufer/Fahrer nur im Rahmen ihres Vorgangs |

### Mitarbeiterrollen (bestehend, erweitert)
Bestehend: owner > admin > support > viewer. [GEPLANT] Zusätzlich **fachliche Rechte** statt nur Stufen, z. B. `moderation`, `finance`, `verification`, `config`. Zuordnung über `staff_permissions` oder feste Rollenprofile:
| Rolle | Rechte |
|---|---|
| owner | alles, inkl. Gebühren, Team, Systemkonfiguration |
| admin | alles außer Team-Inhaber und Gebührenfreigabe |
| finance (neu) | Zahlungen, Erstattungen bis Grenzbetrag, Auszahlungen, Rechnungen, DAC7 |
| moderator (neu) | Inserate, Meldungen, Bewertungen, DSA-Begründungen |
| support | Tickets, Chats, Nutzer (maskiert), Bestellungen lesen |
| viewer | nur lesen |

Pflicht: jede schreibende Aktion ins `audit_log` (wie heute), **Vier-Augen-Prinzip** für Erstattungen über einem Grenzbetrag und für Gebührenänderungen [ENTSCHEIDEN: Grenzbetrag], 2FA (TOTP) für alle Mitarbeitenden vor dem Marktplatz-Start.

---

## 6. Produktarchitektur

### A. Benutzerkonten
| Funktion | Stand | Plan |
|---|---|---|
| Registrierung | [VORHANDEN] getrennt nach Kunde, Fahrer, Unternehmen | einheitliche Registrierung, Rollen später dazuschalten; bestehende Wege bleiben |
| Login, Passwort, E-Mail | [VORHANDEN] | Drosselung beim Login (IP + Konto), Hinweis bei neuem Gerät |
| Telefon | [VORHANDEN] SMS-Code | Telefonnummer nur einmal je aktivem Konto (Mehrfachkonten), Nummer nie öffentlich |
| Rollenverwaltung | ❌ | Bildschirm „Meine Rollen“: Verkäufer werden, Fahrer werden, Händler beantragen |
| Profil | [VORHANDEN] Name, Bild (nur Kunden), Adressen | öffentliches Profil: Vorname + Initial, Ort (Stadtteil), Mitglied seit, Bewertungen, Verifizierungsabzeichen |
| Konto löschen | [VORHANDEN] | erweitern: offene Kaufbestellungen, Inserate, Guthaben und Aufbewahrungspflichten (Rechnungen 8–10 Jahre [RECHT]) → Pseudonymisierung statt Löschung, wo Pflicht |
| Datenschutz | ❌ Export | Art. 15/20-Export als JSON + PDF-Übersicht, asynchron über `jobs`, Link per E-Mail, 7 Tage gültig |

### B. Marktplatz
- **Inserat:** Titel, Beschreibung, Kategorie (Baum), dynamische Attribute je Kategorie, Zustand (neu, wie neu, gut, akzeptabel, defekt), Preis (Festpreis, VB, zu verschenken), Menge (Händler), Bilder (1–10), Standort (PLZ und Stadtteil, keine genaue Adresse), Übergabeoptionen (Abholung, **BringMove-Transport**, Versand [ENTSCHEIDEN: Versand ja/nein]), Zahlungsoptionen (BringMove-Zahlung, privat), Maße und Gewicht (für die Transportgröße S/M/L), gewerblich ja/nein.
- **Status:** `draft → pending_review (bei Risiko) → active → reserved → sold | expired | removed | deleted`. Laufzeit z. B. 60 Tage mit Verlängerung [ENTSCHEIDEN].
- **Suche und Filter:** Volltext, Kategorie, Preis, Zustand, Entfernung (Umkreis um PLZ), „Lieferung mit BringMove möglich“, privat/gewerblich, mit BringMove-Zahlung. Sortierung: neueste, Preis, Entfernung; Hervorhebungen klar als „Anzeige“ bzw. „Hervorgehoben“ markiert (UWG/DSA). Die Ranking-Parameter werden in den AGB und der Hilfe offengelegt [RECHT].
- **Merkliste, Suchaufträge** (Benachrichtigung bei neuen Treffern, täglich gebündelt), **Verkäuferprofile**, **Bewertungen** nach abgeschlossenem Kauf (beidseitig, gleiche Logik wie beim Transport: verdeckt bis beide oder 14 Tage).
- **Preisverhandlung:** Käufer macht einen Preisvorschlag → Verkäufer nimmt an, lehnt ab oder macht ein Gegenangebot (max. 3 Runden, 48 h gültig) → bei Annahme Kaufbestellung zum vereinbarten Preis.
- **Reservierung:** automatisch bei Kauf mit BringMove-Zahlung (bis Bezahlung, z. B. 30 min) bzw. manuell durch den Verkäufer bei privater Zahlung.
- **Melden:** jedes Inserat, Profil und jede Nachricht (siehe I).
- **Privat vs. gewerblich:** gut sichtbares Abzeichen „Privatverkauf“ bzw. „Händler“, beim Händler Impressum, Widerrufsbelehrung, AGB, Produktsicherheitsangaben (GPSR); Hinweis bei Privatverkauf „Kein Widerrufsrecht, Gewährleistung kann ausgeschlossen sein“ [RECHT: Formulierung].

### C. Kauf- und Bestellsystem
Getrennt vom Transportauftrag, aber verknüpfbar:
```
Kaufanfrage (purchase_request)  ──► Kaufbestellung (purchase)  ──► optional Transportauftrag (orders, purchase_id)
     Käufer fragt an / „Jetzt kaufen“      Verkäufer bestätigt           Fahrerangebote wie heute
```
- **Status Kaufbestellung:** `requested → accepted → awaiting_payment → paid (Plattform) | agreed_private (privat) → ready_for_handover → handed_over → completed`; Nebenwege `declined`, `cancelled`, `disputed`, `refunded`, `partially_refunded`.
- **Übergabe:** persönliche Abholung (Übergabecode wie beim Transport, optional) oder BringMove-Transport. Der Abholcode des Transports ersetzt dann die SMS an den Verkäufer, denn der Verkäufer ist jetzt Nutzer und sieht den Code in der App.
- **Abschluss bei Plattformzahlung:** Käufer bestätigt den Erhalt, oder automatisch X Tage nach Übergabe bzw. Zustellung ohne Reklamation [ENTSCHEIDEN: X, Vorschlag 3 Tage]. Erst dann wird das Geld an den Verkäufer freigegeben.
- **Stornierung, Erstattung, Streitfall:** Streitfall öffnet einen Support-Fall vom Typ `dispute` mit beiden Seiten, Belegen, Fotos und einer Entscheidung durch das Team (Erstattung ganz/teilweise/keine). Das Geld bleibt bis dahin beim Zahlungsanbieter.
- **Zwei Leistungen, zwei Abrechnungen:** Artikelpreis (Käufer → Verkäufer) und Transportpreis (Käufer → Fahrer) sind getrennte Zahlungen bzw. getrennte Positionen mit eigener Provision, eigener Erstattung und eigenem Beleg. Im Checkout gibt es eine gemeinsame Zahlung mit zwei Positionen [ENTSCHEIDEN: eine Zahlung oder zwei].

### D. Zahlung → Abschnitt 9

### E. Transport [VORHANDEN, wird erhalten]
Alle bestehenden Regeln bleiben: Warenwert-Grenze, verbotene Gegenstände, Servicegebiet, Codes mit 3 Versuchen, Pflichtfotos, Live-Selfie, Standort nur während der Fahrt, Adressen erst nach Annahme, kein Storno nach Abholung, Abholung/Übergabe nicht möglich.
[GEPLANT] Ergänzungen:
- Transport **aus einem Kauf**: Artikel, Fotos, Maße/Gewicht → Größe S/M/L und Abholadresse (Verkäufer) werden übernommen. Der Verkäufer muss den Abholtermin bestätigen.
- **Warenwert-Grenze:** heute 100 €. Bei Marktplatzkäufen sind höhere Werte zu erwarten → [ENTSCHEIDEN + RECHT + Versicherung H-09]: Grenze beibehalten, staffeln (z. B. bis 300 € nur verifizierte Fahrer mit guter Bewertung) oder an die Versicherung koppeln.
- Helfer im Angebot („inkl. X Helfer“) → Phase 0.
- Lieferbestätigung bei Kauf: Übergabe an den Käufer = Startpunkt der Prüffrist für die Kaufzahlung.

### F. Gewerbliche Verkäufer
Händlerkonto auf Basis der vorhandenen `companies`-Tabelle (sie wird verallgemeinert: Firma kann Transportunternehmen und/oder Händler sein).
- Unternehmensprofil, Verifizierung (Handelsregister bzw. Gewerbeanmeldung, USt-IdNr. per VIES-Prüfung, Vertretungsberechtigter, KYB beim Zahlungsanbieter)
- Pflichtangaben für den Shop: Impressum, AGB, Widerrufsbelehrung und -formular, Datenschutzhinweis, Kontakt; **GPSR-Angaben je Produkt** (Hersteller, verantwortliche Person in der EU, Produktkennung, Warnhinweise, Bilder)
- Händlerdashboard: Kennzahlen (Aufrufe, Merklisten, Anfragen, Verkäufe, Umsatz, Gebühren), Inseratsverwaltung (Mehrfachauswahl, Pausieren, Mengen), Bestellverwaltung, Gebührenübersicht, Rechnungen (Provisions- und Abo-Rechnungen von BringMove an den Händler), Abo verwalten
- **Import/Export:** CSV (feste Vorlage, Validierung mit Zeilenfehlern, Bilder per URL), später API
- Mehrere Mitarbeiter je Händler → später (wie bei Transportunternehmen, Eigentümer: „noch nicht“)

### G. Monetarisierung → Abschnitt 9 (Gebührenmodell)

### H. Nachrichten und Benachrichtigungen
- Bestehendes Thread-Modell erweitern: `item:<itemId>:<buyerId>` (Käufer ↔ Verkäufer), `purchase:<id>`, `order:<id>` (Fahrer ↔ Kunde, besteht), `support:<uid>` (besteht).
- **Keine Telefonnummern:** Nummern, E-Mails und IBANs in Nachrichten erkennen und Warnhinweis anzeigen, bei Plattformzahlung optional maskieren („Bleib für deinen Schutz in BringMove“) [ENTSCHEIDEN: nur Hinweis oder maskieren]. Fahrer und Kunde telefonieren später über eine Weiterleitungsnummer (Twilio Proxy) [ENTSCHEIDEN, kostet].
- **Spam-Schutz:** Neue Konten max. N neue Unterhaltungen pro Tag, gleicher Text an viele Empfänger wird erkannt, Link-Filter (bekannte Phishing-Muster wie „Versand mit … Zahlung per Link“), Blockieren eines Nutzers.
- **Meldefunktion** pro Nachricht → Moderationsfall.
- Kanäle: In-App (besteht), Push (besteht), E-Mail (besteht), Einstellungen je Typ (erweitert die bestehenden `settings`).

### I. Trust & Safety
| Baustein | Inhalt |
|---|---|
| Identität | Telefon (Pflicht für Verkäufer), Ident-Prüfung (heute manuell; später Didit/Veriff, H-12), KYC über den Zahlungsanbieter für alle, die Geld erhalten |
| Verifizierung | Abzeichen „Telefon bestätigt“, „Identität geprüft“, „Geprüfter Händler“, „Geprüfter Fahrer“ |
| Verdächtige Inserate | Regeln: verbotene Begriffe/Kategorien, Preis weit unter dem Kategorie-Median, neues Konto + hochpreisige Elektronik, externe Links/Telefonnummern im Text, doppelte Bilder (Bild-Hash) → `pending_review` |
| Betrugsmuster | Käufer will außerhalb zahlen + „Versand“, Überzahlung, gefälschte Zahlungsbestätigung, Kontoübernahme (neues Gerät + IBAN-Wechsel) |
| Mehrfachkonten | gleiche Telefonnummer, gleiche IBAN, Geräte-ID (App), gleiche Ausweis-Daten → **Risikoflag, keine automatische Sperre** |
| Meldeverfahren (DSA Art. 16) | Meldeformular für jeden (auch ohne Konto), Eingangsbestätigung, Bearbeitung, Mitteilung an den Melder |
| Entscheidung (DSA Art. 17) | Begründung an den Betroffenen (Grund, Rechtsgrundlage/AGB-Klausel, automatisiert ja/nein, Rechtsbehelf), Vorlagen in der Konsole |
| Beschwerde gegen Entscheidung | interner Widerspruch (DSA Art. 20; bei Kleinst-/Kleinunternehmen evtl. nicht Pflicht [RECHT], trotzdem empfohlen) |
| Risiko-Flags | `risk_flags` (Ziel, Regel, Schwere, Status), Anzeige in der Konsole; **jede Strafe nur durch Menschen** |
| Audit | besteht; erweitern auf Moderationsentscheidungen und Systemaktionen (`actor_label = 'System'`) |

### J. Admin und Support
Die bestehende Konsole wird erweitert (gleiche Technik, Hash-Routen in `console.js`; bei wachsendem Umfang in Module aufteilen):
Neue Bereiche: **Inserate** (Suche, Moderationswarteschlange, entfernen mit Begründung), **Meldungen**, **Kaufbestellungen**, **Streitfälle**, **Händler** (Prüfung, Pflichtangaben), **Kategorien und Attribute** (Editor), **Gebühren** (Regeln mit Gültigkeit, Vier-Augen-Freigabe), **Abos**, **Hervorhebungen/Werbung**, **Risiko**, **DAC7**, **Systemkonfiguration** (Servicegebiete, Laufzeiten, Grenzen), **Textbausteine** (deine Aufgabe 3).

---

## 7. Vollständiges Datenbankmodell

Konvention wie heute: `TEXT`-IDs mit Präfix (`id('it')`), Zeiten als `INTEGER` (ms), Geld als `INTEGER` in Cent. Bestehende Tabellen bleiben. **Neu = [GEPLANT].**

### Nutzer und Rollen
| Tabelle | Wichtige Felder | Beziehung |
|---|---|---|
| `users` [VORHANDEN] | id, role (Hauptrolle, bleibt), email, password_hash, Namen, phone, phone_verified, identity_status, birth_date, settings, email_verified, avatar_upload, terms_accepted_at, blocked_at, deleted_at | |
| `user_roles` (neu) | user_id, role, status, verified_at, reason, created_at; PK(user_id, role) | → users |
| `user_consents` (neu) | user_id, kind (terms, privacy, seller_terms, marketing), version, accepted_at, ip_hash | Nachweis der AGB-Versionen |
| `user_devices` (neu) | user_id, device_hash, first_seen, last_seen | Mehrfachkonten, neues Gerät |
| `user_blocks` (neu) | user_id, blocked_user_id, created_at | Nutzer blockieren |
| `sessions`, `phone_codes`, `email_tokens`, `addresses`, `push_tokens` [VORHANDEN] | | |
| `staff`, `audit_log` [VORHANDEN]; `staff_permissions` (neu: user_id, permission), `staff_totp` (neu: user_id, secret_enc, enabled_at) | | |

### Verkäufer und Unternehmen
| Tabelle | Felder |
|---|---|
| `companies` [VORHANDEN] | + `kind_transport` INTEGER, `kind_merchant` INTEGER, `verified_at`, `vat_checked_at`, `imprint_json`, `terms_url`/`terms_text`, `withdrawal_text`, `contact_email`, `contact_phone` |
| `seller_profiles` (neu) | user_id PK, display_name, bio, district, response_rate, response_time_min, sales_count, rating_avg, rating_count, payments_account_id (Zahlungsanbieter), payments_status (none/pending/active/restricted) |
| `tax_profiles` (neu, DAC7) | user_id, tin_enc, tin_country, vat_id, birth_date, address_json, business_reg_no, collected_at, verified_at, exempt_reason |

### Kategorien, Inserate, Bilder
| Tabelle | Felder |
|---|---|
| `categories` (neu) | id, parent_id, slug, name, position, active, regulated (none/age_check/restricted/prohibited), transport_allowed, requires_gpsr (B2C), icon |
| `category_attributes` (neu) | id, category_id, key, label, type (text/number/enum/bool), options_json, required, filterable, unit, position |
| `items` (neu, **Marktplatz-Inserate**; bewusst nicht `listings`) | id, seller_id, company_id NULL, category_id, title, description, condition, price_cents, price_type (fixed/negotiable/free), quantity, status, area_id, zip, district, lat/lng (Stadtteil-Mittelpunkt), delivery_pickup, delivery_bringmove, delivery_shipping, pay_platform, pay_private, size (S/M/L), weight, dims_json, is_business, gpsr_json, risk_state, published_at, expires_at, sold_at, created_at, updated_at, deleted_at |
| `item_attributes` (neu) | item_id, attribute_id, value_text, value_num; PK(item_id, attribute_id) |
| `item_images` (neu) | id, item_id, upload_id, position, phash |
| `uploads` [VORHANDEN] | + storage_key, size_bytes, width, height, variants_json, visibility (public/private), exif_stripped |
| `items_fts` (neu, FTS5) | title, description, category_text, attrs_text |
| `favorites` (neu) | user_id, item_id, created_at |
| `saved_searches` (neu) | id, user_id, query_json, notify (daily/instant/off), last_notified_at |
| `item_views` (neu, aggregiert) | item_id, day, views, contacts | Statistik ohne Personenbezug |

### Kauf, Verhandlung, Bestellungen
| Tabelle | Felder |
|---|---|
| `price_offers` (neu) | id, item_id, buyer_id, amount_cents, counter_of NULL, status (pending/accepted/declined/countered/expired/withdrawn), expires_at |
| `purchases` (neu, **Kaufbestellungen**) | id, item_id, buyer_id, seller_id, quantity, item_price_cents, price_offer_id, payment_mode (platform/private), private_method (cash/transfer/other), status, handover (pickup/bringmove/shipping), transport_order_id NULL, buyer_fee_cents, seller_fee_cents, fee_rule_ids, is_business, withdrawal_until, confirmed_at, paid_at, handed_over_at, completed_at, cancelled_at, cancel_reason |
| `purchase_events` (neu) | id, purchase_id, text, actor, created_at (wie `order_events`) |
| `orders` [VORHANDEN] | + `purchase_id` NULL, `area_id` |
| `disputes` (neu) | id, purchase_id/order_id, opened_by, reason, status (open/awaiting_evidence/decided/closed), decision (refund_full/partial/none), refund_cents, decided_by, case_id |

### Zahlungen, Gebühren, Auszahlungen
| Tabelle | Felder |
|---|---|
| `payments` [VORHANDEN] | + `purpose` (transport/purchase/boost/subscription), `purchase_id`, `currency`, `fee_cents`, `provider_fee_cents`, `idempotency_key` |
| `payment_events` (neu) | id, payment_id, provider_event_id UNIQUE, type, payload_hash, received_at | Webhook-Protokoll, idempotent |
| `refunds` (neu) | id, payment_id, amount_cents, reason, initiated_by, provider_ref, status, created_at | Teilerstattungen |
| `chargebacks` (neu) | id, payment_id, provider_ref, amount_cents, reason, status, due_by, evidence_json |
| `payouts` [VORHANDEN] | + provider, provider_ref, source (sepa_file/provider) |
| `ledger_entries` (neu) | id, account (user:<id>/platform/provider), ref_type, ref_id, amount_cents (+/−), kind (sale, commission, service_fee, refund, payout, boost, subscription), created_at | **interne Nachvollziehbarkeit, kein Kontoguthaben im Rechtssinn** [RECHT] |
| `fee_rules` (neu) | id, scope (transport/purchase_platform/purchase_private/business_sale/boost/push/subscription), seller_type, category_id NULL, percent_bp, fixed_cents, min_cents, max_cents, payer (buyer/seller/driver), valid_from, valid_to, created_by, approved_by |
| `invoices` (neu) | id, number (lückenlos je Jahr), issuer, recipient_user_id, kind (commission/subscription/boost), net_cents, vat_cents, gross_cents, pdf_upload_id, period, created_at |

### Transport (bestehend, ergänzt)
`orders`, `offers` (+ `helpers` INTEGER für „inkl. X Helfer“), `order_photos` (Liefernachweise), `delays`, `ratings`, `order_events`, `ride_track` (Tracking, wird gelöscht), `listings` (Festpreis-Angebote), `drivers`, `driver_documents`, `payout_accounts` – alles [VORHANDEN].

### Bewertungen
`ratings` [VORHANDEN] für Transport. Neu `purchase_ratings` (purchase_id, from_role buyer/seller, stars, comment, comment_hidden, created_at), damit die Transportlogik unverändert bleibt. Öffentliche Kennzahlen in `seller_profiles`.

### Abos, Werbung
| Tabelle | Felder |
|---|---|
| `plans` (neu) | id, code (pro/business), name, price_cents, interval, features_json, active |
| `subscriptions` (neu) | id, user_id/company_id, plan_id, status (trialing/active/past_due/cancelled), provider_ref, current_period_end, cancel_at |
| `boosts` (neu) | id, item_id, kind (highlight/push), starts_at, ends_at, payment_id, status |
| `ad_campaigns` (neu) | id, advertiser_name, advertiser_company_id, placement, area_id, starts_at, ends_at, creative_upload_id, url, status, budget_cents |
| `promo_stats` (neu, aggregiert) | ref_type, ref_id, day, impressions, clicks |

### Moderation, Support, Risiko
| Tabelle | Felder |
|---|---|
| `reports` (neu, DSA) | id, target_type (item/user/message/rating), target_id, reporter_id NULL, reporter_email NULL, reason, details, status, decision, decided_by, notified_at, created_at |
| `moderation_actions` (neu) | id, target_type, target_id, action (remove/restrict/warn/suspend/restore), ground (law/terms), clause, statement_text, automated INTEGER, actor_id, appeal_status, created_at |
| `risk_flags` (neu) | id, target_type, target_id, rule, severity, details_json, status (open/dismissed/confirmed), reviewed_by |
| `cases`, `case_events`, `case_notes`, `case_photos` [VORHANDEN] | + `kind` (support/dispute/report), Verweise |
| `canned_responses` (neu) | id, title, body, category, created_by, updated_at | Textbausteine |

### System
| Tabelle | Felder |
|---|---|
| `schema_migrations` (neu) | version, applied_at |
| `jobs` (neu) | id, type, payload, run_at, attempts, status, last_error, locked_until |
| `service_areas` (neu) | id, name, zips_json, center lat/lng, active |
| `settings_kv` (neu) | key, value_json, updated_by, updated_at | Systemkonfiguration |
| `privacy_exports` (neu) | id, user_id, status, upload_id, expires_at |
| `dac7_reports` (neu) | id, year, status, file_upload_id, submitted_at, submitted_by |

**Löschung/Aufbewahrung:** Personendaten werden bei Kontolöschung pseudonymisiert. Rechnungs- und Zahlungsdaten bleiben so lange, wie es die Aufbewahrungspflicht verlangt; Fristen [RECHT].

---

## 8. API-Architektur

Prinzipien: neue Endpunkte unter `/api/v1/`; gleiche Fehlerform wie heute (`{ error: { code, message } }`); Paginierung per Cursor; Idempotenzschlüssel bei allen Zahlungs-Endpunkten; Drosselung pro IP und Konto.

| Modul | Endpunkte [GEPLANT] |
|---|---|
| Rollen | `GET /me/roles`, `POST /me/roles/:role` (beantragen), `DELETE /me/roles/:role` |
| Datenschutz | `POST /me/export`, `GET /me/export/:id` |
| Kategorien | `GET /categories` (Baum + Attribute) |
| Inserate | `POST /items`, `PATCH /items/:id`, `DELETE /items/:id`, `POST /items/:id/publish`, `POST /items/:id/reserve`, `POST /items/:id/sold`, `GET /items/:id`, `GET /items?q&cat&attrs&price&cond&zip&radius&delivery&pay&seller_type&sort&cursor`, `GET /users/:id/items` |
| Bilder | bestehendes `POST /uploads` + `POST /items/:id/images` (Reihenfolge), Varianten über `GET /media/:key` (öffentlich) bzw. signierte URL (privat) |
| Merken/Suchaufträge | `PUT/DELETE /favorites/:itemId`, `GET /favorites`, `POST/GET/DELETE /saved-searches` |
| Verhandlung | `POST /items/:id/price-offers`, `POST /price-offers/:id/{accept,decline,counter,withdraw}` |
| Kauf | `POST /purchases` (itemId, paymentMode, handover, priceOfferId), `GET /purchases?role=buyer|seller`, `GET /purchases/:id`, `POST /purchases/:id/{accept,decline,cancel,mark-paid-private,handover,confirm-received,dispute}`, `POST /purchases/:id/transport` (Transportauftrag anlegen) |
| Zahlung | `POST /payments/intent` (purpose, refId), `POST /webhooks/stripe` (öffentlich, Signatur), `POST /me/payments-account/onboarding-link`, `GET /me/payments-account` |
| Bewertungen | `POST /purchases/:id/rating`, `GET /users/:id/reviews` |
| Händler | `PUT /company` (besteht, erweitert), `GET /merchant/dashboard`, `GET /merchant/items`, `POST /merchant/import` (CSV), `GET /merchant/export`, `GET /merchant/invoices` |
| Abos/Promotion | `GET /plans`, `POST /subscriptions`, `POST /subscriptions/:id/cancel`, `POST /items/:id/boost` |
| Meldungen | `POST /reports` (auch ohne Anmeldung, mit Drosselung und Captcha-Alternative [ENTSCHEIDEN]), `POST /moderation-actions/:id/appeal` |
| Konsole | `/api/staff/items`, `/reports`, `/moderation`, `/purchases`, `/disputes`, `/merchants`, `/categories`, `/fees`, `/subscriptions`, `/boosts`, `/ads`, `/risk`, `/dac7`, `/settings`, `/canned-responses` |
| Bestehend | alle `/api/...`-Routen aus `app.ts`, `staff.ts`, `listings.ts`, `company.ts` bleiben unverändert |

---

## 9. Zahlungs- und Gebührenmodell

### Zwei strikt getrennte Zahlungswege
| | A. BringMove-Zahlung | B. Private Zahlung |
|---|---|---|
| Geldfluss | Käufer → Zahlungsanbieter → Verkäufer (Connect-Konto); BringMove erhält nur seine Gebühr | Käufer → Verkäufer direkt (bar, Überweisung, PayPal privat) |
| BringMove verwahrt Geld | **nein**, der lizenzierte Anbieter hält die Gelder | nein |
| Käuferschutz | BringMove-Abwicklung: Freigabe erst nach Erhalt, Streitfallverfahren (Umfang [RECHT], **keine „Garantie“-Werbung ohne Prüfung**) | **keiner**, deutlicher Hinweis bei jeder Bestellung und im Chat |
| Status in der DB | `purchases.payment_mode = 'platform'`, Zahlungsstatus aus `payments` | `payment_mode = 'private'`, nur vom Nutzer gemeldet (`mark-paid-private`), Kennzeichnung „Zahlung nicht über BringMove“ |
| Provision | laut `fee_rules` | zunächst keine Verkaufsprovision (Vorschlag) |
| Transport kombinierbar | ja | ja; Transport wird immer über BringMove bezahlt [ENTSCHEIDEN] |

**Wichtig:** Bei privater Zahlung und Transport darf der Fahrer **kein Geld für den Verkäufer einsammeln** (Nachnahme). Das wäre ein Bargeldtransfer über die Plattform [RECHT]. Vorschlag: im Produkt ausschließen und in den Fahrerregeln verbieten.

### Ablauf A mit Stripe Connect (Vorschlag)
1. Verkäufer/Fahrer legt ein **Express-Konto** an (KYC bei Stripe, Onboarding-Link aus der App). Für Privatverkäufer gilt das erst, wenn sie zum ersten Mal Plattformzahlung anbieten.
2. Käufer zahlt im Checkout (Karte, SEPA-Lastschrift, Apple/Google Pay; Klarna/PayPal je nach Verfügbarkeit [ANNAHME]).
3. Modell **„Separate Charges and Transfers“**: Die Zahlung landet auf dem Plattformkonto bei Stripe, **der Transfer an den Verkäufer bzw. Fahrer erfolgt erst nach Abschluss** (Erhalt bestätigt bzw. Übergabe). Ein Teil kann an den Verkäufer gehen und ein Teil an den Fahrer, mit `transfer_group` je Kauf. [RECHT/ANNAHME: Stripe-Haltedauer bis zum Transfer und ob das als Verwahrung durch BringMove gilt. Stripe ist dabei der lizenzierte Dienst; vom Anwalt bestätigen lassen.]
4. Gebühren: `application_fee` bzw. Differenz bei Transfer; Stripe-Gebühren trägt die Plattform und kalkuliert sie in der Provision ein.
5. Erstattung: vor dem Transfer direkt; nach dem Transfer mit `reverse_transfer`.
6. Chargeback: Webhook `charge.dispute.created` → Fall in der Konsole, Belege (Fotos, Codes, Zeitstempel) automatisch zusammenstellen; Rückbelastung des Verkäufers laut AGB [RECHT].
7. **Transport heute:** „vormerken bei Annahme, einziehen bei Übergabe“. Weil Termine bis zu 14 Tage voraus liegen, gibt es zwei Möglichkeiten: (a) sofort einziehen und Transfer an den Fahrer nach der Übergabe (gleiches Muster wie beim Kauf; empfohlen), oder (b) Zeitfenster auf 7 Tage begrenzen. [ENTSCHEIDEN]
8. **Fahrer-Auszahlung:** von SEPA-Datei auf Stripe-Payouts umstellen. Die SEPA-Datei bleibt höchstens für die Testphase.

### Anbietervergleich (keine Entscheidung; alle Zahlen [ANNAHME], vor Vertrag prüfen)
| Anbieter | Eignung | Kosten (Richtwert) | Einschränkungen |
|---|---|---|---|
| **Stripe Connect** (Express) | sehr gut, beste Doku, KYC übernimmt Stripe, Webhooks, Rechnungen/Abos (Stripe Billing) | EU-Karten ca. 1,5 % + 0,25 €; Connect ca. 2 € je aktivem Konto/Monat + kleine Payout-Gebühr; Billing ca. 0,5–0,7 % | Plattform haftet für negative Salden der Connect-Konten; Geschäftsprüfung bei Stripe; Haltedauer begrenzt |
| **Mollie Connect / for Platforms** | gut für DE/NL, viele lokale Zahlarten | ähnlich Stripe, Kartengebühren etwas anders | Connect-Funktionen weniger umfangreich, Onboarding je nach Produkt |
| **Mangopay** | speziell für Marktplätze, E-Geld-Lizenz, Treuhand-Wallets | Monatsgebühr + Transaktionsgebühren (individuell) | teurer für kleine Volumen, Vertrag nötig |
| **PayPal (Complete Payments / Marketplaces)** | hohe Bekanntheit bei Käufern | höhere Gebühren für Privatverkäufe | Freigabe für Marketplaces in DE prüfen; Verkäuferkonten bei PayPal nötig |
| **Adyen for Platforms** | sehr mächtig | Mindestumsätze | für Start zu groß |

Empfehlung zur Prüfung: **Stripe Connect** (passt zur bestehenden Planung H-01 und zur `fetch`-basierten Architektur), Mangopay als Alternative, falls der Anwalt Treuhand-Wallets für nötig hält.

### Gebührenmodell (konfigurierbar)
| Leistung | Heute [VORHANDEN] | Vorschlag Eigentümer (noch nicht beschlossen) [ENTSCHEIDEN] |
|---|---|---|
| Transport | 10 % vom Fahrerpreis + 2 € Servicepauschale beim Kunden | 15 % Vermittlung (würde die Entscheidung vom 01.12. ändern, deshalb nur nach deiner Freigabe) |
| Privatinserat | – | kostenlos |
| Verkauf mit BringMove-Zahlung | – | 5 % (Käufer- oder Verkäuferseite? [ENTSCHEIDEN]) |
| Verkauf mit privater Zahlung | – | 0 % |
| Gewerblicher Verkauf | – | 3–5 % |
| Hervorheben / Pushen | – | 1,99 € / 3,99 € |
| BringMove Pro / Business | – | 9,99 € / 19,99 € pro Monat |
| Werbung | – | lokale Partner, Festpreis je Zeitraum |

**Technik:** `fee_rules` mit Gültigkeitszeitraum; die bei Bestellung bzw. Auftrag angewendete Regel wird **festgeschrieben** (wie heute `service_cents`). Änderungen nur durch owner/finance mit Vier-Augen-Freigabe, Verlauf im Audit. Preisangaben immer als Endpreis (PAngV), Gebühren vor dem Kauf sichtbar. Rechnungen über Provisionen und Abos an Verkäufer und Fahrer. Umsatzsteuer auf Provisionen und Kleinunternehmerregelung [RECHT].

**Wirtschaftlichkeits-Hinweis:** Bei 5 % auf einen 40-€-Artikel bleiben 2 €. Davon gehen ca. 0,85 € Kartengebühr und anteilige Connect-Kosten ab [ANNAHME]. Kleine Käufe brauchen eine Mindestgebühr (z. B. 0,99 €) oder eine Käufer-Servicegebühr [ENTSCHEIDEN].

---

## 10. Sicherheitsarchitektur
| Bereich | Maßnahme | Stand |
|---|---|---|
| Authentifizierung | scrypt, Sitzungen widerrufbar | [VORHANDEN] |
| | Drosselung Login/Registrierung/Uploads/Nachrichten/Meldungen (Tabelle oder In-Memory-Fenster) | [GEPLANT] Phase 1 |
| | 2FA (TOTP) für Mitarbeitende, optional für Händler | [GEPLANT] Phase 7 |
| | Hinweis-E-Mail bei neuem Gerät, IBAN- bzw. Auszahlungsänderung | teilweise [VORHANDEN] (IBAN) |
| Autorisierung | serverseitig je Endpunkt, Rollen aus der DB, Eigentümerprüfung je Datensatz, Tests für fremde IDs | erweitern |
| Daten | private Dateien nur mit signierter URL; EXIF entfernen; IBAN/TIN AES-GCM; Telefon maskiert | teilweise |
| Eingaben | Längenprüfung (`str`), Bild-Typprüfung per Magic Bytes, Größe ≤ 10 MB, HTML nie ungefiltert ausgeben | erweitern |
| Webhooks | Signaturprüfung, Zeitfenster, Idempotenz über `payment_events.provider_event_id` | [GEPLANT] |
| Header | CSP für Website/App (Konsole hat sie schon), HSTS, `X-Content-Type-Options` | [GEPLANT] |
| Geheimnisse | nur Render-ENV, nie im Repo oder Chat | [VORHANDEN] Regel |
| Abhängigkeiten | `npm audit` in CI, wenige Pakete | [GEPLANT] CI |
| Betrieb | Backups + Wiederherstellungstest, Fehler-Monitoring, Alarm bei Zahlungsfehlern | [GEPLANT] |
| Datenschutz by design | Standort nur während der Fahrt [VORHANDEN], Inserat-Standort nur Stadtteil, Telefon nie öffentlich | |

---

## 11. Rechtliche Anforderungen (Deutschland)

> Das ist keine Rechtsberatung. Die Spalte „Klären“ zeigt, was ein Anwalt bzw. Steuerberater abschließend beurteilen muss.

| Thema | Pflicht (Kurzfassung) | Technische Maßnahme | Klären [RECHT] |
|---|---|---|---|
| **DSGVO** | Rechtsgrundlagen, Informationspflichten, Betroffenenrechte (Auskunft, Löschung, Übertragbarkeit), AV-Verträge, Verzeichnis, ggf. DSFA (Ausweisfotos, Standort) | Export, Löschung/Pseudonymisierung, Einwilligungsprotokoll, Löschfristen-Jobs, EXIF-Entfernung | Fristen, DSFA, Drittlandtransfer (Render, Twilio, Stripe = US-Unternehmen) |
| **DSA** | Kontaktstelle (Art. 11/12), AGB mit Moderationsregeln (Art. 14), Melde- und Abhilfeverfahren (Art. 16), Begründungen (Art. 17), Meldung von Straftaten (Art. 18); für Marktplätze zusätzlich Händler-Nachverfolgbarkeit (Art. 30), Gestaltung für Händlerpflichten (Art. 31), Information der Käufer bei illegalen Produkten (Art. 32) | `reports`, `moderation_actions`, Begründungsvorlagen, Händler-KYB, Pflichtfelder | ob Ausnahmen für Kleinst-/Kleinunternehmen (Art. 19, 29) greifen; trotzdem umsetzen empfohlen |
| **DAC7 / PStTG** | Meldung von Anbietern (Verkauf von Waren, persönliche Dienstleistungen) an das BZSt bis 31.01. des Folgejahres; Registrierung als Plattformbetreiber; Sorgfaltspflichten (TIN, Geburtsdatum, Anschrift, IBAN) | `tax_profiles`, Erfassung ab Schwellen, Jahresreport (XML), Erinnerungen, Sperre bei fehlenden Daten nach Frist | ob Fahrer (Transport = persönliche Dienstleistung) ohne Bagatellgrenze meldepflichtig sind; Schwelle für Warenverkäufer (< 30 Verkäufe und ≤ 2.000 €) |
| **GPSR** (EU 2023/988) | Online-Marktplätze: zentrale Kontaktstelle, Registrierung im Safety-Gate-Portal, Händler müssen Produktsicherheitsangaben je Produkt machen können, Reaktion auf Behördenanordnungen, Rückrufe | GPSR-Felder bei gewerblichen Inseraten (Pflicht), Rückruf-Funktion (Käufer informieren) | Umfang bei Gebrauchtwaren |
| **Verbraucherrecht** | § 312l BGB: Hinweis, ob der Anbieter Unternehmer ist, Ranking-Parameter, Verantwortlichkeiten; Button-Lösung § 312j („zahlungspflichtig bestellen“); Informationspflichten Art. 246a EGBGB | Abzeichen privat/gewerblich, Pflichttexte im Checkout, Bestellbestätigung per E-Mail | Formulierungen |
| **Widerrufsrecht** | bei B2C-Verkäufen der Händler (14 Tage, Belehrung, Muster-Formular); nicht bei Privatverkäufen | Widerrufsfrist in `purchases.withdrawal_until`, Widerruf-Button (Pflicht seit 2026 nach EU-Richtlinie 2023/2673 [RECHT: Stichtag/Umfang]) | Pflicht des Händlers vs. der Plattform |
| **Impressum** | § 5 DDG für BringMove; Händler brauchen ein eigenes Impressum | Pflichtfelder im Händlerprofil | – |
| **Steuern und Rechnungen** | Rechnungen über Provisionen/Abos; ggf. USt; Aufbewahrung; § 22f/§ 25e UStG (Aufzeichnungs- und Haftungspflichten von Marktplätzen, v. a. bei Drittlandhändlern) | Rechnungsnummernkreis, PDF, Archiv, Aufzeichnungen je Händler | Kleinunternehmer, Haftung § 25e, E-Rechnungspflicht B2B (ab 2025/2027) |
| **VerpackG** | Marktplätze müssen prüfen, ob gewerbliche Verkäufer, die verpackte Ware an Verbraucher bringen, im LUCID-Register stehen | Feld LUCID-Nr. für Händler, Prüfung bei Freischaltung | ob lokale Abholung/Transport darunterfällt |
| **ElektroG / BattG** | Prüfpflichten der Marktplätze für Hersteller-Registrierungen (WEEE-Reg.-Nr.) | Pflichtfeld bei Elektro-Kategorien für Händler | Umfang |
| **Zahlungsrecht (ZAG)** | Keine Entgegennahme fremder Gelder ohne Erlaubnis; Handelsvertreter-Ausnahme eng | nur lizenzierter Anbieter; Abschaffung der SEPA-Eigenauszahlung bei Echtgeld | Prüfung des konkreten Stripe-Flusses |
| **Wettbewerbsrecht (UWG, PAngV)** | Gesamtpreise, Kennzeichnung von Werbung/Hervorhebungen, Bewertungen: Angabe, ob und wie geprüft (§ 5b Abs. 3 UWG), keine Fake-Bewertungen | „Anzeige“-Label, Hinweis zur Bewertungsprüfung, nur Bewertungen nach echtem Vorgang [VORHANDEN] | Formulierung |
| **Regulierte Produkte** | Waffen, Medikamente, Tabak/Alkohol (Jugendschutz), lebende Tiere, Pyrotechnik, Hehlerware, Markenfälschungen, Ausweise, Pflanzenschutzmittel usw. | `categories.regulated`, Sperrbegriffe, Moderation, Altersprüfung (falls erlaubt) | Liste verbotener/zulässiger Kategorien |
| **Transportvermittlung** | bestehende Punkte R-1 bis R-5 (Vermittler vs. Frachtführer, Gewerblichkeit der Fahrer, GüKG, Versicherung, Helfer) | wie heute | weiter offen (H-08, H-09) |
| **Fahrzeuge** | Kategorie „Fahrzeuge und Zubehör“ ist im Marktplatz möglich, **Transport von Fahrzeugen nicht** | `transport_allowed = 0` | – |

---

## 12. Design- und Screenstruktur

**Designsystem [GEPLANT]:** Die Tokens in `app/src/lib/theme.ts` werden auf die neue Palette umgestellt (Weiß/#F8F9FB, Cobalt #1C47C4, Ink #10285F, Text #1B2333, Sekundär #4A5568, Kupfer #B5622B nur als Akzent für Preise bzw. Hervorhebungen). Warn- und Erfolgsfarben bleiben dezent. Inter bleibt die Schrift. Die Website liegt beim Website-Chat und muss abgestimmt werden. Die Komponenten in `ui.tsx` werden wiederverwendet. Neue Bausteine: Bildergalerie, Filterleiste (Bottom-Sheet), Kategorie-Auswahl, Preisvorschlag-Karte, Status-Zeitleiste (es gibt sie schon für Aufträge).

### Navigation (Tab-Leiste nach Anmeldung)
**Start · Suchen · Verkaufen (+) · Nachrichten · Profil.** Im Fahrermodus gibt es eine eigene Leiste wie heute (Markt, Fahrt, Aufträge, Nachrichten, Profil).

| Bereich | Bildschirme |
|---|---|
| Gäste | Landingpage (besteht, neu: Marktplatz-Suche oben), Suche und Inserate ansehen ohne Anmeldung, Login/Registrierung |
| Käufer | Start (Kategorien, „in deiner Nähe“, zuletzt angesehen), Suche + Filter + Ergebnisse (Liste/Raster), Inserat-Detail (Galerie, Preis, Verkäufer, „Kaufen“, „Preisvorschlag“, „Nachricht“, „Mit BringMove liefern lassen – ab X €“), Checkout (Übergabe, Zahlart, Zusammenfassung, Button „zahlungspflichtig bestellen“), Kaufbestellung-Detail (Zeitleiste, Transport-Status, Erhalt bestätigen, Problem melden), Merkliste, Suchaufträge, Bestellungen, Bewertungen |
| Privatverkäufer | Inserat erstellen (Fotos → Kategorie → Attribute → Preis → Übergabe/Zahlung → Vorschau), Meine Inserate (aktiv, reserviert, verkauft, Entwürfe), Anfragen/Preisvorschläge, Verkäufe, Auszahlungskonto (Stripe-Onboarding), Verkäuferprofil |
| Händler | Händler werden (Antrag), Dashboard, Inserate (Tabelle, Mehrfachaktionen, CSV-Import), Bestellungen, Statistiken, Gebühren und Rechnungen, Abo, Shop-Profil mit Pflichtangaben |
| Transportkunde | alle bestehenden Bildschirme (`customer/*`) + „Transport für diesen Kauf“ |
| Fahrer | alle bestehenden Bildschirme (`driver/*`) + Abzeichen „Marktplatz-Lieferung“ im Auftrag |
| Konto | Profil, Meine Rollen, Einstellungen (Benachrichtigungen, **Datenauskunft**, Konto löschen), Sicherheit, Hilfe, Rechtstexte |
| Admin (Konsole) | Übersicht, Tickets, Chats, Prüfungen, Nutzer, Aufträge, **Inserate, Meldungen, Kaufbestellungen, Streitfälle, Händler, Kategorien, Gebühren, Abos, Promotion/Werbung, Risiko, DAC7, Einstellungen, Textbausteine**, Zahlungen, Auszahlungen, Statistik, Team, Audit |

---

## 13. Entwicklungsphasen

> Phase 0 ist **neu vorangestellt** und entspricht deinen Aufgaben 1–4 sowie dem Transport-Start. Wenn du den Marktplatz vorziehen willst, entfällt die Phase oder wird verschoben [ENTSCHEIDEN].

### Phase 0 – Transport-Start abschließen (5–10 PT)
- **Aufgaben:** E2E-Klicktests `e2e/` (Playwright gegen die Browser-Demo, `npm run e2e`, Rollen Kunde/Fahrer/Unternehmen/Konsole); Durchlauf der übrigen Bildschirme mit Fehlerbehebung; „inkl. X Helfer“ im Angebot (`offers.helpers`); DSGVO-Export; Textbausteine in der Konsole; Selfie-Warteschlange prüfen (vermutlich fertig) und `CLAUDE.md` korrigieren; Stripe-Anbindung Transport (nach H-01) inkl. Webhooks; Twilio live; Render live.
- **Dateien:** `e2e/*`, `backend/src/orders.ts`, `payments.ts`, `app.ts`, `staff.ts`, `console/*`, `app/src/app/settings.tsx`, `customer/offers/[id].tsx`, `driver/job/[id].tsx`
- **DB:** `offers.helpers`, `canned_responses`, `privacy_exports`, `payment_events`
- **Abnahme:** alle Prüfketten grün, ein echter Auftrag mit zwei Handys und echter Zahlung (kleiner Betrag) inkl. Erstattung.

### Phase 1 – Technisches Fundament (10–15 PT)
- **Aufgaben:** versionierte Migrationen (bestehende Ad-hoc-Prüfungen als Migration 001 „Stand heute“); `user_roles` und `requireRole`; Token ohne Rolle (Übergang: beide Varianten akzeptieren); Objektspeicher + EXIF + Varianten + private signierte URLs (Altdateien migrieren); Job-Runner (Ablauf von Aufträgen, E-Mails, Export); Drosselung; `service_areas`; `settings_kv`; Design-Tokens; Backups/Monitoring; CI (GitHub Actions: Tests, Lint, Typecheck, Demo-Build, E2E).
- **Dateien:** `db.ts` → `core/migrations/*`, `auth.ts`, neues `roles.ts`, `storage.ts`, `jobs.ts`, `ratelimit.ts`, `app/src/lib/session.tsx`, `theme.ts`, `demo/shims/*`
- **Risiken:** T-1, T-3; Migration der Produktionsdatenbank → vorher Backup, Trockenlauf mit einer Kopie.
- **Tests:** Migration leer→neu und alt→neu; Rollen (Fahrer kann buchen, gesperrte Rolle wirkt sofort); private Datei ohne Signatur → 404; EXIF fehlt nach Upload.
- **Abnahme:** alle bisherigen Tests unverändert grün; ein Konto kann Kunde und Fahrer sein.

### Phase 2 – Marktplatz (20–30 PT)
- **Aufgaben:** Kategorien und Attribute (Startbaum mit ca. 15 Hauptkategorien), Inserate CRUD, Bilder, Suche (FTS5) und Filter, Merkliste, Suchaufträge, Verkäuferprofile, Melden (Basis), Moderationswarteschlange für Risiko-Inserate, Nachrichten zum Inserat, Preisverhandlung, Reservierung/Verkauft, **private Zahlung** (Kauf ohne Geld über BringMove).
- **Dateien:** `market/*`, `app/src/app/market/*`, `sell/*`, `components/ItemCard.tsx`, Konsole `#/items`, `#/reports`
- **DB:** `categories`, `category_attributes`, `items`, `item_attributes`, `item_images`, `items_fts`, `favorites`, `saved_searches`, `price_offers`, `purchases` (nur private), `purchase_events`, `reports`, `risk_flags`
- **Abhängigkeiten:** Phase 1 (Rollen, Bilder)
- **Risiken:** Spam/Betrug ab Tag 1 → Limits für neue Konten, Moderation
- **Abnahme:** Inserat in < 2 Minuten am Handy erstellt; Suche < 300 ms bei 10.000 Inseraten; Kauf mit privater Zahlung bis „abgeschlossen“ inkl. Bewertung.

### Phase 3 – Bestellungen und Plattformzahlung (20–30 PT)
- **Aufgaben:** Stripe Connect für Verkäufer (Onboarding-Link, Status), Checkout, Transfers nach Abschluss, Teil- und Vollerstattung, Chargebacks, Streitfälle, Ledger, Bestellhistorie, Belege; automatischer Abschluss per Job.
- **DB:** `payments` erweitern, `refunds`, `chargebacks`, `ledger_entries`, `disputes`, `purchase_ratings`
- **Abhängigkeiten:** H-01 (Stripe live inkl. Connect), Anwaltsprüfung des Geldflusses
- **Abnahme:** Testmodus-Durchläufe für Zahlung, Erstattung vor/nach Transfer und Chargeback mit Stripe-Testkarten; Ledger summiert sich je Vorgang auf 0.

### Phase 4 – Transportintegration (8–12 PT)
- **Aufgaben:** „Mit BringMove liefern lassen“ aus Inserat und Kaufbestellung; Daten übernehmen; Verkäufer bestätigt Abholfenster; Abholcode in der Verkäufer-App statt SMS; Übergabe = Erhalt; Preisschätzung im Inserat („Lieferung ab X €“, Grundlage `PRICE_HINT` und Entfernung); Warenwert-Regel nach Entscheidung.
- **DB:** `orders.purchase_id`
- **Abnahme:** E2E Kauf → Transport → Zustellung → Freigabe beider Zahlungen.

### Phase 5 – Gewerbliche Verkäufer (15–25 PT)
- **Aufgaben:** Händlerantrag, Verifizierung (VIES, Dokumente, Stripe KYB), Pflichtangaben (Impressum, AGB, Widerruf, GPSR, LUCID/WEEE), Händlerdashboard, Mengen, CSV-Import/Export, Widerrufsabwicklung, Händlerabzeichen.
- **Abnahme:** Händler mit 100 Artikeln per CSV; B2C-Kauf mit Widerruf und Erstattung.

### Phase 6 – Monetarisierung (10–15 PT)
- **Aufgaben:** `fee_rules` + Konsole mit Vier-Augen-Freigabe; Umstellung von ENV-Gebühren (Rückfallwert bleibt); Hervorheben/Pushen; Abos (Stripe Billing) mit Kündigung; Rechnungen (Nummernkreis, PDF); Werbeflächen; Statistiken.
- **Abnahme:** Gebührenänderung wirkt nur auf neue Vorgänge; Rechnung korrekt; Kündigung zum Periodenende.

### Phase 7 – Sicherheit und Administration (15–25 PT)
- **Aufgaben:** DSA-Prozess vollständig (Begründungen, Widerspruch, Transparenzzahlen), Risikoregeln, Mehrfachkonten, Spam-Schutz in Nachrichten, 2FA Konsole, feinere Mitarbeiterrechte, DAC7-Erfassung und Jahresreport, Löschfristen-Jobs, Penetrationstest-Checkliste.
- **Abnahme:** jede Moderationsentscheidung mit Begründung und Audit; DAC7-Testreport für ein fiktives Jahr aus Testdaten.

### Phase 8 – Tests und Markteinführung (10–15 PT)
- **Aufgaben:** E2E-Gesamtpaket, Lasttest (Suche, Upload), Sicherheitsprüfung, Rechtstexte einbauen, echtes Gerät (H-06), Beta mit geschlossenem Nutzerkreis in Darmstadt, Startkampagne über die Warteliste.
- **Abnahme:** Abschnitt 15.

---

## 14. Detaillierte Aufgabenlisten (Auszug als Arbeits-Backlog)

**Phase 0**
- [ ] `e2e/` mit `playwright.config.ts`, Start der Demo als Webserver, Szenarien: Kunde (Registrierung → Auftrag → Angebot annehmen → Code → Bewertung → Beleg), Fahrer (Onboarding → online → Angebot → Abholung → Übergabe → Auszahlung), Unternehmen (Registrierung → Firmendaten → online), Konsole (Login, Prüfung, Ticket, Sperre), Tab-Leiste per Klick
- [ ] Bildschirm-Durchlauf: Profil, Einstellungen, Hilfe, Chat, Benachrichtigungen, Stornos, Festpreis-Angebote → Fehlerliste → Behebung
- [ ] `offers.helpers` + Anzeige „inkl. X Helfer“ (Kunde: Angebotsliste, Auftrag; Fahrer: Angebotsformular, vorbelegt mit der Anfrage)
- [ ] `POST /api/me/export` + Einstellungen „Meine Daten herunterladen“
- [ ] `canned_responses` + Konsole (Auswahl im Ticket und Chat, Platzhalter `{vorname}`)
- [ ] Selfie-Warteschlange verifizieren, Doku korrigieren
- [ ] Stripe Transport (nach H-01), Webhooks, Umstellung der Auszahlung

**Phase 1:** Migrationsrahmen · Migration 001 · `user_roles` + Rückfüllung aus `users.role` · `requireRole` · App: Rollen-Schalter · `storage.ts` (lokal/S3) · EXIF-Entfernung · Varianten · signierte URLs · Altdaten-Migration · `jobs.ts` · `expireOrders` als Job · `ratelimit.ts` · `service_areas` · Tokens/Design · CI-Workflow · Backup + Wiederherstellungstest · Fehler-Monitoring

**Phase 2:** Kategorienbaum + Attribute (Seed als Migration, keine Testkonten) · Inserat-Formular (5 Schritte) · Bilder-Upload mit Reihenfolge · `items_fts` · Suchendpunkt mit Filtern · Ergebnisliste · Detail · Merkliste · Suchaufträge (Job) · Verkäuferprofil · Preisvorschläge · Reservierung · private Kaufbestellung · Bewertung Kauf · Meldung · Risikoregeln v1 · Konsole Inserate/Meldungen

**Phase 3–8:** wie in Abschnitt 13, je Punkt ein Ticket mit Tests.

---

## 15. Test- und Abnahmekriterien

Bestehende Abdeckung (Backend-Integrationstests, Lint/Typecheck, Demo-Build) bleibt Pflicht für jede Änderung. Neu dazu: E2E (Playwright) und CI.

| Bereich | Testfälle (Auszug) | Ebene |
|---|---|---|
| Registrierung/Login | doppelte E-Mail, schwaches Passwort, gesperrtes Konto, Drosselung nach N Fehlversuchen, Sitzung widerrufen | Integration + E2E |
| Rollen/Berechtigungen | Fahrer bucht Transport; Verkäufer ohne Telefon kann nicht inserieren; fremdes Inserat ändern → 403; Mitarbeiter-Support sieht keine Gebühren | Integration |
| Inserate | Pflichtfelder je Kategorie, verbotene Kategorie, Bildlimit, Status-Übergänge, Ablauf per Job | Integration |
| Suche/Filter | Volltext mit Umlauten, Umkreis, Kombination von Filtern, Sortierung, Hervorhebung als „Anzeige“ markiert | Integration + Leistung |
| Kaufprozess | Preisvorschlag mit Gegenangebot, Reservierung läuft ab, Storno vor/nach Zahlung, doppelter Kauf desselben Einzelstücks (Rennbedingung → nur einer) | Integration |
| Private Zahlung | keine `payments`-Zeile, Hinweis sichtbar, keine Provision | Integration + E2E |
| Plattformzahlung | Webhook doppelt → einmal verbucht; falsche Signatur → 400; Transfer erst nach Abschluss; Teilerstattung | Integration (Stripe-Mock) + Stripe-Testmodus |
| Gebühren | Regel nach Gültigkeit, Festschreibung, Mindestgebühr, Rundung auf Cent, Summe Ledger = 0 | Unit |
| Rückerstattung/Chargeback | vor/nach Transfer, Grenzbetrag mit Vier-Augen | Integration |
| Transport | bestehende `flow.test.ts`, `issues.test.ts`, `listings.test.ts` + Transport aus Kauf | Integration + E2E |
| Liefernachweise | Code 3 Fehlversuche, Pflichtfotos, Zeitstempel | bestehend |
| Bewertungen | nur nach Abschluss, verdeckt bis beide/14 Tage, Text ausblenden | bestehend + Kauf |
| Moderation | Meldung ohne Konto, Begründung an Betroffenen, Widerspruch, keine automatische Sperre durch Risikoregel | Integration |
| Datenschutz | Export enthält alle eigenen Daten und keine fremden; Löschung pseudonymisiert, Rechnungen bleiben; EXIF entfernt; private Datei ohne Signatur → 404 | Integration |
| Admin | jede schreibende Aktion im Audit; Rollenrechte | bestehend + neu |
| Mobile | E2E bei 390 px und 1360 px, kein horizontales Scrollen, Tab-Leiste per Klick | E2E |
| Sicherheit | IDOR-Tests, XSS in Titel/Nachricht/Konsole, Upload mit falschem Typ, Drosselung | Integration + E2E |
| Migrationen | leere DB → aktuell; Kopie des heutigen Schemas → aktuell; erneuter Start ändert nichts | Integration |

**Abnahme Marktplatz-Start:** alle Tests grün in CI; 0 offene Fehler der Prio hoch; Rechtstexte freigegeben; Wiederherstellung aus Backup erprobt; Durchlauf mit echten Geräten (iOS + Android-Browser); DSA-Meldestelle erreichbar.

---

## 16. Risiken und offene Entscheidungen

**Offene Entscheidungen [ENTSCHEIDEN]**
1. Reihenfolge: zuerst Transport-Start (Empfehlung) oder sofort Marktplatz?
2. Transportgebühr: bei 10 % + 2 € bleiben oder auf 15 % wechseln?
3. Marktplatzgebühr: wer zahlt die 5 % (Käufer, Verkäufer, geteilt), Mindestgebühr?
4. Eine gemeinsame Zahlung (Artikel + Transport) oder zwei getrennte?
5. Transport-Zahlung: sofort einziehen und später freigeben, oder Zeitfenster auf 7 Tage begrenzen?
6. Warenwert-Grenze für Transporte aus Marktplatzkäufen
7. Versand per Paket ja/nein (heute nur lokale Übergabe/Transport)
8. Telefonnummern im Chat: nur Hinweis oder maskieren; anonyme Rufnummern (Kosten)
9. Objektspeicher-Anbieter, Fehler-Monitoring-Anbieter
10. Laufzeit von Inseraten, automatischer Abschluss nach X Tagen
11. Kategorienliste und verbotene/regulierte Kategorien (Entwurf liefere ich, Freigabe durch dich und den Anwalt)

**Größte Risiken**
| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Regulatorik Zahlungen (ZAG) | Bußgeld/Verbot | nur lizenzierter Anbieter, Anwaltsprüfung vor Echtgeld |
| Betrug am Marktplatz | Vertrauensverlust, Chargebacks | Plattformzahlung bevorzugen, Freigabe nach Erhalt, Risikoregeln, Moderation |
| Henne-Ei-Problem (Angebot/Nachfrage) | leerer Marktplatz | Start lokal, Transport als Alleinstellungsmerkmal, Warteliste, Händler aus Darmstadt gezielt ansprechen |
| Umfang | Verzögerung | Phasen strikt nacheinander, jede Phase einzeln startfähig |
| Haftung beim Transport höherer Warenwerte | Schäden | Versicherung (H-09) vor Anhebung der Grenze |
| Single Server/SQLite | Ausfall | Backups, Monitoring, klarer Migrationspfad |
| Parallelarbeit mehrerer Chats | Konflikte | Bereichstrennung, Ansagen vor Änderungen an gemeinsamen Dateien |

---

## 17. Betreiber-Aufgaben (nur du)

| # | Aufgabe | Wann |
|---|---|---|
| H-01 | Stripe-Konto inkl. **Connect**, Geschäftsprüfung | vor Phase 0 (Echtgeld) |
| H-02/03/04 | Render, Twilio, Brevo + DNS | Phase 0 |
| H-07 | Rechtsform, Gewerbe; Steuerberater: USt auf Provisionen, Kleinunternehmer, Rechnungen, E-Rechnung | vor Phase 3 |
| H-08 | Anwalt: Plattform-AGB (Käufer, Verkäufer, Händler, Fahrer), Datenschutzerklärung, Geldfluss-Prüfung (ZAG), DSA-Prozess, Liste verbotener Produkte, Widerrufs-/Verbraucherinformationen, Käuferschutz-Formulierung | vor Phase 2/3 |
| H-09 | Versicherung (Transport; ggf. Plattformhaftpflicht) | vor höherer Warenwert-Grenze |
| H-13 (neu) | Registrierung beim BZSt als Plattformbetreiber (DAC7) | vor erstem meldepflichtigen Jahr |
| H-14 (neu) | GPSR: Kontaktstelle festlegen, Registrierung im Safety-Gate-Portal für Online-Marktplätze | vor Händlerstart (Phase 5) |
| H-15 (neu) | Objektspeicher- und Monitoring-Konto (EU), AV-Verträge mit allen Dienstleistern | Phase 1 |
| H-16 (neu) | Entscheidungen aus Abschnitt 16 | laufend |
| H-17 (neu) | Kategorien und verbotene Liste freigeben | vor Phase 2 |
| H-06 | Test auf echten Geräten | Phase 0 und 8 |
| H-11 | lizenzierte Bilder | vor Werbung |

---

## 18. Geschätzter Entwicklungsaufwand

[ANNAHME] Personentage (PT) für einen erfahrenen Full-Stack-Entwickler mit KI-Unterstützung, inklusive Tests, ohne Wartezeiten auf Konten, Recht und Freigaben.

| Phase | PT |
|---|---|
| 0 Transport-Start | 5–10 |
| 1 Fundament | 10–15 |
| 2 Marktplatz | 20–30 |
| 3 Bestellungen/Zahlung | 20–30 |
| 4 Transportintegration | 8–12 |
| 5 Händler | 15–25 |
| 6 Monetarisierung | 10–15 |
| 7 Sicherheit/Admin | 15–25 |
| 8 Tests/Launch | 10–15 |
| **Summe** | **≈ 115–180 PT** (ca. 6–9 Monate bei einer Person; mit parallelen Claude-Sitzungen kürzer, begrenzt durch deine Abnahmen und externe Wartezeiten) |

Ein MVP-Marktplatz (Phasen 1, 2 und 4 mit privater Zahlung) ist mit **≈ 40–55 PT** startfähig.

---

## 19. Geschätzte laufende Betriebskosten (Start Darmstadt)

[ANNAHME] Richtwerte ohne MwSt. Vor Vertragsabschluss auf den Anbieterseiten prüfen.

| Posten | monatlich |
|---|---|
| Render Web Service Starter + 1–5 GB Disk | ca. 7–10 $ |
| Objektspeicher (z. B. 20 GB + Traffic) | ca. 0–5 € |
| Backups (zweiter Bucket) | ca. 1–3 € |
| Fehler-Monitoring (Free-Tarif oder selbst gehostet) | 0–26 $ |
| Twilio SMS (DE ca. 0,07–0,10 € je SMS; z. B. 1.000 SMS) | ca. 70–100 € |
| Brevo E-Mail (bis 300/Tag frei) | 0–25 € |
| Stripe | volumenabhängig: ca. 1,5 % + 0,25 € je Kartenzahlung, Connect ca. 2 € je aktivem Konto/Monat |
| Domain | ca. 1–2 € |
| Ident-Prüfung (später, Didit) | ca. 0,33 $ je Prüfung |
| Versicherung | Angebot nötig (H-09) |
| Recht/Steuer (einmalig) | ca. 1.500–5.000 € für AGB-/Datenschutzpaket und Geldfluss-Prüfung, Steuerberatung laufend |
| App-Stores (später) | 99 $/Jahr Apple, 25 $ einmalig Google |

**Fixkosten ohne Volumen: ca. 20–60 € im Monat** plus SMS, Zahlungsgebühren und Beratung.

---

## 20. Empfohlene Reihenfolge der Umsetzung

1. **Phase 0:** Transport live bringen (E2E, Bildschirm-Durchlauf, Helfer, Export, Textbausteine, Stripe/Twilio/Render). Daneben stößt du H-07/H-08 an, inklusive Marktplatzfragen, damit die Anwaltsprüfung parallel läuft.
2. **Phase 1:** Fundament. Ohne Mehrfachrollen, Migrationen und Bildspeicher wird alles Spätere teurer.
3. **Phase 2:** Marktplatz mit **privater Zahlung**. Startfähig ohne Echtgeld-Risiko und als erster Test der Nachfrage.
4. **Phase 4:** Transport aus dem Kauf. Das ist das Alleinstellungsmerkmal und nutzt den fertigen Transportprozess.
5. **Phase 3:** Plattformzahlung für Käufe (nach Anwaltsfreigabe des Geldflusses).
6. **Phase 7 (Teil):** DSA-Meldeverfahren und Moderation, spätestens mit öffentlichem Marktplatz-Start (Grundversion schon in Phase 2).
7. **Phase 5:** Händler (GPSR, Widerruf, VerpackG nötig).
8. **Phase 6:** Monetarisierung (Hervorheben, Abos, Werbung), wenn Reichweite da ist.
9. **Phase 7 (Rest) + 8:** Ausbau, Härtung, breiter Start und Vorbereitung Expansion.

**Nächster Schritt:** Sobald du freigibst, lege ich einen Branch ab dem aktuellen `main` an und beginne mit Phase 0. Den Masterplan übernehme ich dann nach `docs/MASTERPLAN.md` und verweise in `docs/ROADMAP.md`, `PROJECT_STATUS.md` und `CLAUDE.md` darauf.
