# Datensicherung für den Produktivstart – Datenbank und Fotos

Stand: 17.12.2026 · **Nur Plan, nichts davon ist umgesetzt.** Kein Code, keine Render-Änderung, keine Konten.
Kennzeichnung: **✔ geprüft** (im Repository oder per Test nachgestellt) · **? Annahme** (nur im Render-Dashboard bestätigbar).

## 1. Ist-Zustand

### ✔ Geprüft im Repository
- **Datenbank:** SQLite-Datei über das in Node.js eingebaute `node:sqlite` (`backend/src/db.ts`), `PRAGMA journal_mode = WAL`, `foreign_keys = ON`, eine Verbindung im Serverprozess.
- **Pfade laut `render.yaml`:** `DB_PATH=/var/data/bringmove.db`, `UPLOAD_DIR=/var/data/uploads`, Disk `bringmove-data` mit 1 GB unter `/var/data`, Plan `starter`, Region `frankfurt`.
- **Vorhandene Sicherung:** Job `db.backup` (`backend/src/backup.ts`) prüft alle 6 Stunden und legt eine Datei pro Kalendertag (UTC) per `VACUUM INTO` in `/var/data/backups/` an. Er behält `BACKUP_DAYS` = 7 Tage – **auf derselben Disk** wie die Datenbank.
- **Fotos:** flache Dateien `/var/data/uploads/<32 Hex-Zeichen>.<Endung>`, max. 8 MB, Standort/Gerät werden entfernt (`images.ts`). **Werden nicht gesichert.**
- **Fehleranzeige:** Fehler eines Jobs stehen in `job_runs.last_error` und im Cockpit unter „Hintergrundaufgaben mit Fehler“. **Keine** E-Mail oder Push an den Inhaber, **keine** Überwachung des Speicherplatzes.
- **Wiederherstellung:** kein Skript, keine Anleitung, keine regelmäßige Probe, kein `integrity_check` der Sicherung.

### ? Nur im Render-Dashboard bestätigbar
- Disk wirklich angelegt (1 GB, unter `/var/data`), Plan Starter aktiv – der Blueprint sagt ja, live ist es von hier nicht einsehbar.
- **Render-eigene Disk-Snapshots:** laut Render-Artikeln täglich; Aufbewahrung und Kosten sind nicht offiziell belegt → Dashboard → Dienst `bringmove` → Disks. Achtung: Snapshots liegen beim **selben Anbieter und im selben Konto** – kein unabhängiger zweiter Ort.
- Aktuelle Belegung der Disk und ob in `/var/data/backups/` schon Sicherungen liegen. Hinweis: Konsole → Statistik → Betrieb zeigt die Läufe von `db.backup`.
- Ob `BACKUP_DAYS` oder `DB_PATH` im Dashboard anders gesetzt sind.
- Ob Render-Benachrichtigungen (Deploy fehlgeschlagen, Dienst nicht erreichbar) eingeschaltet sind.

## 2. Prüfung der vorhandenen Sicherung (WAL-Modus und Wiederherstellung)

Nachgestellt mit Node 22 und `node:sqlite`, Datenbank im WAL-Modus, 1000 Zeilen nur im WAL, ohne Checkpoint:

| Prüfung | Ergebnis |
|---|---|
| Enthält `VACUUM INTO` auch Daten, die nur im WAL stehen? | ✔ Ja, 1000/1000 Zeilen. Die Kopie ist eine einzelne Datei (Modus `delete`) ohne `-wal`/`-shm`, `integrity_check = ok`. |
| Einfache Dateikopie von `bringmove.db` (zum Vergleich) | ✘ Unbrauchbar („no such table“) – die Daten standen noch im WAL. **Extern nie die Live-Datei kopieren, nur den `VACUUM INTO`-Schnappschuss.** |
| `VACUUM INTO` während einer offenen Transaktion | ⚠ Bricht ab („cannot VACUUM from within a transaction“). Im Server unkritisch, weil Jobs zwischen Anfragen laufen; ein Fehler würde in `job_runs` stehen. |
| Laufzeit | ⚠ Synchron: der Server wartet während der Kopie (heute Millisekunden, bei mehreren 100 MB Sekunden) → nachts laufen lassen. |
| Wiederherstellung | ⚠ Nicht abgesichert. Beim Zurückspielen müssen der Server gestoppt und `bringmove.db-wal` sowie `bringmove.db-shm` **gelöscht** werden. Sonst spielt SQLite alte WAL-Seiten in die zurückgelegte Datei ein und beschädigt sie. Dafür gibt es weder Skript noch Anleitung. |
| Sonstiges | ⚠ Kein `integrity_check` nach dem Anlegen, Sicherung auf derselben Disk, Fotos fehlen, Sicherung ist unverschlüsselt (personenbezogene Daten). |

**Fazit:** Das Verfahren (`VACUUM INTO`) ist technisch richtig und WAL-sicher. Es fehlen der zweite Ort, Verschlüsselung, Prüfung, Überwachung und eine sichere Wiederherstellungsanleitung.

## 3. Anbieter-Vergleich

Stand der Recherche 17.12.2026, Preise netto. **Vor dem Abschluss auf der Seite des Anbieters prüfen.**
Annahme zum Start: Datenbank-Sicherung ca. 10–50 MB pro Tag, 30 Tage aufbewahrt; Fotos 1–20 GB im ersten Jahr.

### Speicher für Sicherungen und Fotos
| Anbieter | Firma / Speicherort | Kosten pro Monat (ca. 5–20 GB) | Vorteile | Nachteile |
|---|---|---|---|---|
| **Scaleway Object Storage** – *Empfehlung* | Frankreich / Paris oder Amsterdam | One Zone ca. 0,008 €/GB, Multi-AZ ca. 0,016 €/GB → **ca. 0,05–0,35 €**; 75 GB Download/Monat frei | EU-Firma (DSGVO einfach), S3-kompatibel, keine Grundgebühr, Versionierung und Objektsperre | Konto mit Zahlungsmittel nötig – nicht kostenlos, aber Cent-Beträge |
| **Hetzner Object Storage** | Deutschland / Falkenstein, Nürnberg | **6,49 €** Grundpreis inkl. 1 TB (seit 01.04.2026) | Deutsche Firma, Rechenzentren in DE, viel Reserve | Grundgebühr auch bei 1 GB – für den Start zu teuer |
| **Backblaze B2** | USA / Region EU-Central (Amsterdam) | 10 GB frei, danach ca. 6,95 $/TB → **0 € bis ca. 0,10 €** | Sehr günstig, Objektsperre | US-Firma: Drittland-Prüfung, Standardvertragsklauseln |
| **Cloudflare R2** | USA / Bucket mit „EU-Jurisdiction“ | 10 GB frei, danach ca. 0,015 $/GB → **0 € bis ca. 0,15 €** | Kein Download-Entgelt, EU-Bucket wählbar | US-Firma, Karte nötig, Preiserhöhung für 2027 gemeldet |
| **Render Disk-Snapshots** | wie der Server (Frankfurt) | im Disk-Preis bzw. unklar (?) | Keine Arbeit, eventuell schon aktiv | **Nicht unabhängig** (gleicher Anbieter, gleiches Konto), Aufbewahrung unklar |
| **Render Disk vergrößern** (nur Platz für Fotos) | Frankfurt | ca. 0,25 $/GB → 10 GB ca. 2,50 $ | Kein Umbau | Keine Sicherung, ein Server bleibt Engpass |

### Überwachung und Benachrichtigung
| Dienst | Kosten | Zweck |
|---|---|---|
| **Healthchecks.io** (Hobby-Tarif) | 0 € (bis 20 Prüfungen) | „Totmannschalter“: E-Mail, wenn die tägliche Sicherung **ausbleibt** – auch wenn der Server komplett aus ist |
| **E-Mail über Brevo** (schon angebunden) | 0 € | Fehlermeldung mit Grund, Warnung bei knappem Speicher |
| **Render-Benachrichtigungen** | 0 € | Deploy fehlgeschlagen / Dienst nicht erreichbar (im Dashboard einschalten) |

### Empfehlung
**Scaleway** als zweiter Ort für Datenbank **und** Fotos, dazu **Healthchecks.io** und **Brevo-E-Mail**. Erwartete Kosten im ersten Jahr: **unter 1 € pro Monat**.
Ausweichlösung, falls es ganz kostenlos sein soll: **Backblaze B2, Region EU** (10 GB frei) – dann mit Drittland-Hinweis in der Datenschutzerklärung.
Hetzner lohnt sich erst ab mehreren hundert GB.

## 4. Geplanter Ablauf (spätere Umsetzung)

1. **Datenbank, täglich um ca. 03:00 Uhr (Berlin):**
   - `VACUUM INTO` (wie heute) → `PRAGMA integrity_check` auf der Kopie → komprimieren.
   - Verschlüsseln mit AES-256-GCM und eigenem Schlüssel `BACKUP_ENCRYPTION_KEY`.
     **Der Schlüssel liegt in Render und zusätzlich offline beim Inhaber** (z. B. im Passwort-Manager). Sonst ist die Sicherung bei Verlust des Render-Kontos wertlos.
   - Hochladen zum externen Speicher → Prüfsumme vergleichen → Meldung an Healthchecks.io.
   - Aufbewahrung: 30 Tage täglich und 12 Monatsstände. Bucket mit Versionierung und Objektsperre gegen versehentliches oder böswilliges Löschen.
   - Die lokalen 7 Tage auf der Render-Disk bleiben für schnelle Wiederherstellung.
2. **Fotos, stündlich:**
   - Neue Dateien aus `/var/data/uploads` verschlüsselt hochladen. Das ist einfach, weil die Namen eindeutig sind und sich nie ändern.
   - Verschlüsselt, weil Ausweis-, Führerschein- und Selfie-Fotos darunter sind.
   - Was auf dem Server gelöscht wird (Löschfristen `documents.cleanup`, Konto löschen), wird extern nach einer kurzen Frist ebenfalls gelöscht. Die DSGVO-Löschpflicht gilt auch für Sicherungen.
3. **Stufe 2, wenn die Disk über 60 % belegt ist oder viele Fotos dazukommen:**
   - Fotos direkt im Object Storage statt auf der Render-Disk.
   - Prüfunterlagen in einem privaten Bucket, nur über kurzlebige signierte Links.
   - Render-Disk dann nur noch für die Datenbank.
4. **Wiederherstellungsprobe:**
   - **Wöchentlich, automatisch:** neueste externe Sicherung herunterladen → entschlüsseln → öffnen → `integrity_check` → Zeilenzahlen wichtiger Tabellen (Konten, Aufträge, Zahlungen, Inserate) mit dem Live-Stand vergleichen. Ergebnis in `job_runs` und an Healthchecks.io.
   - **Vierteljährlich, von Hand:** komplette Wiederherstellung auf einem Test-Server oder lokal nach der Anleitung in Abschnitt 5, mit Stichprobe in App und Konsole. Datum und Ergebnis in diesem Dokument festhalten.
5. **Benachrichtigung an den Inhaber:**
   - E-Mail über Brevo an die Adresse in `ALERT_EMAIL` bei:
     - fehlgeschlagener Sicherung oder Probe,
     - Disk über 70 % (Hinweis) bzw. über 85 % (dringend) belegt, Prüfung über die freie Speichergröße der Disk,
     - externem Speicher über dem vereinbarten Budget.
   - Healthchecks.io meldet zusätzlich, wenn gar keine Meldung kommt.
   - Dieselben Punkte erscheinen im Cockpit unter „Wartet auf dich“.

## 5. Notfall-Wiederherstellung (Entwurf der Anleitung)

1. In Render den Dienst stoppen (Suspend) oder einen Wartungshinweis setzen.
2. Benötigte Sicherung bestimmen: lokal `/var/data/backups/bringmove-JJJJ-MM-TT.db` oder extern herunterladen und entschlüsseln.
3. Sicherung prüfen: `PRAGMA integrity_check` muss `ok` liefern.
4. Aktuelle Dateien zur Sicherheit wegkopieren: `bringmove.db`, `bringmove.db-wal`, `bringmove.db-shm`.
5. **`bringmove.db-wal` und `bringmove.db-shm` löschen**, dann die Sicherung als `bringmove.db` ablegen.
6. Falls nötig, Fotos aus dem externen Speicher nach `/var/data/uploads` zurückspielen.
7. Dienst starten, in App und Konsole Stichproben machen (Anmeldung, letzter Auftrag, Fotos).
8. Datenverlust zwischen Sicherung und Ausfall dokumentieren, Betroffene ggf. informieren (DSGVO Art. 33/34 prüfen).

## 6. Zusätzlicher Befund (Sicherheit, nur dokumentiert)

**Korrigiert am 17.12.2026, Details in `docs/FOTOSCHUTZ_ANALYSE.md`:** Eingereichte Prüfunterlagen (Ausweis, Führerschein, Selfie, Gewerbenachweis) sind unter `/uploads/` bereits gesperrt (404). Die Konsole lädt sie nur mit Anmeldung ab der Rolle Administration.
Offen sind:
- das öffentliche Zeitfenster zwischen Hochladen und Einreichen (bei Abbruch dauerhaft);
- fehlende Löschung bei Kontolöschung;
- unverschlüsselte Ablage im selben Ordner wie die öffentlichen Fotos.

Die externe Foto-Sicherung (Abschnitt 4) setzt die Verschlüsselung der Prüfunterlagen aus der Fotoschutz-Analyse voraus. Seit Fotoschutz P1 liegen neue Prüfunterlagen in einem eigenen Ordner (`/var/data/uploads-private`). Die Sicherung muss **beide** Ordner erfassen.

## 7. Entscheidungen des Inhabers vor der Umsetzung

1. **Anbieter:** Scaleway (Empfehlung), Backblaze B2 EU oder Hetzner.
2. **Konto anlegen.** Zugangsschlüssel nur in Render eintragen, nie im Chat oder im Repository.
3. **Sicherungsschlüssel** erzeugen und offline aufbewahren.
4. **Healthchecks.io-Konto** (kostenlos) und Empfänger-Adresse für Warnungen.
5. **Render-Dashboard prüfen:** Disk, Snapshots, Belegung, Benachrichtigungen (Liste „? Annahme“ in Abschnitt 1).
6. **Datenschutz:** Datenschutzerklärung und Verzeichnis der Verarbeitungen um den Sicherungsort ergänzen, AV-Vertrag des Anbieters abschließen.

Danach baue ich Abschnitt 4 mit Tests und Wiederherstellungsprobe. Für eine Datenbankänderung hole ich vorher eine gesonderte Freigabe ein.

## Quellen (Preise und Angaben, abgerufen 17.12.2026)
- Render: [Pricing](https://render.com/pricing), [Disk- und Bandbreitenkosten](https://actualdatabase.com/render-disk-and-bandwidth-cost/), [Hosting-Kosten (Render)](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses)
- Scaleway: [Storage Pricing](https://www.scaleway.com/en/pricing/storage/)
- Hetzner: [Object Storage](https://www.hetzner.com/storage/object-storage/), [Preisänderung 2026](https://agentdeals.dev/hetzner-pricing-2026)
- Backblaze B2: [Preise 2026](https://upstash.com/blog/backblaze-b2-pricing-explained-2026), [Free Tier](https://nubbo.app/articles/backblaze-b2-pricing-and-free-tier/)
- Cloudflare R2: [Preise 2026](https://upstash.com/kb/cloudflare-r2-pricing-in-2026-storage-operations-and-real-monthly-bills), [Free Tier](https://agentdeals.dev/vendor/cloudflare-r2)
