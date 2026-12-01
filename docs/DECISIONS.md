# Entscheidungen

| Datum | Entscheidung | Begründung | Entschieden von |
|---|---|---|---|
| vor 11/2026 | 10 % Vermittlungsprovision vom Fahrerpreis, keine Kundengebühr, Mindestauszahlung 10 € | einfache, faire Kommunikation | Eigentümer |
| vor 11/2026 | Domain bringmove.de (bringmove.com leitet weiter), Kontakt bringmove@gmail.com | | Eigentümer |
| vor 11/2026 | Pilot nur Darmstadt, Warenwert max. 100 €, verbotene Gegenstände | Haftungsrisiko klein halten | Eigentümer/App-Chat |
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
