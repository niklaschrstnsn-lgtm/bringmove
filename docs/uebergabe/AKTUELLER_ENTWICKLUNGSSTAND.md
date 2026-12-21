# BringMove – Aktueller Entwicklungsstand

**Stand:** 21.12.2026, abgeglichen mit GitHub. Zeichen wie in `MASTER_UEBERGABE_CHATGPT.md`, Abschnitt 1:
- [B] beschlossen;
- [U] umgesetzt auf `main`;
- [G] geprüft;
- [O] offen;
- [V] nur vorgeschlagen;
- [?] ungeprüft.

## 1. Technische Architektur

| Teil | Technik | Ort |
|---|---|---|
| App (Kunde, Fahrer, Unternehmen, Marktplatz) | Expo SDK 58, Expo Router, TypeScript, React Compiler; heute als **Web-App** ausgeliefert | `app/` |
| Backend (API) | Node 22 mit `--experimental-strip-types`, Fastify, SQLite über `node:sqlite` | `backend/src/` (Routen in `app.ts`) |
| Datenbank | **eine SQLite-Datei** auf der Render-Festplatte (`/var/data/bringmove.db`); Schemaänderungen nur als neuer Eintrag am Ende von `backend/src/migrations.ts` | – |
| Uploads (Fotos) | Render-Festplatte `/var/data/uploads`; Prüfunterlagen seit #116 in einem privaten Ordner | – |
| Support-Konsole | eigene Weboberfläche `/console/`, Rollen Inhaber > Administration > Support > Nur lesen; 2FA und Passkeys | `backend/console/`, `backend/src/staff.ts` |
| Website | statische Seiten, Warteliste | `website/` |
| Browser-Demo | Backend als Browser-Paket, für Klicktests und Vorführungen | `backend/demo/`, `demo/` |
| Klicktests | Playwright gegen Demo und Konsole | `e2e/` |
| Sprachassistent „Jarvis“ | nur für den Inhaber, in der Konsole; liest nur | `jarvis/`, `backend/src/jarvis.ts` |
| KI-Prototyp | **nicht auf `main`**, eigener Branch | `prototype/all-in-one` |

### Hosting auf Render

Laut `render.yaml` [U]:
- ein Web-Dienst `bringmove` in der Region Frankfurt (EU), Plan `starter`;
- 1 GB dauerhafte Festplatte;
- `autoDeploy: false`, also jeder Deploy von Hand durch den Eigentümer;
- `NODE_ENV=production`;
- `LAUNCH_MODE=waitlist`: Die Website bleibt im Vorstart.
- Die App läuft unter `/app`, wenn im Dashboard `WEBAPP_DIR` gesetzt ist.
- Die Registrierung braucht einen Einladungscode (`BETA_CODE`, nur im Dashboard, nie im Chat).
- Geheime Werte werden von Render erzeugt oder vom Eigentümer im Dashboard eingetragen.
- Ob alle Werte im Dashboard stimmen, ist [?]. Die Checkliste dazu steht im Releaseplan, Abschnitte 11.1 und 11.4 (PR #125).

### Drittanbieter

| Dienst | Zweck | Stand |
|---|---|---|
| Brevo | E-Mail (läuft laut Doku) und SMS (eingebaut, Guthaben fehlt laut Doku) | [?] Live; AVV mit Brevo offen (E-03) |
| one.com | Domain, DNS | [?] |
| ElevenLabs | Stimme für Jarvis (nur Inhaber) | Schlüssel nur in Render [?] |
| Zahlungsanbieter | **keiner angebunden**; Standard „Testzahlung“ | [U] |
| Google-Anmeldung | optional, `GOOGLE_CLIENT_ID` | [?] |

## 2. Funktionsumfang auf `main` (`d0537d2`)

Alles im Testmodus, keine echten Zahlungen.

| Bereich | Stand |
|---|---|
| Registrierung, Anmeldung, Rollen (Kunde, Fahrer, Unternehmen mit Team) | [U] [G] |
| Transport anfragen, Angebote, Festpreis-Angebote, Buchung, Abholung und Übergabe mit Codes und Fotos | [U] [G] |
| Codes: Abhol- und Übergabecode, nur für den Kunden sichtbar (#124); Sperre nach Fehlversuchen, Entsperren durch den Support (#123) | [U] [G] seit 21.12. |
| Chat, Benachrichtigungen, Web-Push, Sammel-E-Mails | [U] [G] |
| Marktplatz: Inserate, Kauf, Plattformzahlung im Testmodus, Händler, Werbung für Inserate | [U] [G] |
| Fahrer-Verdienst, Auszahlungskonto (IBAN verschlüsselt), Auszahlung per SEPA-Datei | [U]; **R-17 offen auf `main`**, siehe Abschnitt 5 |
| Erstattungen nach Plan A, Rückforderungen an Fahrer mit Stellungnahme | [U] [G] |
| Fotoschutz für **neue** Prüfunterlagen (privater Ordner, Ausgabe nur in der Konsole) | [U] [G] seit 21.12.; **Altbestand offen** |
| Support-Konsole mit Audit, 2FA, Passkeys, Cockpit, Jarvis | [U] [G] |
| Gebühren im Code | noch **altes Modell**: 10 % Provision und 2 € Servicepauschale. Beschlossen ist das 8-%-Modell, die Umstellung ist offen (D-4) [O] |
| Native Apps (Android/iOS) | **nie gebaut, nie auf echten Geräten getestet**; nur Web [O] |
| BringMove-KI in der echten App | **nicht vorhanden** [O] |

## 3. GitHub-Stand

### 3.1 `main`

- `d0537d27b16db75e6af272f43c08947b62c73e14`. Die letzten Merges, alle per Squash mit Ja des Eigentümers am 21.12.2026:

| PR | Inhalt | Merge-Commit |
|---|---|---|
| #116 | Fotoschutz P1 (nur neue Uploads) | `9ab7809` |
| #124 | Auftragscodes nur für den Kunden (R-01) | `3b07c00` |
| #123 | Support hebt Code-Sperre auf | `d0537d2` |

- Davor (19.12.): #119 und #122 (Jarvis), #120 (Passkeys).

### 3.2 Offene Pull Requests (Stand 21.12.2026)

| PR | Titel (gekürzt) | Branch, Kopf | Status | Bedeutung |
|---|---|---|---|---|
| **#126** | R-17: Echtgeld-Sperre für Auszahlungen (übernimmt PR #115) | `fix/r17-auszahlungssperre`, `13ecc93` | **Draft, nicht gemergt**; GitHub-Prüfungen grün | **P0 vor dem Deploy.** Merge-Entscheidung beim Eigentümer |
| **#125** | docs: Releaseplan S1-Pilot 28.12.2026 | `docs/releaseplan-28-12-2026`, `2791cee` | **Draft, nicht gemergt**; GitHub-Prüfungen grün; enthält nur `docs/uebergabe/BRINGMOVE_RELEASEPLAN_28_12_2026.md` | zentrale Pilot-Planung, Prüfberichte (Abschnitt 14) |
| #121 | Website: neue Ausrichtung, `/partner/`, Warteliste für Monteure und Geschäfte | `website/aktueller-stand`, `9105570` | offen | P2, Entscheidung beim Eigentümer |
| #118 | Doku: KI bucht und schreibt nur mit Einverständnis | `docs/ki-einverstaendnis`, `25db0f1` | offen; „nicht mergen ohne Freigabe“ | KI-Regel D-1 als Doku |
| #117 | Doku: Löschregeln Prüfunterlagen und Zählabfrage für den Altbestand (nur lesen) | `claude/loeschregeln-uebersicht-1797507102`, `e306ea2` | offen | enthält das Zählskript für E-05 |
| #115 | Auszahlungsschutz (Plan „3.4“) | `fix/payout-guard`, `37a35ba` | offen; **durch #126 ersetzt**; schließen nur mit Ja | – |

Geschlossen, nicht gemergt: #103 („Freunde werben Freunde“, vorbereitet, standardmäßig aus).

### 3.3 Wichtige Branches (ohne offene PRs)

| Branch | Kopf | Inhalt |
|---|---|---|
| `wip/prototyp-ki-einverstaendnis` | `0b3c6c5` | KI-Arbeitsstand: Übergabe KI, Testkatalog **Fassung 12**, Anbieteranfragen **Fassung 6**, Anwaltsunterlage, Entwürfe AGB und Datenschutz. **Nie nach `main`** ohne Codewort und Ja |
| `prototype/all-in-one` | `486e123` | klickbarer KI-Prototyp (Stufe A fertig) |
| `feature/support-code-entsperren` | `c06400b` | Quelle von #123 (gemergt) |
| `fix/codes-nur-fuer-beteiligte` | `16cdba3` | Quelle von #124 (gemergt) |
| `ccr-40f275e1-w3msi0` | `f3da3d4` | Quelle von #116 (gemergt) |

Insgesamt gibt es 43 Branches, die meisten sind ältere Feature- und Website-Branches. Aufräumen ist nicht beauftragt [O].

## 4. Letzte verifizierte Testergebnisse

| Stand | Ergebnis | Datum |
|---|---|---|
| `main` `d0537d2` | Backend 201/201, Typprüfung, Demo-Build, App-Lint, App-Typprüfung, Klicktests 41/41 grün; Ablaufprüfung nach R-01 26/26 | 21.12.2026 [G] |
| PR #126 `13ecc93` | Backend **320/320**, davon 20 neue Tests in `backend/test/r17-sperre.test.ts`; Typprüfung, Demo-Build, App-Lint, App-Typprüfung, Klicktests **41/41**; GitHub-Prüfungen grün | 21.12.2026 [G] |
| PR #126, unabhängige Prüfung | Alle 19 Dateien aus #115 zeilengleich übernommen. Rollenmatrix mit 8 Zugängen und 7 Routen ohne Befund (lokal, nicht im PR). Gegenproben: Wird die Sperre entfernt oder abgeschwächt, schlagen Tests fehl | 21.12.2026 [G], Bericht im Releaseplan 14.10 |
| PR #125 `2791cee` | GitHub-Prüfungen grün (reine Doku) | 21.12.2026 [G] |
| Echte Geräte, Live-Server | **nie getestet** | [O] |

Bekannt: Ein Werbe-Test in `backend/test/listing.test.ts` hängt selten von der Uhrzeit ab und schlägt dann einmal fehl. Ein erneuter Lauf genügt.

Prüfkette vor jeder Änderung (aus `CLAUDE.md`):

```bash
cd backend && npm test && npm run typecheck
cd app && npm run lint && npm run typecheck
cd backend && node demo/build.mjs /tmp/x.js
cd e2e && npm run e2e -- --trace off
```

## 5. R-17 im Detail (P0)

- **Problem auf `main` `d0537d2`:**
  - Fahrer bekommen auch bei einer Testzahlung Verdienst gebucht.
  - Mit gesetzter `SEPA_DEBTOR_IBAN` und `SEPA_DEBTOR_NAME` erzeugt `GET /api/admin/payouts.sepa.xml` daraus eine **echte SEPA-Überweisungsdatei**.
  - Geld fließt erst, wenn jemand die Datei bei der Bank hochlädt.
  - Nachgewiesen am 21.12.2026 [G].
- **Übergangssicherung:** `SEPA_DEBTOR_IBAN` und `SEPA_DEBTOR_NAME` in Render **nicht setzen**. Dann lehnt der Export ab. Das ist nur organisatorisch.
- **Dauerhafte Lösung in PR #126** [U im Branch, nicht auf `main`]:
  1. PR #115 (Auszahlungsschutz) ist vollständig übernommen:
     - Zahlungsgrundlage je Fahrt (`echt`, `test`, `offen`, `ohne`, `unklar`);
     - SEPA-Prüfregel;
     - SEPA-Dateien gespeichert und mit eigenem Schlüssel `SEPA_EXPORT_KEY` verschlüsselt;
     - Migration `2026-12-17-02-sepa-exports`.
  2. **Echtgeld-Sperre im Code:** `realPayouts = { open: false }` in `backend/src/payouts.ts`.
     - Ohne Umgebungsvariable, Render kann sie nicht öffnen.
     - Geschlossen gilt 409 `real_payouts_locked` mit Audit-Eintrag für: SEPA-Export erstellen (neuer und alter Weg), gespeicherte SEPA-Datei abrufen, Status „ausgezahlt“ setzen.
     - Öffnen nur per Codeänderung mit ausdrücklicher Freigabe des Eigentümers.
  3. Eine blockierte Auszahlung kann **nie** von Hand auf „ausgezahlt“ gesetzt werden, auch außerhalb des Live-Betriebs.
  4. Bestehende Auszahlungsdatensätze werden nicht verändert.
- **Abweichung von den Beschlüssen vom 17.12.:** Drei Tests aus #115 und fünf Stellen in `refunds.test.ts` erwarten jetzt die strengere Regel. Kein Test ist gelöscht. Dokumentiert im Releaseplan 14.10 und in `docs/DECISIONS.md` (neue Zeile vom 21.12.2026 im Branch von #126).
- **Restrisiken:** siehe `ENTSCHEIDUNGEN_UND_SICHERHEIT.md` (R-18 bis R-20).

## 6. Wo die Planung liegt

| Dokument | Ort | Stand |
|---|---|---|
| Releaseplan S1 bis 28.12.2026 | Branch `docs/releaseplan-28-12-2026` (PR #125) | aktuell, mit Fortschrittsprotokoll und Prüfberichten 14.1–14.10 |
| Produktkonzept Fassung 4.3.3 | **nicht im Repository** | vom Eigentümer am 20.12. als Planungsgrundlage abgeschlossen |
| Gesamtplan All-in-One | `docs/ALL_IN_ONE_*.md` auf `main` | 17.12., führend nach Beschluss; spätere Beschlüsse gehen vor |
| Masterplan | `docs/MASTERPLAN.md` | 06.12., teils überholt |
| KI-Unterlagen | Branch `wip/prototyp-ki-einverstaendnis`, `docs/uebergabe/` | Testkatalog Fassung 12, Anfragen Fassung 6 |
| Anwaltliche Gesamtprüfung | Branch `wip/prototyp-ki-einverstaendnis`, `docs/recht/ANWALTLICHE_GESAMTPRUEFUNG_BRINGMOVE.md` | Unterlage für den Anwalt, keine rechtliche Freigabe |
| Sicherheit | `docs/SECURITY.md`, `docs/FOTOSCHUTZ_ANALYSE.md`, `docs/DATENSICHERUNG_PLAN.md` | auf `main` |
