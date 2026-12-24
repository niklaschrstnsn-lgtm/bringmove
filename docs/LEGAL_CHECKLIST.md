# Rechtliche und betriebliche Prüfpunkte

**Wichtig:** Das ist keine Rechtsberatung. Die Liste zeigt, *was* vor dem Pilot geklärt werden muss – die Antworten muss ein Anwalt bzw. Steuerberater geben. Nichts davon ist bisher verbindlich geprüft.

| # | Thema | Frage an Anwalt/Steuerberater | Warum relevant |
|---|---|---|---|
| R-1 | Vermittlungsmodell | Ist BringMove reiner Vermittler (Vertrag Kunde ↔ Fahrer) oder selbst Frachtführer? Wie muss das in AGB und Oberfläche formuliert sein? | Haftung für Verlust/Schäden (HGB-Frachtrecht) |
| R-2 | Private Fahrer | Ab wann ist ein privater Fahrer gewerblich (Gewerbeanmeldung, Steuer)? Muss BringMove darauf hinweisen oder es prüfen? Scheinselbstständigkeit? | Pflichten der Plattform, Risiko für Fahrer |
| R-3 | Güterkraftverkehr | Fahrzeuge ≤ 3,5 t sind i. d. R. erlaubnisfrei – gilt das für alle angebotenen Fahrzeugklassen? Unternehmen > 3,5 t: Erlaubnis prüfen. | Zulassung von Anbietern |
| R-4 | Versicherung | Welche Versicherung deckt Transportschäden (Kfz-Haftpflicht deckt Ladung meist nicht)? Plattform-Versicherung oder Pflicht für Fahrer? | Warenwert-Grenze 100 € ist nur ein Teil der Lösung |
| R-5 | Helfer | Sind Helfer Selbstständige, Minijobber oder Mitarbeitende des Fahrers? Unfallversicherung beim Tragen? | Grundlage für Helfer-Funktion |
| R-6 | Zahlungen | Darf BringMove Kundengeld annehmen und an Fahrer weiterleiten (ZAG/Zahlungsdiensteaufsicht)? → in der Regel über einen lizenzierten Zahlungsdienst mit Marktplatz-Modell lösen | Wahl des Zahlungsanbieters (H-01) |
| R-7 | Rechnungen & Steuer | Wer stellt wem Rechnungen aus (Fahrer → Kunde, BringMove → Fahrer für Provision)? Kleinunternehmerregelung? Plattformen-Steuertransparenzgesetz (DAC7: Meldung von Anbieter-Einnahmen an das BZSt)? | Abrechnung, Meldepflichten |
| R-8 | Datenschutz | Datenschutzerklärung, Verzeichnis der Verarbeitungen, Auftragsverarbeitungsverträge (Hosting, SMS, E-Mail, Push), Aufbewahrungsfristen, Standortdaten, Ausweisfotos | DSGVO |
| R-9 | AGB & Verbraucherrecht | Kunden-AGB, Fahrer-Bedingungen, Widerrufsrecht bei Dienstleistungen, Button-Lösung („zahlungspflichtig bestellen“), Stornoregeln | Wirksamkeit der Verträge |
| R-10 | Bewertungen | Hinweis, wie Bewertungen geprüft werden (Pflicht nach UWG/Omnibus-Richtlinie), Umgang mit Beschwerden (Digital Services Act: Meldeverfahren) | Plattformpflichten |
| R-11 | Impressum | Anbieterkennzeichnung auf Website und in der App | Pflicht |
| R-12 | Bilder | Fotos in `app/assets/images/brand/` aus dem Design-Entwurf → Lizenz klären oder ersetzen | Urheberrecht |
| R-14 | Erstattungen & Rückforderung Fahrer | [PRÜFEN] Fahrerbedingungen: wann haftet der Fahrer für eine Kundenerstattung (Schaden, Verlust, Nichterscheinen), Beweislast, Frist für die Stellungnahme vor der Entscheidung: **7 Kalendertage beschlossen** (Eigentümer, 17.12.2026) – Klausel und Zählweise prüfen (technisch noch je Fall vom Team einzutragen, `CLAIM_STATEMENT_DAYS` noch leer), Frist und Form des Widerspruchs nach der Entscheidung, Verrechnung nur mit Zustimmung (§§ 387 ff. BGB), Rückforderung bei bereits ausgezahltem Verdienst; Umgang mit Kulanz und Altfällen. Technik ist neutral gebaut (`backend/src/refunds.ts`, Standard „ungeklärt“) | Haftung, AGB-Kontrolle (§ 307 BGB), Fairness gegenüber Fahrern |
| R-13 | Marktplatz Privat/Händler | Hinweistext Privatverkauf („kein Widerrufsrecht, Gewährleistung kann ausgeschlossen sein“) in `app/src/components/BusinessInfo.tsx`, Pflichtangaben im Händlerprofil (`backend/src/business.ts`), Prüfmaßstab der Freigabe, Händler-Inserate gekennzeichnet (DSA Art. 30, UWG) | Kennzeichnungspflicht, Verbraucherrecht |
| R-15 | Direkt bezahlen und Abos | [PRÜFEN] Kunde zahlt den Kurier selbst (`docs/DIREKT_BEZAHLEN.md`): Bedingungen, Hinweis „keine Erstattung durch BringMove“, Absatz „Zahlung“ im Datenschutz. Abos der Geschäfte per Überweisung: Vertragsbedingungen, Pflichtangaben der Rechnung, Umsatzsteuer bzw. § 19 UStG, Aufbewahrung | Bedingungen, Rechnungen |

**Entwürfe (08.12.2026):** `docs/recht/AGB_ENTWURF.md` und `docs/recht/DATENSCHUTZ_APP_ENTWURF.md` – beschreiben den Ist-Stand der App, offene Fragen sind mit [PRÜFEN] markiert. Erst nach anwaltlicher Prüfung auf die Website übernehmen.
