# Aufgaben für den Eigentümer

> **Neu (06.12.2026): Schnellstart als Web-App.** Niklas will so schnell wie möglich online – als Web-App unter bringmove.de/app auf Render, **mit** Zahlungsanbieter (Stripe) und **mit** SMS-Dienst (Twilio). Schritt-für-Schritt: [`docs/STARTANLEITUNG.md`](docs/STARTANLEITUNG.md).
> **Für den Start nötig, in dieser Reihenfolge:** H-07/H-08 Rechtliches (Impressum, Datenschutz, AGB) · H-02 Render · H-03 Twilio · H-04 Brevo + DNS · H-01 Mollie · H-09 Versicherung. Weiter zurückgestellt: H-05 (Push/App-Stores), H-12 (Ident-Prüfung), Routing-Schlüssel, KI.

Hier stehen **nur** Dinge, die du persönlich erledigen oder entscheiden musst (Konten, Kosten, Verträge, Recht). Alles andere erledigt die CEO-Sitzung selbst.
Status: Offen · In Bearbeitung · Wartet auf Eigentümer · Erledigt · Nicht mehr notwendig

**Wenn du etwas erledigt hast:** Schreib es einfach in den Chat („H-02 erledigt, Anbieter X“). Geheimnisse (Passwörter, API-Schlüssel) bitte **nie** in den Chat oder ins Repository – die trägst du in den Umgebungsvariablen des Servers bzw. in den Umgebungs-Einstellungen von Claude ein.

---

### H-01 · Zahlungsanbieter: Mollie Connect for Marketplaces (entschieden 10.12.2026 – Stripe hat abgelehnt)
- **Priorität:** hoch (blockiert Start mit echtem Geld)
- **Stand 22.12.2026 (Branch `design/neues-app-design`):** Der Gesamtbetrag (Lieferpreis + 2,99 €) läuft wieder über BringMove, 8 % Provision, Trinkgeld 100 % an den Kurier. Dafür ist **Mollie Connect for Marketplaces** nötig, ein normales Geschäftskonto reicht nicht.
- **Warum:** BringMove darf Kundengeld nicht selbst annehmen und weiterleiten (ZAG, `docs/LEGAL_CHECKLIST.md` R-6). Mollie Connect for Marketplaces teilt Zahlungen auf (Plattform / Verkäufer / Fahrer) und hält den Anteil bis zum Erhalt zurück („Delayed routing“, bis 90 Tage). Verkäufer und Fahrer richten ihr Konto bei Mollie ein (Identität + IBAN liegen bei Mollie).
- **Schritte:** 1) Auf mollie.com ein Geschäftskonto anlegen und die Prüfung abschließen. 2) Bei Mollie „Connect for Marketplaces“ und „Delayed routing“ beantragen (Formular bzw. Ansprechpartner bei Mollie). 3) Mir Bescheid geben – den **Test**-API-Schlüssel trägst du über das sichere Formular ein, das ich dir dann zeige (nie in den Chat).
- **Mit Mollie klären (22.12.2026):** Wir ziehen beim Buchen ein und teilen erst nach dem Übergabe-PIN auf. Fragen: Läuft das bei euch als Delayed Routing? Wer trägt die Gebühren bei voller Erstattung? Was passiert mit Beträgen, die nach 90 Tagen nicht aufgeteilt sind? Wann bekommen Kuriere ihr Geld?
- **Optional:** Bei Stripe nach dem Grund der Ablehnung fragen.
- **Was ich brauche:** Freischaltung von Connect for Marketplaces + Testzugang.
- **Schon fertig (Testmodus):** Zahlung, Zurückhalten bis zum Erhalt, Erstattung, Verkäufer-Auszahlungskonto und Auszahlung (`sellerpay.ts`), Fahrerverdienst. Mit Mollie wird nur der Anbieter getauscht (`PAYMENT_PROVIDER=mollie`).
- **Status:** Wartet auf Eigentümer

- **Einrichtung Schritt für Schritt (22.12.2026).** Passwörter, IBAN, Ausweis und Schlüssel gibst nur du ein – nie in den Chat.
  1. **Konto:** https://www.mollie.com/dashboard/signup → Geschäftskonto für BringMove anlegen, Prüfung (Unternehmensdaten, Ausweis, Geschäftskonto-IBAN) abschließen.
  2. **Connect for Marketplaces + Delayed Routing beantragen:** Split-Zahlungen sind nicht von Haus aus an. Im Dashboard den Support/Partner-Manager anschreiben bzw. das Antragsformular aus der Mollie-Doku („Splitting payments“) ausfüllen. Ausdrücklich nennen: Marktplatz, *Delayed Routing* (Freigabe erst nach Lieferung), Bezahlarten Karte, Apple Pay, Google Pay, Klarna/PayPal nur falls möglich.
  3. **Diese Fragen gleich mitschicken:** (a) Können Kuriere als Privatperson ohne Gewerbe aufgenommen werden? Reicht ein Kleingewerbe/Einzelunternehmen? (b) Wir ziehen beim Buchen ein und teilen erst nach dem Übergabe-PIN auf (bis 14 Tage) – passt das als Delayed Routing? (c) Wer trägt die Gebühr bei voller Erstattung? (d) Was passiert mit Beträgen, die nach 90 Tagen nicht aufgeteilt sind? (e) Wann bekommen Kuriere nach der Weiterleitung ihr Geld?
  3b. **Zwei Fragen aus Schritt 5–6 (Weiterleitung nach dem PIN) gleich mitschicken:** (c) Wenn wir eine Erstattung vom eigenen Guthaben bezahlen (ohne `reverseRouting`), dürfen wir den Anteil des Kuriers danach trotzdem noch voll weiterleiten – oder begrenzt ihr Weiterleitungen auf „Zahlbetrag minus Erstattungen“? (e) Bei Trinkgeld leiten wir 100 % weiter – wird eure Transaktionsgebühr dann sicher von unserem Plattform-Guthaben abgezogen und nicht vom weitergeleiteten Betrag? (d) Gehen `reverseRouting` bzw. `routingReversals` auch bei Weiterleitungen, die wir per Delayed Routing erst nach der Zahlung angelegt haben? BringMove ist auf beides vorbereitet: Lehnt Mollie etwas ab, steht es in der Konsole unter „Weiterleitungen“ und kann dort erneut versucht werden.
  4. **OAuth-App anlegen** (für die Kurierkonten): im Mollie-Dashboard **Developers → Your apps → Create application**. Name „BringMove“, Beschreibung „Auszahlungen für Kuriere und Transportunternehmen“, Redirect-URL **`https://bringmove.de/api/mollie/oauth/callback`** (wird in Schritt 3 gebaut), Logo und Markenfarbe #1353D4 für das gemeinsame Onboarding. Speichern → du siehst **Client ID** (beginnt mit `app_`) und **Client Secret**.
  5. **Test-API-Schlüssel:** Developers → API keys → **Test API key** (beginnt mit `test_`) kopieren.
  5b. **Erweiterter Zugriffstoken** (für das Anlegen der Kurierkonten per Client Link): Developers → **Access tokens** → Token erstellen, Recht **clients.write** auswählen (beginnt mit `access_`).
  6. **In Render eintragen** (https://dashboard.render.com/web/srv-dcbhu8e1egvs7394r3g0/env): `MOLLIE_API_KEY` = der **test_**-Schlüssel, `MOLLIE_CLIENT_ID`, `MOLLIE_CLIENT_SECRET`, `MOLLIE_ACCESS_TOKEN`. **`PAYMENT_PROVIDER` noch NICHT auf `mollie` stellen** – Bezahlseite (Schritt 4) Weiterleitung an den Kurier, Erstattungen (Schritt 5–6) und Trinkgeld (Schritt 7) sind gebaut, es fehlen noch die restlichen Schritte bis zum Live-Test. Den Webhook musst du bei Mollie nicht eintragen: BringMove gibt ihn bei jeder Zahlung selbst mit (`https://bringmove.de/api/mollie/webhook`). Ein `live_`-Schlüssel lässt den Server absichtlich nicht starten (Echtgeld-Sperre).
  7. Mir Bescheid geben („Mollie-Test ist eingetragen“) – ohne die Werte.

### H-02 · Hosting: Render.com (entschieden 06.12.2026)
- **Priorität:** hoch
- **Warum:** Ohne Server keine echten Nutzer. Das Backend braucht einen Node-Prozess mit dauerhaftem Speicher (SQLite-Datei + Upload-Ordner).
- **Optionen:** kleiner VPS in Deutschland (z. B. Hetzner, ~5 €/Monat, beste DSGVO-Lage), Fly.io oder Railway (einfacher, Server ggf. außerhalb DE).
- **Schritte:** 1) Anbieter wählen und Konto anlegen. 2) Domain bringmove.de auf den Server zeigen lassen (DNS-Eintrag beim Domain-Anbieter). 3) Mir Bescheid geben – ich bereite Einrichtungsanleitung bzw. Konfiguration vor (`docs/SECURITY.md`: Pflicht-Variablen).
- **Was ich brauche:** Entscheidung; Zugang nur, wenn du möchtest, dass ich die Einrichtung begleite.
- **Blockiert:** Pilotbetrieb, erstes Inhaber-Konto der Support-Konsole auf dem Server.
- **Status:** Wartet auf Eigentümer – für den Start nötig (siehe docs/STARTANLEITUNG.md)

### H-03 · SMS-Versand (Brevo) freischalten
- **Priorität:** hoch vor Pilot (Telefonbestätigung und Abholcode für Verkäufer laufen per SMS)
- **Stand 08.12.2026:** SMS laufen über das vorhandene Brevo-Konto (`SMS_PROVIDER=brevo`, steht in render.yaml). Es fehlt nur SMS-Guthaben bei Brevo, dann „Manual Deploy“. Schritte: docs/STARTANLEITUNG.md, Abschnitt 3. Twilio bleibt als Alternative.
- **Kosten:** pro SMS (Preis in Brevo prüfen), Missbrauchsschutz begrenzt auf höchstens 300 SMS pro Tag.
- **Status:** Wartet auf Eigentümer – für den Start nötig (siehe docs/STARTANLEITUNG.md)

### H-04 · E-Mail-Versand (Brevo) und Absenderdomain
- **Priorität:** hoch vor Pilot (Bestätigungslinks, Passwort vergessen)
- **Stand 01.12.2026:** Vorlagen sind gestaltet (Vorschau: `cd backend && npm run email:preview -- vorschau.html`), dazu E-Mails zu wichtigen App-Ereignissen (Angebot angenommen, zugestellt, storniert, Prüfung, Auszahlung, Support-Rückfrage). Es fehlt nur noch der Versanddienst.
- **Kosten:** Brevo kostenlos bis 300 E-Mails/Tag (Stand der Recherche; bitte bei Anmeldung prüfen).
- **Schritte:** Brevo-Konto, Domain bringmove.de verifizieren (SPF/DKIM/DMARC-Einträge beim Domain-Anbieter), `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FOOTER_ADDRESS` (Name + Anschrift) setzen.
- **Status:** Wartet auf Eigentümer – für den Start nötig (siehe docs/STARTANLEITUNG.md)

### H-05 · Push-Benachrichtigungen / App-Store-Konten
- **Priorität:** mittel (für Store-Start)
- **Schritte:** Expo-Konto, Apple Developer Program (99 $/Jahr), Google Play Console (25 $ einmalig). Danach baue ich mit `eas init` / `eas build`.
- **Hinweis (07.12.2026):** Fotos in Push-Mitteilungen zeigt Android direkt; für das iPhone füge ich beim ersten `eas build` eine Notification-Service-Extension hinzu (keine Aufgabe für dich, nur damit klar ist, warum es erst dann geht). Knöpfe in Mitteilungen funktionieren auf beiden Systemen.
- **Status:** Zurückgestellt bis die App komplett steht

### H-06 · App auf einem echten Handy testen
- **Priorität:** hoch vor Pilot
- **Schritte:** Expo Go installieren, Backend lokal starten (README „Schnellstart“), QR-Code scannen, einen Auftrag als Kunde und als Fahrer durchspielen. Auffälligkeiten mit Screenshot in den Chat.
- **Status:** Offen

### H-07 · Rechtsform, Gewerbe, Impressum
- **Priorität:** hoch
- **Warum:** Voraussetzung für Zahlungsanbieter, Verträge, Rechnungen und Impressum.
- **Schritte:** Gewerbe anmelden bzw. Gesellschaft gründen, Steuerberater fragen (Kleinunternehmer? Umsatzsteuer auf Provision?), Impressumsangaben festlegen.
- **Status:** Gewerbe angemeldet am 08.12.2026 (Einzelunternehmen). Angemeldet als Nebenerwerb mit der Tätigkeit „IT-Dienstleistungen und Softwareentwicklung“, ohne Geschäftsbezeichnung – vor dem App-Start per Ummeldung um die Vermittlung von Transporten und den Online-Marktplatz erweitern (beim Gewerbeamt fragen), dabei „BringMove“ als Geschäftsbezeichnung angeben. Offen: Fragebogen zur steuerlichen Erfassung (ELSTER, kommt vom Finanzamt), Entscheidung Kleinunternehmerregelung, danach ggf. USt-IdNr. ins Impressum.

### H-08 · Rechtliche Prüfung des Plattformmodells
- **Priorität:** hoch vor Pilot
- **Schritte:** Mit einem Anwalt (Transport-/IT-Recht) die Punkte aus `docs/LEGAL_CHECKLIST.md` durchgehen; AGB für Kunden und Fahrer sowie Datenschutzerklärung erstellen lassen. Ich kann Entwürfe als Arbeitsgrundlage vorbereiten – sie ersetzen keine Prüfung.
- **Status:** Wartet auf Eigentümer – für den Start nötig (siehe docs/STARTANLEITUNG.md)

### H-09 · Versicherung für Transportschäden
- **Priorität:** hoch vor Pilot
- **Schritte:** Angebote für eine Plattform- oder Güterschaden-Versicherung einholen (Makler), klären, ob Fahrer eigene Versicherung nachweisen müssen.
- **Status:** Wartet auf Eigentümer – für den Start nötig (siehe docs/STARTANLEITUNG.md)

### H-12 · Automatische Ausweis-, Selfie- und Führerscheinprüfung (später)
- **Priorität:** niedrig – zurückgestellt, bis die App vollständig funktioniert (Entscheidung 01.12.2026)
- **Empfehlung:** Didit (10 $ Guthaben/Monat ≈ 30 volle Prüfungen gratis, danach ca. 0,33 $/Prüfung; Konto mit Firmen-E-Mail anlegen). Alternative: Veriff (ab 49 $/Monat).
- **Vorher klären:** deutscher Personalausweis und EU-Führerschein unterstützt? Auftragsverarbeitungsvertrag (DSGVO), Datenspeicherort.
- **Aufteilung bei Umsetzung:** CEO-Chat Backend/Konsole/USt-IdNr.-Check (VIES), Website-Chat App-Bildschirme.
- **Status:** Zurückgestellt bis die App komplett steht

### H-10 · Freigabe KI-Support (später)
- **Priorität:** niedrig (Roadmap P3)
- **Warum:** Ein KI-Support verursacht laufende API-Kosten (Anthropic). Ohne Freigabe baue ich nur die kostenfreie Variante (Textbausteine, Kategorisierung).
- **Status:** Offen

### H-11 · Lizenzierte Fotos
- **Priorität:** mittel (vor Store-Start/Werbung)
- **Schritte:** Bilder in `app/assets/images/brand/` durch lizenzierte oder eigene Fotos ersetzen (Darmstadt-Motiv, Auto). Dateien einfach in den Chat geben, ich baue sie ein.
- **Status:** Offen

### H-13 · Plattformbetreiber-Meldung (DAC7) beim BZSt
- **Priorität:** später (vor dem ersten meldepflichtigen Jahr mit Marktplatz-Verkäufen, siehe `docs/MASTERPLAN.md`)
- **Neue Frage (22.12.2026):** Die Schwelle 30 Vorgänge / 2.000 € steht in § 4 Abs. 5 Nr. 4 PStTG beim Verkauf von **Waren**. Müssen Kuriere (Dienstleistung) schon ab dem ersten Auftrag gemeldet werden, und welche Angaben fehlen uns dafür? BringMove zählt vorsorglich alle Anbieter (Konsole → Auszahlungen → Jahressummen), meldet aber nichts automatisch.
- **Schritte:** Mit Steuerberater klären, ob/ab wann BringMove meldepflichtig ist; Registrierung im BZSt-Portal.
- **Status:** Offen

### H-14 · Produktsicherheit (GPSR) für Händler-Marktplatz
- **Priorität:** später (vor Händlerstart, Phase 5 im Masterplan)
- **Schritte:** Kontaktstelle festlegen, Registrierung im Safety-Gate-Portal für Online-Marktplätze.
- **Status:** Offen

### H-15 · Objektspeicher, Monitoring, AV-Verträge
- **Priorität:** mittel (Masterplan Phase 1)
- **Schritte:** EU-Anbieter für Fotospeicher und Fehlerüberwachung wählen; Auftragsverarbeitungsverträge mit allen Dienstleistern (Render, Twilio, Stripe, Brevo …) abschließen. Keine Schlüssel in den Chat – in Render als Umgebungsvariablen eintragen.
- **Status:** Offen

### H-17 · Marktplatz-Kategorien und Verbotsliste freigeben
- **Priorität:** später (vor Masterplan Phase 2)
- **Schritte:** Vorschlag in `docs/MASTERPLAN.md` prüfen und freigeben (Anwalt bei Grenzfällen).
- **Status:** Offen

### H-18 · Kartenkacheln für viele Nutzer
- **Priorität:** später (vor Werbung / vielen Nutzern)
- **Schritte:** Die Karten (Live-Verfolgung, Umkreis) laden Kacheln direkt von OpenStreetMap. Das ist nur für kleine Mengen erlaubt. Vor dem großen Start einen Kartendienst wählen (z. B. eigener Kachelserver oder ein EU-Anbieter mit Schlüssel) – ich baue ihn dann ein. Quellen und Namensnennung: `docs/DATENQUELLEN.md`.
- **Status:** Offen

### H-19 · Zwei-Faktor-Anmeldung für deinen Konsolen-Zugang einschalten (2 Minuten)
- **Priorität:** hoch, sobald der nächste Deploy live ist
- **Schritte:** Authenticator-App aufs Handy (z. B. Google Authenticator). Konsole → links unten „Mein Zugang“ → Passwort eingeben → „Einrichten“ → am Handy „In Authenticator-App öffnen“ tippen (oder Schlüssel abtippen) → 6-stelligen Code eingeben → „Einschalten“. Danach fragt die Konsole bei jeder Anmeldung nach dem Code. Das Cockpit erinnert dich, bis es erledigt ist.
- **Status:** Offen

### H-20 · Datensicherung zusätzlich außerhalb des Servers
- **Priorität:** mittel (vor vielen Nutzern)
- **Schritte:** Der Server sichert die Datenbank jetzt täglich (7 Tage, im selben Speicher auf Render). Gegen den Ausfall des ganzen Speichers hilft nur eine Kopie woanders: in Render prüfen, ob für die Disk Snapshots aktiv sind (Dashboard → Dienst → Disks), oder später einen EU-Speicher wählen (H-15) – ich baue das Hochladen dann ein.
- **Plan (17.12.2026):** `docs/DATENSICHERUNG_PLAN.md` – Anbieter-Vergleich (Empfehlung Scaleway, < 1 €/Monat), Überwachung (Healthchecks.io + E-Mail), Wiederherstellungsprobe, Notfall-Anleitung. Deine Entscheidungen stehen dort in Abschnitt 7.
- **Fotoschutz (17.12.2026):** `docs/FOTOSCHUTZ_ANALYSE.md` – Ausweis-/Selfie-Fotos: Lücken, Maßnahmenplan F1–F15. Deine Entscheidungen stehen dort in Abschnitt 9 (Freigabe Code, Fristen mit Anwalt, Render-Dashboard prüfen). Wird zusammen mit der Datensicherung umgesetzt.
- **Status:** Offen

### H-21 · Erstattungen: Regeln für die Verantwortung festlegen und Fahrerklausel prüfen lassen
- **Priorität:** hoch (vor Echtgeldbetrieb)
- **Warum:** Die Technik für Transport-Erstattungen (PR „Transport-Erstattungen“) ordnet jede Erstattung zunächst neutral als „ungeklärt“ zu. Wann ein Fahrer haften soll, wie Teilerstattungen verteilt werden und wie Rückforderungen (Widerspruch, Frist, Verrechnung nur mit Zustimmung) in den Fahrerbedingungen stehen, musst du entscheiden und anwaltlich prüfen lassen (`docs/LEGAL_CHECKLIST.md` R-14).
- **Frist für die Stellungnahme (16.12.2026):** Betrifft eine Rückforderung den Fahrer, wird er über Fall, Betrag und Begründung informiert und kann bis zu einer Frist Stellung nehmen und Fotos als Belege einreichen; erst danach entscheidet das Team (mit Begründung und Zeitstempel), gegen die Entscheidung kann er widersprechen → erneute Prüfung. **Standardfrist beschlossen (17.12.2026): 7 Kalendertage** (`docs/DECISIONS.md`, Gesamtplan 9.1 Nr. 7). **Technisch noch nicht umgesetzt:** Die Konsole verlangt die Frist weiter je Fall (1–90 Tage), `CLAIM_STATEMENT_DAYS` ist leer. Die Umsetzung (Einstellung oder fester Wert im Code, genaue Zählweise) wird separat freigegeben. Noch offen: die 7 Tage in die Fahrerbedingungen aufnehmen und anwaltlich prüfen lassen; ob es nach einer Entscheidung eine Widerspruchsfrist gibt, gehört ebenfalls in die Klausel.
- **Außerdem:** Altfälle (Erstattungen vor dem Update) stehen in der Konsole unter „Rückforderungen“ / Cockpit als „Altfall“ – einmal ansehen und, falls nötig, neu zuordnen.
- **Status:** Wartet auf Eigentümer

### H-22 · „Mit Google“ und „Mit Apple anmelden“ einschalten
- **Priorität:** mittel (vor dem Start mit echten Kunden)
- **Warum:** Beide Knöpfe sind in der App fertig (Branch `design/neues-app-design`), erscheinen aber erst, wenn auf Render die Schlüssel hinterlegt sind. Apple zeigt die App nur auf iPhone, iPad und Mac.
- **Google (kostenlos):** Google Cloud Console → Projekt → „APIs & Dienste“ → „Anmeldedaten“ → „OAuth-Client-ID“ (Typ Webanwendung). Autorisierte JavaScript-Quellen: `https://bringmove.de`. Die Client-ID auf Render als `GOOGLE_CLIENT_ID` eintragen, dann „Manual Deploy“.
- **Apple (Apple Developer Program, 99 $/Jahr – derselbe Zugang wie für den App Store, H-05):** developer.apple.com → „Certificates, Identifiers & Profiles“ → App-ID mit „Sign in with Apple“ → „Services ID“ anlegen (z. B. `de.bringmove.web`), dort Domain `bringmove.de` und Return-URL `https://bringmove.de/app/login` eintragen. Für E-Mails an Nutzer, die ihre Adresse verbergen (…@privaterelay.appleid.com): unter „Sign in with Apple for Email Communication“ die Absenderdomain `bringmove.de` bzw. `hallo@bringmove.de` eintragen. Die Services-ID auf Render als `APPLE_CLIENT_ID` eintragen, dann „Manual Deploy“.
- **Hinweis:** Kein Schlüssel und kein Passwort in den Chat schreiben – nur auf Render eintragen.
- **Status:** Wartet auf Eigentümer

---
### H-23 · Eingangssperre: Ausnahme eintragen und SMS prüfen (5 Minuten, vor dem nächsten Deploy)
1. Brevo: Ist SMS-Guthaben da? Ohne Guthaben bekommt niemand einen Code und niemand Neues kommt in die App.
2. Render → Dienst `bringmove` → Environment: `PHONE_EXEMPT_EMAILS` anlegen, Wert = deine E-Mail-Adressen mit Komma getrennt. Diese Konten brauchen keine Handynummer, aber den Link aus der E-Mail.
3. „Manual Deploy“. Danach einmal mit einer anderen Adresse und echter Handynummer registrieren und beide Bestätigungen testen.

### H-24 · App für alle öffnen (5 Minuten; Stand 22.12.2026: neuer Code ist live, nur `BETA_CODE` ist noch gesetzt)
1. Render → Dienst `bringmove` → Environment: `LAUNCH_MODE` muss `open` sein, `BETA_CODE` löschen, `WEBAPP_DIR` bleibt `../app/dist`. Speichern.
2. „Manual Deploy“ → „Deploy latest commit“.
3. Einmal ohne Einladungscode registrieren. An jedem Preis muss „Testzahlung“ stehen.
4. Zurück: `LAUNCH_MODE` auf `waitlist` und `BETA_CODE` neu setzen, wieder deployen.

### H-25 · AGB und Datenschutz prüfen lassen
Entwürfe und 13 Fragen für Anwalt und Steuerberater liegen in `docs/recht/` und im Dokument aus `docs/UEBERGABE.md`. Vorher selbst entscheiden: Wer zahlt bei vergeblicher Anfahrt oder wenn niemand annimmt? Soll es eine Transportversicherung geben?

### Erledigt
- 06.12.2026: Masterplan freigegeben; Provision 10 %, Marktplatz-Käufergebühr 5 % (mind. 0,50 €), gemeinsame Zahlung, keine Warenwert-Obergrenze (Haftung in AGB → H-08).
- Provision, Kundengebühr, Mindestauszahlung, Domain, Kontakt-E-Mail festgelegt (siehe `docs/DECISIONS.md`).
