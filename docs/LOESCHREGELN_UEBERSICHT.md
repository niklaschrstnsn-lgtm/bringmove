# Löschregeln für Prüfunterlagen – Übersicht (Stand 17.12.2026)

Dieses Dokument beschreibt, **was heute technisch gelöscht wird und was bleibt**. Es dient als Grundlage für das Gespräch mit dem Anwalt.

- Es ist **nur eine Beschreibung**: Am Code, an Render, an der Datenbank und an vorhandenen Fotos wurde dafür nichts geändert.
- Die bestehende **30-Tage-Löschfrist bleibt unverändert** (Vorgabe des Eigentümers, 17.12.2026).
- Grundlage ist der Code auf `main`. Ich habe ihn gelesen und den Ablauf auf einem Wegwerf-Teststand mit erfundenen Daten nachgestellt.
- Der Zusatz aus PR #116 (offen, nicht gemergt, nicht deployed) ist in Abschnitt 4 getrennt aufgeführt.

Verwandte Dokumente:
- `docs/FOTOSCHUTZ_ANALYSE.md` – Zugriffsschutz der Fotos;
- `docs/DATENSICHERUNG_PLAN.md` – Sicherungen müssen die Löschungen mitmachen;
- `docs/sql/altbestand_zaehlen.sql` – Zählabfrage, nur lesen.

## 1. Welche Unterlagen gibt es?

Prüfunterlagen stehen in der Tabelle `driver_documents`, das Foto selbst in `uploads`. Es gibt sechs Arten:

| Art (`kind`) | Was | Wer lädt hoch |
|---|---|---|
| `id_front` | Ausweis Vorderseite | Fahrer, Unternehmen (bei der Anmeldung) |
| `id_back` | Ausweis Rückseite | Fahrer, Unternehmen |
| `license_front` | Führerschein Vorderseite | nur mit Transportart Auto |
| `license_back` | Führerschein Rückseite | nur mit Transportart Auto |
| `selfie` | Live-Selfie | bei der Anmeldung und bei jedem erneuten Selfie (`POST /api/driver/selfie`); **jedes Selfie ist ein eigener Eintrag** |
| `trade_license` | Gewerbenachweis | private Fahrer (Kleingewerbe); bei Unternehmen zusätzlich `companies.trade_license_upload` |

Daneben gibt es eine alte Kunden-Ausweisprüfung (`POST /api/me/identity`). Die App nutzt sie seit 08.12.2026 nicht mehr, weil Kunden nur noch die Handynummer bestätigen. Falls es Altbestand daraus gibt, steht er ebenfalls in `driver_documents`.

## 2. Was wird heute automatisch gelöscht? (Code auf `main`)

**Job:** `documents.cleanup` (Funktion `cleanupDocuments`, `backend/src/documents.ts`). Er läuft **alle 6 Stunden**.

| Gelöscht wird | Bedingung | Was genau |
|---|---|---|
| `id_back`, `license_front`, `license_back` | Konto ist **freigegeben** (`drivers.verification = 'verified'`) **und** die Freigabe liegt **mehr als 30 Tage** zurück | Fotodatei, Eintrag in `driver_documents` und der `uploads`-Eintrag, wenn ihn nichts anderes mehr nutzt |

**Wann die Frist beginnt:**
- Die Frist beginnt mit `drivers.verified_at`, also dem Zeitpunkt der **letzten** Freigabe. Gesetzt wird er bei jeder Freigabe: in der Konsole, über die alte Admin-Route und bei automatischer Freigabe in der Demo.
- **Neue Freigabe = neue Frist.** Wird ein Konto erneut freigegeben (z. B. nach einer Sperre), beginnen die 30 Tage von vorn. Bereits gelöschte Unterlagen kommen dadurch nicht zurück.
- **Freigaben vor dem 08.12.2026** haben oft kein `verified_at`. Dann zählt das **Hochladedatum der Unterlage**. Diese Unterlagen können also schon beim ersten Lauf nach dem Update gelöscht werden.
- Wegen des 6-Stunden-Takts wird **frühestens nach 30 Tagen, spätestens nach etwa 30 Tagen + 6 Stunden** gelöscht. Ist der Server zu diesem Zeitpunkt aus, wird beim nächsten Lauf gelöscht.

Nachgestellt auf dem Teststand:

| Fall | Ergebnis |
|---|---|
| Freigabe vor 31 Tagen | gelöscht |
| Freigabe vor 29 Tagen | bleibt |
| ohne Freigabedatum, Unterlagen 40 Tage alt | gelöscht |
| abgelehnt / gesperrt / ausstehend | bleibt |

## 3. Was bleibt dauerhaft? (Code auf `main`)

Für diese Fälle gibt es **keine automatische Löschung**:

| Bleibt | Warum (Stand Code) |
|---|---|
| `id_front` (Ausweis Vorderseite) | für den späteren Selfie-Abgleich gedacht |
| **alle** Selfies, auch jedes wiederholte | für den Abgleich und den Nachweis gedacht |
| `trade_license` (Gewerbenachweis) | als Nachweis gegenüber Behörden gedacht |
| **alle** Unterlagen von **abgelehnten** Fahrern | Die Frist gilt nur für freigegebene Konten. |
| **alle** Unterlagen von **gesperrten** Fahrern | wie oben |
| **alle** Unterlagen **ausstehender / unvollständiger** Prüfungen (`pending`, `incomplete`) | wie oben, und es gibt kein Ablaufdatum |
| **alle** Unterlagen nach **Kontolöschung** | Auf `main` anonymisiert `DELETE /api/me` das Konto, Fotos und Unterlagen bleiben aber. |
| **nie eingereichte** Fotos (aufgenommen, aber Anmeldung abgebrochen) | Sie hängen an keinem Eintrag, und kein Job räumt sie auf. |
| alte Kunden-Ausweisfotos (falls vorhanden) | Die Frist gilt nur für Fahrerkonten. |

**Bei Ablehnung** wird nichts gelöscht. Der Fahrer kann neu einreichen, und auch die neuen Unterlagen kommen dazu und bleiben.

**Hinweis zur Erreichbarkeit:**
- Eingereichte Unterlagen sind auf `main` über die öffentliche Foto-Adresse **gesperrt** (Antwort 404). Das Team sieht sie nur in der Konsole mit dem Recht „Unterlagen ansehen“.
- **Nie eingereichte** Fotos liegen im öffentlichen Ordner und sind über ihre Adresse ohne Anmeldung abrufbar. Die Adresse enthält 128 Bit Zufall und ist praktisch nicht zu erraten. Wer sie aber kennt (Browserverlauf, Gerät), sieht das Foto. Mit PR #116 gilt das nur noch für den Altbestand.

## 4. Zusatz durch PR #116 (offen – nicht gemergt, nicht deployed)

PR #116 ändert die 30-Tage-Regel **nicht**. Er gilt nur für Fotos, die **nach dem Deployment neu** hochgeladen werden:

| Neu ab Deployment | Regel |
|---|---|
| Speicherort | Neue Prüffotos liegen von Anfang an im privaten Ordner (`/var/data/uploads-private`), nie öffentlich. |
| nie eingereichte neue Prüffotos | werden **24 Stunden** nach dem Hochladen gelöscht (Job `documents.orphans`, stündlich) |
| Kontolöschung | Die **neuen privaten** Prüffotos des Kontos werden mitgelöscht. |
| Altbestand | Er bleibt **unverändert**: nicht verschoben, nicht gelöscht, wie bisher angezeigt. |

Ob die 24 Stunden und die Löschung bei Kontolöschung rechtlich passen, ist ebenfalls Teil der Fragen an den Anwalt (Abschnitt 6).

## 5. Altbestand zählen – nur lesen

Damit der Anwalt und du wisst, **um wie viel es geht**, gibt es eine vorbereitete Zählabfrage:

- `docs/sql/altbestand_zaehlen.sql` – die Abfrage selbst, nur `SELECT`;
- `docs/sql/altbestand_zaehlen.mjs` – ein kleines Skript, das sie sicher ausführt.

**Was die Abfrage garantiert:**
- **Nur Zahlen und Mengen.** Sie gibt keine Namen, E-Mail-Adressen, Telefonnummern, Konto-IDs, Dateinamen oder genauen Zeitpunkte aus. Das Alter erscheint nur in Gruppen: unter 1 Tag, 1–7 Tage, 8–30 Tage, über 30 Tage.
- **Keine Fotos öffnen oder herunterladen.** Teil A liest nur Datenbank-Einträge. Teil B (optional) liest nur die **Dateinamen** im Upload-Ordner, um fehlende oder überzählige Dateien zu zählen. Er öffnet und kopiert keine Datei.
- **Keine Änderungen.** Das Skript öffnet die Datenbank schreibgeschützt (`readOnly: true`), SQLite verweigert dann jede Änderung. Vorher bricht es ab, wenn die Abfrage ein schreibendes Schlüsselwort enthält. Es legt keine Dateien an.
- **Geprüft:**
  - Auf einem Wegwerf-Teststand mit erfundenen Konten lieferte die Abfrage genau die erwarteten Zahlen.
  - Die Prüfsumme der Datenbank war vor und nach dem Lauf gleich.
  - Ein Schreibversuch wurde mit „attempt to write a readonly database“ abgewiesen.

**Ausführung:**
- Nur mit deiner **gesonderten Zustimmung**, vorher passiert nichts auf Render.
- Auf Render in der Shell des Dienstes: `node docs/sql/altbestand_zaehlen.mjs /var/data/bringmove.db /var/data/uploads`
- Alternativ an einer Sicherungskopie (`/var/data/backups/…`) statt an der laufenden Datenbank. Das ist noch vorsichtiger, Teil B entfällt dann.

### Was die Abfrage zählt – und wie sicher es ist

**SICHER** heißt: Es folgt direkt aus den Einträgen. **VERMUTUNG** heißt: Es ist nur aus vorhandenen oder fehlenden Verknüpfungen geschlossen. Ein Foto trägt kein Kennzeichen, *wofür* es aufgenommen wurde. Ob ein nie verknüpftes Foto wirklich ein Ausweis ist, wüsste man nur durch Ansehen, und das macht die Abfrage bewusst nicht.

| Bereich | Merkmal | Sicherheit |
|---|---|---|
| 0 Gesamt | Uploads insgesamt / privat (nach PR #116) / Altbestand | SICHER |
| **1 Möglicherweise nie eingereicht** | Fotos ohne jede Verknüpfung von Fahrer- oder Firmenkonten, die **keine** Unterlagen eingereicht haben – vermutlich abgebrochene Anmeldung (mit Altersgruppen und Anzahl der Konten) | **VERMUTUNG** |
| | Fotos ohne Verknüpfung von Fahrerkonten **mit** eingereichten Unterlagen – vermutlich neu aufgenommene Prüffotos, aber auch verworfene Auftrags- oder Inseratsfotos möglich | **VERMUTUNG** |
| **2 Eingereicht** | Unterlagen insgesamt, Altbestand / privat, Konten je Prüfstatus (`verified` / `pending` / `incomplete` / `rejected` / `suspended`), Unterlagen gelöschter Konten | SICHER |
| **3 Nicht mehr zugeordnet** | Uploads ohne jede Verknüpfung (alle Konten), davon Altbestand, von Fahrern, von gelöschten Konten, nach Alter | SICHER |
| | davon von Kundenkonten – vermutlich abgebrochene Anfrage, abgebrochenes Inserat oder altes Profilbild | **VERMUTUNG** |
| | Dateien im Ordner ohne Eintrag / Einträge, deren Datei fehlt | nur mit Teil B, dann SICHER |
| **4 Selfies** | Selfies insgesamt, Konten mit genau einem / mehreren Selfies, Zahl der älteren (wiederholten) Selfies, höchste Zahl bei einem Konto | SICHER |
| **5 Ausweis / Führerschein** | Anzahl je Art (Vorder- und Rückseite, Führerschein, Gewerbenachweis); Rückseite/Führerschein bei nicht freigegebenen Konten (Frist greift nicht); bei Freigabe vor weniger als 30 Tagen (wird noch gelöscht); von gelöschten Konten; alte Kunden-Ausweisprüfung | SICHER |

**Was die Abfrage nicht feststellen kann:**
- **Was auf einem Foto zu sehen ist.** Ein Prüffoto lässt sich nur über die Verknüpfung erkennen. Ein Foto, das nie eingereicht wurde, kann ein Ausweis, ein Selfie oder ein ganz anderes Bild sein.
- **Ob eine Datei schon von Hand gelöscht wurde.** Das geht nur mit Teil B (Dateinamen zählen).
- **Kopien in Sicherungen** (`/var/data/backups/`, Render-Snapshots). Dort stehen gelöschte Einträge weiter, bis die Sicherung abläuft (Datenbank-Sicherung 7 Tage).
- **Kopien bei Nutzern oder Teammitgliedern** (z. B. heruntergeladen oder als Bildschirmfoto).

## 6. Fragen an den Anwalt

1. **30 Tage nach Freigabe** für Ausweis-Rückseite und Führerschein: angemessen, zu lang oder zu kurz? Gilt die Frist ab der letzten oder ab der ersten Freigabe?
2. **Ausweis-Vorderseite und Selfies:** Dürfen sie unbefristet bleiben? Wenn nicht, wie lange? Reicht nach einer Frist z. B. ein Prüfvermerk („geprüft am …, durch …“) statt des Fotos?
3. **Wiederholte Selfies:** Darf jedes einzelne aufbewahrt werden, oder nur das neueste beziehungsweise die der letzten X Monate?
4. **Gewerbenachweis:** Gibt es eine Aufbewahrungspflicht? Wie lange (z. B. steuer- oder handelsrechtlich)?
5. **Abgelehnte Bewerber:** Wie lange dürfen ihre Unterlagen bleiben (z. B. für Rückfragen, Missbrauchsabwehr, erneute Bewerbung)?
6. **Gesperrte Fahrer:** Wie lange (z. B. bis zum Ende möglicher Streitfälle)?
7. **Nie abgeschlossene oder nie eingereichte Anmeldungen:** Sind 24 Stunden für neue Fotos (PR #116) richtig? Was gilt für den Altbestand: löschen oder eine Frist setzen?
8. **Kontolöschung:** Müssen Prüfunterlagen sofort mitgelöscht werden, oder ist eine Aufbewahrung zulässig oder sogar nötig (offene Aufträge, Rückforderungen, Haftung)? Gilt das auch für den Altbestand?
9. **Sicherungskopien:** Reicht es, wenn gelöschte Fotos mit dem Ablauf der Sicherung (heute 7 Tage) verschwinden?
10. **Datenschutzerklärung / Verarbeitungsverzeichnis:** Welche der Fristen müssen dort stehen?

## 7. Nächste Schritte (alles erst nach deiner Freigabe)

1. Zählabfrage auf Render ausführen (Abschnitt 5) – **nur mit gesonderter Zustimmung**.
2. Anwalt klären lassen (Abschnitt 6).
3. Danach einen eigenen Plan für die Umsetzung der Fristen und für den Altbestand. Vorher werden keine Fotos verschoben, gelöscht oder verändert.
4. PR #116 bleibt bis dahin offen, nichts wird gemergt oder deployed.
