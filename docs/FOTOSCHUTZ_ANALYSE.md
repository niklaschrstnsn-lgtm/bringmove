# Sicherheitsanalyse: Ausweis- und Selfie-Fotos (17.12.2026)

Analyse und Plan vom 17.12.2026. **Priorität 1 ist umgesetzt (Abschnitt 10, eigener PR, noch nicht gemergt).** Priorität 2 ist geplant (Abschnitt 11), der Migrationsplan für vorhandene Fotos steht in Abschnitt 12.
Zusammen mit `docs/DATENSICHERUNG_PLAN.md` bildet dieses Dokument das Sicherheitskonzept für Daten und Fotos.

**Zeichen:** ✔ = im Code gelesen **und** mit einem lokalen Test-Server nachgeprüft (Scratchpad, frische Test-Datenbank, keine echten Daten). 📖 = im Code gelesen, nicht eigens getestet. ? = nur im Render-Dashboard oder beim Anwalt zu klären.

## Kurzfassung

- **Besser als im Datensicherungs-Plan beschrieben:** Fertig eingereichte Prüfunterlagen (Ausweis, Führerschein, Selfie, Gewerbenachweis) sind **schon gesperrt**. Unter `/uploads/…` antwortet der Server mit 404. Die Konsole lädt sie nur angemeldet, ab der Rolle Administration. Die Aussage in `DATENSICHERUNG_PLAN.md` Abschnitt 6 war zu grob und ist korrigiert.
- **Lücke 1 (wichtigste):** Zwischen Hochladen und Absenden der Fahrer-Anmeldung ist ein Ausweisfoto **öffentlich** abrufbar. Bricht jemand die Anmeldung ab, bleibt es das **dauerhaft**.
- **Lücke 2:** „Konto löschen“ entfernt Ausweis- und Selfie-Fotos **nicht**. Das widerspricht dem Entwurf der Datenschutzerklärung.
- **Lücke 3:** Abgelehnte Fahrer und alte Live-Selfies werden nie gelöscht.
- **Lücke 4:** Die Fotos liegen unverschlüsselt im selben Ordner wie die öffentlichen Fotos. Ein Konfigurationsfehler würde sie sofort freilegen, eine Sicherung enthielte sie im Klartext.
- **Aufwand bis „startklar“ (Priorität 1):** etwa 1 Arbeitstag, ohne Kosten.

## 1. Welche Dateien und Endpunkte ermöglichen den Zugriff?

| Stelle | Was passiert | Zugriff |
|---|---|---|
| `backend/src/app.ts` `POST /api/uploads` | Jedes Foto (auch Ausweis/Selfie) landet als `<32 Hex-Zeichen>.<Endung>` in `UPLOAD_DIR` (`/var/data/uploads`). Metadaten werden entfernt (`images.ts`). Antwort: `{id, url}` | nur angemeldet, eigenes Konto |
| `backend/src/app.ts` `app.register(staticFiles, … prefix: '/uploads/')` | liefert **den ganzen Ordner** öffentlich aus | jeder |
| `backend/src/staff.ts` `isPrivateUpload` + `onRequest`-Sperre | blockiert `/uploads/<datei>`, sobald die Datei in `driver_documents` steht → 404 | – |
| `backend/src/documents.ts` `addDocument` | ordnet ein Foto als Prüfunterlage zu (`id_front`, `id_back`, `license_front`, `license_back`, `selfie`, `trade_license`) | – |
| Zuordnung passiert in: `POST /api/driver/onboarding`, `POST /api/driver/selfie`, `POST /api/driver/trade` (`trade.ts`), `PATCH /api/driver/modes` (Führerschein), `POST /api/me/identity` (alt, von der App nicht mehr genutzt) | **erst beim Absenden** | – |
| `backend/src/staff.ts` `GET /api/staff/users/:uid/documents` | Liste der Unterlagen, schreibt „Prüfunterlagen angesehen“ ins Audit-Protokoll | Recht `documents.read` |
| `backend/src/staff.ts` `GET /api/staff/files/:upid` | liefert die Datei mit `cache-control: no-store` | Recht `documents.read` |
| `backend/console/console.js` `documentsCard`, `selfieCompare` | holt die Datei mit Anmeldung (`Authorization`-Kopfzeile) und zeigt sie nur als Bild im Speicher (`blob:`) | Konsole |
| `backend/src/documents.ts` `driverDocuments` | würde öffentliche `/uploads/`-Links bauen, wird aber nirgends benutzt (toter Code) | – |
| `backend/src/privacy.ts` (Datenauskunft) | nennt nur Art und Datum der Unterlagen, keine Links | eigenes Konto |
| `backend/src/backup.ts` | Datenbank-Sicherung enthält nur Dateinamen, keine Bilder | Server |

## 2. Können nicht angemeldete Personen die Bilder abrufen?

**Eingereichte Unterlagen: nein** ✔. Getestet wurde, ob die Sperre mit veränderten Adressen umgangen werden kann:

| Anfrage | Ergebnis |
|---|---|
| `/uploads/<datei>`, mit `?x=1`, mit `#a`, per `HEAD` | 404 |
| `/uploads/./<datei>`, `/uploads/x/../<datei>`, `/x/../uploads/<datei>` | 404 |
| URL-kodiert (`%61…`, doppelt `%2561…`, `/uploads%2f…`) | 404 |
| Groß-/Kleinschreibung (`/UPLOADS/`, `/Uploads/`, Dateiname groß) | 404 |
| `/uploads//<datei>` | 500 (kein Foto, aber falsche Fehlerart → sollte 403/404 sein) |
| `/api/staff/files/<id>` ohne Anmeldung | 401 |

**Lücke 1 – Zeitfenster vor dem Absenden: ja** ✔.
- Ein hochgeladenes, noch nicht zugeordnetes Foto antwortet mit **200**.
- In der Fahrer-Anmeldung (`app/src/app/driver/onboarding.tsx`) wird jedes Foto sofort beim Aufnehmen hochgeladen. Die Zuordnung passiert erst beim letzten Schritt.
- Bricht jemand vorher ab, bleibt das Ausweisfoto **für immer** öffentlich. Es gibt keine Aufräumaufgabe für verwaiste Fotos.

**Einordnung:** Den Link bekommt nur das Gerät der hochladenden Person, und erraten lässt er sich nicht (128 Bit Zufall). Das Risiko ist also mittel, nicht akut. Aber jeder, der den Link irgendwo sieht (Browserverlauf, Entwicklungs-Log, geteiltes Gerät), sieht den Ausweis, ohne zeitliche Grenze.

## 3. Wer hat welche Zugriffsmöglichkeiten?

| Wer | Eigene Prüfunterlagen | Fremde Prüfunterlagen | Anmerkung |
|---|---|---|---|
| Gast (nicht angemeldet) | – | nein ✔ | außer Lücke 1 (Link nötig) |
| Kunde | – | nein ✔ | kann fremde Upload-IDs nicht verwenden (Besitz wird geprüft) |
| Fahrer / Unternehmen | sieht nur die lokale Vorschau beim Aufnehmen; später nicht mehr abrufbar | nein ✔ | Datenauskunft nennt Art + Datum |
| Teamfahrer | wie Fahrer | nein, auch nicht die der Firma 📖 | |
| Konsole „Nur lesen“ / „Support“ | – | nein ✔ (kein `documents.read`) | sehen Status (z. B. „Selfie in Prüfung“), keine Bilder |
| Konsole „Administration“ / „Inhaber“ | – | **ja**, jede Datei per Upload-ID 📖 | Audit nur beim Öffnen der Liste, nicht je Datei; Zwei-Faktor ist nicht Pflicht |
| `ADMIN_KEY` (Kopfzeile `x-admin-key`) | – | **ja**, volle Inhaber-Rechte 📖 | im Audit nur als „Admin-Schlüssel“, ohne Person |
| Gelöschtes Konto | – | Team sieht die Unterlagen **weiter** ✔ | siehe Lücke 2 |
| Wer Zugang zum Render-Konto hat (Shell, Festplatte) | – | ja, alle Dateien im Klartext ? | Schutz nur über das Render-Konto (2FA dort einschalten ?) |

**Lücke 2** ✔: Nach `DELETE /api/me` stehen die Unterlagen noch in `driver_documents`, und die Datei liegt noch auf der Festplatte. Der Entwurf der Datenschutzerklärung sagt aber: „Nach Löschung des Kontos werden alle Prüfunterlagen gelöscht.“

**Lücke 3** 📖: `cleanupDocuments` löscht Ausweis-Rückseite und Führerschein nur bei **freigegebenen** Fahrern. Bei Abgelehnten und Abgebrochenen bleibt alles. Jedes Live-Selfie wird zusätzlich gespeichert, alte werden nie entfernt.

## 4. Wie speichern wir die Bilder privat?

Ziel: Ein Ausweisfoto ist **ab der ersten Sekunde** privat und liegt nie im öffentlichen Ordner.

1. **Getrennte Ablage:**
   - Neuer Ordner außerhalb des öffentlichen Bereichs, z. B. `/var/data/private` (gleiche Render-Festplatte, keine Render-Änderung).
   - Die App sagt beim Hochladen, wofür das Foto ist (`purpose: 'document'`). Solche Fotos gehen direkt in den privaten Ordner, und die Antwort enthält **keinen** Link.
   - Der Statik-Server kennt diesen Ordner nicht. Selbst ein Fehler in der Sperre kann ihn nicht freilegen.
2. **Nur ein Ausgabeweg:**
   - Nur `GET /api/staff/files/:id` liefert private Dateien aus.
   - Der Weg prüft zusätzlich, dass es wirklich eine Prüfunterlage ist.
   - Er schreibt **jeden** Abruf ins Audit (wer, welche Unterlage, welches Konto).
3. **Verschlüsselt auf der Festplatte:**
   - Jede Prüfunterlage wird mit AES-256-GCM verschlüsselt. Der Schlüssel heißt `DOCUMENT_ENCRYPTION_KEY`, liegt nur in Render und zusätzlich offline beim Inhaber. Das ist dasselbe Verfahren wie bei den IBANs (`payouts.ts`).
   - Folge: Festplatten-Kopie, Sicherung und Render-Shell zeigen nur unlesbare Daten. Die externe Sicherung (Datensicherungs-Plan) überträgt diese Dateien dann schon verschlüsselt.
4. **Löschen, was nicht gebraucht wird:**
   - Verwaiste Prüffotos (hochgeladen, nie eingereicht) nach 24 h löschen.
   - Bei Kontolöschung alle Unterlagen löschen, soweit keine Aufbewahrungspflicht besteht (Anwalt ?).
   - Bei Abgelehnten nach einer Frist löschen.
   - Von den Selfies nur das zuletzt bestätigte behalten.
5. **Später (Stufe 2, wenn die Festplatte zu voll wird):** privater Bucket bei Scaleway. Der Server holt und entschlüsselt die Datei und reicht sie an die Konsole durch. Der Bucket ist von außen nie erreichbar.

**Ohne Schemaänderung möglich?** Ja, wenn die private Ablage am gespeicherten Dateinamen erkennbar ist (z. B. eigenes Kennzeichen im Feld `uploads.file`). Eine eigene Spalte wäre sauberer, ist aber eine **Datenbankänderung** und braucht deine gesonderte Freigabe. Ich schlage die Variante ohne Schemaänderung vor.

## 5. Zeitlich begrenzte, geschützte Links?

**Ja, möglich.** Für die Konsole ist der heutige Weg aber sicherer, und ich empfehle, ihn zu behalten.

| Weg | Wie | Bewertung |
|---|---|---|
| **Heute:** Abruf mit Anmeldung → Bild nur im Speicher (`blob:`) | kein Link existiert, der weitergegeben werden könnte | **beibehalten** |
| Signierter Kurzzeit-Link vom eigenen Server | `/api/staff/files/<id>?bis=<Zeit>&sig=<HMAC>`, gültig 60 s, an die angemeldete Person gebunden, jeder Abruf im Audit | sinnvoll nur, falls eine Datei in einem neuen Tab oder als Download geöffnet werden soll |
| Vorsignierte Links des Speicher-Anbieters (S3 „presigned URL“) | Browser holt direkt beim Anbieter | **nicht empfohlen** für Ausweise: am Server vorbei, Audit lückenhaft, Link in Anbieter-Logs |

Regeln für Kurzzeit-Links:
- höchstens 60 s gültig;
- nur für eine Person und eine Datei;
- nie in E-Mails, Push-Mitteilungen oder Chats;
- Schlüssel aus `JWT_SECRET` abgeleitet, also kein neues Geheimnis.

## 6. Wie verhindern wir Fotos in Logs, öffentlichen Verzeichnissen und Suchmaschinen?

**Ist-Zustand:**
- ✔ Das Server-Log ist im Betrieb aus (`NODE_ENV=production` in `render.yaml`). In der Entwicklung schreibt es jede Adresse mit, im Test zu sehen. Fotos selbst landen nie im Log, nur Dateinamen.
- 📖 Benachrichtigungen, E-Mails und Push enthalten nur Gegenstandsfotos, nie Prüfunterlagen.
- 📖 Die Konsole sendet `x-robots-tag: noindex`. Die Dateien aus `/api/staff/files` haben `no-store`.
- 📖 `robots.txt` der Website sperrt `/api/`, aber **nicht** `/uploads/`. Antworten unter `/uploads/` haben keine `noindex`-Kopfzeile.
- ? Ob Render eigene Zugriffsprotokolle mit Adressen führt, ist nur im Dashboard sichtbar (Logs, HTTP-Anfragen).

**Maßnahmen:**
1. Die private Ablage (Abschnitt 4) ist der Hauptschutz: Was nicht unter `/uploads/` liegt, kann weder in einem Verzeichnis noch in einer Suchmaschine auftauchen.
2. Log-Schwärzung: Falls das Log je eingeschaltet wird, werden Pfade unter `/uploads/` und `/api/staff/files/` gekürzt. Abfrageparameter (Signaturen) werden nie geloggt.
3. `/uploads/` mit `x-robots-tag: noindex, noimageindex` ausliefern und in `robots.txt` sperren. Das betrifft auch Abhol-/Übergabe- und Support-Fotos.
4. `/uploads//…` mit 404 statt 500 beantworten (der Fehler landet sonst im Fehler-Log).
5. Sicherungen der Prüfunterlagen nur verschlüsselt (Abschnitt 4.3). Löschungen werden im externen Speicher nachgezogen.
6. Konsole: Der Hinweis „Bitte keine Kopien speichern“ besteht schon. Bilder bleiben nur im Speicher des Browsers (`blob:`), nichts wird zwischengespeichert.

## 7. Auswirkungen auf Admin-Cockpit und Prüfablauf

| Bereich | Auswirkung |
|---|---|
| Konsole → Prüfungen, Selfie-Abgleich, Nutzerseite „Prüfunterlagen“ | **keine sichtbare Änderung** – nutzt schon `/api/staff/files` mit Anmeldung |
| Cockpit (`#/cockpit`) | keine – zeigt nur Zahlen („Selfies in Prüfung“), keine Bilder |
| Audit-Protokoll | mehr Einträge (je geöffneter Unterlage), dafür genauer |
| Fahrer-Anmeldung in der App | keine sichtbare Änderung – die Vorschau zeigt schon das lokale Foto, nicht den Server-Link. Nur der Upload sendet `purpose: 'document'` mit (Ausweis, Führerschein, Selfie, Gewerbenachweis, Live-Selfie, Nachreichen) |
| Browser-Demo | Demo-Speicher muss die private Kennzeichnung verstehen; sonst unverändert |
| Klicktests (`e2e/`) | laufen weiter; neue Prüfungen: Prüffoto vor und nach dem Einreichen ohne Anmeldung → 404 |
| Bestehende Prüfunterlagen (falls schon echte im Betrieb) | einmal in den privaten Ordner umlagern und verschlüsseln = **Datenverschiebung → nur mit deiner gesonderten Freigabe**. Während der Umstellung sucht der Server in beiden Ordnern, damit die Konsole nichts verliert |
| Kontolöschung | Das Team sieht Unterlagen gelöschter Konten danach **nicht mehr**. Falls für Streitfälle eine Aufbewahrung nötig ist, legt der Anwalt die Frist fest |
| Selfie-Prüfung | weiter Abgleich mit Ausweis-Vorderseite; ältere Selfies verschwinden (nur das zuletzt bestätigte bleibt) |

## 8. Maßnahmenplan

Aufwand: S = bis 1 Std., M = 2–4 Std., L = 1 Tag (jeweils inkl. Tests). Keine Kosten.

### Priorität 1 – vor echten Fahrer-Anmeldungen (zusammen ca. 1 Tag)
| Nr. | Maßnahme | Aufwand | Braucht Freigabe für |
|---|---|---|---|
| F1 | Private Ablage ab dem ersten Moment (`purpose: 'document'`, eigener Ordner, kein Link in der Antwort, nur `/api/staff/files`) | M | – (keine Schemaänderung) |
| F2 | Verwaiste Prüffotos nach 24 h löschen (Hintergrundaufgabe) | S | – |
| F3 | Kontolöschung löscht Prüfunterlagen (Datei + Eintrag) | S | Frist mit Anwalt ? |
| F4 | Tests: alle Adress-Varianten, vor/nach Einreichen, gelöschtes Konto, jede Konsolen-Rolle | M | – |
| F5 | Einmalige Umlagerung vorhandener Prüfunterlagen (nur falls schon echte existieren) | S | **Datenverschiebung** |

### Priorität 2 – zusammen mit der externen Datensicherung (ca. 1 Tag)
| Nr. | Maßnahme | Aufwand | Braucht Freigabe für |
|---|---|---|---|
| F6 | Prüfunterlagen auf der Festplatte verschlüsseln (`DOCUMENT_ENCRYPTION_KEY`) | M | Schlüssel in Render eintragen (du) |
| F7 | Audit je Dateiabruf; Cockpit-Hinweis bei auffällig vielen Abrufen | S | – |
| F8 | Prüfunterlagen nur mit eingeschalteter Zwei-Faktor-Anmeldung; `ADMIN_KEY` ohne `documents.read` | S | – |
| F9 | Härtung: Log-Schwärzung, `noindex` + `robots.txt` für `/uploads/`, 404 statt 500 | S | – |
| F10 | Löschfristen: abgelehnte/abgebrochene Fahrer, alte Selfies | S | Fristen mit Anwalt ? |
| F11 | Externe Foto-Sicherung: Prüfunterlagen nur verschlüsselt, Löschungen nachziehen (Teil von `DATENSICHERUNG_PLAN.md`) | in Plan enthalten | Anbieter-Konto (du) |

### Priorität 3 – später
| Nr. | Maßnahme | Aufwand |
|---|---|---|
| F12 | Abhol-/Übergabe- und Support-Fotos ebenfalls nur für Beteiligte (steht schon in `SECURITY.md`) | L |
| F13 | Privater Bucket statt Render-Festplatte (Stufe 2) | M |
| F14 | Mit einem Ident-Dienst: keine eigenen Ausweiskopien mehr speichern | L |
| F15 | Toten Code `driverDocuments` entfernen | S |

## 9. Gemeinsame Umsetzung mit der Datensicherung (Reihenfolge)

1. **F1–F4** (Fotoschutz) – keine Konten, keine Kosten, keine Schemaänderung.
2. **F6–F10** – du trägst danach `DOCUMENT_ENCRYPTION_KEY` in Render ein und bewahrst ihn offline auf (wie den Sicherungsschlüssel).
3. **Datensicherung** nach `DATENSICHERUNG_PLAN.md` Abschnitt 4 – überträgt die Prüfunterlagen bereits verschlüsselt.
4. **Wiederherstellungsprobe** prüft auch, dass eine Prüfunterlage aus der Sicherung wieder in der Konsole lesbar ist.
5. **F5** (Umlagerung) nur, falls schon echte Unterlagen vorhanden sind, und nur mit deinem Ja.

**Deine Entscheidungen vorab:**
1. Freigabe für F1–F4 und F6–F10 (Code).
2. Aufbewahrungsfristen mit dem Anwalt: Unterlagen nach Kontolöschung, bei Abgelehnten, Selfies.
3. Im Render-Dashboard nachsehen: Zwei-Faktor für das Render-Konto an? Gibt es HTTP-Zugriffsprotokolle? Liegen schon echte Prüfunterlagen auf der Festplatte (Konsole → Prüfungen)?
4. Ob `POST /api/me/identity` (alt, ungenutzt) entfernt werden darf.

## 10. Stand der Umsetzung: Priorität 1 (17.12.2026, PR #116, nicht gemergt, nicht deployt)

Freigegeben am 17.12.2026, mit der Vorgabe: **Der neue Schutz gilt zunächst nur für Fotos, die nach dem Deployment neu hochgeladen werden.** Der Altbestand wird nicht verschoben, gelöscht oder verändert.

| Nr. | Umgesetzt | Wo |
|---|---|---|
| F1 | Neue Prüffotos werden mit `POST /api/uploads?purpose=document` direkt in den privaten Ordner geschrieben (`PRIVATE_DIR`, Standard `<UPLOAD_DIR>-private`, auf Render also `/var/data/uploads-private`, Rechte nur für den Server-Nutzer). In `uploads.file` steht `private/<name>`, ein Link wird nie erzeugt (`uploadUrl` → null). Der Server startet nicht, wenn der private Ordner in einem öffentlichen Ordner liegt. | `backend/src/files.ts`, `app.ts`, `orders.ts`, App `lib/api.ts`, `lib/hooks.ts`, Anmeldung, Live-Selfie, Führerschein nachreichen, Gewerbenachweis |
| F2 | Hintergrundaufgabe `documents.orphans` (stündlich): **nur private** (also neue) Prüffotos, die nach 24 Stunden keiner Prüfung zugeordnet sind, werden gelöscht. | `documents.ts` `cleanupOrphanDocuments` |
| F3 | `DELETE /api/me` löscht **nur neue** (private) Prüfunterlagen und nicht eingereichte neue Prüffotos. | `documents.ts` `forgetDocumentsOf`, `app.ts` |
| F4 | Tests trennen ausdrücklich NEU und ALTBESTAND: 7 Backend-Tests (`backend/test/fotoschutz.test.ts`) und ein Konsolen-Klicktest (`e2e/tests/console/pruefunterlagen.spec.ts`). Gegenproben: Wird Altbestand verschoben, als Waise gelöscht oder bei Kontolöschung gelöscht, scheitern die Tests. | |
| F15 | Toter Code `driverDocuments` entfernt. Firmen-Prüfdaten verweisen auf `/api/staff/files/<id>` statt auf `/uploads/`. | `documents.ts`, `company.ts` |

**Altbestand** heißt: Fotos ohne Kennzeichen `private/`, also vor dem Deployment hochgeladen oder von einer älteren App-Version.
- Sie bleiben am bisherigen Ort und unverändert, auch wenn sie erst nach dem Deployment eingereicht werden.
- Nach dem Einreichen sind sie wie bisher durch die Sperre gesperrt (404 unter `/uploads/`). Die Konsole zeigt sie wie bisher.
- Weder die 24-Stunden-Aufgabe noch eine Kontolöschung fassen sie an.
- Ein nie eingereichtes Altbestands-Foto bleibt wie bisher über seinen (nicht erratbaren) Link abrufbar. Das schließt erst die Migration (Abschnitt 12).
- **Hinweis:** Die bestehende Löschfrist `documents.cleanup` (Ausweis-Rückseite und Führerschein 30 Tage nach Freigabe, seit 08.12.2026 auf `main`) gilt unverändert weiter, auch für den Altbestand. Sie ist nicht Teil dieses PRs.

Nicht verändert: kein Schema, keine Migration, keine Render-Einstellung, keine vorhandene Datei.

**Vor dem Deploy zu klären:** ob echte Prüfunterlagen existieren (Abschnitt 12), Anwalt zur Löschung neuer Unterlagen bei Kontolöschung, Deploy nur nach deinem Ja.

## 11. Umsetzungsplan Priorität 2 (nur Plan, noch nicht gebaut)

Alle Maßnahmen kosten **0 €**: kein neuer Dienst, kein Konto, kein kostenpflichtiger Tarif. Kosten entstehen höchstens extern beim Anwalt für die Fristen. Aufwand jeweils mit Tests und Doku.

### P2-1 Verschlüsselung der Unterlagen
- **Wie:**
  - Jede private Datei wird beim Schreiben mit AES-256-GCM verschlüsselt (`node:crypto`, wie bei den IBANs).
  - Dateiformat: Kennung `BMDOC1`, Schlüssel-Nummer, 12 Byte Zufallswert, Prüfwert, verschlüsselte Daten.
  - Metadaten werden vorher entfernt.
  - `/api/staff/files` entschlüsselt im Arbeitsspeicher. Unverschlüsselte Altdateien bleiben lesbar (an der fehlenden Kennung erkannt).
  - Browser-Demo: ohne Verschlüsselung (kein Schlüssel, nur Testdaten).
- **Aufwand:** 3–4 Std.
- **Risiko:** Ist der Schlüssel weg, sind die Unterlagen weg. Deshalb gibt es eine Offline-Kopie (P2-2).
- **Folge:** Festplatten-Kopien, Sicherungen und die Render-Shell zeigen nur unlesbare Daten.

### P2-2 Schlüsselverwaltung über Render-Umgebungsvariablen
- **Wie:**
  - Neue Variable `DOCUMENT_ENCRYPTION_KEY`: 32 Zufallsbytes, base64. Du erzeugst ihn selbst auf deinem Rechner, z. B. mit `openssl rand -base64 32`, und trägst ihn nur in Render und in deinen Passwort-Manager ein. Nie in Chat oder Repository.
  - Bewusst **nicht** aus `JWT_SECRET` abgeleitet: Ein Wechsel des Anmelde-Schlüssels darf die Unterlagen nicht unlesbar machen.
  - Schlüsselwechsel: zusätzlich `DOCUMENT_ENCRYPTION_KEY_OLD`. Neue Dateien bekommen den neuen Schlüssel, alte bleiben lesbar. Eine Hintergrundaufgabe verschlüsselt sie nach und nach neu.
  - Fehlt der Schlüssel im Betrieb, nimmt der Server **keine** neuen Prüffotos an (503 mit Hinweis) statt sie unverschlüsselt zu speichern. Der Start mit vorhandenen verschlüsselten Dateien ohne Schlüssel bricht mit klarer Meldung ab.
- **Aufwand:** 1–2 Std.
- **Braucht:** deine Render-Änderung (Variable eintragen, danach Manual Deploy).

### P2-3 Protokollierung jedes Zugriffs
- **Wie:**
  - Jeder Abruf von `/api/staff/files/<id>` schreibt einen Audit-Eintrag: wer, welche Unterlage (Art), welches Konto, Zeit. Wiederholte Abrufe derselben Person innerhalb 1 Minute werden zu einem Eintrag zusammengefasst.
  - Auf der Nutzerseite der Konsole: Liste „Zugriffe auf Prüfunterlagen“.
  - Cockpit-Hinweis bei auffällig vielen Abrufen, z. B. mehr als 30 Unterlagen pro Person und Tag.
  - Die vorhandene Tabelle `audit_log` reicht, keine Schemaänderung.
- **Aufwand:** 2 Std.

### P2-4 Zwei-Faktor-Schutz für Verwaltungszugriffe
- **Wie:**
  - Das Recht `documents.read` (und damit Liste und Dateien) gilt nur, wenn der Mitarbeitende die Zwei-Faktor-Anmeldung eingeschaltet hat. Sonst gibt es 403 `2fa_required`, und die Konsole zeigt „Bitte zuerst Zwei-Faktor-Anmeldung einschalten“ mit Link zu „Mein Zugang“.
  - Der technische `ADMIN_KEY` bekommt kein `documents.read` mehr, weil er keiner Person zuzuordnen ist.
  - Optional: Für Unterlagen muss die Anmeldung jünger als 12 Std. sein.
- **Aufwand:** 1–2 Std.
- **Folge für dich:** Vor dem nächsten Blick auf Unterlagen die Zwei-Faktor-Anmeldung in der Konsole einschalten (H-19).

### P2-5 Schutz vor Suchmaschinen und versehentlicher Veröffentlichung
- **Wie:**
  - `robots.txt` der Website sperrt `/uploads/`. Alle Antworten unter `/uploads/` tragen `x-robots-tag: noindex, noimageindex`.
  - `/uploads//…` gibt 404 statt 500.
  - Falls das Server-Log eingeschaltet wird, werden Pfade unter `/uploads/` und `/api/staff/files/` gekürzt und Abfrageparameter nie mitgeschrieben.
  - Ein Test stellt sicher, dass keine API-Antwort für Kunden oder Fahrer `private/` enthält.
  - Die Startprüfung des privaten Ordners besteht schon (P1).
- **Aufwand:** 1–2 Std. (Backend und Website-Build).

### P2-6 Löschfristen vorbereiten, erst nach rechtlicher Klärung aktivieren
- **Wie:**
  - Neue Einstellungen, Standard **aus** (0 = nichts löschen):
    - `DOC_DELETE_REJECTED_DAYS`: Unterlagen abgelehnter Fahrer;
    - `DOC_DELETE_INCOMPLETE_DAYS`: Anmeldung nie abgeschlossen;
    - `DOC_KEEP_SELFIES`: nur die letzten n bestätigten Selfies behalten.
  - Die Hintergrundaufgabe läuft immer, tut aber nichts, solange der Wert 0 ist.
  - Die Konsole zeigt unter Betrieb „Löschfrist noch nicht festgelegt“.
  - Mit einem Probelauf ohne Löschen sieht man vorher, was gelöscht würde.
- **Aufwand:** 3 Std.
- **Aktivierung:** erst nach Anwalt. Dafür trägst du die Werte selbst in Render ein, oder ich setze sie nach deinem Ja als Standard im Code.

**Summe Priorität 2:** etwa 1,5 Arbeitstage, 0 € laufende Kosten. Reihenfolge: P2-5 → P2-3 → P2-4 → P2-1 + P2-2 (zusammen) → P2-6. Jede Maßnahme als eigener PR, kein Merge ohne dein Ja.

## 12. Migrationsplan für vorhandene Prüfunterlagen (nur Plan, nichts ausgeführt)

**Ob echte Unterlagen existieren, kann ich aus der Cloud-Umgebung nicht sehen.** Ich habe bewusst keinen Zugang zum Server oder zur Datenbank. So prüfst du es ohne Risiko:
- Konsole → Prüfungen: Stehen dort Fahrer oder Unternehmen mit Anmeldung?
- Oder bei einem Fahrer → Nutzerseite → Karte „Prüfunterlagen“.

**Bis zur Migration gilt:** Der Altbestand bleibt am alten Ort, unverändert und gesperrt (Tests vorhanden). Die Konsole zeigt ihn weiter an. Weder die 24-Stunden-Aufgabe noch „Konto löschen“ entfernt ihn.

Falls Altbestand existiert, schlage ich vor, ihn erst **nach P2-1/P2-2** einmalig umzulagern. Dann wird er in einem Schritt privat **und** verschlüsselt. Ablauf, jeder Schritt mit deinem Ja:
1. **Sicherung vorher:** Datenbank-Schnappschuss (`VACUUM INTO`) und Kopie des Upload-Ordners auf der Render-Festplatte.
2. **Probelauf (nur lesen):** Liste aller betroffenen Dateien mit Anzahl je Art, Größe und Prüfsumme. Nichts wird verändert. Du bekommst die Zahlen, aber keine Namen oder Fotos.
3. **Umlagerung:** Je Datei verschlüsselt in den privaten Ordner schreiben, zurücklesen, Prüfsumme vergleichen, erst dann `uploads.file` umstellen und das Original löschen. In kleinen Schritten; bei einem Fehler stoppt alles.
4. **Kontrolle:** In der Konsole stichprobenartig Unterlagen öffnen. Prüfen, dass `/uploads/<alter Name>` nicht mehr existiert.
5. **Rückweg:** Die Sicherung aus Schritt 1 bleibt 7 Tage liegen und wird danach gelöscht, weil sie die Fotos unverschlüsselt enthält.

Umsetzung als Hintergrundaufgabe oder Konsolen-Aktion (nur Inhaber), ausgelöst von dir, nicht automatisch beim Deploy. **Aufwand:** 2–3 Std. inkl. Test mit nachgestelltem Altbestand.
