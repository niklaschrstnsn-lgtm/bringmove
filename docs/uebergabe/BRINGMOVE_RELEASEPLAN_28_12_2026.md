# BringMove – Releaseplan bis 28.12.2026

**Stand:** 21.12.2026, nach den Merges von #116, #124 und #123 (Abschnitt 14.7), der Deploy-Vorbereitung (Abschnitt 11.4 und 14.8) und der Umsetzung von R-17 in PR #126 (Abschnitte 14.9 und 14.10). `main` = `d0537d2`, **nicht deployt**. PR #126 ist **nicht gemergt**.
**Erstellt von:** Claude Code. Gemeinsame Übergabegrundlage für den Eigentümer, Claude und ChatGPT.
**Geprüfter Code:** Bestandsaufnahme gegen `main` = `30c2e0f` (20.12.2026). Seit 21.12.2026 gilt `main` = `d0537d2`; die Abschnitte 2.5, 2.9, 2.11, 2.12, 5, 6, 11 und 14 sind darauf nachgezogen. Offene PRs siehe Abschnitt 6.
**Planungsgrundlage:** Produktkonzept Fassung 4.3.3, vom Eigentümer am 20.12.2026 als Planungsgrundlage abgeschlossen. Wichtig daraus: die Betriebsstufen S0–S5 und die Starttabelle in Abschnitt 10. Dazu kommen `CLAUDE.md`, `docs/DECISIONS.md`, `HUMAN_TASKS.md`, `docs/SECURITY.md`, `docs/LEGAL_CHECKLIST.md`, `docs/STARTANLEITUNG.md`, `docs/FOTOSCHUTZ_ANALYSE.md` und `render.yaml`.

**Hinweis:** Fassung 4.3.3 liegt bisher nicht im Repository, nur im Chatverlauf. Sie ist hier deshalb nur zitiert.

## Kennzeichnung

| Zeichen | Bedeutung |
|---|---|
| ✅ | **Nachgewiesen fertig:** im Code vorhanden und durch automatische Tests belegt (Lauf vom 20.12.2026, Abschnitt 3) |
| 🟡 | **Teilweise fertig:** gebaut, aber nur im Testmodus oder simuliert, oder mit bekannter Lücke |
| 🔍 | **Ungeprüft:** steht so in der Doku oder hängt am Live-Server bzw. Dashboard; konnte ich von hier nicht nachprüfen |
| ❌ | **Offen:** fehlt |

| Priorität | Bedeutung |
|---|---|
| **P0** | zwingend vor dem Pilotstart am 28.12. |
| **P1** | wichtig für einen stabilen Start |
| **P2** | nach dem Pilotstart möglich |
| **P3** | spätere Erweiterung |

**Pilot am 28.12. bedeutet hier:** Betriebsstufe **S1** (interner Test mit Testkonten und Testzahlung), auf Wunsch erweitert auf **S2** (echte Fahrten mit bekannten Teilnehmern, **ohne echtes Geld**). Begründung in Abschnitt 9.

Aufgaben, die erst vor **S3** (echtes Geld) zwingend sind, stehen als „P0 für S3“ in Abschnitt 7.3. Sie gehören nicht zum Ziel 28.12.

---

## 0. Kurzfassung

**Nachtrag 21.12.2026:**
- Die Codes- und Fotolücken für neue Uploads sind geschlossen: #116, #124 und #123 sind in `main` (`d0537d2`). Prüfkette dort: Backend 201/201, Klicktests 41/41, alles grün.
- Noch **nicht deployt.** Die Render-Werte, die Reihenfolge und der Rückweg stehen in Abschnitt 11.4.
- Neu gefunden: **R-17**, Auszahlungen aus Testgeld könnten über die SEPA-Datei echtes Geld bewegen. Seit 21.12. **P0 vor dem Deploy** (Entscheidung Eigentümer). Befund, Tests und Lösungsvorschlag in 14.9. Leere `SEPA_DEBTOR_IBAN` (RC-15) ist nur eine Übergangssicherung.
- **R-17 umgesetzt, aber nicht gemergt:** Draft-PR #126 (`fix/r17-auszahlungssperre`, `13ecc93`) übernimmt PR #115 und ergänzt eine feste Echtgeld-Sperre im Code. Prüfkette grün (Backend 320/320, Klicktests 41/41). Unabhängige Prüfung in 14.10. PR #115 ist dadurch ersetzt, aber noch offen.
- Offen bleiben R-15 (SMS-Postausgang), die Anzeige für Fahrer in der Testphase (R-18) und der Altbestand der Prüffotos (E-05, Anleitung in 14.8).

Die Punkte unten sind der Stand vom 20.12.2026.

- **Funktional weit:** Die App ist für Transport, Marktplatz, Support-Konsole und Website sehr weit gebaut.
  - 185 von 185 Backend-Tests auf `main` bestanden.
  - 39 von 39 Klicktests aller Rollen gegen die Browser-Demo und die Konsole bestanden.
- **Echtes Geld:** nicht möglich und bis 28.12. nicht erreichbar.
  - Es gibt keinen angebundenen Zahlungsanbieter. Der Code kennt nur die Testzahlung, Stripe ist nur ein Platzhalter mit 503, Mollie ist nicht angebunden.
  - Das beschlossene 8-%-Modell ist nicht umgesetzt.
  - AGB, Fahrerbedingungen und die Datenschutzerklärung der App sind nicht anwaltlich freigegeben.
- **Ein interner Pilot ohne echtes Geld (S1/S2) bis 28.12. ist realistisch,** wenn diese Punkte erledigt sind:
  1. Die Sicherheitslücken rund um Codes und Ausweisfotos sind geschlossen (PR #123 mit Korrektur, PR #116, Code-Zugriff für Mitarbeiter).
  2. Die Web-App wird auf Render im Testphasen-Modus ausgeliefert (Einladungscode). Die Einstellung machst du im Dashboard.
  3. Der SMS-Versand ist produktiv freigeschaltet. Ohne SMS kann sich im Live-Betrieb niemand registrieren.
  4. Für Brevo ist der Vertrag zur Auftragsverarbeitung (AVV) geklärt, und die Datenschutzhinweise für die Testteilnehmer stehen.
  5. Ein Test auf echten Handys hat geklappt.
  6. Für S2 zusätzlich: Versicherung, Testvereinbarung und die Entscheidung über den Ablauf.
- **Native Apps für Android und iOS** sind bis 28.12. nicht möglich: Es gibt kein `eas.json`, keine Expo-Projekt-ID und keine Store-Konten. Fassung 4.3.3 verlangt sie in keiner Stufe zwingend (O-24). Der Pilot läuft als Web-App unter `bringmove.de/app`, auf dem Handy über „Zum Home-Bildschirm“.

---

## 1. Betriebsstufen (aus Fassung 4.3.3, Abschnitt 10.1)

| Stufe | Bedeutung | Ziel 28.12. |
|---|---|---|
| S0 | öffentliche Website und Warteliste | läuft laut Doku seit 07.12. 🔍 |
| S1 | interner Test mit Testkonten und Testzahlung | **Ziel** |
| S2 | interner Test mit echten Fahrten, ohne echtes Geld | **möglich**, wenn du die Voraussetzungen aus Abschnitt 4 rechtzeitig erledigst (Versicherung, Testvereinbarung, O-23) |
| S3 | geschlossener Pilot mit echten Kunden und echtem Geld | **nicht bis 28.12.** |
| S4 | öffentlicher Transportstart | nicht bis 28.12. |
| S5 | Erweiterungen: Marktplatz-Ausbau, Montage, Vorhaben, KI | nicht bis 28.12. |

---

## 2. Bestandsaufnahme nach Bereichen

### 2.1 Registrierung, Anmeldung, Rollen

| Funktion | Stand | Nachweis / Anmerkung |
|---|---|---|
| Registrierung als Kunde, Fahrer oder Unternehmen, Login, Sitzungen, „überall abmelden“, Konto löschen | ✅ | Backend-Tests (`auth`, `flow`, `company` u. a.), Klicktests |
| Handynummer per SMS-Code bestätigen (Pflicht für alle) | 🟡 | Code fertig. Im Live-Betrieb wird der Code **nur per SMS** zugestellt; Brevo-SMS-Guthaben fehlt laut H-03 🔍. **Ohne SMS ist im Live-Betrieb keine Registrierung möglich** |
| E-Mail bestätigen, Passwort vergessen | ✅ / 🔍 | Code und Tests fertig. Der Versand über Brevo läuft für die Warteliste laut `CLAUDE.md` seit 07.12. 🔍; App-Mails im Live-Betrieb nie getestet |
| Mit Google anmelden | 🟡 | nur mit `GOOGLE_CLIENT_ID` (extern), sonst ausgeblendet |
| Testphase mit Einladungscode (`BETA_CODE`) | ✅ | Tests `beta.test.ts`; in Render als Wert vorgesehen 🔍 |
| AGB-Zustimmung nachholen (`TermsGate`) | ✅ | Tests `terms.test.ts`, Klicktest `agb.spec.ts`. Im Vorstart stimmen Nutzer der Testphase zu, nicht den AGB |
| Kunden ohne Ausweisprüfung, Fahrer manuell in der Konsole geprüft | ✅ | Entscheidung 08.12.; `AUTO_APPROVE_*` in Render auf `false` |
| Rollen der Konsole (Inhaber, Administration, Support, Nur lesen), 2FA, Passkeys | ✅ | `staff`-, `twofactor`- und `passkeys`-Tests, Klicktests |

### 2.2 Kundenfunktionen

| Funktion | Stand | Anmerkung |
|---|---|---|
| Transport anfragen: Gegenstand, Foto, Größe XS–L, Gewicht, Helfer, Stockwerk, Montage, Anzeigen-Link, Zeitfenster | ✅ | Backend- und Klicktests |
| Richtwert vor der Anfrage (`/api/orders/estimate`) | ✅ | rechnet noch nach dem **alten Modell**, siehe 2.10 |
| Angebote vergleichen, Fahrer selbst wählen („Zahlungspflichtig buchen“) | ✅ | keine automatische Zuweisung |
| Direktbuchung bei Festpreis-Angeboten | ✅ | |
| Status, Live-Standort, Verspätung, Storno, Bewertung, Problem melden, Belege | ✅ | Belege ausdrücklich keine Rechnung |
| Postfach (Nachrichten und Benachrichtigungen), Datenauskunft (`/api/me/export`) | ✅ | |

### 2.3 Fahrer- und Anbieterfunktionen

| Funktion | Stand | Anmerkung |
|---|---|---|
| Anmeldung mit Ausweis, Führerschein, Selfie, Fahrzeug bzw. Transportart, Gewerbe und Versicherungsbestätigung | ✅ / 🟡 | funktioniert. **Fotoschutz-Lücken** siehe 5.1 (PR #116) |
| Auftragsmarkt nach Umkreis, Verfügbarkeit, Transportart; Angebote abgeben und zurückziehen | ✅ | |
| Festpreis-Angebote, Team für Unternehmen (Teamfahrer) | ✅ | |
| Verdienst, Auszahlungskonto (IBAN verschlüsselt), Auszahlung per SEPA-Datei | 🟡 | Die Technik ist fertig, aber ohne echte Kundenzahlung gibt es keinen echten Verdienst. Auszahlungsschutz in PR #115 (offen, Konflikte) |
| Rückforderungen und Erstattungen (Plan A) | ✅ / 🟡 | technisch fertig. Die 7-Tage-Frist ist beschlossen, aber nicht als Standard im Code (ST13) |

### 2.4 Transportaufträge

| Funktion | Stand | Anmerkung |
|---|---|---|
| Ablauf Anfrage → Angebot → Buchung → Abholung → Fahrt → Übergabe → abgeschlossen | ✅ | `flow.test.ts`, Klicktests Kunde und Fahrer |
| Ganz Deutschland (PLZ), Servicegebiete, Pausieren durch den Inhaber | ✅ | Nur PLZ in **aktiven** Gebieten können buchen. Welche Gebiete live aktiv sind: 🔍 |
| Mindestpreis, Doppelbuchungsschutz, Transportarten (Auto, Lastenrad, Rad, zu Fuß) | ✅ | |

### 2.5 Abholung und Lieferung mit Codes

| Funktion | Stand | Anmerkung |
|---|---|---|
| Abholcode (Verkäufer per SMS oder Kunde gibt ihn weiter), Übergabecode, Pflichtfotos, Sperre nach 3 Fehlversuchen | ✅ | |
| **Sperre durch den Support aufheben** | ✅ | PR #123 mit Korrektur F1 gemergt (`d0537d2`, 21.12.) |
| Codes im Klartext gespeichert | ❌ | `docs/SECURITY.md` ist seit #124 richtiggestellt; Klartext bleibt (R-07, P1) |
| Codes nur für den Kunden über die App-Schnittstelle | ✅ | PR #124 gemergt (`3b07c00`). Ausnahme SMS-Postausgang: R-15 |
| Erstcodes per `Math.random` statt `crypto` | 🟡 | `domain.ts` `code6()`, Schritt E2 |

### 2.6 Chat und Benachrichtigungen

| Funktion | Stand | Anmerkung |
|---|---|---|
| Auftrags-Chat, Support-Chat, Marktplatz-Chat, Chat melden, Kontaktdaten-Hinweis | ✅ | |
| Benachrichtigungen in der App | ✅ | |
| Web-Push (ohne Fremdkonto) | ✅ / 🔍 | Code und Tests fertig; Zustellung über echte Push-Dienste im Live-Betrieb ungeprüft |
| Expo-Push für native Apps | ❌ | braucht EAS-Projekt und Store-Builds (H-05) |
| E-Mails zu Ereignissen, Sammel-E-Mail | ✅ / 🔍 | Versand live: siehe 2.1 |
| SMS (Bestätigungscode, Abholcode an Verkäufer) | 🟡 / 🔍 | Brevo-SMS-Guthaben fehlt (H-03) |

### 2.7 Marktplatz

| Funktion | Stand | Anmerkung |
|---|---|---|
| Inserate, Suche, Filter, Merkliste, Suchaufträge, Preisvorschläge, Chat, Melden, Moderation | ✅ | |
| Kauf mit **privater Zahlung** | ✅ | |
| Plattformzahlung, Verkäufer-Auszahlung, Händler, Werbepakete | 🟡 | nur Testmodus, kein echtes Geld |
| Transport aus Kauf | ✅ | |
| Marktplatz im Pilot sichtbar oder per Server gesperrt (O-15, T-11) | ❌ | Entscheidung offen. Eine serverseitige Sperre gibt es nicht. Erst für S3 zwingend |

### 2.8 Montageleistungen

| Funktion | Stand | Anmerkung |
|---|---|---|
| Montage als **Zusatz zum Transport** (Ab- und Aufbau, nur Möbel) | ✅ | `orders.assembly`, +15 €/Seite im Richtwert |
| Montage als **eigene Leistung** mit Monteuren | ❌ | S5 (Fassung 4.3.3). PR #121 (Website) sammelt nur Wartelisten-Einträge |

### 2.9 Support- und Admin-Konsole

| Funktion | Stand | Anmerkung |
|---|---|---|
| Tickets, Notizen, Chats, Fahrer- und Selfie-Prüfung, Nutzer- und Auftragsansicht, Sperren, Audit, Statistik, Cockpit, Gebiete, Warteliste, Werbung, Textbausteine | ✅ | Klicktests Konsole |
| Erstattungen und Rückforderungen | ✅ | |
| 2FA, Passkeys | ✅ | 2FA für deinen Zugang einschalten (H-19) 🔍 |
| Jarvis (Sprachassistent nur für den Inhaber) | ✅ / 🔍 | braucht ElevenLabs-Schlüssel; nicht pilotrelevant |
| Code-Sperre aufheben | ✅ | PR #123 gemergt |

### 2.10 Gebühren und Preise

| Thema | Stand | Anmerkung |
|---|---|---|
| **Beschlossen (17.12.):** 8 % Aufschlag auf den gewünschten Anbieterbetrag, keine Servicepauschale | ❌ | **nicht umgesetzt.** Der Code rechnet noch Fahrerpreis + 2,00 € Servicepauschale und zieht 10 % Provision ab (`pricing.ts`). Website und FAQ nennen das alte Modell |
| Marktplatz: 5 % Käufergebühr, mindestens 0,50 € | ✅ | |
| Rundung, Belegdarstellung, Verhältnis zu den Mindestpreisen, Übergangsregeln (O-6, O-7, O-20) | ❌ | offene Entscheidungen. **Zwingend vor S3**, nicht für S1/S2 |

**Für S1/S2:** Es fließt kein echtes Geld. Die alten Beträge erscheinen nur als Testzahlung. Den Testteilnehmern muss klar gesagt werden, dass die angezeigten Preise nicht dem künftigen Modell entsprechen (Teil von P0-08).

### 2.11 Zahlungen und Auszahlungen

| Thema | Stand | Anmerkung |
|---|---|---|
| Testzahlung (`PAYMENT_PROVIDER` leer oder `test`): bewegt kein Geld, überall als „Testzahlung“ gekennzeichnet | ✅ | Tests |
| Stripe | ❌ | Platzhalter, antwortet mit 503. Stripe hat abgelehnt |
| Mollie Connect for Marketplaces (entschieden 10.12.) | ❌ | nicht angebunden. Kontostand und Freischaltung bei Mollie: 🔍 (H-01) |
| `PAYMENT_PROVIDER=mollie` | 🟡 | **Widerspruch im Code:** Transportzahlungen (`payments.ts`) fallen still auf die Testzahlung zurück, Verkäufer-Auszahlungen (`sellerpay.ts`) antworten mit 503. Bewegt kein Geld, ist aber verwirrend. In `CLAUDE.md` falsch beschrieben (P1-05) |
| Sperre gegen echte Zahlungen (T-14, beschlossen 20.12.: standardmäßig gesperrt) | ❌ | nicht als eigene Sperre gebaut. Heute verhindert nur das Fehlen eines echten Anbieters echte Zahlungen. Zwingend vor S3 |
| Auszahlungsschutz (nur echte Kundenzahlungen auszahlbar) | 🟡 | In PR #126 übernommen (ersetzt PR #115, Konflikte gelöst). **Nicht gemergt** |
| Fahrer-Auszahlung per SEPA-Datei aus Testgeld | ❌ auf `main`, 🟡 in PR #126 | **R-17 (P0):** In PR #126 durch die Echtgeld-Sperre geschlossen (14.10), **noch nicht gemergt**. Stand auf `main`: Nachweis und Vorschlag in 14.9. Verdienst wird bei jeder Lieferung gebucht, auch bei Testzahlung (`payouts.ts:37`). Fahrer können ab 10 € Auszahlung beantragen (`payouts.ts:124`). `GET /api/admin/payouts.sepa.xml` (`app.ts:557`) erzeugt eine echte Überweisungsdatei, sobald `SEPA_DEBTOR_IBAN` gesetzt ist. Geld fließt erst, wenn jemand die Datei bei der Bank hochlädt. Für den Pilot: RC-15 |

### 2.12 Datenschutz und Sicherheit

| Thema | Stand | Anmerkung |
|---|---|---|
| Passwörter (scrypt), Sitzungen widerrufbar, Drosselungen, CSP, `X-Frame-Options`, Admin-Endpunkte geschützt | ✅ | Tests |
| Datenauskunft, Konto löschen | ✅ / 🟡 | Beim Löschen bleiben Ausweis- und Selfie-Fotos erhalten (Fotoschutz-Lücke 2, PR #116) |
| Eingereichte Prüfunterlagen nur über die Konsole | ✅ | `/uploads/…` liefert 404 (`FOTOSCHUTZ_ANALYSE.md`) |
| Ausweisfoto vor dem Absenden der Anmeldung öffentlich abrufbar, bei Abbruch dauerhaft | ✅ (neue Uploads) / 🔍 (Altbestand) | PR #116 gemergt (`9ab7809`): neue Prüffotos privat, Waisen nach 24 h gelöscht. Wirkt erst nach dem Deploy |
| Altbestand echter Prüffotos auf dem Server | 🔍 | TP-3. Abfrage nur lesend (PR #117); ausführen muss jemand mit Serverzugang |
| Übrige Fotos (Artikel, Abholung, Übergabe, Support-Fälle) ohne Anmeldung abrufbar | 🟡 | Links sind nicht erratbar (128 Bit); Analyse in `FOTOSCHUTZ_ANALYSE.md` |
| Codes für Mitarbeiter lesbar | ✅ | PR #124; Ausnahme SMS-Postausgang (R-15) |
| Codes im Klartext | ❌ | R-07 |
| Löschfristen (Fälle, Chats, Fotos, Audit) | ❌ | mit Anwalt bzw. Datenschutz festlegen |
| Verträge zur Auftragsverarbeitung (Render, Brevo …), Datenschutzerklärung der App | ❌ / 🔍 | Entwurf `docs/recht/DATENSCHUTZ_APP_ENTWURF.md`; Brevo-Status TP-2 |

### 2.13 Android- und iOS-Builds

| Thema | Stand | Anmerkung |
|---|---|---|
| Expo-App (SDK 58), Web-Export unter `/app` | ✅ | Web-Export baut beim Deploy (`build-prod.sh`), Demo-Bundle baut |
| Native Builds (EAS) | ❌ | kein `eas.json`, `projectId` leer, keine Store-Konten (H-05) |
| Test auf einem echten Gerät | ❌ | noch nie gemacht (H-06, B-3) |

### 2.14 Backend, Datenbank, Uploads, Render

| Thema | Stand | Anmerkung |
|---|---|---|
| Render-Blueprint: Starter, Frankfurt, 1 GB Disk, SQLite und Uploads auf `/var/data`, `NODE_ENV=production`, `autoDeploy: false` | ✅ (Datei) / 🔍 (live) | Live-Dienst `srv-dcbhu8e1egvs7394r3g0` laut `CLAUDE.md`. Dashboard und Logs von hier nicht einsehbar |
| `LAUNCH_MODE=waitlist`: **Web-App wird nicht gebaut**, solange `WEBAPP_DIR` leer ist | 🔍 | Für den Pilot im Dashboard `WEBAPP_DIR=../app/dist` und `BETA_CODE` setzen, dann „Manual Deploy“ (P0-05) |
| Migrationen (`MIGRATIONS`), Hintergrundaufgaben (`jobs.ts`) | ✅ | |
| Tägliche Datensicherung (`VACUUM INTO`, 7 Tage) | 🟡 | liegt auf **derselben** Disk; externe Sicherung fehlt (H-20, T-5) |
| Überwachung und Alarme | ❌ | nur `/api/health`, keine externe Überwachung |
| Kartenkacheln direkt von OpenStreetMap | 🟡 | für einen kleinen Pilot vertretbar, vor vielen Nutzern nicht (H-18) |

### 2.15 Website und Startinformationen

| Thema | Stand | Anmerkung |
|---|---|---|
| Website mit Warteliste (4 Gruppen), Vorstart bundesweit | ✅ / 🔍 | Website-Klicktests vorhanden; live laut Doku 🔍 |
| Impressum, Datenschutzerklärung der Website | ✅ (Freigabe in `site.config.mjs`) / 🔍 | ob online erreichbar und aktuell: TP-4 |
| AGB | ❌ | `legalReady.agb: false`; Entwurf in `docs/recht/AGB_ENTWURF.md`, nicht anwaltlich geprüft |
| Neue Ausrichtung „Alles aus deiner Nähe“ | 🟡 | PR #121, offen |

### 2.16 BringMove-KI

| Thema | Stand | Anmerkung |
|---|---|---|
| KI-Assistent | ❌ (in `main`) | Nur Prototyp-Branches. Wird nur nach deinem Codewort **VERSCHMELZEN** zusammengeführt. S5, nicht pilotrelevant |

---

## 3. Was ist getestet, was ist simuliert?

### 3.1 Automatische Prüfungen auf `main` (`30c2e0f`, Lauf 20.12.2026)

| Prüfung | Ergebnis |
|---|---|
| Backend-Tests `npm test` (42 Testdateien) | **185 von 185 bestanden** |
| Backend-Typprüfung | ohne Fehler |
| Demo-Bundle | baut |
| App: Lint und Typprüfung | ohne Fehler |
| Klicktests `npm run e2e` (App-Demo und Konsole) | **39 von 39 bestanden** |
| GitHub-Prüfungen (Backend; App und Demo) | laufen bei jedem PR; für PR #123 erfolgreich |

PR #123 (`ca61015`): 191 von 191 Backend-Tests, 40 von 40 Klicktests, Typprüfung, Lint und Build erfolgreich.

**Nicht automatisch getestet:**
- echte Geräte;
- echter SMS-, E-Mail- und Push-Versand;
- der Live-Server;
- Last;
- gleichzeitige Zugriffe;
- Wiederherstellung einer Sicherung.

### 3.2 Simuliert oder nur im Testmodus

| Bereich | Wie simuliert |
|---|---|
| Kundenzahlung (Transport und Marktplatz) | Testzahlung, kein Geld |
| Verkäufer-Auszahlung, Auszahlungskonto | Testmodus, IBAN-Prüfung lokal |
| Fahrerauszahlung | SEPA-Datei für dein Online-Banking; ohne echte Einnahmen nichts auszuzahlen |
| SMS und E-Mail ohne Schlüssel | Entwicklungs-Postausgang; in der Entwicklung erscheint der SMS-Code in der Antwort, im Live-Betrieb nicht |
| Ausweis- und Selfie-Prüfung | manuell durch das Team, keine automatische Prüfung (H-12 zurückgestellt) |
| Browser-Demo (Artifact) | ganzes Backend im Browser, mit automatischer Freigabe |

---

## 4. Externe Voraussetzungen (nur du kannst sie erledigen)

| Nr. | Voraussetzung | für | Stand |
|---|---|---|---|
| E-01 | **Brevo-SMS-Guthaben** kaufen, dann „Manual Deploy“, dann Test-Registrierung (H-03) | S1 | 🔍 offen laut H-03 |
| E-02 | **Render-Dashboard:** `WEBAPP_DIR=../app/dist`, `BETA_CODE` setzen, `PAYMENT_PROVIDER` leer oder `test` lassen, keine Zahlungsschlüssel, `AUTO_APPROVE_*=false` bestätigen, dann „Manual Deploy“ | S1 | 🔍 |
| E-03 | **Brevo-Status (TP-2):** Wurden schon personenbezogene Daten übertragen? AVV mit Brevo abschließen (im Brevo-Konto). Datenschutzhinweise für Testteilnehmer | S1 | 🔍 |
| E-04 | **Impressum online** prüfen (TP-4) | S0/S1 | 🔍 |
| E-05 | **Altbestand Prüffotos** auf dem Server zählen (TP-3, Abfrage aus PR #117), Ergebnis an Claude | S0/S1 | 🔍 |
| E-06 | **Zwei echte Handys** für den Test (Kunde und Fahrer), bekannte Testteilnehmer und Einladungscodes | S1 | offen |
| E-07 | 2FA für deinen Konsolen-Zugang einschalten (H-19) | S1 | 🔍 |
| E-08 | **Nur für S2:** Ablauf A–D und O-23 entscheiden; Versicherung (L-4); Testvereinbarung; Haftung (Teil von L-9) anwaltlich; bei Ablauf C vorher L-1a | S2 | offen |
| E-09 | Merge-Freigaben für PR #123, #116 (erledigt 21.12.) und PR #126 (R-17, ersetzt #115) | S1 | #126 offen |
| E-10 | Mollie-Konto mit Connect for Marketplaces und Testzugang (H-01) | S3 | 🔍 |
| E-11 | Anwalt: AGB, Fahrerbedingungen, Datenschutzerklärung der App, Vermittlungsmodell, DSA/P2B (H-08, L-Punkte) | S3 | offen |
| E-12 | Steuerberater: Umsatzsteuer auf Provision, Kleinunternehmer, DAC7 | S3 | offen |
| E-13 | Gewerbe-Ummeldung um Vermittlung und Marktplatz erweitern (H-07) | S3 | offen |
| E-14 | Apple- und Google-Entwicklerkonten, Expo-Konto (H-05) | nur bei nativen Apps (O-24) | zurückgestellt |
| E-15 | Externe Datensicherung, z. B. Scaleway (H-20, `DATENSICHERUNG_PLAN.md` Abschnitt 7) | S3 (P1) | offen |

---

## 5. Sicherheits- und Datenschutzrisiken

### 5.1 Risiken mit Handlungsbedarf vor dem Pilot

| Nr. | Risiko | Fundstelle | Folge | Maßnahme |
|---|---|---|---|---|
| R-01 | **Codes für alle Mitarbeiter lesbar:** `GET /api/orders/:oid` gibt Abhol- und Übergabecode an jedes Konto mit Rolle `admin` aus, also an alle Mitarbeiter, auch „Nur lesen“. Per Test belegt (20.12.) | `orders.ts:113–119`, `app.ts:399` | Mitarbeiter könnten Codes sehen, auch neu erzeugte. Widerspricht `DECISIONS.md` vom 30.11. | erledigt: PR #124 gemergt (`3b07c00`) |
| R-02 | **Ausweisfoto vor dem Absenden öffentlich,** bei Abbruch dauerhaft (Lücke 1). Beim Löschen eines Kontos bleiben die Fotos (Lücke 2) | `FOTOSCHUTZ_ANALYSE.md` | Ausweisdaten frei abrufbar, wenn der Link bekannt wird | für neue Uploads erledigt: PR #116 gemergt (`9ab7809`), wirksam nach dem Deploy |
| R-03 | **Altbestand** echter Prüffotos unbekannt. #116 verschiebt alte Dateien nicht | TP-3 | wie R-02 | E-05: Zählung nach 14.8, danach Entscheidung über den Umgang |
| R-04 | Neuer Abholcode bei Verkäufern mit Handynummer: Die App sagt weiter „per SMS gesendet“ (F1 aus der Prüfung von PR #123) | `app/src/app/customer/order/[id].tsx:66–68` | Der Verkäufer nutzt den alten Code, der Code wird erneut gesperrt | erledigt: PR #123 gemergt (`d0537d2`) |
| R-05 | Brevo verarbeitet personenbezogene Daten (Warteliste, später App-Mails und SMS), AVV-Status unbekannt | TP-2, L-10 | Datenschutzverstoß | E-03 |
| R-06 | Keine externe Sicherung, keine Überwachung. Ein Ausfall der Disk bedeutet Datenverlust, Ausfälle bemerkt niemand | `backup.ts`, H-20 | Datenverlust | P1-01, P1-02 |
| R-17 | **Neu 21.12.2026:** Testgeld-Verdienste von Fahrern lassen sich als echte SEPA-Überweisungsdatei ausgeben, sobald `SEPA_DEBTOR_IBAN` gesetzt ist (2.11). Zahlungslogik, deshalb nur gemeldet, **nichts geändert** | `payouts.ts:37`, `:124`, `:177`; `app.ts:551–557` | Echte Überweisung von Testgeld, wenn die Datei bei der Bank hochgeladen wird | **P0 vor dem Deploy (Eigentümer, 21.12.).** **Umgesetzt in Draft-PR #126, nicht gemergt** (14.10). Bis zum Merge und Deploy gilt auf dem Server weiter der Stand von `main`. RC-15 bleibt zusätzlich als Übergangssicherung |

### 5.2 Weitere Risiken

| Nr. | Risiko | Priorität |
|---|---|---|
| R-07 | Codes im Klartext; `SECURITY.md` beschreibt das falsch | P1 |
| R-08 | Erstcodes per `Math.random` (E2) | P1 |
| R-09 | Übrige Fotos ohne Anmeldung abrufbar (nicht erratbare Links) | P2 |
| R-10 | Keine Löschfristen für Fälle, Chats, Fotos, Audit | P1 (mit Anwalt) |
| R-11 | `PAYMENT_PROVIDER=mollie` verhält sich widersprüchlich (2.11) | P1 |
| R-12 | Ungedrosselte Audit-Einträge bei abgelehnten Entsperr-Versuchen (nur Mitarbeiter) | P2 |
| R-13 | OpenStreetMap-Kacheln ohne eigenen Kartendienst | P2 |
| R-14 | Doku veraltet: `PROJECT_STATUS.md` (Stand 06.12., 77 Tests), `CLAUDE.md` zu Mollie | P2 |
| R-15 | **Offen (21.12.2026, unverändert, bewusst nicht angefasst).** SMS-Postausgang `/api/admin/sms` enthält die Abholcode-SMS an Verkäufer und die Bestätigungscodes der Handynummer, lesbar für Inhaber und Administration (nicht für Support und Nur lesen, getestet in PR #124 und auf `main` `d0537d2`). Genaue Prüfung und Empfehlung in 14.8. Änderung der Zugriffsregel nur nach deiner Entscheidung | P1 |
| R-16 | `PAYMENT_PROVIDER` als **leerer** Wert: Es gibt keine echte Zahlung, aber auch keinen Start-Hinweis „Testmodus“ im Log (`config.ts`: `??` greift nur bei fehlendem Wert). Deshalb RC-05 | P1 |
| R-18 | **Offen (21.12.2026):** Anzeige für Fahrer in der Testphase. Im Live-Betrieb zeigt „Verdienst & Auszahlung“ 0,00 € verfügbar und „Testzahlung: … nicht auszahlbar“, aber auch „Auszahlungen ab … möglich“ und den ausgegrauten Knopf „Jetzt auszahlen“. Die Echtgeld-Sperre ist dort nicht sichtbar. Vorschlag in 14.10, **nichts geändert** | P1 (vor S1 empfohlen) |
| R-19 | Die Echtgeld-Sperre lässt sich nur per Codeänderung öffnen. Ob `main` auf GitHub gegen direkte Änderungen geschützt ist, ist ungeprüft (keine Berechtigung); keine Rulesets, kein `CODEOWNERS` (14.10) | P1 |
| R-20 | Die Echtgeld-Sperre gilt nur für Fahrer-Auszahlungen (SEPA). Marktplatz-Auszahlungen an Verkäufer (`sellerpay.ts`) haben heute keinen echten Weg (Mollie: 503), sind aber nicht von der Sperre erfasst. Bei der Anbindung von Mollie einbeziehen | P1 vor S3 |

---

## 6. Offene Pull Requests (Stand 21.12.2026)

| PR | Inhalt | Stand | Pilotrelevanz |
|---|---|---|---|
| #123 | Support hebt Code-Sperre auf | **gemergt 21.12.** → `d0537d2` | P0 ✅ |
| #124 | Codes nur für den Kunden (R-01) | **gemergt 21.12.** → `3b07c00` | P0 ✅ |
| #116 | Fotoschutz P1: private Ablage für neue Uploads, Waisen-Löschung, Löschung bei Kontolöschung | **gemergt 21.12.** → `9ab7809` | P0 ✅ (Altbestand: E-05) |
| #117 | Doku: Löschregeln, Zählabfrage für den Altbestand (nur lesen) | offen, nicht in `main`. Skript am 21.12. gegen den Datenbankaufbau von `d0537d2` probeweise gelaufen (14.8) | P0 (für E-05) |
| #126 | R-17: Echtgeld-Sperre, übernimmt PR #115 | **Draft, nicht gemergt** (`13ecc93`). Prüfkette und GitHub-Prüfungen grün, unabhängige Prüfung in 14.10 | **P0 vor dem Deploy** |
| #115 | Auszahlungsschutz | **durch #126 ersetzt**, noch offen; schließen nur mit deinem Ja | – |
| #125 | Dieser Releaseplan (nur diese Datei) | Draft, nicht gemergt | Doku |
| #118 | Doku: KI bucht nur mit Einverständnis | offen, nicht mergen ohne Freigabe | P3 |
| #121 | Website: neue Ausrichtung, `/partner/` | offen | P2 (deine Entscheidung) |

---

## 7. Release-Checkliste

### 7.1 P0 – zwingend vor dem Pilotstart am 28.12. (S1)

| Nr. | Aufgabe | Wer | Abhängigkeit | Status |
|---|---|---|---|---|
| P0-01 | PR #123: F1 beheben. Nach einem neuen Abholcode gilt „Kunde gibt weiter“, und die App zeigt den Teilen-Knopf. Test ergänzen, dann Merge mit deinem Ja | Claude, du | – | ✅ gemergt (#123 → `d0537d2`) |
| P0-02 | R-01 beheben: Mitarbeiter-Tokens bekommen auf der App-Schnittstelle keine Codes. Tests. Eigener PR | Claude, du | – | ✅ gemergt (#124 → `3b07c00`) |
| P0-03 | PR #116 (Fotoschutz) auf aktuellen `main` bringen, prüfen, Tests, Merge mit deinem Ja. Altbestand nach E-05 absichern | Claude, du | E-05 | 🟡 gemergt (#116 → `9ab7809`); **Altbestand offen bis E-05** |
| P0-04 | Sicherstellen, dass keine echte Zahlung möglich ist (TP-1). Prüfliste für das Dashboard; optional ein Start-Hinweis im Log, wenn ein echter Anbieter gesetzt ist | Claude, du | E-02 | 🟡 Prüfliste RC-05/RC-06/RN-01/RN-07 fertig; Prüfung im Dashboard durch dich offen. Kein Code geändert |
| P0-05 | Web-App im Testphasen-Modus ausliefern (`WEBAPP_DIR`, `BETA_CODE`) und nach dem Deploy prüfen (`/app`, `/api/health`, Registrierung nur mit Code) | du, Claude prüft mit | E-02 | 🔍 |
| P0-06 | Produktiver SMS-Versand und App-E-Mails getestet: Registrierung, Passwort vergessen, Bestätigung (TP-10) | du, Claude | E-01, E-03 | 🔍 |
| P0-07 | Datenschutz für den Test: AVV Brevo, Datenschutzhinweise und Testphasen-Hinweis für Teilnehmer | du | E-03 | 🔍 |
| P0-08 | **Pilot-Drehbuch S1:** Rollen, Testkonten, Ablauf Ende-zu-Ende, Hinweis „alte Preisdarstellung, Testzahlung“, Abbruchkriterien, Support-Bereitschaft | Claude | – | ✅ Abschnitte 11–13 (`4f756c7`); Texte nur Entwürfe |
| P0-09 | **Test mit echten Handys:** Kunde und Fahrer, kompletter Auftrag einschließlich Codes, Fotos, Chat und Push über die Web-App (H-06) | du, Claude begleitet | P0-05 | ❌ |
| P0-11 | **R-17:** Testgeld darf nie zu einer echten Auszahlung führen. Echtgeld-Sperre im Code, beide SEPA-Wege und „ausgezahlt“ gesperrt | Claude, du | – | 🟡 umgesetzt in PR #126, geprüft (14.10); **Merge-Entscheidung offen (du)** |
| P0-10 | Gesamt-Regression nach allen Merges: Backend, Typprüfung, Lint, Demo, alle Klicktests; danach Freigabe für den Deploy | Claude, du | P0-01 bis P0-03 | ✅ auf `main` `d0537d2` grün (14.7); **Deploy-Freigabe offen (du)** |

**Zusätzlich P0, nur wenn S2 (echte Fahrten) am 28.12. starten soll:** E-08 (O-23, Ablauf A–D, Versicherung L-4, Testvereinbarung, Haftung, gegebenenfalls L-1a), Kommunikation von Hand (O-26), falls nicht alles produktiv versendet wird.

### 7.2 P1 – wichtig für einen stabilen Start

| Nr. | Aufgabe |
|---|---|
| P1-01 | Externe Datensicherung mit Wiederherstellungstest (T-5, H-20, `DATENSICHERUNG_PLAN.md`) |
| P1-02 | Überwachung: externer Health-Check mit Alarm (`DATENSICHERUNG_PLAN.md`) |
| P1-03 | Erstcodes mit `crypto.randomInt` (E2) |
| P1-04 | Codes nicht mehr im Klartext oder `SECURITY.md` korrigieren (Entscheidung nötig) |
| P1-05 | `PAYMENT_PROVIDER` vereinheitlichen: unbekannter oder nicht angebundener Anbieter immer mit 503, nie still auf Test zurückfallen. `CLAUDE.md` korrigieren |
| P1-06 | E-Mail bei `code_unlocked` (wie bei `code_locked`) |
| P1-07 | 2FA-Pflicht für alle Mitarbeiterkonten vor weiteren Zugängen |
| P1-08 | Löschfristen festlegen und automatisieren (R-10) |
| P1-09 | Doku aktualisieren: `PROJECT_STATUS.md`, `SECURITY.md`, `CLAUDE.md` |

### 7.3 P0 für S3 (echtes Geld) – nicht Teil des Ziels 28.12.

| Nr. | Aufgabe |
|---|---|
| S3-01 | 8-%-Modell mit O-6, O-7, O-20 und T-9/T-10 für alle neun Auftragsgruppen; alte Aufträge bleiben nachvollziehbar (Fassung 4.3.3, 8.5) |
| S3-02 | Mollie Connect anbinden, Sperre T-14, O-22; PR #115 |
| S3-03 | 7-Tage-Frist als Standard (ST13) mit O-13a–d |
| S3-04 | AGB, Fahrerbedingungen, Datenschutzerklärung freigegeben; L-2, L-5, L-7, L-9, L-11, L-12 |
| S3-05 | Marktplatz serverseitig sperren oder Pflichten erfüllen (O-15, T-11) |
| S3-06 | Produktivversand getestet, externe Sicherung (T-5) |

### 7.4 P2 – nach dem Pilotstart

| Nr. | Aufgabe |
|---|---|
| P2-01 | Native Builds (EAS), Store-Konten, Gerätetests – nur wenn O-24 entschieden wird |
| P2-02 | Kartendienst statt OpenStreetMap-Kacheln (H-18) |
| P2-03 | Übrige Fotos nur mit Berechtigung ausliefern (R-09) |
| P2-04 | Audit-Drosselung (R-12) |
| P2-05 | Website-Ausrichtung PR #121 (deine Entscheidung) |

### 7.5 P3 – spätere Erweiterungen

| Nr. | Aufgabe |
|---|---|
| P3-01 | BringMove-KI (nur nach VERSCHMELZEN, D-7 bis D-9, L-6) |
| P3-02 | Montage als eigene Leistung, Vorhaben, Helfer als Rolle |
| P3-03 | Senioren-Ansicht „Einfach & groß“ |
| P3-04 | Automatische Ident-Prüfung (H-12) |

---

## 8. Die fünf größten Hindernisse

1. **Kein echter Zahlungsweg:** Mollie ist nicht angebunden, das 8-%-Modell ist nicht umgesetzt, die Sperre T-14 fehlt. Echtes Geld ist bis 28.12. ausgeschlossen. Der Pilot muss ohne echtes Geld laufen.
2. **Rechtliche Freigaben fehlen:** AGB, Fahrerbedingungen, Datenschutzerklärung der App, Vermittlungsmodell und Versicherung. Ohne sie keine echten Kunden (S3). Für S2 mindestens Versicherung, Testvereinbarung und Haftung.
3. **Sicherheitslücken bei Codes und Ausweisfotos:** R-01 bis R-04 müssen vor dem ersten echten Auftrag bzw. Ausweis-Upload geschlossen sein. Dazu gehören zwei offene PRs (#123, #116) und ein neuer Fix.
4. **Live-Betrieb ungeprüft:**
   - Die Web-App ist auf Render nicht freigeschaltet (Wartelisten-Modus).
   - Für SMS fehlt das Guthaben, ohne SMS gibt es keine Registrierung.
   - E-Mail-Versand der App ungetestet.
   - Keine Überwachung, keine externe Sicherung.
   
   Von hier aus habe ich keinen Zugriff auf Dashboard oder Logs.
5. **Nie auf echten Geräten getestet, keine nativen Builds:** Der Pilot hängt an der Web-App im Handy-Browser. Bis 28.12. sind native Apps nicht realistisch.

---

## 9. Ist der 28.12.2026 erreichbar?

| Ziel | Einschätzung |
|---|---|
| **S1: interner Pilot mit Testzahlung über die Web-App** | **Erreichbar.** Die Code-Arbeit (P0-01 bis P0-04, P0-08, P0-10) dauert etwa 1,5 bis 2,5 Arbeitstage. Kritischer Pfad sind deine Punkte E-01 bis E-07, vor allem SMS-Guthaben, Render-Einstellungen und Brevo-AVV. Sie sollten bis spätestens 24.12. erledigt sein, damit Gerätetest und Abnahme am 26./27.12. möglich sind |
| **S2: echte Fahrten ohne echtes Geld** | **Nur erreichbar,** wenn Versicherung, Testvereinbarung und Ablauf-Entscheidung (E-08) bis etwa 23.12. stehen. Das hängt an Dritten (Versicherer, Anwalt) in der Woche vor Weihnachten. **Eher unwahrscheinlich** |
| **S3/S4: echtes Geld, öffentlicher Start** | **Nicht erreichbar.** Zahlungsanbieter, 8-%-Modell und anwaltliche Freigaben fehlen. Realistischer Rahmen: Januar 2027, abhängig von Mollie und Anwalt |
| **Native Apps in den Stores** | **Nicht erreichbar** bis 28.12. (Konten, Builds, Store-Prüfung) |

---

## 10. Arbeitsplan der nächsten 24 Stunden

Ich beginne erst nach deiner Freigabe. Jedes Paket bekommt einen eigenen Branch und Commit, gepusht nur mit deinem Ja. Nichts wird gemergt oder deployt.

| Paket | Inhalt | Ergebnis |
|---|---|---|
| **AP1 – Codes absichern** (P0-01, P0-02) | F1 in PR #123 beheben, mit Test. R-01 als eigener Branch `fix/codes-nur-fuer-beteiligte` mit Tests: Mitarbeiter bekommen über `/api/orders/:oid` keine Codes, Kunde und Fahrer wie bisher. Volle Prüfkette | 2 Commits, PR #123 aktualisiert, 1 neuer Draft-PR |
| **AP2 – Fotoschutz** (P0-03) | PR #116 gegen aktuellen `main` prüfen (Konflikte, Tests, Klicktests), Befundliste. Eine Absicherung des Altbestands bereite ich nur vor, ausgeführt wird sie nach E-05 und deinem Ja | Prüfbericht, gegebenenfalls Rebase-Commit |
| **AP3 – Pilotbetrieb vorbereiten** (P0-04, P0-05, P0-08) | Dashboard-Prüfliste für E-02, Pilot-Drehbuch S1 als Abschnitt in dieser Datei, Hinweistext zur Testzahlung und alten Preisdarstellung. Optional: Warnung im Server-Log bei echtem Zahlungsanbieter (nur mit deinem Ja) | Doku-Commit |
| **AP4 – Regression und Übergabe** (P0-10) | Volle Prüfkette auf allen Branches, diese Datei aktualisieren (Abschnitt 11) | aktualisierter Releaseplan |

**Parallel bei dir:** E-01 (SMS-Guthaben), E-02 (Render-Werte), E-03 (Brevo-AVV), E-04 (Impressum prüfen), E-05 (Altbestand zählen), E-07 (2FA). Und die Entscheidung, ob S2 überhaupt angestrebt wird (O-23).

---

## 11. Pilot S1: Render-Checkliste (AP3)

**Machst du im Render-Dashboard.** Ich ändere nichts an Render. Geänderte Werte wirken erst nach „Manual Deploy“, und deployt wird erst nach deiner Freigabe (P0-10).

Dienst: `srv-dcbhu8e1egvs7394r3g0`, Links `dashboard.render.com/web/<id>/env`, `…/logs`, `…/deploys`.

### 11.1 Vor dem Deploy prüfen (Environment)

| Nr. | Wert | Soll für S1 | Warum |
|---|---|---|---|
| RC-01 | `LAUNCH_MODE` | `waitlist` (bleibt) | Website bleibt im Vorstart, keine AGB-Pflicht |
| RC-02 | `WEBAPP_DIR` | `../app/dist` (neu setzen) | Ohne diesen Wert wird die Web-App nicht gebaut (`scripts/build-prod.sh`) |
| RC-03 | `WEB_APP_URL` | leer (bleibt) | |
| RC-04 | `BETA_CODE` | ein Einladungscode, den nur die Testteilnehmer bekommen. Nicht in Chats oder Dateien schreiben | Registrierung nur mit Code |
| RC-05 | `PAYMENT_PROVIDER` | **nicht gesetzt** oder `test`. Nicht leer, nicht `stripe`, nicht `mollie` | Nur dann steht beim Start im Log „HINWEIS: Zahlungen laufen im Testmodus“. Bei leerem Wert fehlt der Hinweis. `mollie` lässt Verkäufer-Auszahlungen mit 503 scheitern |
| RC-06 | Zahlungsschlüssel (Stripe, Mollie) | **keine** | TP-1 |
| RC-07 | `AUTO_APPROVE_IDENTITY`, `AUTO_APPROVE_DRIVERS` | `false` | Fahrer prüft das Team von Hand |
| RC-08 | `DEV_OPEN_ADMIN` | **nicht gesetzt** | Sonst ist `/api/admin` offen |
| RC-09 | `NODE_ENV` | `production` | Kein SMS-Code in der Antwort, keine Entwicklungsabkürzungen |
| RC-10 | `SMS_PROVIDER=brevo`, `BREVO_API_KEY`, SMS-Guthaben (E-01) | gesetzt bzw. gekauft | Ohne SMS keine Registrierung |
| RC-11 | `EMAIL_PROVIDER=brevo`, `EMAIL_FROM_ADDRESS`, `EMAIL_FOOTER_ADDRESS` | gesetzt | Bestätigungs- und Ereignis-Mails |
| RC-12 | `OWNER_PASSWORD` | **entfernt**, falls noch vorhanden | Wird nur beim allerersten Start gebraucht |
| RC-13 | `GOOGLE_CLIENT_ID` | leer lassen | Google-Anmeldung braucht ein eigenes Konto, nicht Teil von S1 |
| RC-14 | `PRIVATE_DIR` (PR #116 ist gemergt) | nicht setzen. Standard ist `/var/data/uploads-private` auf der dauerhaften Disk | Prüffotos liegen außerhalb des öffentlichen Ordners |
| RC-15 | `SEPA_DEBTOR_IBAN`, `SEPA_DEBTOR_NAME` | **nicht gesetzt** (neu 21.12., R-17) | Ohne IBAN lehnt der SEPA-Export mit `sepa_config` ab. So entsteht aus Testgeld keine Überweisungsdatei |
| RC-16 | `ADMIN_KEY` | bleibt, wie er ist; nicht weitergeben, nicht benutzen | Wer ihn hat, liest den SMS-Postausgang (R-15). Ein neuer Wert wäre eine Änderung an Zugangsdaten, das entscheidest du |

### 11.2 Nach dem Deploy prüfen (Log und Browser)

| Nr. | Prüfung | Erwartung |
|---|---|---|
| RN-01 | Render-Log beim Start | `SMS: Versand über Brevo …`. Kein `WARNUNG: Kein SMS-Dienst`, kein `WARNUNG: Kein E-Mail-Versand`. `HINWEIS: Zahlungen laufen im Testmodus` **muss** erscheinen |
| RN-02 | `https://bringmove.de/api/health` | `{"ok":true,…}` |
| RN-03 | `https://bringmove.de/` | Website im Vorstart, Warteliste funktioniert |
| RN-04 | `https://bringmove.de/app` | Web-App lädt. Registrierung fragt nach dem Einladungscode, ohne Code kein Konto |
| RN-05 | `https://bringmove.de/console` | Anmeldung mit 2FA (E-07) |
| RN-06 | Konsole → Gebiete | Die PLZ der Testteilnehmer liegt in einem **aktiven** Gebiet, sonst kann niemand buchen (`servicedDistrict`) |
| RN-07 | Testzahlung in der App | Überall „Testzahlung“, kein Weg zu einer echten Zahlung |
| RN-08 | Ein Ausweisfoto nach dem Hochladen (nach PR #116) | Die Antwort enthält keinen Link, `/uploads/<name>` liefert 404 |
| RN-09 | Build-Log | Zeile `› Web-App: Export unter /app` erscheint, danach `✓ Build fertig`. Fehlt die Zeile, ist `WEBAPP_DIR` nicht angekommen |
| RN-10 | Auftrag als Support oder Nur lesen in der Konsole öffnen | Kein Abhol- oder Übergabecode sichtbar (R-01) |

### 11.3 Abbruch und Rückweg
- Läuft etwas schief, gilt im Dashboard **„Rollback“** auf den vorherigen Deploy. Die Daten auf der Disk bleiben erhalten.
- **Ohne Rollback** die Web-App abschalten: `WEBAPP_DIR` leeren und dann „Manual Deploy“. Die Website bleibt online.
- Die Datenbank wird täglich auf derselben Disk gesichert (`db.backup`). Eine externe Sicherung fehlt noch (P1-01).

### 11.4 Deploy-Vorbereitung `d0537d2` (21.12.2026, nur geplant, nichts ausgeführt)

Grundlage: `render.yaml`, `scripts/build-prod.sh`, `backend/src/config.ts` auf `d0537d2`. Welche Werte heute live im Dashboard stehen, kann ich nicht sehen (🔍). Die Liste beschreibt den Soll-Zustand.

**A. Werte, die du ändern oder neu setzen musst**

| Wert | Neu? | Wofür | Wirkung der Änderung |
|---|---|---|---|
| `WEBAPP_DIR=../app/dist` | **neu** | Schaltet in `build-prod.sh` den Web-App-Export ein. Der Server liefert `/app` nur aus, wenn `app/dist/index.html` existiert (`app.ts:774`). Pfad gilt vom Ordner `backend/` aus, weil der Start `cd backend && npm start` ist | Der Build dauert länger: `npm ci` für `app/` plus `expo export`. Ob Arbeitsspeicher und Zeit des Starter-Plans reichen, ist **ungeprüft** (🔍). Bricht der Export ab, schlägt der ganze Deploy fehl, und der alte Stand läuft weiter |
| `BETA_CODE=<dein Code>` | neu, Feld steht schon im Blueprint (`sync: false`) | Ohne gültigen Code kein Konto: Registrierung (`app.ts:131`) und Google-Neuanmeldung (`app.ts:156`). Groß- und Kleinschreibung zählt nicht | Ohne den Wert kann sich jeder registrieren, der `/app` kennt. Code nur an die Testteilnehmer, nicht in Chats oder Dateien |
| `PAYMENT_PROVIDER` | prüfen | Testzahlung. Nur `stripe` (Transport) bzw. `mollie` (Verkäufer-Auszahlung) schalten auf einen anderen Weg, und beide antworten mit 503 | **Nicht gesetzt** oder `test`. Leer ist ebenfalls Testzahlung, aber ohne Log-Hinweis (R-16). `stripe`/`mollie` nicht setzen |
| `SEPA_DEBTOR_IBAN`, `SEPA_DEBTOR_NAME` | prüfen | Absenderkonto der SEPA-Datei für Fahrer-Auszahlungen | **Nicht gesetzt** lassen bzw. entfernen (R-17). Folge: Der SEPA-Export antwortet mit 400 `sepa_config` |
| `OWNER_PASSWORD` | prüfen | Nur für das allererste Inhaberkonto | Entfernen, falls vorhanden. Bestehende Konten ändert das nicht |

**B. Werte, die bleiben sollen (nur prüfen)**

| Wert | Soll | Warum |
|---|---|---|
| `NODE_ENV` | `production` | Kein SMS-Code in Antworten, `trustProxy` an, Entwicklungsabkürzungen aus |
| `LAUNCH_MODE` | `waitlist` | Website bleibt Vorstart; AGB-Pflicht aus (`termsLive`), passend zur Testphase |
| `WEB_APP_URL` | leer | Sonst leitet die Website auf eine andere App-Adresse |
| `DB_PATH`, `UPLOAD_DIR` | `/var/data/bringmove.db`, `/var/data/uploads` | dauerhafte Disk |
| `PRIVATE_DIR` | nicht gesetzt | Standard `/var/data/uploads-private`, auch auf der Disk |
| `AUTO_APPROVE_IDENTITY`, `AUTO_APPROVE_DRIVERS` | `false` | Prüfung von Hand |
| `DEV_OPEN_ADMIN` | nicht gesetzt | Sonst ist `/api/admin` ohne Schlüssel offen |
| `JWT_SECRET`, `PAYOUT_ENCRYPTION_KEY`, `ADMIN_KEY` | unverändert | Ein neuer `JWT_SECRET` meldet alle ab und ändert die Web-Push-Schlüssel; ein neuer `PAYOUT_ENCRYPTION_KEY` macht gespeicherte IBANs und 2FA-Geheimnisse unlesbar. **Nicht ändern** |
| `SMS_PROVIDER=brevo`, `BREVO_API_KEY`, `SMS_SENDER` | gesetzt | Ohne SMS keine Registrierung; Guthaben E-01 |
| `EMAIL_PROVIDER=brevo`, `EMAIL_FROM_ADDRESS`, `EMAIL_FOOTER_ADDRESS` | gesetzt | Mails |
| `PUBLIC_URL`, `WEBSITE_URL` | `https://bringmove.de` | Links in Mails, Passkey-Domäne |
| `GOOGLE_CLIENT_ID` | leer | Google-Anmeldung nicht Teil von S1 |
| `PLATFORM_FEE_PERCENT`, `SERVICE_FEE_CENTS` | nicht gesetzt | Standard 10 % und 2,00 €; altes Modell, nur Testgeld (2.10) |
| `PUSH_ENABLED` | nicht gesetzt | Web-Push an |

**Echte Zahlungen:** Mit diesen Werten ist keine echte Kundenzahlung möglich. Im Code gibt es keinen angebundenen Anbieter, Stripe antwortet mit 503, Mollie ist nicht angebunden. Der einzige Weg zu echtem Geld ist die SEPA-Datei für Fahrer-Auszahlungen (R-17). Mit RC-15 ist er zu, und Geld fließt auch dann erst beim Hochladen bei der Bank.

**C. Reihenfolge**
1. Deine Entscheidungen vorher: Deploy-Freigabe, organisatorische Begrenzung für R-15 (14.8), RC-15.
2. Im Dashboard die Werte aus A und B prüfen bzw. setzen und nur speichern, ohne gleich zu deployen (welche Speicher-Knöpfe Render anbietet: 🔍). Deployt wird erst in Schritt 4.
3. Vorher sichern: Prüfen, ob Render für die Disk automatische Schnappschüsse anbietet (Dashboard → Disks, 🔍). Die eigene tägliche Sicherung liegt nur auf derselben Disk.
4. „Manual Deploy“ auf den letzten Commit von `main`. Ist `main` dann noch `d0537d2` oder nur um Doku-Commits weiter, ist das der geprüfte Stand.
5. Build-Log beobachten (RN-09). Beim Start laufen alle noch nicht ausgeführten Migrationen; auf `d0537d2` sind die neuesten `2026-12-19-01-staff-passkeys` und `2026-12-20-01-pickup-code-renewed`. Welche davon live schon gelaufen sind, hängt vom letzten Deploy ab (🔍).
6. Prüfungen RN-01 bis RN-10.
7. Erst danach: Testgebiet aktivieren (RN-06), Einladungscode verteilen, Drehbuch Abschnitt 12.

**D. Rückweg**
- **Build schlägt fehl:** nichts zu tun, der bisherige Stand läuft weiter. `WEBAPP_DIR` leeren, um ohne Web-App zu bauen.
- **Fehler nach dem Start:** im Dashboard „Rollback“ auf den vorherigen Deploy. Die Disk bleibt.
  - Migrationen werden dabei **nicht** zurückgedreht. Die beiden neuesten fügen nur eine Tabelle bzw. eine Spalte hinzu. Meine Einschätzung (nicht getestet): alter Code läuft damit weiter.
  - Prüffotos, die nach dem Deploy hochgeladen wurden, stehen als `private/<name>` in der Datenbank. Alter Code kennt diesen Ordner nicht. Nach einem Rollback kann die Konsole diese Fotos nicht anzeigen. Die Dateien bleiben aber privat und gehen nicht verloren.
- **Nur die Web-App abschalten:** `WEBAPP_DIR` leeren und „Manual Deploy“. Website, Warteliste und Konsole bleiben online.

## 12. Pilot-Drehbuch S1 (AP3)

**Ziel:** Ein vollständiger Transportauftrag mit echten Konten, echten Handys, SMS und E-Mail, aber **ohne echtes Geld** und **ohne echte Fahrt für Dritte**. S1 heißt: Testkonten und Testzahlung (Fassung 4.3.3, Abschnitt 10.1).

### 12.1 Voraussetzungen (Startfreigabe S1)
- P0-01 bis P0-03 gemergt (nur mit deinem Ja), P0-10 grün, Deploy mit deiner Freigabe.
- Render-Checkliste 11.1 und 11.2 vollständig abgehakt.
- E-01 bis E-05 und E-07 erledigt (Abschnitt 4).
- Nur bekannte Testteilnehmer. Jeder hat die Teilnehmerinformation (13.1) bekommen und zugestimmt.

### 12.2 Rollen

| Rolle | Wer | Gerät |
|---|---|---|
| Kunde | Testteilnehmer 1 | Handy A (Web-App, „Zum Home-Bildschirm“) |
| Fahrer | Testteilnehmer 2 | Handy B |
| Verkäufer (Abholung) | Testteilnehmer 1 oder 3. Ohne Handynummer gibt der Kunde den Code weiter, mit Nummer kommt eine SMS | – |
| Support / Prüfung | du (Inhaber) | Konsole mit 2FA |
| Beobachter | Claude, liest nur mit: Ergebnisse trägst du hier ein oder schickst sie mir | – |

### 12.3 Ablauf

| Schritt | Wer | Was | Erwartung | ok? |
|---|---|---|---|---|
| A1 | Fahrer | Registrierung mit Einladungscode, Handynummer per SMS, E-Mail bestätigen | SMS und E-Mail kommen an | |
| A2 | Fahrer | Anmeldung als Fahrer: Ausweis, Führerschein, Selfie, Fahrzeug, Gewerbe und Versicherung | Status „in Prüfung“ | |
| A3 | Inhaber | Konsole → Prüfungen: Unterlagen ansehen, Selfie und Fahrer freigeben | Fahrer bekommt eine Benachrichtigung | |
| A4 | Kunde | Registrierung mit Einladungscode, SMS, E-Mail | | |
| A5 | Kunde | Transport anfragen (Testgegenstand, Adressen der Teilnehmer, Zeitfenster) | Richtwert erscheint, Anfrage offen | |
| A6 | Fahrer | Auftrag im Auftragsmarkt, Angebot abgeben | Kunde wird benachrichtigt | |
| A7 | Kunde | Angebot wählen → „Zahlungspflichtig buchen“ | Überall **„Testzahlung“**, Abholcode sichtbar | |
| A8 | Fahrer | Am Abholort → Code eingeben, Fotos | Status „Unterwegs“ | |
| A9 | Fahrer | Am Lieferort | Kunde kann den Übergabecode freigeben | |
| A10 | Kunde | Übergabecode zeigen, Fahrer gibt ihn ein, Fotos | Status „Zugestellt“, Beleg | |
| A11 | beide | Bewerten, Chat, Postfach, Push (wenn eingeschaltet) | | |
| A12 | Inhaber | Konsole: Auftrag, Audit, Statistik | Alles nachvollziehbar | |
| B1 | Fahrer | Absichtlich 3× falscher Abholcode in einem zweiten Auftrag | Sperre | |
| B2 | Inhaber | Konsole → Auftrag → „Fehlversuche zurücksetzen“ bzw. „Neuen Code erzeugen“ (PR #123) | Kunde sieht den neuen Code mit „Code an Verkäufer schicken“ | |
| B3 | Kunde | Auftrag stornieren (dritter Auftrag) | Status „Storniert“; notieren, was mit der Testzahlung passiert (Verhalten bei Storno in diesem Plan nicht geprüft) | |
| B4 | Kunde | Problem melden, Support antwortet | Fall in der Konsole | |

### 12.4 Abbruchkriterien (sofort stoppen, Web-App abschalten wie in 11.3)
- Eine echte Zahlung oder Abbuchung wird angezeigt oder angestoßen.
- Ein Code oder ein Ausweisfoto ist für Unbeteiligte sichtbar.
- Daten eines Teilnehmers erscheinen bei einem anderen.
- SMS gehen an falsche Nummern oder massenhaft raus.
- Der Server ist wiederholt nicht erreichbar.

### 12.5 Nach dem Test
- Ergebnisse in Abschnitt 14 (Fortschrittsprotokoll) eintragen.
- Testaufträge bleiben als Testdaten stehen. Löschen nur mit deiner Freigabe, nie automatisch.

## 13. Hinweistexte (AP3, Entwürfe – nichts davon ist versendet)

Alle Texte sind **Entwürfe**. Versenden darfst nur du. Rechtlich geprüft sind sie nicht. Die Datenschutzhinweise für Testteilnehmer (E-03, P0-07) ersetzen sie nicht.

### 13.1 Teilnehmerinformation (vor der Einladung)
> **BringMove – geschlossener Test**
> Danke, dass du mittestest! Bitte beachte:
> - Das ist ein **Test**. Es fließt **kein echtes Geld**. Alle Zahlungen sind Testzahlungen und werden nicht abgebucht.
> - Die angezeigten Preise sind **noch nicht die endgültigen Preise**. Das spätere Preismodell ist anders.
> - Bitte transportiere im Test **nichts für fremde Personen** und nichts Wertvolles. Nutze Testgegenstände und Adressen, die du mit uns abgesprochen hast.
> - Du registrierst dich mit deiner echten Handynummer und E-Mail-Adresse. Fahrer laden echte Ausweis- und Führerscheinfotos hoch. Wie wir diese Daten verarbeiten, steht in den Datenschutzhinweisen für den Test. [Link/Anhang folgt von dir]
> - Fehler oder Fragen: in der App unter Profil → Hilfe & Support oder an bringmove@gmail.com.
> - Dein Einladungscode bekommst du gesondert. Bitte gib ihn nicht weiter.

### 13.2 Kurzhinweis in der Einladung
> Du bist zum BringMove-Test eingeladen: bringmove.de/app – öffne die Seite auf dem Handy und tippe auf „Zum Home-Bildschirm“. Bei der Registrierung „Du hast einen Einladungscode?“ antippen und deinen Code eingeben. Es werden keine echten Zahlungen ausgeführt.

### 13.3 Hinweis für Fahrer
> Als Fahrer prüfen wir deine Unterlagen von Hand. Die Freigabe kann etwas dauern. Deine Ausweis- und Führerscheinfotos sehen nur berechtigte Mitarbeiter in der Support-Konsole.

**Hinweis zu 13.3:** Die Aussage stimmt erst, wenn PR #116 gemergt und Lücke 1 geschlossen ist (R-02).

## 14. Fortschrittsprotokoll

| Datum | Paket | Erledigt | Geprüft / Tests | Offene Risiken | Nächster Schritt | Commits / PRs |
|---|---|---|---|---|---|---|
| 20.12.2026 | AP0 Bestandsaufnahme | Releaseplan erstellt | `main` `30c2e0f`: Backend 185/185, Typprüfung, Lint, Demo-Build, Klicktests 39/39 | R-01 bis R-06 | AP1 | `f63b369` (Branch `docs/releaseplan-28-12-2026`) |
| 20.12.2026 | AP1 Codesicherheit | F1 behoben (PR #123). R-01 behoben (neuer PR #124) | siehe 14.1 | R-15, R-07, R-08 | Merge-Entscheidung #123, #124 | `c06400b` (#123), `16cdba3` (#124) |
| 20.12.2026 | AP2 Fotoschutz | PR #116 vollständig gegen `main` geprüft, **nichts geändert** | siehe 14.2 | Altbestand (TP-3), Textkonflikt | deine Freigabe zur Konfliktlösung, dann Merge-Entscheidung | – |
| 20.12.2026 | AP3 Pilotvorbereitung | Render-Checkliste, Drehbuch, Hinweistexte (Abschnitte 11–13) | Abgleich mit `render.yaml`, `build-prod.sh`, `server.ts`, `config.ts` | R-16 | deine Punkte E-01 bis E-07 | `4f756c7` |
| 20.12.2026 | PR #116 Konflikt | Merge-Commit `f3da3d4` löst nur `docs/SECURITY.md` | Baum = geprüfte Probe; GitHub-Prüfungen grün; Ablaufprüfung R-01 (14.6) ohne Befund | R-15 | Merge-Entscheidungen | `f3da3d4` (#116) |
| 21.12.2026 | Merges | #116 → `9ab7809`, #124 → `3b07c00`, #123 → `d0537d2` | siehe 14.7: alles grün auf `main` | R-15, E-05 | Deploy-Freigabe (du) | – |
| 21.12.2026 | R-17 Untersuchung | Nachweis auf `main`, Vorschlag (14.9) | Probe `main` + #115: 300/300 | R-17 | Freigabe Umsetzung | `65c205f` |
| 21.12.2026 | R-17 Umsetzung | PR #115 übernommen, Echtgeld-Sperre, Tests | Backend 320/320, Typprüfung, Demo, Lint, Klicktests 41/41, GitHub grün | R-18, R-15 | unabhängige Prüfung | `5d1d746`, `13ecc93` (Draft-PR #126) |
| 21.12.2026 | R-17 Prüfung | Vollständigkeit #115, Sperre, Rollen, Beschlüsse (14.10), **nichts am Code geändert** | Rollenmatrix 8 Zugänge × 7 Routen ohne Befund | R-18, R-19, R-20 | Merge-Entscheidung #126 (du) | – |
| 20.12.2026 | AP4 Gesamtprüfung | Probe `main` + #116 + #123 + #124 (nur lokal, nicht gepusht) | siehe 14.4 | – | nach den echten Merges erneut, dann Deploy-Freigabe | – |

### 14.1 AP1: Codesicherheit

**F1 (PR #123, Commit `c06400b`)**
- Neue Spalte `orders.pickup_code_renewed_at` (Migration `2026-12-20-01-pickup-code-renewed`, nur eine neue leere Spalte, keine Datenänderung).
- Nach „Neuen Code erzeugen“ beim Abholcode liefert `codeVia` den Wert `customer`. Die App zeigt dem Kunden „Code an Verkäufer schicken“ statt „per SMS gesendet“, der Fahrer weiß, dass der Kunde den Code weitergibt.
- „Nur Fehlversuche zurücksetzen“ ändert nichts: Der Verkäufer hat den gültigen Code per SMS.
- **Tests:** Test erweitert, schlägt ohne die Änderung fehl. Backend 191/191, Typprüfung, Demo, App-Lint und Typprüfung ok, Klicktests 40/40, GitHub-Prüfungen grün.

**R-01 (PR #124, Commit `16cdba3`)**
- `orderView` gibt Codes nur noch an den Kunden des Auftrags.
- Mit Test geprüfte Wege für die Rollen Nur lesen, Support, Administration und Inhaber sowie für den Fahrer:
  - `/api/orders/:oid`
  - `/api/staff/orders`, `/api/staff/orders/:oid`
  - `/api/staff/users/:uid`
  - `/api/staff/tickets/:cid`
  - `/api/staff/overview`, `/api/staff/cockpit`
- Datenauskunft und Konsolen-Zusammenfassung enthielten keine Codes.
- `docs/SECURITY.md`: Die falsche Angabe „gehasht“ ist korrigiert.
- **Tests:** Neuer Test `codes-access.test.ts`, schlägt ohne die Änderung fehl. Backend 188/188, Typprüfung, Demo, App ok, Klicktests 39/39, GitHub-Prüfungen grün.
- **Rest:** R-15 (SMS-Postausgang für Inhaber und Administration).

### 14.2 AP2: Prüfung PR #116 (Fotoschutz), Stand `f97edd9`, Basis `eb0ccac`

| Punkt | Befund | Risiko |
|---|---|---|
| Zusammenführen mit `main` (`30c2e0f`) | Code ohne Konflikt. **Ein Textkonflikt** in `docs/SECURITY.md`, Abschnitt „Offen / später“: Die PR-Zeile zu Uploads und die `main`-Zeile zu 2FA/Passkeys müssen beide übernommen werden | gering, nur Doku. Lösung braucht eine Änderung am PR-Branch, deshalb deine Freigabe |
| Tests nach Probe-Merge | Backend 192/192, Typprüfung, Demo, App-Lint und Typprüfung ok, Klicktests 40/40 | – |
| Ablage | `?purpose=document` → `private/<name>` im Ordner `PRIVATE_DIR` (Standard `/var/data/uploads-private`, auf der dauerhaften Disk, nicht statisch ausgeliefert). Start bricht ab, wenn der Ordner in einem öffentlichen Ordner liegt (`files.ts`) | – |
| App | Alle Prüfunterlagen-Uploads senden die Kennzeichnung: Onboarding (Ausweis, Führerschein, Selfie, Gewerbe, Firma), `driver/modes.tsx`, `driver/selfie.tsx`, `TradeInfo.tsx`. Übrige Uploads (Artikel, Abholung, Fälle, Festpreis) bleiben öffentlich | wie bisher (R-09) |
| Altbestand | Vor dem Fotoschutz hochgeladene Prüffotos bleiben im öffentlichen Ordner. Eingereichte sind wie bisher gesperrt, nicht eingereichte bleiben öffentlich (Lücke 1 für den Altbestand) | **offen bis E-05/TP-3** |
| Alte geöffnete App-Tabs | Laden ohne Kennzeichnung hoch, bis `useWebUpdates` neu lädt; dann wie Altbestand | gering |
| Datensicherung | Uploads (öffentlich und privat) sind nicht in der täglichen Sicherung (nur die Datenbank) | P1-01, schon bekannt |

**Ergebnis:** kein kritischer Befund. Der Textkonflikt ist mit deiner Freigabe gelöst: Merge-Commit `f3da3d4` holt `main` in den PR-Branch und löst nur `docs/SECURITY.md` auf (Uploads-Stand aus #116, 2FA/Passkeys aus `main`). Ein reiner Doku-Commit reichte nicht, weil beide Seiten dieselben Nachbarzeilen ändern. Der Baum ist bytegleich mit der geprüften Probe (192/192, 40/40), die Dateiliste des PRs ist unverändert (22 Dateien).

### 14.3 AP3: Pilotvorbereitung
Abschnitte 11 (Render-Checkliste), 12 (Drehbuch) und 13 (Hinweistexte). An Render wurde nichts geändert, nichts wurde versendet.

### 14.4 AP4: Gesamtprüfung
- Lokale Probe: `main` (`30c2e0f`) + #116 (`f97edd9`, Textkonflikt nur lokal gelöst) + #123 (`c06400b`) + #124 (`16cdba3`). Die Probe-Commits existieren nur lokal und werden nicht gepusht.
- **Ergebnis:** Backend 201/201, Typprüfung, Demo-Build, App-Lint und Typprüfung ok, Klicktests 41/41. Die drei PRs vertragen sich untereinander ohne Konflikt.
- Nach den echten Merges läuft die Prüfung auf `main` erneut, erst danach folgt deine Deploy-Freigabe.

### 14.6 Ablaufprüfung nach R-01 (20.12.2026)

**Sehen und Prüfen sind getrennt.** R-01 regelt nur, wer einen Code *sehen* darf (`orderView`). Ob ein eingegebener Code stimmt, prüft der Server immer gegen die Datenbank (`checkCode`), unabhängig davon, wer ihn sehen darf. Einlösen dürfen nur die Fahrer-Routen `confirm-pickup` und `confirm-delivery`.

Geprüft mit einer gezielten Ablaufprüfung gegen die Probe `main` + #116 + #123 + #124. Das Skript liegt nur lokal und wird nicht committet. 26 Prüfpunkte, alle bestanden.

| Rolle | Sieht Abholcode | Sieht Übergabecode | Kann Code einlösen | Ablauf funktioniert |
|---|---|---|---|---|
| Kunde | ja | ja, nach eigener Freigabe am Lieferort | nein (nicht nötig) | ✅ |
| Verkäufer mit Handy (privat oder Marktplatz-Konto) | per SMS, nur an seine Nummer | nein | nein, nennt ihn dem Fahrer | ✅ |
| Verkäufer ohne Handy | vom Kunden („Code an Verkäufer schicken“) | nein | nein | ✅ |
| Fahrer (auch Teamfahrer) | nein, über keine API | nein; Freigabe selbst nicht möglich (403) | ja, wird serverseitig geprüft; falscher Code → `wrong_code` | ✅ |
| Nur lesen, Support | nein (`null`), SMS-Postausgang 403 | nein | nein (403) | ✅ |
| Administration, Inhaber | nein (`null`) über Auftrags-APIs; **ja über den SMS-Postausgang** (R-15) | nein | nein (403) | ✅ |
| Support bei Sperre (PR #123) | sieht den neuen Code nicht, auch nicht in der Antwort | – | nein | ✅ Kunde sieht den neuen Code, Fahrer löst ihn ein |

**Abgedeckt durch die Testsuite:** Teamfahrer (`team.test.ts`) und Transport aus Marktplatz-Kauf (`market.test.ts`: Code-SMS geht an das Verkäuferkonto, Einlösen klappt). Beide bestanden in der Probe (201/201).

**Ergebnis:** Keine legitime Übergabe ist durch R-01 blockiert. Die Sicherheitsregel bleibt unverändert.

### 14.7 Merges 21.12.2026 (Freigabe des Eigentümers, Reihenfolge #116 → #124 → #123)

| Schritt | PR | Vorab-Prüfung gegen aktuellen `main` | Merge-Commit (Squash) | GitHub-Prüfungen danach |
|---|---|---|---|---|
| 1 | #116 Fotoschutz | `clean`. Baum danach = geprüfter PR-Stand `f3da3d4` | `9ab7809` | Backend ✅, App + Demo ✅ |
| 2 | #124 Codes nur für den Kunden | konfliktfrei. Backend 195/195, Typprüfung auf dem Zusammenführungsstand. Baum danach = geprüfter Stand | `3b07c00` | Backend ✅, App + Demo ✅ |
| 3 | #123 Code-Sperre aufheben | konfliktfrei. Baum danach **bytegleich mit der Probe aus 14.4**. Backend 201/201, Typprüfung | `d0537d2` | Backend ✅, App + Demo ✅ |

**Endgültiger `main`:** `d0537d27b16db75e6af272f43c08947b62c73e14`. **Nicht deployt.**

**Volle Prüfkette auf `main` `d0537d2`:**
- Backend 201/201
- Typprüfung, Demo-Build, App-Lint und App-Typprüfung ohne Fehler
- Klicktests 41/41
- Ablaufprüfung nach R-01 (14.6) erneut gegen `main`: 26/26 Prüfpunkte

Alle drei Änderungen funktionieren zusammen.

**Unverändert offen:**
- R-15
- Altbestand der Prüffotos (E-05)
- externe Sicherung (P1-01)
- Überwachung (P1-02)
- Deploy-Freigabe

### 14.8 Deploy-Vorbereitung und offene Risiken (21.12.2026, nur lesend)

Nichts an Render, Daten oder Code geändert.

**Render:** Werteliste, Reihenfolge und Rückweg in 11.4. Neu in der Checkliste: RC-15, RC-16, RN-09, RN-10.

**R-15 – wer sieht welche SMS (Code `d0537d2`):**
- `sendSms` (`messaging.ts:17–45`) speichert **jede** SMS mit Nummer und vollem Text in `sms_outbox`, auch im Betrieb. Einen Löschjob für diese Tabelle gibt es nicht.
- Codes stehen in zwei SMS-Arten:
  - Bestätigungscode der Handynummer (`app.ts:254`), 10 Minuten gültig.
  - Abholcode an Verkäufer mit Handynummer (`orders.ts:302`), gültig bis zur Abholung.
  - Neu erzeugte Abholcodes (Sperre aufgehoben) und Übergabecodes gehen nie per SMS.
- Lesen kann sie nur `GET /api/admin/sms` (`app.ts:769`, letzte 50 Einträge):
  - wer den `ADMIN_KEY` hat;
  - Mitarbeiterkonten mit Rolle **Inhaber** oder **Administration**.
  - Support und Nur lesen bekommen 403 (getestet). Die Konsole zeigt den Postausgang nirgends an, man muss die Adresse kennen.
- Außerhalb der App: wer Zugriff auf die Disk hat (Render-Shell, die Sicherungen in `backups/`), und Brevo selbst speichert die gesendeten SMS (🔍, nicht geprüft).

**Empfehlung für den Pilot (deine Entscheidung, nichts umgesetzt):**
- Organisatorisch, ohne Codeänderung:
  - Während des Pilots nur dein eigenes Konto mit Rolle Inhaber; kein Konto mit Rolle Administration. Prüfen in der Konsole unter Team.
  - `ADMIN_KEY` nicht weitergeben und nicht benutzen (RC-16).
  - 2FA für dein Konto (E-07).
  - Damit sieht nur noch, wer ohnehin alles sieht: du.
- Technisch, später und nur mit deiner Freigabe:
  - Codes im gespeicherten Text im Betrieb unkenntlich machen (z. B. `••••••`). Der Versand bleibt gleich.
  - `/api/admin/sms` im Betrieb abschalten.
  - Löschfrist für `sms_outbox`.

**Altbestand Prüffotos (E-05):**
- Von hier nicht zählbar, denn im Container gibt es keine Betriebsdaten.
- Werkzeug: `docs/sql/altbestand_zaehlen.mjs` und `.sql` aus PR #117 (nicht in `main`).
  - Öffnet die Datenbank nur lesend und führt nur `SELECT` aus. Bei Schreibwörtern bricht es ab.
  - Teil B zählt nur Dateinamen im Upload-Ordner und öffnet keine Datei.
  - Am 21.12. probeweise gegen eine frische Datenbank mit dem Aufbau von `d0537d2` gelaufen: läuft fehlerfrei, alle Zahlen 0.
- Ausführen, mit deiner Zustimmung:
  1. Die beiden Dateien müssen auf den Server. Entweder PR #117 mergen und deployen (eigene Freigabe), oder du legst sie in der Render-Shell selbst an.
  2. Render-Dashboard → Dienst → **Shell** (ob der Starter-Plan die Shell hat: 🔍).
  3. Im Projektordner: `node docs/sql/altbestand_zaehlen.mjs /var/data/bringmove.db /var/data/uploads`
  4. Ausgabe sind nur Zahlen. Bitte schick mir die Zahlen, keine Dateinamen.
- Am besten **vor** dem Pilotstart zählen. #116 schützt nur neue Uploads; alte Dateien in `/var/data/uploads` bleiben öffentlich abrufbar, wenn jemand den Link kennt.

**Gefunden: R-17** (5.1, 2.11). Zahlungslogik, deshalb gemeldet und nicht geändert.

### 14.9 R-17: Testgeld und SEPA-Auszahlung (21.12.2026, nur untersucht, nichts geändert)

**Priorität:** P0 vor dem Deploy (deine Entscheidung vom 21.12.). Leere `SEPA_DEBTOR_IBAN` ist nur Übergangssicherung.

**Abgrenzung: echte Zahlungseingänge und echte Auszahlungen auf `main` `d0537d2`**

| Geldweg | Richtung | Echtes Geld möglich? | Grund |
|---|---|---|---|
| Kundenzahlung Transport | Eingang | **nein** | `payments.ts`: nur Anbieter `test` (setzt `test = 1`, `provider = 'test'`); `stripe` antwortet mit 503, bevor ein Datensatz entsteht; `mollie` fällt hier auf `test` zurück |
| Kundenzahlung Marktplatz, Werbepakete | Eingang | **nein** | nur Testmodus (`marketpay.ts`) |
| Erstattung an Kunden | Ausgang | **nein** | läuft über denselben Testanbieter, bewegt kein Geld |
| Verkäufer-Auszahlung Marktplatz | Ausgang | **nein** | `sellerpay.ts`: Testauszahlung oder 503 (`mollie`); IBAN nur maskiert gespeichert |
| **Fahrer-Auszahlung per SEPA-Datei** | Ausgang | **ja, sobald die Datei bei der Bank hochgeladen wird** | einziger Weg mit echter, vollständiger IBAN (`decrypt` nur in `sepaExport`) |

Echtes Geld kommt also nicht herein, könnte aber über die SEPA-Datei hinausgehen. Diese Datei würde Verdienste aus Testzahlungen enthalten.

**Verknüpfung auf `main`:**
- Bei der Übergabe bucht `bookEarning` (`payouts.ts:37`) den Fahrerverdienst. Ob die Zahlung echt war, prüft niemand.
- `earningCounts` (`refunds.ts:103`) zählt Fahrten mit eingezogener oder erstatteter Zahlung **und** Fahrten ganz ohne Zahlungsdatensatz. Das Feld `payments.test` wird nirgends ausgewertet.
- `requestPayout` legt eine Auszahlung mit Posten an.
- `sepaExport` (`payouts.ts:177`) nimmt **alle** beantragten Auszahlungen. Es prüft nur, ob `SEPA_DEBTOR_IBAN` gesetzt ist.

**Nachweis (lokales Prüfskript, nicht im Repository, nur Testdaten; SEPA-IBAN und Kontoinhaber gesetzt):**

| Fall | `main` `d0537d2` | `main` + PR #115 (lokale Probe) |
|---|---|---|
| A Testzahlung über die echten Funktionen `authorizeOrder`/`captureOrder` | Datei mit Überweisung entsteht | Export 409 `test_payout`, keine Datei |
| A2 dasselbe im Live-Betrieb | – | Antrag schon abgelehnt (400 `test_earnings`) |
| B Altauftrag ohne Zahlungsdatensatz | Datei entsteht | 409, keine Datei |
| C alte Auszahlung direkt in der Datenbank, ohne Posten | Datei entsteht | 409, keine Datei |
| D alte Auszahlung mit Posten „nicht zugeordnet“ | Datei entsteht | 409, keine Datei |
| E Zahlung mit Anbieter `test`, aber `test = 0` | Datei entsteht | 409, keine Datei |
| F Test-Auszahlung von Hand auf „ausgezahlt“ setzen | erlaubt | im Live-Betrieb 409 `blocked`; **außerhalb des Live-Betriebs erlaubt** |
| G Auszahlung schon „in Überweisung“ | wird nicht erneut exportiert | ebenso |
| H volle IBAN in der Auszahlungsliste der Konsole | nein | nein |

**PR #115 („Auszahlungsschutz, Plan 3.4“, `37a35ba`):**
- Lässt sich mit `main` zusammenführen. Es gibt drei Textkonflikte, alle nur Ergänzungen: `CLAUDE.md`, `docs/DECISIONS.md` und `migrations.ts`.
- Lokale Probe ohne Commit: Backend 300/300.
- Einen „Plan v3.3“ habe ich im Repository nicht gefunden. Die PR-Beschreibung nennt „Plan 3.4“.
- Die SEPA-Prüfung hängt nicht von der Konfiguration ab.
  - Jeder Verdienstposten muss zu einer Fahrt mit Grundlage `echt` gehören: `test = 0`, Anbieter nicht `test`, eingezogen, mit Zeitpunkt der Einziehung.
  - Es darf keine nicht zugeordneten Posten geben, und die Summe muss auf den Cent stimmen.
  - Ist eine Auszahlung blockiert, bricht der ganze Export ab.
- Der Guthabenschutz hängt dagegen an `NODE_ENV=production`, ebenso die Sperre „von Hand ausgezahlt“ (Fall F).

**Lösungsvorschlag (noch nicht umgesetzt):**
1. **PR #115 auf aktuellen `main` bringen.** Die drei Konflikte werden gelöst, inhaltlich ändert sich nichts.
2. **Echtgeld-Sperre im Code, nicht in Render:**
   - Eine feste Konstante, z. B. `REAL_PAYOUTS_ENABLED = false` in `payouts.ts`.
   - Solange sie `false` ist, lehnen `createSepaExport` und der alte Pfad `payouts.sepa.xml` jeden Export ab (z. B. 409 `real_payouts_locked`), auch bei gültiger IBAN, gültigem Schlüssel und echter Grundlage.
   - Öffnen nur durch eine Codeänderung mit deiner Freigabe. Das passt zu T-14 (beschlossen 20.12.: echte Zahlungen standardmäßig gesperrt).
3. **Fall F schließen:** Eine beantragte, blockierte Auszahlung kann nie auf „ausgezahlt“ gesetzt werden, auch außerhalb des Live-Betriebs.
4. **Altbestand prüfen, nur lesend, vor dem Deploy:** Zählung auf dem Server:
   - Auszahlungen nach Status;
   - Zahlungen nach Anbieter und `test`;
   - Fahrten ohne Zahlungsdatensatz.

   Liegen alte Auszahlungen auf „beantragt“, blockiert der Schutz sie. Wie sie behandelt werden, z. B. „fehlgeschlagen“, ist eine Datenänderung und deine Entscheidung.

**Betroffene Dateien:**
- aus PR #115: `backend/src/payouts.ts`, `payments.ts`, `config.ts`, `app.ts`, `migrations.ts`, `server.ts`, neu `sepa-crypto.ts`, `backend/console/console.js`, `app/src/app/driver/earnings.tsx`, `app/src/lib/api.ts`, `backend/test/payout-guard.test.ts`, `fixtures.ts`, `flow.test.ts`, `refunds.test.ts`, `backend/.env.example`, `docs/DECISIONS.md`, `docs/SECURITY.md`, `CLAUDE.md`;
- zusätzlich für Punkt 2 und 3: `payouts.ts` und eine neue Testdatei.

**Nachweis-Tests:**
- die 99 Tests aus PR #115;
- die Fälle A bis H oben als feste Tests;
- neu: Export bei geschlossener Code-Sperre abgelehnt, auch mit echter Grundlage, gesetzter IBAN und gültigem Schlüssel;
- neu: „von Hand ausgezahlt“ für blockierte Auszahlungen immer 409;
- dazu die volle Prüfkette.

**Auswirkung auf S1:**
- Im Pilot gibt es nur Testzahlungen. Jeder Fahrerverdienst ist Testgeld.
- Ohne Sperre ist der einzige Schutz eine leere `SEPA_DEBTOR_IBAN` plus Disziplin.
- Mit der Sperre sehen die Testfahrer im Live-Betrieb „Testfahrt, nicht auszahlbar“. Das passt zum Pilot.
- Neue Pflichtwerte entstehen für S1 nicht. `SEPA_EXPORT_KEY` braucht es erst für echte Exporte. Ohne ihn lehnt der Server Exporte ab (409 `key_config`), das ist zusätzlich sicher.
- Der Zeitplan verschiebt sich um die Umsetzung, die Prüfung und deine Merge-Freigabe.

### 14.10 R-17: unabhängige Prüfung von PR #126 (21.12.2026, nur geprüft, am Code nichts geändert)

**Gegenstand:** Draft-PR #126, Branch `fix/r17-auszahlungssperre`, Commits `5d1d746` (PR #115 in `main` übernommen) und `13ecc93` (Echtgeld-Sperre). Basis `main` `d0537d2`. **Nicht gemergt, nicht deployt.**

**1. Vollständigkeit von PR #115**

PR #115 besteht aus einem Commit (`37a35ba`, Basis `bdf67e8`) mit 19 Dateien. Ich habe für jede Datei die geänderten Zeilen aus #115 mit denen im Übernahme-Commit `5d1d746` verglichen. **Alle 19 sind zeilengleich übernommen.** Nichts fehlt, nichts ist doppelt.

| Bereich | Aus #115 | Stand in #126 |
|---|---|---|
| Migrationen (`migrations.ts`) | `2026-12-17-02-sepa-exports`: Tabellen `sepa_exports`, `sepa_export_items` | übernommen; nur die Reihenfolge ist geändert, jetzt hinter `2026-12-20-01` aus `main`. Inhalt gleich |
| Verschlüsselung (`sepa-crypto.ts`, `config.ts`, `server.ts`) | eigener `SEPA_EXPORT_KEY`, `..._PREVIOUS`, Startprüfung, die offene Exporte nicht lesen kann, bricht ab | unverändert übernommen |
| SEPA-Export (`payouts.ts`, `app.ts`) | Prüfregel, Export in einer Transaktion, Datei gespeichert, Abruf, Exportkonflikt | übernommen; **zusätzlich** die Echtgeld-Sperre an drei Stellen |
| Rückerstattungen (`refunds.ts`) | Quellcode unverändert (Beschluss 17.12.) | unverändert; nur Tests angepasst (siehe 4) |
| Auszahlungsstatus (`setPayoutStatus`) | Regeln `export_only`, `not_blocked`, `blocked` (nur Live), `export_conflict`, `expected` | übernommen; **verändert:** `blocked` gilt immer; **neu:** „ausgezahlt“ nur bei offener Sperre |
| Zahlungsgrundlage (`payments.ts`, `domain.ts`) | `paymentBasis` | unverändert übernommen |
| Konsole, App | Anzeige Grundlage, blockiert, Exporte; Hinweis „nicht auszahlbar“ | unverändert übernommen |
| Tests | `payout-guard.test.ts` (99), `fixtures.ts`, Anpassungen `flow`, `refunds` | übernommen; Tests 5, 38, 61 und 5 Stellen in `refunds.test.ts` an die strengere Regel angepasst |
| Doku | `CLAUDE.md`, `DECISIONS.md`, `SECURITY.md` | übernommen; die Konflikte sind so gelöst, dass beide Seiten erhalten sind |

**Bewusst nicht übernommen:** nichts. **Verändert:** nur die Regel `blocked` (gilt jetzt immer). `main` hat seit der Basis von #115 (`bdf67e8`) weder `payouts.ts` noch `payments.ts` oder `refunds.ts` geändert. Es gibt also keine stillen Wechselwirkungen in der Zahlungslogik.

**2. Sicherheitsprüfung R-17**

- **Sperre:** `realPayouts = { open: false }` in `payouts.ts`. Sie wird an vier Stellen geprüft:
  - `createSepaExport`, neuer Weg;
  - `buildXml`, zweite Absicherung für jeden künftigen Aufrufer;
  - `fetchSepaExport`, Abruf gespeicherter Dateien;
  - `setPayoutStatus` → „ausgezahlt“.
- **Rollen:** Lokale Rollenprüfung mit 8 Zugängen auf 7 Routen. Sie liegt nur im Scratchpad und ist nicht im PR.

  | Route | ohne Anmeldung | Kunde, Fahrer | Nur lesen, Support | Administration, Inhaber, Admin-Schlüssel |
  |---|---|---|---|---|
  | `POST …/payouts/:id/paid` | 401 | 403 | 403 | **409 `real_payouts_locked`** |
  | `POST /admin/sepa-exports` | 401 | 403 | 403 | **409 `real_payouts_locked`** |
  | `GET /admin/payouts.sepa.xml` (alter Weg) | 401 | 403 | 403 | **409 `real_payouts_locked`** |
  | `GET /admin/sepa-exports/:id.xml` (gespeicherte Datei) | 401 | 403 | 403 | **409 `real_payouts_locked`**, Abrufzähler bleibt 0 |
  | `POST …/payouts/:id/processing` | 401 | 403 | 403 | 409 `export_only` |
  | `GET /admin/payouts`, `GET /admin/sepa-exports` (nur Liste) | 401 | 403 | 403 | 200 (ohne volle IBAN) |

  Keine Antwort enthielt Überweisungsdaten. Auszahlungen und Exporte waren nach dem Lauf unverändert.
- **Altbestand und widersprüchliche Kennzeichen:** In `r17-sperre.test.ts` (U3–U9) blockiert:
  - Fahrten ohne Zahlungsdatensatz;
  - Auszahlungen ohne Posten;
  - nicht zugeordnete Posten;
  - Posten zu Testfahrten;
  - Anbieter `test` mit `test = 0`;
  - `test = 1` mit anderem Anbieter;
  - nach einem Export von Hand auf „beantragt“ zurückgesetzt (`export_conflict`).

  „In Überweisung“ und „ausgezahlt“ aus dem Altbestand werden nie erneut exportiert.
- **Manuelle Statuswechsel:**
  - „ausgezahlt“ ist bei geschlossener Sperre immer abgelehnt (S6, S7), für echte, Test- und laufende Altauszahlungen.
  - „in Überweisung“ von Hand ist immer abgelehnt (`export_only`).
  - Erlaubt bleibt nur „fehlgeschlagen“ für blockierte Auszahlungen. Dabei bewegt sich kein Geld.
- **Umgebungsvariablen:** Keine Variable öffnet die Sperre. Test S1 startet einen eigenen Server-Prozess mit Live-Werten, IBAN, Schlüssel, `PAYMENT_PROVIDER=mollie` und erfundenen Freischalt-Variablen; die Sperre bleibt zu. Test S2 sucht im Quellcode und findet keine Zuweisung außer der Deklaration; `config.ts` kennt die Sperre nicht. Im Quellcode gibt es weder `eval` noch `new Function` noch einen Kindprozess, über den sie zur Laufzeit geöffnet werden könnte.
- **Öffnen nur durch Codeänderung:** Technisch heißt das: Änderung von `payouts.ts`, Merge nach `main` und Deploy (`autoDeploy: false`, Deploy nur durch dich). **Lücke R-19:** Ob `main` auf GitHub geschützt ist, konnte ich nicht prüfen (keine Berechtigung). Rulesets gibt es keine, `CODEOWNERS` auch nicht. Wer direkt nach `main` schreiben darf, könnte die Zeile ändern. Empfehlung: Schutz für `main` (nur per PR mit deiner Zustimmung).

**3. Fahreroberfläche im S1-Pilot (R-18, Vorschlag, nichts geändert)**

**Korrektur meiner Aussage vom 21.12.:** Ich hatte gesagt, Fahrer könnten im Pilot Auszahlungen beantragen. Das stimmt nicht: `render.yaml` setzt `NODE_ENV=production`, damit greift der Guthabenschutz. Fahrer sehen 0,00 € verfügbar, und ein Antrag aus Testgeld wird mit 400 `test_earnings` abgelehnt.

Heute sehen Testfahrer:
- „Verfügbares Guthaben 0,00 €“;
- „Testzahlung: X € stammen aus Testfahrten … nicht auszahlbar“;
- darunter „Auszahlungen ab 10,00 € möglich“ und den ausgegrauten Knopf „Jetzt auszahlen“;
- bei jeder Fahrt „nicht auszahlbar“.

Der Hinweis auf den Mindestbetrag führt in die Irre. Die Echtgeld-Sperre selbst ist nirgends zu sehen. Mit echtem Verdienst könnte ein Fahrer bei geschlossener Sperre sogar einen Antrag stellen, der nie ausgeführt wird, und bekäme die Meldung „in 1–2 Werktagen auf deinem Konto“.

Vorschlag zur Entscheidung:
1. **Server:** `earningsOverview` meldet zusätzlich `payoutsOpen: realPayouts.open`.
2. **App:** Bei geschlossener Sperre erscheint im Guthaben-Block der Hinweis „**Testphase – Auszahlungen sind derzeit nicht möglich.** Dein Verdienst aus Testfahrten wird nicht ausgezahlt.“ Statt „Jetzt auszahlen“ steht „Auszahlung nicht möglich“ (ausgegraut), und der Hinweis „Auszahlungen ab … möglich“ entfällt. Unter „Bankkonto verbinden“: „Im Test nicht nötig.“
3. **Server, optional:** Bei geschlossener Sperre wird schon der Antrag abgelehnt (409 `real_payouts_locked`), damit keine Anträge liegen bleiben. Das wäre eine Änderung an der Zahlungslogik und braucht dein Ja.
4. Konsole: ein Hinweis „Echtgeld-Sperre aktiv“ bei Auszahlungen und SEPA-Export. Heute erscheint die Meldung erst beim Klick.

**4. Abgleich mit den Beschlüssen vom 17.12. (`docs/DECISIONS.md`)**

| Beschluss | Umsetzung in #126 | Ergebnis |
|---|---|---|
| Variante B (nur `echt` auszahlbar im Live-Betrieb) | unverändert | ✅ |
| Testphase ohne reguläre Aufträge mit echtem Transport | Sperre verhindert jede Auszahlung über die App | ✅, strenger |
| SEPA-Prüfregel immer aktiv | unverändert, davor zusätzlich die Sperre | ✅ |
| Mollie: `test = 1` im Testmodus | unverändert (Mollie nicht angebunden) | ✅ |
| Verhältnis zu Plan A | `refunds.ts` unverändert | ✅ |
| S-1 Variante a (`SEPA_EXPORT_KEY`), Punkt 8 „alle bisherigen Tests bleiben“ | Kein Test gelöscht. **Abweichung:** Tests 5, 38 und 61 sowie 5 Stellen in `refunds.test.ts` erwarten jetzt die strengere Regel. „Ausgezahlt“ wird dort für Testdaten direkt in der Datenbank nachgestellt | ⚠️ dokumentiert |

**Abweichung beim manuellen Statuswechsel:** Bisher konnte man eine blockierte Auszahlung außerhalb des Live-Betriebs (Entwicklung) von Hand auf „ausgezahlt“ setzen (#115, Test 61: 200). Jetzt gilt immer 409 `blocked` (Test U10). Grundlage ist deine Vorgabe vom 21.12.: „Verhindern, dass blockierte Auszahlungen manuell auf ‚ausgezahlt‘ gesetzt werden“. Eingetragen ist sie als neue Zeile vom 21.12.2026 in `DECISIONS.md` auf dem Branch von #126.

**Keine echte Auszahlung freigegeben:** `realPayouts.open` ist im Code `false`, und kein Test öffnet die Sperre außerhalb der eigenen Testdatei. Marktplatz-Auszahlungen an Verkäufer laufen über `sellerpay.ts`: Testanbieter oder Mollie, Mollie lehnt mit 503 ab. Diesen Weg deckt die Sperre **nicht** ab (R-20). Wird Mollie angebunden, muss die Sperre auch dort greifen.

**5. Weitere Befunde**

- **`docs/SECURITY.md`** beschreibt im Verfahren für gestörte Exporte, dass man Auszahlungen über die Konsole auf „ausgezahlt“ setzt. Bei geschlossener Sperre geht das nicht. Ein Hinweis auf die Sperre fehlt dort. Vorschlag: einen Satz ergänzen, in PR #126, mit deinem Ja.
- **R-20:** Die Sperre gilt nur für Fahrer-Auszahlungen (SEPA). Marktplatz-Auszahlungen an Verkäufer (`sellerpay.ts`) haben heute keinen echten Weg; bei Anbindung von Mollie berücksichtigen.
- **Datenbankzugriff:** Wer Zugriff auf den Server hat, kann die Datenbank direkt ändern. Dagegen hilft keine Sperre im Code.
- **Vor dem Deploy:** Auszahlungen und Zahlungen auf dem Server nur lesend zählen. Die Sperre verändert keine Altdaten; alte beantragte Auszahlungen bleiben liegen.

**Ergebnis:** Fachlich fehlt nichts aus #115. Die Sperre schließt beide Exportwege, den Abruf gespeicherter Dateien und den Weg „ausgezahlt“ von Hand, für alle Rollen und unabhängig von Render. Offen sind R-15, R-18 (Anzeige für Fahrer), R-19 (Schutz für `main`), R-20 (Marktplatz) und ein Satz in `SECURITY.md`. Aus meiner Sicht spricht nichts gegen einen Merge von #126. Die Entscheidung liegt bei dir.

### 14.5 Noch von dir zu erledigen (Stand 21.12.2026)
1. **Merge-Entscheidung für PR #126 (R-17, Prüfbericht 14.10)**, erst dann die **Deploy-Freigabe** (Render-Checkliste 11.1, 11.2 und 11.4). Merges von #116, #124, #123 sind erledigt.
2. E-01: SMS-Guthaben bei Brevo.
3. E-02: Render-Werte nach Checkliste 11.1 und 11.4, mit Deploy-Freigabe. Neu: `SEPA_DEBTOR_IBAN`/`SEPA_DEBTOR_NAME` nicht setzen (RC-15).
4. E-03: Brevo-AVV und Datenschutzhinweise für Testteilnehmer.
5. E-04: Impressum online prüfen.
6. E-05: Altbestand der Prüffotos zählen (Anleitung 14.8; dafür PR #117 mergen oder die Dateien selbst anlegen).
7. E-06: zwei Handys und Testteilnehmer, Einladungscode.
8. E-07: 2FA für deinen Konsolen-Zugang.
9. Entscheidung, ob S2 angestrebt wird (O-23).
10. Entscheidung zu R-15 (SMS-Postausgang), mindestens die organisatorische Begrenzung aus 14.8.
11. Entscheidung zum Releaseplan-PR (nur dieses Dokument).
12. Entscheidung zur Anzeige für Fahrer in der Testphase (R-18, Vorschlag in 14.10).
13. Entscheidung, ob PR #115 geschlossen wird (durch #126 ersetzt).
14. Empfohlen: `main` auf GitHub schützen (Änderungen nur über PR mit deinem Ja), damit die Echtgeld-Sperre nur über eine freigegebene Codeänderung geöffnet werden kann (R-19).
15. Entscheidung über einen Satz zur Echtgeld-Sperre in `docs/SECURITY.md` (in PR #126, 14.10).
