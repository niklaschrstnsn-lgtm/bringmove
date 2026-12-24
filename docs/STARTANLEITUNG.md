# BringMove online bringen – Schritt für Schritt (alles im Handy-Browser)

Ziel: **bringmove.de** zeigt die Website, **bringmove.de/app** die Web-App (auf dem Handy „Zum Startbildschirm hinzufügen“ → wie eine App), **bringmove.de/console** die Support-Konsole. Alles läuft auf **einem** Server bei Render (Frankfurt).

Reihenfolge so wählen, dass nichts wartet: Schritte 1–4 kannst du parallel anstoßen; Stripe (Schritt 5) dauert wegen der Firmenprüfung am längsten.

## 0. Vorstart: nur Website + Warteliste (aktuell, ab 07.12.2026)
**Seit 24.12.2026 setzt `render.yaml` wieder `LAUNCH_MODE=waitlist` (Warteliste, App nur mit Zugangscode).** Der folgende Vorstart gilt nur mit `LAUNCH_MODE=waitlist`: Website und Warteliste laufen, die Web-App wird nicht gebaut, die Konsole ist für den Inhaber erreichbar.
Pflicht dafür sind nur Impressum und Datenschutz (`website/site.config.mjs → legalReady`) und Brevo für die Bestätigungs-Mails; Twilio, Stripe und AGB erst zum App-Start.
Domain bringmove.de liegt bei one.com (gekauft 07.12.2026) → DNS-Einträge aus Render (Custom Domains) dort setzen.

## 1. Rechtliches (Pflicht vor dem öffentlichen Start)
- Rechtsform/Gewerbe: erledigt – Einzelunternehmen, angemeldet am 08.12.2026. Offen: Fragebogen zur steuerlichen Erfassung, Kleinunternehmerregelung (Steuerberater fragen).
- Angaben für das **Impressum** an mich: vollständiger Name bzw. Firma, ladungsfähige Anschrift, Telefonnummer, ggf. USt-IdNr.
- **Datenschutzerklärung und AGB** (Kunden + Fahrer) von einem Anwalt oder einem seriösen Generator für Plattformen erstellen/prüfen lassen.
- Technischer Schutz: Der Server-Build **bricht ab**, solange Impressum/Datenschutz/AGB noch Platzhalter enthalten. Für einen nicht öffentlichen Testlauf gibt es `WEBSITE_DRAFT=true`.

## 2. Render-Konto und Server
1. render.com → „Sign up“ mit **GitHub**.
2. Dashboard → **New → Blueprint** → Repository `bringmove` wählen → Render liest `render.yaml`.
3. Plan **Starter** (ca. 7 $/Monat) + 1 GB Speicher bestätigen (Preise vorher auf render.com/pricing prüfen).
4. Unter **Environment** die markierten Werte eintragen (nicht in den Chat!):
   - `OWNER_EMAIL`, `OWNER_PASSWORD` – dein Login für die Support-Konsole (nach dem ersten Start `OWNER_PASSWORD` wieder löschen)
   - Brevo- und SEPA-Werte aus den Schritten 4 und 6 (SMS laufen ebenfalls über Brevo, Schritt 3)
5. „Manual Deploy“ → nach einigen Minuten ist der Server unter `bringmove.onrender.com` erreichbar.

## 3. SMS (Brevo)
Die SMS (Handynummer bestätigen, Abholcode für Verkäufer) laufen über dasselbe Brevo-Konto wie die E-Mails – kein zweiter Anbieter nötig.
1. brevo.com → oben rechts Kontoname → **Pläne & Kontingente** (bzw. „Abrechnung“) → **SMS-Guthaben kaufen**. Zum Start reichen 100–200 SMS (Preis pro SMS nach Deutschland vorher in Brevo prüfen).
2. In Render steht schon `SMS_PROVIDER=brevo` und `SMS_SENDER=BringMove` (Absendername, max. 11 Zeichen). Der vorhandene `BREVO_API_KEY` reicht.
3. „Manual Deploy“. Im Render-Log steht dann „SMS: Versand über Brevo (Absender BringMove)“. Fehler stehen dort als „SMS-Versand (Brevo) fehlgeschlagen“.
4. Test: in der App mit deiner Handynummer registrieren → Code muss per SMS kommen.

Schutz vor Kosten durch Missbrauch (automatisch): nur deutsche Nummern (`SMS_COUNTRIES`, Standard `49`), höchstens 4 Codes pro Nummer und Stunde, 6 pro Konto und Tag, 10 pro Gerät/IP und Stunde, insgesamt `SMS_DAILY_LIMIT` (Standard 300) pro Tag.
Alternative Twilio: `SMS_PROVIDER=twilio` und `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`.

## 4. E-Mail (Brevo) und Domain
1. brevo.com → Konto → Domain **bringmove.de** hinzufügen → Brevo zeigt DNS-Einträge (SPF, DKIM, DMARC).
2. Beim Domain-Anbieter von bringmove.de diese Einträge setzen.
3. In Render: `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` (z. B. hallo@bringmove.de), `EMAIL_FOOTER_ADDRESS` (Name + Anschrift).
4. Domain auf Render zeigen lassen: Render → Service → **Settings → Custom Domains** → `bringmove.de` und `www.bringmove.de` hinzufügen → die angezeigten DNS-Einträge beim Domain-Anbieter setzen. HTTPS richtet Render automatisch ein.

## 5. Zahlungsanbieter (Stripe)
stripe.com → Konto → Unternehmensdaten + Bankkonto → Prüfung abwarten → **Connect** aktivieren. Danach mir Bescheid geben: Ich schließe Stripe an (`PAYMENT_PROVIDER=stripe`, Schlüssel trägst du in Render ein). Bis dahin läuft die Bezahlung im **Testmodus** (überall als „Testzahlung“ sichtbar) – **öffentlich starten erst mit echtem Anbieter**.

## 6. Fahrer-Auszahlungen
In Render `SEPA_DEBTOR_NAME` (Kontoinhaber) und `SEPA_DEBTOR_IBAN` (dein Geschäftskonto). Die Konsole erzeugt daraus die Sammelüberweisung für dein Online-Banking.

## 7. Abnahme vor dem Start (mache ich mit dir zusammen)
- Konsole anmelden, ersten Fahrer prüfen und freigeben.
- Mit zwei echten Handys einen Auftrag komplett durchspielen (Registrierung mit SMS, Anfrage, Angebot, Zahlung, Abholung, Übergabe, Beleg).
- Danach „Mit Zahlungsanbieter live“ schalten und die Website-Warteliste mit der Start-Mail informieren.

## Was der Server bei Problemen meldet
Beim Start stehen im Render-Log Warnungen, falls SMS, E-Mail oder echte Zahlungen noch fehlen. `GET /api/health` muss `ok: true` liefern.
