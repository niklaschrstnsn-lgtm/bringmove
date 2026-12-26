-- BringMove: Altbestand an Prüfunterlagen ZÄHLEN – nur lesen (Stand 17.12.2026)
-- Gehört zu docs/LOESCHREGELN_UEBERSICHT.md (Abschnitt 5). Nicht ohne gesonderte Zustimmung des Eigentümers auf Render ausführen.
--
-- Diese Abfrage:
--   * enthält nur SELECT (kein INSERT/UPDATE/DELETE/CREATE/DROP/PRAGMA-Schreiben),
--   * gibt nur Zahlen aus: keine Namen, E-Mail-Adressen, Telefonnummern, Konto-IDs, Dateinamen oder genauen Zeitpunkte,
--   * öffnet keine Fotos (sie liest nur Datenbank-Einträge, nie den Upload-Ordner).
-- Ausführen nur mit schreibgeschützt geöffneter Datenbank, z. B. mit dem Skript docs/sql/altbestand_zaehlen.mjs.
--
-- Spalte „sicherheit“:
--   SICHER    = folgt direkt aus den Einträgen (z. B. „steht in driver_documents als Selfie“).
--   VERMUTUNG = nur aus fehlenden/vorhandenen Verknüpfungen geschlossen. Ein Foto hat kein Kennzeichen, WOFÜR es
--               aufgenommen wurde; ob ein nie verknüpftes Foto wirklich ein Ausweis ist, wüsste man nur durch Ansehen.
--
-- Altbestand = Uploads ohne Kennzeichen 'private/' (alles vor PR #116; nach PR #116 nur noch Fotos älterer App-Versionen).

WITH
now_ms AS (SELECT CAST(strftime('%s', 'now') AS INTEGER) * 1000 AS t),
-- Jede Stelle, an der ein Upload verwendet wird (Stand Code 17.12.2026: 9 Stellen)
refs AS (
            SELECT upload_id AS id FROM driver_documents
  UNION     SELECT avatar_upload FROM users WHERE avatar_upload IS NOT NULL
  UNION     SELECT upload_id FROM order_photos
  UNION     SELECT u.id FROM orders o JOIN uploads u ON u.file = o.image WHERE o.image IS NOT NULL
  UNION     SELECT upload_id FROM item_images
  UNION     SELECT upload_id FROM case_photos
  UNION     SELECT driver_photo FROM listings WHERE driver_photo IS NOT NULL
  UNION     SELECT vehicle_photo FROM listings WHERE vehicle_photo IS NOT NULL
  UNION     SELECT trade_license_upload FROM companies WHERE trade_license_upload IS NOT NULL
  UNION     SELECT j.value FROM claim_statements s, json_each(s.photo_ids) j
),
up AS (
  SELECT u.id, u.created_at,
         (u.file LIKE 'private/%') AS is_private,
         (u.id IN (SELECT id FROM refs)) AS referenced,
         (SELECT role FROM users x WHERE x.id = u.user_id) AS role,
         (SELECT deleted_at IS NOT NULL FROM users x WHERE x.id = u.user_id) AS owner_deleted,
         EXISTS (SELECT 1 FROM driver_documents d WHERE d.user_id = u.user_id) AS owner_submitted,
         (SELECT verification FROM drivers d WHERE d.user_id = u.user_id) AS owner_verification,
         CASE WHEN (SELECT t FROM now_ms) - u.created_at < 86400000 THEN '1: unter 1 Tag'
              WHEN (SELECT t FROM now_ms) - u.created_at < 7 * 86400000 THEN '2: 1-7 Tage'
              WHEN (SELECT t FROM now_ms) - u.created_at < 30 * 86400000 THEN '3: 8-30 Tage'
              ELSE '4: über 30 Tage' END AS age
  FROM uploads u
),
doc AS (
  SELECT d.kind, d.user_id, dr.verification, dr.verified_at, (u.file LIKE 'private/%') AS is_private,
         (SELECT deleted_at IS NOT NULL FROM users x WHERE x.id = d.user_id) AS owner_deleted
  FROM driver_documents d JOIN uploads u ON u.id = d.upload_id LEFT JOIN drivers dr ON dr.user_id = d.user_id
)

-- ===== 0. Gesamtbild =====
SELECT '0 Gesamt' AS bereich, 'Uploads insgesamt (alle Fotos)' AS merkmal, COUNT(*) AS anzahl, 'SICHER' AS sicherheit FROM up
UNION ALL SELECT '0 Gesamt', 'davon privat gespeichert (nach PR #116)', COUNT(*), 'SICHER' FROM up WHERE is_private
UNION ALL SELECT '0 Gesamt', 'davon Altbestand (ohne private/)', COUNT(*), 'SICHER' FROM up WHERE NOT is_private

-- ===== 1. Möglicherweise nie eingereichte Prüfunterlagen (Altbestand, nirgends verknüpft) =====
UNION ALL SELECT '1 Nie eingereicht?', 'nirgends verknüpft, Fahrer-/Firmenkonto OHNE eingereichte Unterlagen – wahrscheinlich abgebrochene Anmeldung', COUNT(*), 'VERMUTUNG'
  FROM up WHERE NOT is_private AND NOT referenced AND role = 'driver' AND NOT owner_submitted
UNION ALL SELECT '1 Nie eingereicht?', '  davon nach Alter ' || age, COUNT(*), 'VERMUTUNG'
  FROM up WHERE NOT is_private AND NOT referenced AND role = 'driver' AND NOT owner_submitted GROUP BY age
UNION ALL SELECT '1 Nie eingereicht?', '  betroffene Konten (nur Anzahl)', COUNT(DISTINCT (SELECT user_id FROM uploads WHERE id = up.id)), 'VERMUTUNG'
  FROM up WHERE NOT is_private AND NOT referenced AND role = 'driver' AND NOT owner_submitted
UNION ALL SELECT '1 Nie eingereicht?', 'nirgends verknüpft, Fahrer-/Firmenkonto MIT eingereichten Unterlagen – evtl. neu aufgenommene/ersetzte Prüffotos oder verworfene Auftragsfotos', COUNT(*), 'VERMUTUNG'
  FROM up WHERE NOT is_private AND NOT referenced AND role = 'driver' AND owner_submitted

-- ===== 2. Eingereichte Unterlagen (stehen in driver_documents) =====
UNION ALL SELECT '2 Eingereicht', 'Unterlagen insgesamt', COUNT(*), 'SICHER' FROM doc
UNION ALL SELECT '2 Eingereicht', '  davon Altbestand (öffentlicher Ordner, gesperrt)', COUNT(*), 'SICHER' FROM doc WHERE NOT is_private
UNION ALL SELECT '2 Eingereicht', '  davon privat (nach PR #116)', COUNT(*), 'SICHER' FROM doc WHERE is_private
UNION ALL SELECT '2 Eingereicht', 'Konten mit Unterlagen, Prüfstatus ' || COALESCE(verification, 'kein Fahrerkonto'), COUNT(DISTINCT user_id), 'SICHER' FROM doc GROUP BY verification
UNION ALL SELECT '2 Eingereicht', 'Unterlagen von gelöschten Konten', COUNT(*), 'SICHER' FROM doc WHERE owner_deleted

-- ===== 3. Nicht mehr zugeordnete Dateien (Uploads ohne jede Verknüpfung) =====
UNION ALL SELECT '3 Nicht zugeordnet', 'Uploads ohne jede Verknüpfung (alle Konten)', COUNT(*), 'SICHER' FROM up WHERE NOT referenced
UNION ALL SELECT '3 Nicht zugeordnet', '  davon Altbestand (ohne private/)', COUNT(*), 'SICHER' FROM up WHERE NOT referenced AND NOT is_private
UNION ALL SELECT '3 Nicht zugeordnet', '  davon von Kundenkonten – wahrscheinlich abgebrochene Anfrage/Inserat/Profilbild', COUNT(*), 'VERMUTUNG' FROM up WHERE NOT referenced AND role = 'customer'
UNION ALL SELECT '3 Nicht zugeordnet', '  davon von Fahrer-/Firmenkonten (siehe Bereich 1)', COUNT(*), 'SICHER' FROM up WHERE NOT referenced AND role = 'driver'
UNION ALL SELECT '3 Nicht zugeordnet', '  davon von gelöschten Konten', COUNT(*), 'SICHER' FROM up WHERE NOT referenced AND owner_deleted
UNION ALL SELECT '3 Nicht zugeordnet', '  davon nach Alter ' || age, COUNT(*), 'SICHER' FROM up WHERE NOT referenced GROUP BY age
UNION ALL SELECT '3 Nicht zugeordnet', 'Einträge, deren Datei fehlt / Dateien ohne Eintrag', NULL, 'NICHT PER SQL – siehe Skript, Teil B'

-- ===== 4. Selfies und wiederholte Selfies =====
UNION ALL SELECT '4 Selfies', 'Selfies insgesamt (eingereicht)', COUNT(*), 'SICHER' FROM doc WHERE kind = 'selfie'
UNION ALL SELECT '4 Selfies', 'Konten mit genau 1 Selfie', COUNT(*), 'SICHER' FROM (SELECT user_id FROM doc WHERE kind = 'selfie' GROUP BY user_id HAVING COUNT(*) = 1)
UNION ALL SELECT '4 Selfies', 'Konten mit mehreren Selfies (wiederholte Live-Selfies)', COUNT(*), 'SICHER' FROM (SELECT user_id FROM doc WHERE kind = 'selfie' GROUP BY user_id HAVING COUNT(*) > 1)
UNION ALL SELECT '4 Selfies', 'ältere Selfies (alle außer dem jeweils neuesten)', COALESCE(SUM(n - 1), 0), 'SICHER' FROM (SELECT COUNT(*) n FROM doc WHERE kind = 'selfie' GROUP BY user_id)
UNION ALL SELECT '4 Selfies', 'höchste Zahl Selfies bei einem Konto', COALESCE(MAX(n), 0), 'SICHER' FROM (SELECT COUNT(*) n FROM doc WHERE kind = 'selfie' GROUP BY user_id)

-- ===== 5. Ausweis- und Führerscheindokumente =====
UNION ALL SELECT '5 Ausweis/Führerschein', CASE kind WHEN 'id_front' THEN 'Ausweis Vorderseite' WHEN 'id_back' THEN 'Ausweis Rückseite'
    WHEN 'license_front' THEN 'Führerschein Vorderseite' WHEN 'license_back' THEN 'Führerschein Rückseite' WHEN 'trade_license' THEN 'Gewerbenachweis' END,
  COUNT(*), 'SICHER' FROM doc WHERE kind IN ('id_front', 'id_back', 'license_front', 'license_back', 'trade_license') GROUP BY kind
UNION ALL SELECT '5 Ausweis/Führerschein', 'Rückseite/Führerschein bei NICHT freigegebenen Konten (30-Tage-Frist greift nicht)', COUNT(*), 'SICHER'
  FROM doc WHERE kind IN ('id_back', 'license_front', 'license_back') AND COALESCE(verification, '') != 'verified'
UNION ALL SELECT '5 Ausweis/Führerschein', 'Rückseite/Führerschein bei freigegebenen Konten, Freigabe < 30 Tage (wird noch gelöscht)', COUNT(*), 'SICHER'
  FROM doc WHERE kind IN ('id_back', 'license_front', 'license_back') AND verification = 'verified' AND COALESCE(verified_at, 0) >= (SELECT t FROM now_ms) - 30 * 86400000
UNION ALL SELECT '5 Ausweis/Führerschein', 'Ausweis/Führerschein von gelöschten Konten', COUNT(*), 'SICHER'
  FROM doc WHERE kind IN ('id_front', 'id_back', 'license_front', 'license_back') AND owner_deleted
UNION ALL SELECT '5 Ausweis/Führerschein', 'Ausweis-Unterlagen von Konten ohne Fahrerkonto (alte Kunden-Ausweisprüfung)', COUNT(*), 'SICHER'
  FROM doc WHERE kind IN ('id_front', 'id_back') AND verification IS NULL
;
-- Kein ORDER BY: SQLite gibt UNION ALL in der geschriebenen Reihenfolge aus (Gesamtzahl vor den „davon“-Zeilen).
