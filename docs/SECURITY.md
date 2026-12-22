# Sicherheit & Datenschutz – Stand und Pflichten vor dem Livegang

## Umgesetzt
- Passwörter mit scrypt + Salt; Mindestanforderungen an Passwörter.
- Sitzungen als signierte Tokens (HS256) **mit** serverseitiger Sitzungstabelle → Abmelden/Sperren wirkt sofort; Sitzungsliste und „überall abmelden“ für Nutzer.
- Rollenprüfung serverseitig bei jedem Endpunkt; Fahrer sehen Adressen erst nach Annahme bzw. bestätigter Abholung.
- Abhol-/Übergabecodes: 6 Ziffern, **im Klartext** in der Datenbank (nicht gehasht – frühere Angabe hier war falsch). Sehen kann sie nur der Kunde des Auftrags; Fahrer und Mitarbeiterkonten aller Rollen (auch Inhaber) bekommen über die API keinen Code (seit 20.12.2026, `orderView` in `orders.ts`, Test `backend/test/codes-access.test.ts`). Ausnahme: Der SMS-Postausgang (`/api/admin/sms`, nur Inhaber/Administration) enthält die Abholcode-SMS an Verkäufer. 3 Fehlversuche → gesperrt.
- IBAN AES-256-GCM-verschlüsselt, Änderung nur mit Passwort, Sicherheitsbenachrichtigung.
- Live-Standort nur mit Freigabe des Kuriers je Auftrag, nur im Status „Unterwegs“, gerundet, ohne Verlauf, mit automatischem Ende und Löschung (`backend/src/location.ts`). Team und Firmenkonto sehen ihn nicht.
- E-Mail-Links zweckgebunden und befristet, Passwort vergessen ohne Kontenaufzählung, Drosselung.
- **Support-Konsole:** nur Konten mit Mitarbeiterrolle; Sperre nach 5 Fehlversuchen für 15 Minuten; Rollen mit geringsten Rechten; Kontaktdaten (Telefon, Geburtsdatum) nur ab Rolle Administration; Zugang entziehen beendet alle Sitzungen sofort; letzter Inhaber kann nicht entfernt werden; Audit-Protokoll; strenge Content-Security-Policy (keine Inline-Skripte), `X-Frame-Options: DENY`, `noindex`, `no-store`; Nutzerdaten werden ausschließlich als Text eingesetzt (kein `innerHTML`) – geprüft mit einem Skript-Text im Klicktest.

## Pflicht vor dem Livegang (Konfiguration)
| Variable | Warum |
|---|---|
| `NODE_ENV=production` | sonst stehen SMS-Codes in der API-Antwort (Entwicklungsmodus). Schutz: Der Server **startet nicht**, wenn `PUBLIC_URL` eine https-Adresse ist und `NODE_ENV` nicht `production`. `/api/admin/*` ist seit 30.11.2026 nur noch mit `DEV_OPEN_ADMIN=true` (lokal) ohne Anmeldung offen. **Auszahlungsschutz (17.12.2026):** Der Guthabenschutz ist aus, wenn `NODE_ENV` nicht `production` ist. Der Server startet trotzdem, wenn `PUBLIC_URL` keine https-Adresse ist oder `ALLOW_DEV_ON_PUBLIC_URL=true` gesetzt ist. Fahrer könnten dann Testverdienst als auszahlbar sehen und beantragen. Eine SEPA-Datei entsteht daraus nie, weil die SEPA-Prüfung immer gilt. |
| `JWT_SECRET` (≥ 32 zufällige Zeichen) | Signatur der Sitzungen |
| `ADMIN_KEY` (lang, zufällig) oder leer lassen und nur Mitarbeiterkonten nutzen | Notfallzugang; wirkt als Inhaber |
| `PAYOUT_ENCRYPTION_KEY` | eigener Schlüssel für IBANs, getrennt vom JWT-Geheimnis. **Nie wechseln**, siehe „Bestehendes Risiko beim IBAN-Schlüssel“ |
| `SEPA_EXPORT_KEY` | Pflicht für SEPA-Exporte im Live-Betrieb (ohne gültigen Wert: 409 `key_config`, kein Export). Siehe „SEPA-Exportschlüssel“ |
| HTTPS vor dem Backend | Tokens und Daten nur verschlüsselt übertragen |
| Backups der SQLite-Datei + Upload-Ordner (verschlüsselt) | Datenverlust vermeiden |

Erstes Mitarbeiterkonto auf dem Server: `cd backend && npm run staff:create -- <E-Mail> <Vorname> <Nachname> owner` (Passwort wird abgefragt).

## SEPA-Exportschlüssel (`SEPA_EXPORT_KEY`, seit 17.12.2026)
SEPA-Dateien werden beim Export verschlüsselt in `sepa_exports` gespeichert und erst nach dem Commit ausgeliefert. Dafür gibt es einen eigenen, vollständig getrennten Schlüssel. Die bestehende Verschlüsselung von IBANs und Zwei-Faktor-Geheimnissen bleibt unverändert und nutzt ihn nicht.

**Erzeugung:** ausschließlich mit einem kryptografisch sicheren Zufallsgenerator, genau 32 Bytes:
- `openssl rand -hex 32` oder
- `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Jeder Schlüssel wird neu erzeugt. Nie wiederverwendet werden `PAYOUT_ENCRYPTION_KEY`, `JWT_SECRET`, `ADMIN_KEY`, ein früherer SEPA-Exportschlüssel oder ein Beispielwert aus Dokumentation oder Tests. Ob ein von Render erzeugter Wert (`generateValue`) das Format erfüllt, ist nicht geprüft (Annahme); deshalb selbst erzeugen.

**Prüfung durch den Server** (beim Start, ohne den Wert auszugeben). Ein Schlüssel ist ungültig, wenn er
- nicht genau 32 Bytes als 64 Hex-Zeichen oder Base64/Base64url ist,
- aus nur einem wiederholten Byte besteht (z. B. lauter Nullen),
- oder gleich `PAYOUT_ENCRYPTION_KEY`, `JWT_SECRET` oder `ADMIN_KEY` ist (als Text und als dekodierte Bytes).

Ein ungültiger oder fehlender Schlüssel sperrt nur neue Exporte (409 `key_config`), auch in der Entwicklung. Nur wenn die Variable fehlt und der Server im Entwicklungsmodus läuft, gilt ein abgeleiteter Entwicklungsschlüssel. Ob ein Wert wirklich zufällig ist, kann der Server nicht feststellen; das sichert allein das Erzeugungsverfahren.

**Speicherung:**
- Nur als geheime Umgebungsvariable beim Hoster (Render-Dashboard, als Geheimnis), nicht in `render.yaml`, nicht im Repository, nicht in `.env.example` (dort nur der leere Eintrag), nicht im Chat, nicht in Tickets, E-Mails oder Screenshots.
- Eine Sicherungskopie liegt getrennt von den Datenbanksicherungen, z. B. in einem Passwort-Manager mit Zugriff nur für den Eigentümer. Liegen Schlüssel und Datenbanksicherung zusammen, schützt die Verschlüsselung die gespeicherten Dateien nicht.
- Frühere Schlüssel werden genauso aufbewahrt, bis sie entfernt werden dürfen.

Die Anwendung schreibt die Werte nie in Protokoll, `audit_log`, API-Antworten, Fehlermeldungen oder die Konsole. Sichtbar ist nur die Schlüsselkennung (16 Hex-Zeichen, Einwegableitung).

**Startprüfung (Fail-closed):** Beim Start meldet der Server den Schlüsselstatus (nur Kennungen). Danach entschlüsselt er jeden **offenen** Export (mindestens eine Auszahlung „in Überweisung“) und vergleicht den Prüfwert. Gelingt das für einen offenen Export nicht, **startet der Server nicht**. Die Meldung nennt Export, Nachrichtenkennung und die benötigte Schlüsselkennung. Den passenden Wert dann als `SEPA_EXPORT_KEY` oder `SEPA_EXPORT_KEY_PREVIOUS` setzen. Bestandsdaten (IBANs, Zwei-Faktor-Geheimnisse) liest die Startprüfung nicht.

**Wechsel des SEPA-Exportschlüssels:**
1. Den bisherigen Wert in `SEPA_EXPORT_KEY_PREVIOUS` eintragen (mehrere kommagetrennt).
2. Den neuen Wert als `SEPA_EXPORT_KEY` setzen.
3. Neu starten.
4. Den alten Wert erst entfernen, wenn **kein offener Export** mehr von ihm abhängt. Die Konsole (Auszahlungen → Schlüsselstatus) zeigt je früherem Schlüssel, wie viele offene Exporte ihn noch brauchen, und „darf entfernt werden“ erst bei 0. Wird er zu früh entfernt, startet der Server nicht; der Wert muss dann wieder eingetragen werden. Abgeschlossene Exporte sind danach nicht mehr lesbar; das ist gewollt.
5. **Bei Verdacht auf Offenlegung** sofort wechseln (Schritte 1–3). Wer den alten Schlüssel und eine Datenbanksicherung besitzt, kann die damit verschlüsselten Dateien lesen.

**Gestörter Export** (Datei trotz Commit nicht entschlüsselbar oder Prüfwert falsch; nur bei Beschädigung oder Manipulation der Datenbank):
1. Der Abruf antwortet mit 409 `export_unavailable`, es wird protokolliert, die Konsole zeigt den Export rot als „gestört“. Die Auszahlungen bleiben „in Überweisung“ und werden **nicht** automatisch zurückgesetzt (die Datei könnte schon bei der Bank sein).
2. Für diese Auszahlungen entsteht keine neue Datei, solange sie „in Überweisung“ sind.
3. Klärung mit Kontoauszug bzw. Online-Banking über die Nachrichtenkennung:
   - Datei nie abgerufen (Abrufzähler 0): Sie kann nicht eingereicht sein. Auszahlungen mit Grund „SEPA-Datei nicht verfügbar – nicht eingereicht“ auf „fehlgeschlagen“ setzen.
   - Datei abgerufen und Sammelüberweisung ausgeführt: jede Auszahlung auf „ausgezahlt“.
   - Datei abgerufen, aber nicht eingereicht oder abgelehnt: „fehlgeschlagen“ mit Grund.
4. Bei „fehlgeschlagen“ ist der Verdienst wieder verfügbar; ein neuer Antrag landet in einem neuen Export.
5. Der gestörte Export bleibt mit Kennzeichnung in der Liste und wird nie gelöscht.

**Abweichung:** Weicht der aktuelle Datenbankstand von einer gespeicherten Datei ab (Betrag, Fahrer, Verwendungszweck, Empfänger/IBAN, Status, Anzahl, Summe), zeigt die Konsole „Abweichung“ mit Feld, Wert beim Export und aktuellem Wert (für Fahrer, Empfänger und IBAN nur „geändert“). Die Datei bleibt unverändert abrufbar; vor dem Abruf warnt die Konsole. Keine automatische Folge, Klärung wie beim gestörten Export Nr. 3.

**Exportkonflikt** (eine bereits exportierte Auszahlung steht wieder auf „beantragt“; nur durch eine Änderung außerhalb der API möglich):
- Jeder neue Export bricht vollständig ab (409 `export_conflict`, keine Datei, keine Statusänderung); jeder manuelle Statuswechsel dieser Auszahlung wird abgelehnt. Die Konsole zeigt sie rot mit „Exportkonflikt“ und der Nachrichtenkennung des früheren Exports.
- **Auflösung nur außerhalb der Anwendung** (eine Funktion dafür gibt es bewusst nicht):
  1. Datenbank sichern.
  2. Den Status der betroffenen Auszahlung auf „in Überweisung“ (`processing`) zurückstellen, also auf den Stand, den der Export festhält. Nur diese eine Zeile in `payouts` ändern.
  3. Die Rückstellung mit Datum, Auszahlung, Nachrichtenkennung, Grund und Person schriftlich festhalten.
  4. Danach wie beim gestörten Export Nr. 3 mit dem Kontoauszug klären („ausgezahlt“ bzw. „fehlgeschlagen“ über die Konsole).

## Bestehendes Risiko beim IBAN-Schlüssel (nicht behoben)
Ein Wechsel von `PAYOUT_ENCRYPTION_KEY`, oder von `JWT_SECRET` ohne gesetzten `PAYOUT_ENCRYPTION_KEY`, macht gespeicherte IBANs **und** Zwei-Faktor-Geheimnisse dauerhaft unlesbar; die Konsolen-Anmeldung mit Zwei-Faktor endet dann mit einem Serverfehler. Eine Unterstützung für diesen Wechsel gibt es nicht. Betroffene beantragte Auszahlungen erscheinen in der Konsole als blockiert (`iban_unreadable`) statt mit Serverfehler; gespeicherte SEPA-Dateien sind nicht betroffen. Bis zu einem eigenen Plan „Schlüsselwechsel für Bestandsdaten“: beide Werte nur ändern, wenn keine IBANs gespeichert sind und niemand die Zwei-Faktor-Anmeldung eingeschaltet hat, oder wenn die Folgen bewusst in Kauf genommen werden.

## Offen / später
- **Übrige Uploads** (Artikelfotos, Abhol-/Übergabefotos, Fotos in Support-Fällen) sind weiterhin über `/uploads/<zufälliger Name>` ohne Anmeldung abrufbar. Ausweis, Selfie und Gewerbenachweis sind seit 30.11.2026 gesperrt und nur über die Konsole (ab Administration) abrufbar. Später: auch Abhol-/Übergabe- und Fall-Fotos nur mit Berechtigung ausliefern. **Analyse 17.12.2026:** `docs/FOTOSCHUTZ_ANALYSE.md`. Priorität 1 in PR #116 (nur für neue Uploads): Prüffotos privat ab dem Hochladen (`PRIVATE_DIR`), neue Waisen nach 24 h gelöscht, neue Unterlagen bei Kontolöschung gelöscht; Altbestand unverändert und weiter gesperrt. Offen (Priorität 2, geplant): Verschlüsselung, Audit je Abruf, 2FA-Pflicht für Unterlagen, Suchmaschinen-Schutz, Löschfristen; Altbestand umlagern nur mit Freigabe.
- Zwei-Faktor-Anmeldung für die Support-Konsole (TOTP) ist gebaut (10.12.2026) – einschalten, bevor weitere Mitarbeitende Zugang bekommen. Seit 19.12.2026 zusätzlich **Anmeldung mit Fingerabdruck (Passkeys, `backend/src/passkeys.ts`)**: Schlüssel gilt nur für bringmove.de (Phishing-sicher), Gerät muss Fingerabdruck/PIN bestätigen, Challenge einmalig 5 Min., Signaturzähler gegen Kopien; Einrichten nur mit Passwort (+ Code bei 2FA). Ein Passkey ersetzt Passwort + Code. Inhaber-Reset unter „Team“ löscht auch die Passkeys.
- Löschfristen: Support-Fälle, Chats, Fotos und Audit-Protokoll brauchen definierte Aufbewahrungsfristen (mit Anwalt/Datenschutz festlegen, dann automatisch löschen). Benachrichtigungen werden bereits nach 90 Tagen gelöscht.
- Drosselung auch für Kunden-Login und Uploads (derzeit nur Passwort-vergessen und Konsole).
- Datenschutz-Folgenabschätzung für Standortdaten und Ausweisfotos prüfen lassen.
- Ausweisfotos: sobald ein Ident-Dienst angebunden ist, eigene Kopien nicht dauerhaft speichern.
