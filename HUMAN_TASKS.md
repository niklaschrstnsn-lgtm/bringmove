# Aufgaben für den Eigentümer

> **Zurückgestellt bis die App komplett steht (Entscheidung 01.12.2026):** alle Anbindungen an andere Anbieter (H-01 Zahlung, H-02 Hosting, H-03 SMS, H-04 E-Mail, H-05 Push/Stores, H-12 Ident-Prüfung, Routing-Schlüssel) und alles Rechtliche (H-07, H-08, H-09). Erst wird die App fertig gebaut.

Hier stehen **nur** Dinge, die du persönlich erledigen oder entscheiden musst (Konten, Kosten, Verträge, Recht). Alles andere erledigt die CEO-Sitzung selbst.
Status: Offen · In Bearbeitung · Wartet auf Eigentümer · Erledigt · Nicht mehr notwendig

**Wenn du etwas erledigt hast:** Schreib es einfach in den Chat („H-02 erledigt, Anbieter X“). Geheimnisse (Passwörter, API-Schlüssel) bitte **nie** in den Chat oder ins Repository – die trägst du in den Umgebungsvariablen des Servers bzw. in den Umgebungs-Einstellungen von Claude ein.

---

### H-01 · Zahlungsanbieter für die Kundenzahlung wählen
- **Priorität:** hoch (blockiert Pilotstart mit echtem Geld)
- **Warum:** Kunden können noch nicht bezahlen. Kundengeld anzunehmen und an Fahrer weiterzuleiten ist rechtlich heikel (siehe `docs/LEGAL_CHECKLIST.md` R-6) – deshalb über einen Anbieter mit Marktplatz-Funktion.
- **Optionen (Kosten vorher selbst prüfen):** Stripe Connect, Mollie Connect, PayPal für Marktplätze. Empfehlung für den Start: **Stripe Connect** (Express-Konten für Fahrer, Auszahlung automatisch, gute Doku).
- **Schritte:** 1) Rechtsform/Gewerbe klären (H-07). 2) Beim Anbieter ein Geschäftskonto anlegen und die Identitätsprüfung durchführen. 3) Testmodus-Schlüssel erzeugen. 4) Mir Bescheid geben – den Schlüssel trägst du als Netzwerk-Geheimnis in der Umgebung ein (ich frage dann gezielt danach).
- **Was ich brauche:** deine Entscheidung + Testmodus-Zugang.
- **Blockiert:** Bezahlung, Erstattung bei Storno, Rechnungen, automatische Auszahlung.
- **Läuft weiter:** alles andere; Fahrer-Auszahlung per SEPA-Datei funktioniert schon.
- **Status:** Zurückgestellt bis die App komplett steht

### H-02 · Hosting für Backend und Website wählen
- **Priorität:** hoch
- **Warum:** Ohne Server keine echten Nutzer. Das Backend braucht einen Node-Prozess mit dauerhaftem Speicher (SQLite-Datei + Upload-Ordner).
- **Optionen:** kleiner VPS in Deutschland (z. B. Hetzner, ~5 €/Monat, beste DSGVO-Lage), Fly.io oder Railway (einfacher, Server ggf. außerhalb DE).
- **Schritte:** 1) Anbieter wählen und Konto anlegen. 2) Domain bringmove.de auf den Server zeigen lassen (DNS-Eintrag beim Domain-Anbieter). 3) Mir Bescheid geben – ich bereite Einrichtungsanleitung bzw. Konfiguration vor (`docs/SECURITY.md`: Pflicht-Variablen).
- **Was ich brauche:** Entscheidung; Zugang nur, wenn du möchtest, dass ich die Einrichtung begleite.
- **Blockiert:** Pilotbetrieb, erstes Inhaber-Konto der Support-Konsole auf dem Server.
- **Status:** Zurückgestellt bis die App komplett steht

### H-03 · SMS-Versand (Twilio) freischalten
- **Priorität:** hoch vor Pilot (Telefonbestätigung und Abholcode für Verkäufer laufen per SMS)
- **Schritte:** Twilio-Konto anlegen, deutsche Absendernummer oder Alphanumeric Sender ID beantragen, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` auf dem Server setzen.
- **Kosten:** pro SMS (Preise bei Twilio prüfen).
- **Status:** Zurückgestellt bis die App komplett steht

### H-04 · E-Mail-Versand (Brevo) und Absenderdomain
- **Priorität:** hoch vor Pilot (Bestätigungslinks, Passwort vergessen)
- **Stand 01.12.2026:** Vorlagen sind gestaltet (Vorschau: `cd backend && npm run email:preview -- vorschau.html`), dazu E-Mails zu wichtigen App-Ereignissen (Angebot angenommen, zugestellt, storniert, Prüfung, Auszahlung, Support-Rückfrage). Es fehlt nur noch der Versanddienst.
- **Kosten:** Brevo kostenlos bis 300 E-Mails/Tag (Stand der Recherche; bitte bei Anmeldung prüfen).
- **Schritte:** Brevo-Konto, Domain bringmove.de verifizieren (SPF/DKIM/DMARC-Einträge beim Domain-Anbieter), `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FOOTER_ADDRESS` (Name + Anschrift) setzen.
- **Status:** Zurückgestellt bis die App komplett steht

### H-05 · Push-Benachrichtigungen / App-Store-Konten
- **Priorität:** mittel (für Store-Start)
- **Schritte:** Expo-Konto, Apple Developer Program (99 $/Jahr), Google Play Console (25 $ einmalig). Danach baue ich mit `eas init` / `eas build`.
- **Status:** Zurückgestellt bis die App komplett steht

### H-06 · App auf einem echten Handy testen
- **Priorität:** hoch vor Pilot
- **Schritte:** Expo Go installieren, Backend lokal starten (README „Schnellstart“), QR-Code scannen, einen Auftrag als Kunde und als Fahrer durchspielen. Auffälligkeiten mit Screenshot in den Chat.
- **Status:** Offen

### H-07 · Rechtsform, Gewerbe, Impressum
- **Priorität:** hoch
- **Warum:** Voraussetzung für Zahlungsanbieter, Verträge, Rechnungen und Impressum.
- **Schritte:** Gewerbe anmelden bzw. Gesellschaft gründen, Steuerberater fragen (Kleinunternehmer? Umsatzsteuer auf Provision?), Impressumsangaben festlegen.
- **Status:** Zurückgestellt bis die App komplett steht

### H-08 · Rechtliche Prüfung des Plattformmodells
- **Priorität:** hoch vor Pilot
- **Schritte:** Mit einem Anwalt (Transport-/IT-Recht) die Punkte aus `docs/LEGAL_CHECKLIST.md` durchgehen; AGB für Kunden und Fahrer sowie Datenschutzerklärung erstellen lassen. Ich kann Entwürfe als Arbeitsgrundlage vorbereiten – sie ersetzen keine Prüfung.
- **Status:** Zurückgestellt bis die App komplett steht

### H-09 · Versicherung für Transportschäden
- **Priorität:** hoch vor Pilot
- **Schritte:** Angebote für eine Plattform- oder Güterschaden-Versicherung einholen (Makler), klären, ob Fahrer eigene Versicherung nachweisen müssen.
- **Status:** Zurückgestellt bis die App komplett steht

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

---
### Erledigt
- Provision, Kundengebühr, Mindestauszahlung, Domain, Kontakt-E-Mail festgelegt (siehe `docs/DECISIONS.md`).
