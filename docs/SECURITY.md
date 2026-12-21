# Sicherheit & Datenschutz – Stand und Pflichten vor dem Livegang

## Umgesetzt
- Passwörter mit scrypt + Salt; Mindestanforderungen an Passwörter.
- Sitzungen als signierte Tokens (HS256) **mit** serverseitiger Sitzungstabelle → Abmelden/Sperren wirkt sofort; Sitzungsliste und „überall abmelden“ für Nutzer.
- Rollenprüfung serverseitig bei jedem Endpunkt; Fahrer sehen Adressen erst nach Annahme bzw. bestätigter Abholung.
- Abhol-/Übergabecodes: 6 Ziffern, **im Klartext** in der Datenbank (nicht gehasht – frühere Angabe hier war falsch). Sehen kann sie nur der Kunde des Auftrags; Fahrer und Mitarbeiterkonten aller Rollen (auch Inhaber) bekommen über die API keinen Code (seit 20.12.2026, `orderView` in `orders.ts`, Test `backend/test/codes-access.test.ts`). Ausnahme: Der SMS-Postausgang (`/api/admin/sms`, nur Inhaber/Administration) enthält die Abholcode-SMS an Verkäufer. 3 Fehlversuche → gesperrt.
- IBAN AES-256-GCM-verschlüsselt, Änderung nur mit Passwort, Sicherheitsbenachrichtigung.
- Standort nur während aktiver Fahrt.
- E-Mail-Links zweckgebunden und befristet, Passwort vergessen ohne Kontenaufzählung, Drosselung.
- **Support-Konsole:** nur Konten mit Mitarbeiterrolle; Sperre nach 5 Fehlversuchen für 15 Minuten; Rollen mit geringsten Rechten; Kontaktdaten (Telefon, Geburtsdatum) nur ab Rolle Administration; Zugang entziehen beendet alle Sitzungen sofort; letzter Inhaber kann nicht entfernt werden; Audit-Protokoll; strenge Content-Security-Policy (keine Inline-Skripte), `X-Frame-Options: DENY`, `noindex`, `no-store`; Nutzerdaten werden ausschließlich als Text eingesetzt (kein `innerHTML`) – geprüft mit einem Skript-Text im Klicktest.

## Pflicht vor dem Livegang (Konfiguration)
| Variable | Warum |
|---|---|
| `NODE_ENV=production` | sonst stehen SMS-Codes in der API-Antwort (Entwicklungsmodus). Schutz: Der Server **startet nicht**, wenn `PUBLIC_URL` eine https-Adresse ist und `NODE_ENV` nicht `production`. `/api/admin/*` ist seit 30.11.2026 nur noch mit `DEV_OPEN_ADMIN=true` (lokal) ohne Anmeldung offen. |
| `JWT_SECRET` (≥ 32 zufällige Zeichen) | Signatur der Sitzungen |
| `ADMIN_KEY` (lang, zufällig) oder leer lassen und nur Mitarbeiterkonten nutzen | Notfallzugang; wirkt als Inhaber |
| `PAYOUT_ENCRYPTION_KEY` | eigener Schlüssel für IBANs, getrennt vom JWT-Geheimnis |
| HTTPS vor dem Backend | Tokens und Daten nur verschlüsselt übertragen |
| Backups der SQLite-Datei + Upload-Ordner (verschlüsselt) | Datenverlust vermeiden |

Erstes Mitarbeiterkonto auf dem Server: `cd backend && npm run staff:create -- <E-Mail> <Vorname> <Nachname> owner` (Passwort wird abgefragt).

## Offen / später
- **Übrige Uploads** (Artikelfotos, Abhol-/Übergabefotos, Fotos in Support-Fällen) sind weiterhin über `/uploads/<zufälliger Name>` ohne Anmeldung abrufbar. Ausweis, Selfie und Gewerbenachweis sind seit 30.11.2026 gesperrt und nur über die Konsole (ab Administration) abrufbar. Später: auch Abhol-/Übergabe- und Fall-Fotos nur mit Berechtigung ausliefern. **Analyse 17.12.2026:** `docs/FOTOSCHUTZ_ANALYSE.md`. Priorität 1 in PR #116 (nur für neue Uploads): Prüffotos privat ab dem Hochladen (`PRIVATE_DIR`), neue Waisen nach 24 h gelöscht, neue Unterlagen bei Kontolöschung gelöscht; Altbestand unverändert und weiter gesperrt. Offen (Priorität 2, geplant): Verschlüsselung, Audit je Abruf, 2FA-Pflicht für Unterlagen, Suchmaschinen-Schutz, Löschfristen; Altbestand umlagern nur mit Freigabe.
- Zwei-Faktor-Anmeldung für die Support-Konsole (TOTP) ist gebaut (10.12.2026) – einschalten, bevor weitere Mitarbeitende Zugang bekommen. Seit 19.12.2026 zusätzlich **Anmeldung mit Fingerabdruck (Passkeys, `backend/src/passkeys.ts`)**: Schlüssel gilt nur für bringmove.de (Phishing-sicher), Gerät muss Fingerabdruck/PIN bestätigen, Challenge einmalig 5 Min., Signaturzähler gegen Kopien; Einrichten nur mit Passwort (+ Code bei 2FA). Ein Passkey ersetzt Passwort + Code. Inhaber-Reset unter „Team“ löscht auch die Passkeys.
- Löschfristen: Support-Fälle, Chats, Fotos und Audit-Protokoll brauchen definierte Aufbewahrungsfristen (mit Anwalt/Datenschutz festlegen, dann automatisch löschen). Benachrichtigungen werden bereits nach 90 Tagen gelöscht.
- Drosselung auch für Kunden-Login und Uploads (derzeit nur Passwort-vergessen und Konsole).
- Datenschutz-Folgenabschätzung für Standortdaten und Ausweisfotos prüfen lassen.
- Ausweisfotos: sobald ein Ident-Dienst angebunden ist, eigene Kopien nicht dauerhaft speichern.
