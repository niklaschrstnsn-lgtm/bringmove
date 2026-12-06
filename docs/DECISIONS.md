# Entscheidungen

| Datum | Entscheidung | Begründung | Entschieden von |
|---|---|---|---|
| vor 11/2026 | 10 % Vermittlungsprovision vom Fahrerpreis, keine Kundengebühr (seit 01.12.2026: Servicepauschale 2 €), Mindestauszahlung 10 € | einfache, faire Kommunikation | Eigentümer |
| vor 11/2026 | Domain bringmove.de (bringmove.com leitet weiter), Kontakt bringmove@gmail.com | | Eigentümer |
| vor 11/2026 | Pilot nur Darmstadt, Warenwert max. 100 € (aufgehoben 06.12.2026), verbotene Gegenstände | Haftungsrisiko klein halten | Eigentümer/App-Chat |
| vor 11/2026 | Fahrer-Auszahlung per SEPA-Sammeldatei aus dem Online-Banking statt Zahlungsdienst | keine Kosten, kein Vertrag nötig im Pilot | App-Chat |
| 30.11.2026 | Support-Konsole als eigene Web-Oberfläche unter `/console/`, **getrennt** von der Kunden-/Fahrer-App | Mitarbeitende dürfen nicht über die normale App arbeiten; eigene Anmeldung, Sperre nach Fehlversuchen, strenge CSP | CEO |
| 30.11.2026 | Mitarbeiterrollen: Inhaber > Administration > Support > Nur lesen (jede Rolle erbt die Rechte darunter) | Grundsatz der geringsten Rechte; Support sieht Telefonnummern nur maskiert | CEO |
| 30.11.2026 | Jede schreibende Mitarbeiteraktion und jede Ansicht eines Nutzerprofils kommt ins Audit-Protokoll | Nachvollziehbarkeit, DSGVO-Rechenschaft | CEO |
| 30.11.2026 | Alte `/api/admin/*`-Endpunkte nur noch für Inhaber/Administration (bzw. `ADMIN_KEY`) | Support-Rolle soll keine Auszahlungen/Freigaben auslösen | CEO |
| 30.11.2026 | Helfer und Unternehmen im Pilot nur als MVP-Schnitt (siehe Roadmap P2) | Komplexität vor Pilotstart klein halten | CEO |
| 30.11.2026 | Belege statt Rechnungen, bis Rechtsform und Zahlungsanbieter feststehen; Beleg nennt den Anbieter mit vollem Namen bzw. Firma als Vertragspartner, Kunde sieht keine Provision | Transparenz ohne steuerliche Aussage, die noch nicht geprüft ist | CEO |
| 30.11.2026 | Moderation blendet nur den **Text** einer Bewertung aus, die Sterne zählen weiter; Bewertungen werden nie gelöscht | Keine Schönung der Bewertungen (Verbraucherschutz/UWG), trotzdem Schutz vor Beleidigung und persönlichen Daten | CEO |
| 30.11.2026 | Konten mit laufender Fahrt können nicht gesperrt werden | Ware darf nicht „hängen bleiben“; erst Fall klären, dann sperren | CEO |
| 01.12.2026 | Erst App komplett fertig (Aufbau, Funktionen, Zusammenspiel); Anbindungen an Drittanbieter (Zahlung, SMS, E-Mail, Push, Ident, Routing, Hosting, Stores) und Rechtliches erst ganz am Ende | Fokus auf ein vollständiges Produkt vor Verträgen und Kosten | Eigentümer |
| 01.12.2026 | Servicepauschale 2 € im Kundenpreis (`SERVICE_FEE_CENTS`), Provision weiter 10 % vom Fahrerpreis | Kostendeckung | Eigentümer |
| 06.12.2026 | Masterplan `docs/MASTERPLAN.md`: BringMove wird Kauf-, Verkaufs- und Transportplattform; Reihenfolge: Transport-Start → Fundament → Marktplatz (private Zahlung) → Transport aus Kauf → Plattformzahlung → Händler → Monetarisierung | Transport ist fast startklar; Marktplatz braucht Mehrfachrollen und Fundament | Eigentümer |
| 06.12.2026 | Transportprovision bleibt 10 % (kein Wechsel auf 15 %) | | Eigentümer |
| 06.12.2026 | Marktplatz mit BringMove-Zahlung: Käufer zahlt 5 % Servicegebühr, mind. 0,50 €; Verkäufer erhält vollen Preis; private Zahlung gebührenfrei | Angebot (Verkäufer) anziehen, marktüblich | CEO (vom Eigentümer übertragen) |
| 06.12.2026 | Artikel + Transport in einer gemeinsamen Zahlung (zwei Positionen) | Einfacher Checkout | Eigentümer |
| 06.12.2026 | Keine Warenwert-Obergrenze mehr (`MAX_VALUE_CENTS = 0`), Nutzer selbst verantwortlich; Hinweis in App und FAQ | Marktplatzkäufe haben höhere Werte | Eigentümer – Haftung in AGB mit Anwalt klären (H-08) |
| 06.12.2026 | Marktplatz-MVP startet mit **privater Zahlung** (Käufer bestätigt „ohne Käuferschutz“), Verkaufen kostenlos; Verkäufer brauchen bestätigte Handynummer; Kontaktdaten/Links im Inserat → manuelle Prüfung; Entfernen nur durch Menschen mit Begründung (DSA Art. 17) | Ohne Zahlungsanbieter startbar, Betrugsrisiko begrenzen | CEO (Masterplan Phase 2, „Ja mach“ des Eigentümers) |
