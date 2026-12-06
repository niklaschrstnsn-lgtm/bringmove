# BringMove – Arbeitsstand für neue Sitzungen

Transport-Marktplatz für Darmstadt (Kunde bucht, geprüfte Fahrer machen Angebote). Sprache im Produkt und mit dem Nutzer: **Deutsch, „du“**.
Anleitung, Regeln und Live-Betrieb stehen in `README.md` – diese Datei ergänzt nur den Arbeitsstand.

## Aufbau
- `app/` – Expo SDK 58, Expo Router (`src/app/`), TypeScript, React Compiler an. Design-System in `src/components/ui.tsx`, Startseite in `src/components/StartPage.tsx` + `Start.tsx`.
- `backend/` – Node ≥ 22.13 mit `--experimental-strip-types`, Fastify, `node:sqlite`. Logik in `src/orders.ts`, `src/payouts.ts`, Routen in `src/app.ts`.
- `backend/demo/` + `demo/build.mjs` – Browser-Demo (Backend als Browser-Paket). Veröffentlicht als Artifact: https://claude.ai/artifact/TMfwT4khtKC7PKxGpbZVfr (neu bauen mit `node demo/build.mjs`, dann mit derselben Artifact-URL neu veröffentlichen).
- `backend/src/staff.ts` + `backend/console/` – Support-Konsole (`/console/`, Rollen Inhaber/Administration/Support/Nur lesen, Tickets, Notizen, Audit). Tests: `backend/test/staff.test.ts`.
- `prototype/` – alter HTML-Prototyp, nur Referenz.
- **Projektwissen:** `docs/PROJECT_STATUS.md` (Bestandsaufnahme, Tests, Fehler, Verlauf – hier zuerst lesen), `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/SECURITY.md`, `docs/LEGAL_CHECKLIST.md`, `HUMAN_TASKS.md` (Aufgaben für den Eigentümer).

## Vor dem Abschluss jeder Änderung
```bash
cd backend && npm test                      # Integrationstests
cd app && npm run lint && npm run typecheck
cd backend && node demo/build.mjs /tmp/x.js # Demo-Bundle muss bauen
```
Danach im Browser prüfen (Expo Web-Export + Playwright). Achtung: Klicks testen, nicht nur per URL navigieren – so ist der Tab-Leisten-Fehler aufgefallen.

## Wichtige Eigenheiten
- **Keine Testkonten, kein Seed (Vorgabe des Nutzers, 06.12.2026):** Die früheren Eigentümer-Testkonten und `seed.ts` sind gelöscht. Automatische Tests legen ihre Konten selbst an (`backend/test/fixtures.ts`, neutrale Namen). Formularfelder zeigen nur neutrale Hinweise, keine erfundenen Namen/Adressen.
- **Startseite:** Gäste sehen die Landingpage (`StartPage.tsx`, ohne Tab-Leiste). Angemeldete Kunden sehen `CustomerHome.tsx` (kompakter Kopf mit Logo, Glocke, Profilbild) mit Tab-Leiste. Die Tab-Layouts zeigen die Leiste nur mit Anmeldung.
- **PRs automatisch mergen (Vorgabe des Nutzers, 06.12.2026):** Der CEO-Chat merged seine eigenen PRs selbst nach `main`, sobald Tests, Lint/Typecheck und Demo-Build grün sind – ohne vorher zu fragen. Danach Demo aus `main` bauen und veröffentlichen, Website-Chat informieren.
- **Schnellstart (Vorgabe des Nutzers, 06.12.2026):** So schnell wie möglich online als **Web-App** (`bringmove.de/app`, gleicher Server wie Website/API/Konsole) auf **Render** (`render.yaml`, `scripts/build-prod.sh`), **mit** Zahlungsanbieter und SMS-Dienst. Anleitung: `docs/STARTANLEITUNG.md`. Kundenzahlung über `backend/src/payments.ts` (`PAYMENT_PROVIDER=test` bis Stripe steht, überall als „Testzahlung“ gekennzeichnet). Die Regel unten gilt weiter für alles, was für den Start nicht nötig ist.
- **Reihenfolge (Vorgabe des Nutzers, 01.12.2026):** Erst die App komplett fertig bauen – Aufbau, Funktionen, Features, das ganze Zusammenspiel in der App. **Alles mit echten Anbindungen an andere Anbieter/Apps** (Zahlung, SMS, E-Mail-Versand, Push, Ident-Prüfung, Routing/Karten-Schlüssel, Hosting, App-Stores) und **alles rechtlich Relevante** (AGB, Datenschutz, Impressum, Versicherung, Rechtsform) kommt **erst ganz am Ende**. Bis dahin: nichts anbinden, keine Konten/Schlüssel anfragen, nur vorbereiten (austauschbare Schnittstellen, Entwicklungs-Postausgang).
- **Expo SDK 58 ist neuer als das Trainingswissen.** docs.expo.dev ist aus der Cloud-Umgebung gesperrt → APIs in `node_modules/*/build/*.d.ts` nachsehen. Pakete mit `EXPO_OFFLINE=1 npx expo install …` installieren. Tabs: `tabBar` bekommt `navigateToTab(routeKey)`, nicht `navigation`.
- React Compiler: keine Komponenten im Render definieren, kein `Date.now()` im Render (→ `useNow()`), Animated-Werte per `useState(() => new Animated.Value(0))[0]`.
- Backend muss im Browser laufen (Demo): nur die `node:crypto`-Funktionen aus `backend/demo/shims/crypto.ts`, keine weiteren `node:*`-Module, keine Nicht-ASCII-Zeichen in Regex-Literalen (`ä` schreiben).
- `backend/src/domain.ts`: Format von DISTRICTS, CATEGORIES, MAX_VALUE_CENTS, SLOTS, PROHIBITED nicht umbauen – die Website liest sie per Regex. Ebenso `RADIUS_OPTIONS` in `backend/src/area.ts`.
- **Kontoarten:** Kunde, Fahrer, Transportunternehmen. Ein Unternehmen ist technisch ein Fahrerkonto (`users.role = 'driver'`, `drivers.account_type = 'company'`) mit Firmendaten in `companies` (`backend/src/company.ts`). Registrierung mit `role: 'company'`, `companyName`, `legalForm`; Firmendaten per `PUT /api/company` vor `POST /api/driver/onboarding`. `/api/me` liefert `accountType` und `company`. Auszahlungskonto muss auf die Firma laufen. Registrierung verlangt `acceptTerms: true`; Fahrer/Unternehmen brauchen eine Handynummer.
- **Echte Prüfung:** Live-Selfies gehen auf `selfie_status = 'checking'`, bis das Team sie freigibt (`reviewSelfie` in `documents.ts`, Admin-Aktionen `selfie-ok` / `selfie-reject`). Automatische Freigaben nur mit `AUTO_APPROVE_IDENTITY` / `AUTO_APPROVE_DRIVERS` = `true` (die Browser-Demo setzt beides). Prüfunterlagen stehen in `driver_documents`.
- **Fahrer-Angebote (Festpreis):** `backend/src/listings.ts`, Tabelle `listings` (Pflichtfotos Fahrer + Fahrzeug). Kunden: `/listings`, anschreiben (Thread `listing:<id>:<kunde>`), direkt buchen = `POST /api/orders` mit `listingId` → nur dieser Anbieter sieht die Anfrage (`orders.direct_driver_id`), bestätigt (`/direct/accept`) oder lehnt ab (`/direct/decline` → Anfrage für alle). App: `app/src/app/listings/*`, `driver/listings.tsx`, `driver/listing.tsx`.
- **Fahrzeugkatalog:** `backend/src/vehicles.ts` (Marke/Modell → Klasse `vehicle_type`, Ladefläche, passende Größe), `GET /api/vehicles`, Spalten `drivers.vehicle_model` / `vehicle_custom` („Anderes Fahrzeug“). Onboarding: `vehicleModel`; `PATCH /api/driver/vehicle`: `model`. Alte Felder (`vehicleType`, `vehicleArea`) funktionieren weiter. App: `components/VehiclePicker.tsx`.
- **Servicepauschale (Entscheidung Eigentümer 01.12.2026):** Kunden sehen und zahlen überall Fahrerpreis + 2,00 € (`SERVICE_FEE_CENTS`, `backend/src/pricing.ts`). Gespeichert wird immer der Fahrerpreis (`offers/listings/orders.price_cents`), die Pauschale wird bei Bestätigung in `orders.service_cents` festgeschrieben. Kundensicht (Angebote, Auftrag, Festpreis-Angebote, Verlauf, Benachrichtigungen, E-Mails) = Endpreis; Fahrer sehen ihren Preis. Nicht beworben, aber auf dem Kundenbeleg „inkl. Servicepauschale“. 10 % Provision weiter vom Fahrerpreis.
- **Gewicht & Anzeigen-Link:** Buchung mit `weight` (`light`/`medium`/`heavy`/`unknown`, „Schwer“ schlägt 1 Helfer vor) und optional `adUrl` – nur Kleinanzeigen, eBay, Facebook Marketplace, Vinted, markt.de (`backend/src/adlink.ts`, gleiche Liste in `app/src/lib/format.ts`). Inhalte werden nicht ausgelesen; Fahrer öffnet die Anzeige selbst („Anzeige ansehen“).
- **Keine Fake-Daten (Vorgabe des Nutzers):** App und Demo starten leer, Anmeldung und Registrierung sind echt. Bis zum Server-Start bleiben nur SMS-Code-Anzeige und `AUTO_APPROVE_IDENTITY`/`AUTO_APPROVE_DRIVERS` aktiv, damit ein Auftrag ohne Anbieter durchspielbar ist. Der Server kommt erst, wenn die App fertig ist.

## Zusammenarbeit mit dem Website-Chat
**Stand 06.12.2026:** CEO-Chat und Website-Chat arbeiten beide an der App, **nach Bereichen getrennt** (Entscheidung Nutzer). CEO-Chat: Bezahlen (`payments.ts`, `payouts.ts`, `receipts.ts`), gescheiterte Abholung/Übergabe, Support-Konsole, Start-Infrastruktur (Web-App unter /app, Render), E2E-Tests. Website-Chat: `website/`, Fahrzeugkatalog/„Passt ins Fahrzeug“, Festpreis-Angebote, Gewicht/Anzeigen-Link. Gemeinsame Dateien nur ergänzen und vorher ansagen. `feature-echte-pruefung` (echte Selfie-Prüfung) und PR #5 (Belege, Konsole mit Statistik, Kontosperre, Warteliste) sind zusammen mit dem Profilbild für Kunden nach main übernommen. Offen: Selfie-Warteschlange in der Konsole (die Endpunkte `selfie-ok`/`selfie-reject` gibt es schon). Die Absprachen unten gelten nur noch, falls die anderen Chats wieder starten.

Eine zweite Sitzung („Bringmove Webseite“) baut die Website auf Branch `website-und-fahrer-recruiting`. Absprache: App-Chat arbeitet auf `main`, fasst `website/` und `backend/src/waitlist.ts` nicht an; Website-Chat fasst `app/` und `payouts.ts` nicht an; `app.ts`/`db.ts` nur ergänzen. PR nach main nur mit Zustimmung des Nutzers.
Dritter Chat „Futures-Chat-Verbindung“ (Feature-Chat) baut neue Features auf eigenen Branches; vor Änderungen an `app/` kündigt er die Bereiche an. Wichtige Änderungen per send_message an die anderen Chats melden.

## Offene Punkte
1. Erledigt (Feature-Chat): „Passwort vergessen?“ im Login und unter Passwort ändern (`app/src/app/forgot.tsx`), Hinweis „E-Mail noch nicht bestätigt – erneut senden“ (`components/EmailVerify.tsx`) in Profil und Identitätsprüfung. Offen: Fahrer einladen / mehrere Fahrer pro Unternehmen.
2. Entschieden: 10 % Vermittlungsprovision vom Fahrerpreis, Servicepauschale 2 € im Kundenpreis (in der FAQ erwähnt, siehe oben), Mindestauszahlung 10 €, Domain bringmove.de (bringmove.com leitet weiter), Kontakt bringmove@gmail.com. Noch vom Nutzer zu entscheiden: Zahlungsanbieter für die Kundenzahlung, Hosting, App-Store-Konten.
3. Noch nie auf einem echten Gerät getestet (nur Web). Bilder in `app/assets/images/brand/` stammen aus dem Design-Entwurf → vor dem Store-Start durch lizenzierte Fotos ersetzen.
