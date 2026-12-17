# ENTWURF – Datenschutzerklärung für die BringMove-App

> **Nicht veröffentlichen, bevor eine Anwältin oder ein Anwalt bzw. Datenschutzberater den Text geprüft hat.**
> Stand: 08.12.2026, passend zum Code-Stand `main`. Ergänzt die bestehende Website-Datenschutzerklärung (`website/src/pages/datenschutz/`, Abschnitt 7 verweist hierher).
> **[PRÜFEN: …]** = offene Punkte. Dienstleister, die erst zum Start angebunden werden (Stripe), sind markiert.

---

## 1. Verantwortlicher
Niklas Wolfhard Christensen, BringMove (Einzelunternehmen), Heidelberger Straße 103, 64285 Darmstadt, E-Mail: bringmove@gmail.com.
Ein Datenschutzbeauftragter ist nicht benannt, weil die gesetzlichen Voraussetzungen nicht vorliegen. [PRÜFEN: bei regelmäßiger Verarbeitung von Ausweisdaten weiter zutreffend?]

## 2. Überblick
Die BringMove-App (Web-App unter bringmove.de/app sowie Apps für iOS und Android) vermittelt Transporte zwischen Kunden und geprüften Fahrern und bietet einen Marktplatz. Wir verarbeiten nur die Daten, die für diese Zwecke nötig sind. Es gibt **keine Werbe-Tracker und keine Analyse-Dienste** in der App.

## 3. Konto
**Daten:** Vor- und Nachname, E-Mail-Adresse, Passwort (nur als sicherer Hash gespeichert), Handynummer, Rolle (Kunde, Fahrer, Unternehmen), optional Profilbild und gespeicherte Adressen, Zeitpunkt der Zustimmung zu den AGB, angemeldete Geräte (Sitzungen).
**Zweck und Rechtsgrundlage:** Bereitstellung des Kontos und Durchführung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).
**Bestätigung der E-Mail-Adresse und Handynummer:** Wir senden einen Link per E-Mail und einen Code per SMS. Das verhindert Fake-Konten und Missbrauch (Art. 6 Abs. 1 lit. b und f DSGVO). Eine Handynummer kann nur zu einem Konto gehören.
**Schutz vor Missbrauch:** Wir zählen kurzzeitig Anmeldeversuche, SMS-Anfragen und ähnliche Aktionen je Konto, Handynummer und IP-Adresse (Tabelle für Drosselung). Diese Einträge werden nach 24 Stunden automatisch gelöscht (Art. 6 Abs. 1 lit. f DSGVO).

**Mit Google anmelden (optional):** Nutzt du „Mit Google anmelden“, erhalten wir von Google (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland) deinen Namen, deine E-Mail-Adresse, die Bestätigung, dass die E-Mail-Adresse geprüft ist, und eine Google-Konto-ID. Dafür lädt die Anmeldeseite ein Skript von Google; Google erfährt dabei deine IP-Adresse. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Anmeldung auf deinen Wunsch). [PRÜFEN: Skript nur auf Anmelde-/Registrierungsseite, Einwilligung nach § 25 TDDDG nötig?]

## 4. Transport buchen (Kunden)
**Daten:** Angaben zum Gegenstand (Titel, Kategorie, Größe, Gewicht, Fotos, optional Warenwert und Link zu einer Anzeige), Abhol- und Lieferadresse mit Stockwerk und Aufzug, Name und ggf. Telefonnummer des Verkäufers bei Abholung, Zeitfenster, Hinweise, Angebote, Zahlungsstatus, Bewertungen, Abhol- und Liefercode.
**Wer sieht was:** Fahrer sehen vor der Buchung nur Stadtteil/PLZ und die Angaben zum Gegenstand. Erst nach der Buchung sieht der gebuchte Fahrer (bzw. bei Unternehmen der eingeteilte Teamfahrer) die genaue Adresse, den Namen und die Kontaktmöglichkeit.
**Daten Dritter:** Gibst du Name und Telefonnummer eines Verkäufers an, verwenden wir diese nur, damit der Fahrer die Abholung abstimmen kann. Bitte gib sie nur an, wenn der Verkäufer damit einverstanden ist. [PRÜFEN: Information der Verkäufer nach Art. 14 DSGVO]
**Links zu Anzeigen:** Den Link zu einer Anzeige (z. B. Kleinanzeigen) speichern wir nur. Wir lesen die Anzeige nicht aus; der Fahrer öffnet sie selbst.
**Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Vermittlung und Durchführung des Transports).

## 5. Fahrer und Transportunternehmen
**Daten:**
- Ausweis (Vorder- und Rückseite), Führerschein, Live-Selfie (auch wiederholte Selfies), bei Unternehmen Firmendaten, Rechtsform und ggf. Gewerbenachweis
- Fahrzeug (Marke/Modell, Kennzeichen, Ladefläche)
- Einsatzgebiet (PLZ und Umkreis), Verfügbarkeitszeiten, Online-Status
- Bankverbindung (IBAN) für Auszahlungen – **verschlüsselt gespeichert**
- Angebote, Fahrten, Verdienst, Auszahlungen, Bewertungen
- bei Unternehmen: Teamfahrer und Einladungscodes

**Prüfung:** Die Unterlagen prüft das BringMove-Team selbst (kein externer Ident-Dienst). Zugriff haben nur berechtigte Teammitglieder; Entscheidungen und Änderungen des Teams werden protokolliert. [PRÜFEN: auch reines Ansehen protokollieren?]
**Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Zulassung als Anbieter) und Art. 6 Abs. 1 lit. f DSGVO (Sicherheit der Kunden: nur geprüfte Personen fahren). Für das Selfie: [PRÜFEN: Das Selfie wird von Menschen mit dem Ausweisfoto verglichen, keine automatische Gesichtserkennung – ist das eine Verarbeitung biometrischer Daten nach Art. 9 DSGVO? Falls ja: ausdrückliche Einwilligung nach Art. 9 Abs. 2 lit. a einholen.]
**Speicherdauer der Prüfunterlagen:** Rückseite des Ausweises sowie Vorder- und Rückseite des Führerscheins löschen wir automatisch 30 Tage nach erfolgreicher Prüfung. Die Vorderseite des Ausweises und das Live-Selfie behalten wir, solange das Fahrerkonto besteht, weil wir spätere Live-Selfies damit abgleichen. Den Gewerbenachweis behalten wir für die Dauer des Kontos. Nach Löschung des Kontos werden alle Prüfunterlagen gelöscht, soweit keine gesetzliche Aufbewahrungspflicht besteht. [PRÜFEN: Frist und Umfang mit Anwalt abstimmen]
**Steuerliche Meldung:** Soweit gesetzlich vorgeschrieben, melden wir Name, Anschrift, Steuer-ID und Einnahmen von Anbietern an das Bundeszentralamt für Steuern (Plattformen-Steuertransparenzgesetz, Art. 6 Abs. 1 lit. c DSGVO). [PRÜFEN: Erhebung der Steuer-ID ist im Code noch nicht vorhanden]

## 6. Standort während einer Fahrt
Während einer laufenden Fahrt überträgt die App des Fahrers regelmäßig den Standort. Der Kunde sieht ihn auf einer Karte und eine voraussichtliche Ankunftszeit. Wir speichern nur den **jeweils letzten Standort**, keinen Verlauf; er gilt nach 10 Minuten als veraltet. Ist der Fahrer online, nutzen wir den letzten Standort außerdem, um ihm Anfragen in seiner Nähe zu zeigen. Nach Abschluss oder Stornierung einer Fahrt löschen wir den Standort sofort (sofern keine weitere Fahrt läuft), alle übrigen Standorte spätestens nach 24 Stunden.
Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.

## 7. Marktplatz
**Daten:** Anzeigen (Titel, Beschreibung, Fotos, Preis, PLZ/Stadtteil, Eigenschaften), Favoriten, Suchaufträge, Preisvorschläge, Käufe mit Status, Abholadresse (nur für den Käufer nach Freigabe durch den Verkäufer), Bewertungen, Meldungen. Bei Händlern zusätzlich die Impressumsangaben, die öffentlich angezeigt werden.
**Fotos:** Beim Hochladen entfernen wir eingebettete Metadaten wie GPS-Position, Gerät und Aufnahmezeit (gilt für alle Fotos in der App, auch bei Transport-Anfragen).
**Öffentlich sichtbar** sind Anzeigen mit Vorname und abgekürztem Nachnamen bzw. Firmenname, Stadtteil und Bewertungen.
**Bezahlte Werbung für Anzeigen** (Hochschieben, Hervorheben, Top-Anzeige): Wir speichern Art, Betrag, Zeitraum und Beleg.
**Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO.

## 8. Nachrichten (Chat)
Nachrichten zwischen Kunde und Fahrer bzw. Käufer und Verkäufer speichern wir, damit die Beteiligten sie lesen können. Die App weist automatisch darauf hin, wenn Telefonnummern oder E-Mail-Adressen geteilt werden. Das BringMove-Team liest Nachrichten nur, wenn ein Beteiligter ein Problem meldet oder ein konkreter Verdacht auf Missbrauch besteht. Rechtsgrundlage: Art. 6 Abs. 1 lit. b und f DSGVO.

## 9. Zahlung und Auszahlung
**Daten:** Beträge, Zahlungsstatus, Erstattungen, Belege; bei Anbietern die IBAN (verschlüsselt).
**Zahlungsdienst:** [ZUM START: Stripe Payments Europe, Ltd., 1 Grand Canal Street Lower, Dublin 2, Irland. Kartendaten gibt der Kunde direkt bei Stripe ein; wir erhalten sie nicht. Auftragsverarbeitung bzw. eigene Verantwortlichkeit von Stripe prüfen.]
**Aufbewahrung:** Buchungs- und Abrechnungsdaten bewahren wir nach den steuer- und handelsrechtlichen Fristen auf (bis zu 10 Jahre, § 147 AO, § 257 HGB; Art. 6 Abs. 1 lit. c DSGVO).

## 10. Benachrichtigungen
- **Push-Mitteilungen:** Wenn du sie erlaubst, speichern wir ein Geräte-Token. Die Zustellung läuft über den Expo-Push-Dienst (650 Industries, Inc., USA) und weiter über Apple (APNs) bzw. Google (Firebase Cloud Messaging). Push-Mitteilungen können ein Foto des Gegenstands und kurze Texte enthalten. Du kannst sie jederzeit in den Einstellungen deines Handys abschalten. [PRÜFEN: Auftragsverarbeitung/Standardvertragsklauseln mit Expo]
- **Mitteilungen im Browser (Web-App, seit 17.12.2026):** Wenn du sie unter Profil → Benachrichtigungen einschaltest, speichert dein Browser ein Abo beim Push-Dienst seines Herstellers (Google bei Chrome/Edge/Android, Apple bei Safari, Mozilla bei Firefox, Microsoft bei Edge unter Windows); wir speichern die Abo-Adresse und zwei Schlüssel. Der Inhalt (Titel, kurzer Text, ggf. Foto-Link des Gegenstands) wird Ende-zu-Ende verschlüsselt und ist für den Push-Dienst nicht lesbar. Beim Abmelden oder Ausschalten löschen wir das Abo. [PRÜFEN: Nennung der Browser-Hersteller als Empfänger, Drittlandübermittlung]
- **E-Mails:** Bestätigungen, wichtige Ereignisse zu Aufträgen und eine Sammel-E-Mail für Nutzer ohne Push. Versand über Brevo (Sendinblue GmbH, Köpenicker Straße 126, 10179 Berlin, Server in der EU, Auftragsverarbeitungsvertrag besteht). Welche E-Mails du bekommst, stellst du im Profil ein.
- **SMS:** Bestätigungscodes für die Handynummer, Versand über Brevo (s. o.). Codes werden nur an deutsche Handynummern gesendet.
Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO; bei optionalen Mitteilungen deine Einstellung bzw. Einwilligung (Art. 6 Abs. 1 lit. a DSGVO).

## 11. Karten
Für Kartenansichten (Einsatzgebiet, Umkreis, Live-Verfolgung) lädt die App Kartenbilder von OpenStreetMap (OpenStreetMap Foundation, St John’s Innovation Centre, Cowley Road, Cambridge, CB4 0WS, Vereinigtes Königreich). Dabei wird deine IP-Adresse an deren Server übertragen. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Darstellung von Karten). Für das Vereinigte Königreich besteht ein Angemessenheitsbeschluss der EU-Kommission. [PRÜFEN/ENTSCHEIDEN: zum Start eigenen Kachel-Server oder EU-Anbieter nutzen? Die OSM-Nutzungsrichtlinie erlaubt keinen Einsatz in großem Umfang.]

## 12. Hosting und Support
- **Hosting:** Render Services, Inc., USA, Server in Frankfurt am Main (Auftragsverarbeitung, EU-Standardvertragsklauseln) – wie auf der Website.
- **Support:** Meldest du ein Problem, speichern wir den Fall (Ticket) mit deinen Angaben, den betroffenen Aufträgen und der Kommunikation. Teammitglieder haben je nach Rolle (Inhaber, Administration, Support, Nur lesen) unterschiedliche Rechte; Entscheidungen und Änderungen werden protokolliert.
- **Server-Protokolle:** technisch notwendige Daten wie IP-Adresse und Zeitpunkt, kurzzeitig zur Fehlersuche und Sicherheit (Art. 6 Abs. 1 lit. f DSGVO).

## 13. Speicher im Browser/Gerät
Die App speichert lokal auf deinem Gerät nur, was für die Funktion nötig ist: deine Anmeldung (Sitzung), einen Entwurf deiner Anfrage und Einstellungen. Es gibt keine Werbe- oder Analyse-Cookies. (§ 25 Abs. 2 Nr. 2 TDDDG – unbedingt erforderlich.)

## 14. Deine Daten herunterladen und Konto löschen
- **Datenauskunft:** Unter Profil → „Datenschutz & meine Daten“ kannst du jederzeit eine Kopie deiner Daten herunterladen (Art. 15 und 20 DSGVO).
- **Konto löschen:** Unter Profil → „Konto löschen“, sobald kein Auftrag mehr läuft. Name, E-Mail, Handynummer, Profilbild, Adressen und Geräte-Tokens werden sofort entfernt bzw. unkenntlich gemacht; offene Anfragen werden zurückgezogen. Abgeschlossene Aufträge, Käufe und Zahlungen bleiben ohne deinen Namen erhalten, soweit wir sie aus steuer- und handelsrechtlichen Gründen aufbewahren müssen (Art. 17 Abs. 3 lit. b DSGVO). [PRÜFEN: Löschung von Prüfunterlagen, Fotos und Chats beim Konto-Löschen vollständig im Code prüfen]

## 15. Deine Rechte
Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20), Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21), Widerruf von Einwilligungen mit Wirkung für die Zukunft (Art. 7 Abs. 3). Schreib uns an bringmove@gmail.com.
Beschwerde bei einer Aufsichtsbehörde, z. B. beim Hessischen Beauftragten für Datenschutz und Informationsfreiheit, Gustav-Stresemann-Ring 1, 65189 Wiesbaden.

## 16. Keine automatisierten Entscheidungen
Wir treffen keine Entscheidungen mit rechtlicher Wirkung ausschließlich automatisiert (Art. 22 DSGVO). Die Prüfung von Fahrern, Sperrungen und Entscheidungen bei Streitfällen trifft immer ein Mensch. Die App schlägt Preisrahmen vor und ordnet Support-Anfragen automatisch einem Thema zu; das hat keine rechtliche Wirkung.

---

## Offene Punkte (vor Veröffentlichung)
1. Selfie-Abgleich: biometrische Daten nach Art. 9 DSGVO? Ggf. Einwilligung einbauen.
2. Erledigt 08.12.2026: Ausweis-Rückseite und Führerschein 30 Tage nach Freigabe löschen (Job `documents.cleanup`, `cleanupDocuments` in `documents.ts`) – Frist vom Anwalt bestätigen lassen.
3. Erledigt 08.12.2026: Fahrer-Standort nach Fahrtende löschen (`forgetLocation` in `orders.ts`, Job `locations.cleanup` nach 24 h).
4. Konto-Löschung: Fotos, Prüfunterlagen, Chats prüfen.
5. Verträge zur Auftragsverarbeitung: Render ✓, Brevo ✓, Expo (Push), Stripe (zum Start).
6. Karten: OpenStreetMap-Kacheln nur geringfügig erlaubt → Alternative zum Start.
7. Steuer-ID der Anbieter für DAC7-Meldungen erheben.
8. Verzeichnis der Verarbeitungstätigkeiten (Art. 30 DSGVO) anlegen.
9. Information von Verkäufern, deren Telefonnummer Kunden angeben (Art. 14 DSGVO).
