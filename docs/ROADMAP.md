# BringMove – Roadmap

> **Verbindliche Reihenfolge (Eigentümer, 21.12.2026) – gilt vor allen älteren Reihenfolgen in dieser Datei:**
>
> | Phase | Inhalt | Beispiele aus dem Bestand |
> |---|---|---|
> | **1** | **Bestehenden Transportbereich stabilisieren und startfähig machen** | P0 unten (Recht, Zahlungsanbieter Mollie, echte Geräte), Gebührenumstellung auf 8 % erst nach dokumentierter und freigegebener Regel (`GEBUEHRENMODELL_8_PROZENT_ENTWURF.md`), Stellungnahmefrist 7 Tage, Darmstadt-Pilot |
> | 2 | Marktplatz verbessern und Händleranbindung ausbauen | Marktplatz-Plattformzahlung mit echtem Anbieter, Händlerprofile (`business.ts`), Warteliste „Geschäft“ auf der Website (Vorlage: Branch `website/aktueller-stand`, PR #121 ohne Merge geschlossen) |
> | 3 | Eigene BringMove-Shops entwickeln | Shop-Abo-Stufen (`IDEEN_KURIER_SHOPS_FOTOS.md` Teil 2), Shop-Seite aus `ALL_IN_ONE_GESAMTPLAN.md` |
> | 4 | Weitere Dienstleistungen, Montage und Alltagshilfe | eigenständige Monteure, Reinigung, Garten, Alltagshilfe (`ALL_IN_ONE_GESAMTPLAN.md`) |
> | 5 | KI-Funktionen für Kunden, schrittweise | KI-Assistent, Fotoerkennung – nur nach dem Codewort VERSCHMELZEN (`VERSCHMELZEN.md`) |
>
> **Vorgezogen (Eigentümer, 29.12.2026):** „Helfer & Handwerker“ mit Möbelaufbau, Tragehilfe und Gartenhilfe (`HELFER.md`), live aus bis zum Schalter. Der Rest von Phase 4 bleibt, wo er ist.
>
> Eine spätere Phase beginnt nicht auf Kosten einer früheren. Jede Umsetzung braucht eine eigene, ausdrückliche Freigabe des Eigentümers (Freigaberegeln 21.12.2026, `DECISIONS.md`); diese Tabelle ist keine Freigabe.
>
> **Markteintritt (21.12.2026):** Warteliste bundesweit, operativer Pilot zunächst nur in Darmstadt. Bundesweite Verfügbarkeit ist nicht beschlossen; Werbung und Anbieterkommunikation nennen die tatsächliche Verfügbarkeit.

> **Langfristig (06.12.2026, Reihenfolge abgelöst durch die Tabelle oben):** Ausbau zur Kauf-/Verkaufs-/Transportplattform nach `docs/MASTERPLAN.md` – Reihenfolge: Transport-Start abschließen → Fundament → Marktplatz mit privater Zahlung → Transport aus Kauf → Plattformzahlung → Händler → Monetarisierung.
>
> **Stand 06.12.2026:** Marktplatz-MVP mit privater Zahlung (Phase 2) ist gebaut (Details `docs/PROJECT_STATUS.md`). Erledigt 06.12.2026: Suchaufträge, Fotos einzeln behalten, Umkreis-/Preis-/Zustandsfilter in der App, Kontaktdaten-Hinweis, Jobs, Servicegebiete, Foto-Metadaten. Offen ohne Anbindungen: FTS5 (sql.js in der Demo kann es nicht), Mehrfachrollen (bewusst später), Maße/Aufbau-Service, Verfügbarkeit der Fahrer.

> **Reihenfolge (Eigentümer, 01.12.2026):** Zuerst die App vollständig bauen. Alle Drittanbieter-Anbindungen und alles Rechtliche (bisher „P0 – Pilot-Voraussetzungen“) kommen erst ganz am Ende.

Grundsatz: Erst ein **sicherer, kleiner Pilot in Darmstadt** (Kleintransporte; Warenwert-Obergrenze am 06.12.2026 aufgehoben), dann Ausbau. Alles, was Geld, Verträge oder Rechtsfragen berührt, braucht eine Freigabe des Eigentümers (`HUMAN_TASKS.md`).

## P0 – Pilot-Voraussetzungen (blockiert durch Eigentümer)
| Punkt | Wer | Abhängigkeit |
|---|---|---|
| Rechtsform, Impressum, AGB Kunden/Fahrer, Datenschutzerklärung, Versicherungskonzept | Eigentümer + Anwalt | H-07, H-08, H-09 |
| Zahlungsanbieter für Kundenzahlung wählen → Anbindung (Zahlung bei Annahme, Auszahlung nach Übergabe, Erstattung bei Storno) | Eigentümer entscheidet, dann CEO | H-01 |
| Hosting + Domain + HTTPS | Eigentümer (Konto/Kosten), CEO (Einrichtung) | H-02 |
| SMS, E-Mail, Push aktivieren | Eigentümer (Konten), CEO (Konfiguration) | H-03 – H-05 |
| Test auf echten Geräten | Eigentümer (Gerät/Expo Go) | H-06 |
| Erstes Inhaber-Konto der Support-Konsole auf dem Server | CEO (Skript), Eigentümer (Passwort) | nach H-02 |

## P1 – direkt umsetzbar (kein Eigentümer nötig)
1. ✅ Support-Konsole mit Rollen, Tickets, Audit (30.11.2026)
2. Passwort vergessen / E-Mail bestätigen in der App → liegt beim Feature-Chat; nach Merge auf main prüfen.
3. ✅ Belegansicht für Kunden und Fahrer (30.11.2026) (Auftragsbeleg ohne Zahlungsfunktion: Preis, Provision, Leistung, Datum) – Grundlage für spätere Rechnungen.
4. ✅ KI-freie Support-Hilfe: Textbausteine (06.12.2026) und automatische Einordnung nach Fall-Typ und Text (`triage.ts`, 06.12.2026). Support-Assistent mit Übergabe an einen Mitarbeiter (`supportbot.ts`, 23.12.2026, Draft-PR).
5. ✅ Konsole: Statistik-Seite (Aufträge/Tag, Umsatz, Provision, Stornoquote, Ø Bewertung) aus vorhandenen Daten.
6. ✅ Moderation: Bewertung ausblenden (mit Begründung, Audit), Nutzer sperren/entsperren.

## P2 – Ausbau Produkt (Konzept steht, Umsetzung nach Pilotstart oder parallel)
### Unternehmen (Registrierung liegt beim Feature-Chat, PR #2)
- **Datenmodell (entschieden im Feature-Chat):** keine eigene Rolle `company`. Ein Unternehmen ist `users.role = 'driver'` mit `drivers.account_type = 'company'` und einer Zeile in `companies` (siehe `backend/src/company.ts` auf Branch `feature-registrierung-unternehmen`). Alle Fahrer-Endpunkte gelten damit auch für Firmen.
- **In PR #2 umgesetzt:** Firmenprofil mit Ansprechpartner, Rechtsform, USt-IdNr./Steuernummer, Registergericht; Nachweis per Gewerbeanmeldung oder Handelsregisterauszug, GüKG-Erlaubnis bzw. EU-Lizenz bei > 3,5 t, Versicherungsbestätigung; Angebote erscheinen unter dem Firmennamen; Auszahlungskonto auf die Firma.
- **Bewusst noch nicht (Eigentümer: „noch nicht“):** Mitarbeiter einladen, Rollen Disponent/Fahrer/Helfer, Zuweisung an Mitarbeiter-Fahrer, Fahrzeugtabelle, Unternehmens-Dashboard. Aktuell: ein Login pro Firma, der Ansprechpartner fährt selbst.
- **Nach Merge von PR #2 (CEO-Chat):** Firmenprüfung in der Support-Konsole (Firmendaten + Nachweise ansehen, freigeben/ablehnen, im Audit-Protokoll).

### Helfer
- Kunde gibt bei der Anfrage „Tragehilfe nötig: keine / 1 / 2 Personen“ und Stockwerk/Aufzug an.
- Fahrer/Unternehmen geben im Angebot an, wie viele Helfer sie mitbringen (Preis inkl. Helfer, getrennt ausgewiesen).
- Eigenständige Helferkonten erst in Stufe 2: Helfer bewerben sich auf Aufträge mit Helferbedarf, Fahrer bestätigt; Vergütung je Helfer, eigener Verdienst-Bereich.
- **MVP-Schnitt:** Helferbedarf als Auftragsfeld + Helferanzahl/-preis im Angebot. Keine eigene Helferrolle im Pilot.

### Matching & Preise
- Fahrerprofil: Einsatzgebiet (Stadtteile), Fahrzeugklasse (Kombi, Kleintransporter, Transporter), max. Größe S/M/L.
- Markt filtert automatisch nach Fahrzeug passend zur Größe und nach Einsatzgebiet; Benachrichtigung nur an passende Fahrer.
- ✅ Preisempfehlung (keine Garantie): Größe + Strecke (ab 4 km) + Helfer + Stockwerke; Mindestpreis 60 % des unteren Richtwerts + 8 € je Helfer (06.12.2026).
- Wirtschaftlichkeit: bei 10 % Provision und z. B. 35 € Ø-Auftrag bleiben 3,50 € je Auftrag – Zahlungsgebühren (~1,5–3 %) davon abziehen. Kostendeckung erst bei hohem Volumen → Preis-/Provisionsmodell nach dem Pilot neu bewerten (Entscheidung Eigentümer). *(Stand vor dem Provisionsmodell 8 % vom 17./21.12.2026; Neubewertung im Entwurf `GEBUEHRENMODELL_8_PROZENT_ENTWURF.md`.)*

### Weitere Produktpunkte
- Gewicht/Maße als optionale Angaben, Zusatzleistungen (Stockwerk, Aufbau).
- Rechnungen (nach Zahlungsanbieter und Rechtsform; Vermittlungsprovision als Rechnung an Fahrer).
- ✅ Benachrichtigungen per E-Mail als Fallback zu Push: Sammel-E-Mail für Konten ohne Push (06.12.2026).

## P3 – Später
- KI-Support für Nutzer (FAQ, Bedienhilfe, Fall vorbereiten; **keine** Entscheidungen zu Geld/Recht/Sperren, Eskalation an Menschen, nur eigene Daten des Nutzers). Braucht Kostenfreigabe (Claude API) → H-10.
- Gutscheine, Marketing-Auswertung.
- Expansion auf weitere Städte nach erfolgreichem Darmstadt-Pilot und eigener Entscheidung (technisch vorbereitet: Servicegebiete in `serviceareas.ts`).
- Ideen vom 21.12.2026 (nur Plan): „Kurier“ statt „Fahrer“, drei Abo-Stufen für Läden mit eigenem Shop, Fotoerkennung beim Inserieren → [IDEEN_KURIER_SHOPS_FOTOS.md](IDEEN_KURIER_SHOPS_FOTOS.md). KI-Teile erst nach VERSCHMELZEN.
