# BringMove – Abgleich Teil 3: Transportanfrage

Stand 21.12.2026 · Konzeptphase · **keine Programmierung, keine Branch-/PR-Änderung, keine Aktivierung ohne Freigabe**
Grundlage: Rückmeldung ChatGPT zu Teil 3, Code auf `main` (ec701d4), `docs/DECISIONS.md`, `docs/GEBUEHRENMODELL_8_PROZENT_ENTWURF.md`, `docs/KI_ASSISTENT_PLAN.md`, Briefing 21.12.2026.

Kennzeichnung: ✅ vorhanden · 🟡 teilweise · ❌ fehlt · ⚠️ Widerspruch/Risiko

---

## 1. Gegenstand

| Ziel | Stand im Code | Bewertung |
|---|---|---|
| Eingabe je Kategorie | Transportanfrage hat für alle Kategorien dieselben Felder. Kategorieabhängige Felder gibt es nur im **Marktplatz** (`CATEGORY_ATTRS` in `market.ts`). | 🟡 Baustein vorhanden, für Transport nicht genutzt |
| Montage nur bei geeigneten Möbeln | `orders.assembly` nur bei Kategorie Möbel. Feinere Prüfung („geeignete“ Möbel, z. B. Schrank ja, Stuhl nein) gibt es nicht. | 🟡 |
| Größe/Gewicht für die Kurierzuordnung | Wird schon genutzt: `fittingModes` (`modes.ts`) prüft Größe, Gewichtsklasse und Strecke je Transportart (zu Fuß XS/2 km/5 kg, Fahrrad S/8 km/15 kg, Lastenrad M/8 km/40 kg, Auto nach Fahrzeug). | ✅ |
| Gewicht | Nur als Klasse (leicht/mittel/schwer/weiß nicht), keine kg-Angabe. Die Grenzen der Transportarten sind aber in kg definiert. | ⚠️ Klasse ↔ kg-Grenze muss sauber festgelegt werden |
| Anzeigen-Link übernimmt Produktdaten | `adGuess` liest **nur die Adresse** (Titel im Pfad, Stichwörter → Kategorie/Größe). Die Anzeige wird **bewusst nie abgerufen** (Entscheidung 16.12.2026). | ⚠️ siehe Voraussetzung V1 |
| Manuelle Korrektur | Vorschläge füllen nur leere Felder, alles bleibt änderbar. | ✅ |

## 2. Abholung

| Ziel | Stand | Bewertung |
|---|---|---|
| Privatperson als Abholort | Adresse, PLZ, Stockwerk, Aufzug, Verkäufername, Verkäufer-Handy (SMS-Abholcode). | ✅ |
| Marktplatz-Verkäufer als Abholort | Transport aus Kauf: Verkäufer gibt Adresse frei, Server übernimmt sie (`transportFor`/`linkTransport`). | ✅ |
| Geschäft / Online-Shop als Abholort | Kein Abholort-Typ, keine Öffnungszeiten, keine Bestell-/Abholnummer, kein Ladenkonto. Händler gibt es nur im Marktplatz (`business_sellers`). | ❌ |
| Daten nicht zu früh offenlegen | Kuriere sehen vor der Buchung nur den **Stadtteil**; Adresse und Verkäufer-Handy erst nach Bestätigung. Kontaktdaten in Chats werden erkannt (`contact.ts`). | ✅ |

## 3. Lieferung

| Ziel | Stand | Bewertung |
|---|---|---|
| Flexible Termine/Zeitfenster | Feste 2-Stunden-Fenster 08–20 Uhr (`SLOTS`), Tage heute/morgen/übermorgen. Verschieben (`reschedule`) vorhanden. | 🟡 |
| | **`SLOTS` darf im Format nicht geändert werden** – die Website liest es per Regex. | ⚠️ Erweiterung nur zusätzlich, nicht durch Umbau |
| Weitere Lieferstopps | Ein Auftrag = genau eine Abholung + eine Lieferung (Spalten direkt in `orders`). | ❌ braucht neues Datenmodell (Stopps als eigene Tabelle) |
| Besondere Lieferbedingungen | Freitext „Hinweise“, Stockwerk, Aufzug. Keine strukturierten Bedingungen (z. B. Altgerät mitnehmen, Kühlware, Unterschrift). | 🟡 |

## 4. Preisberechnung

| Ziel | Stand | Bewertung |
|---|---|---|
| Zielgrundlage 8 % | Code rechnet noch 10 % vom Kurierpreis + 2 € Servicepauschale (`pricing.ts`, `payouts.ts`). Richtwert in Schritt 4 ebenso. | ⚠️ bekannt, Umstellung nur mit eigener Freigabe |
| Offene Details nicht selbst entscheiden | Offene Punkte stehen in `docs/GEBUEHRENMODELL_8_PROZENT_ENTWURF.md` (Rundung, Mindestbetrag, Belege, Storno, Erstattung). | ✅ dokumentiert, Entscheidung beim Eigentümer |
| **Bestätigte Aufträge behalten ihren Preis** | Kurierpreis und Servicepauschale werden bei Bestätigung festgeschrieben (`price_cents`, `service_cents`). **Die Provision aber nicht:** `bookEarning` rechnet sie erst bei der Übergabe mit dem dann gültigen Prozentsatz aus. | ⚠️ **wichtigste Voraussetzung V2** |

## 5. Kuriervermittlung

| Ziel | Stand | Bewertung |
|---|---|---|
| Kunde wählt keine Transportart | So umgesetzt. | ✅ |
| Strecke, Größe, Gewicht | `fittingModes` | ✅ |
| Kapazität | Keine Doppelbuchung im selben Zeitfenster (`slotTaken`), Teamkapazität bei Unternehmen (`teamCapacity`). | ✅ |
| Verfügbarkeit | Wochenzeiten und Abwesenheit (`fitsSchedule`). | ✅ |
| Qualifikation | Prüfung durch das Team, Kleingewerbe, Führerschein nur für Auto, Fahrzeugklasse. | ✅ |
| Fuß, Fahrrad, Lastenrad, Auto | alle vier vorhanden. Transporter = Auto mit großem Fahrzeug. | ✅ |
| Transportart im Angebot sichtbar | „Kommt mit dem Fahrrad“ usw. | ✅ |
| Vermittlung = Kuriere entscheiden selbst | Kuriere sehen passende Anfragen und geben Angebote ab; keine automatische Zuweisung. | ✅ passt zur Vorgabe vom 06.12. |

## 6. Auftragsablauf

Veröffentlichen → Angebote → Auswahl („Angebot wählen“, „Zahlungspflichtig buchen“) → Bestätigung → Abholung (Abholcode, Pflichtfotos) → Fahrt (Live-Standort) → Übergabe (Übergabecode, Fotos) → Bewertung → Beleg: **✅ vollständig vorhanden**, inkl. Verspätung, Verschieben, gescheiterte Abholung, Storno, Erstattung.
Einschränkung: Zahlung nur im **Testmodus** (Mollie nicht angeschlossen).

## 7. Zukunftsfähigkeit

| Ziel | Stand | Bewertung |
|---|---|---|
| Zusammenspiel mit Shops | Nur Marktplatz-Kauf → Transport. Kein Shop. | ❌ (Phase 3) |
| Professionelle Anbieter | Transportunternehmen mit Team vorhanden; andere Anbieterarten nicht. | 🟡 |
| Montage eigenständig | nur als Zusatz zum Möbeltransport | 🟡 (Phase 4) |
| KI füllt Anfrage, erfindet nichts, bucht nie selbst | Konzept in `docs/KI_ASSISTENT_PLAN.md` deckt sich. Code nur im Prototyp, Einbau erst nach Codewort VERSCHMELZEN. | ✅ Konzept / ❌ Code (gewollt) |
| Projekt = mehrere Leistungen in einem Vorgang | Nur Kauf ↔ Transport verknüpft (`purchaseId`). | ❌ |

---

## Fehlende Voraussetzungen (vor einer Umsetzung zu klären)

| Nr. | Voraussetzung | Warum |
|---|---|---|
| **V1** | Entscheidung, ob Anzeigen **abgerufen** werden dürfen | Heute bewusst nicht (Datenschutz, Nutzungsbedingungen der Portale, Server-Abrufe fremder Seiten). Mehr Daten aus dem Link gingen nur mit Abruf oder später über die KI (Foto/Text, den der Kunde selbst einfügt). Rechtliche Prüfung nötig. |
| **V2** | **Provisionssatz je Auftrag bei Bestätigung festschreiben** | Sonst bekämen bestätigte Aufträge nach der Umstellung auf 8 % bei der Übergabe die neue Provision – Verstoß gegen „bestätigte Aufträge behalten ihre Preise“. Muss Teil des 8-%-Pakets sein (neue Spalte per Migration). |
| V3 | Gewichtsklassen ↔ kg-Grenzen der Transportarten | Damit „leicht“ nicht bei einem Fußkurier mit 5-kg-Grenze landet, wenn es 8 kg wiegt. Entweder kg-Angabe oder feste Zuordnung je Klasse. |
| V4 | Datenmodell für Abholort-Typen (privat / Marktplatz / Geschäft / Online-Shop) | Voraussetzung für Shops (Phase 3). |
| V5 | Datenmodell für mehrere Stopps | Grundlegender Umbau von `orders`; früh entscheiden, damit Shops und Projekte darauf aufbauen. |
| V6 | Erweiterte Zeitfenster ohne Änderung von `SLOTS` | Website-Abhängigkeit beachten. |
| V7 | „Projekt“ als übergeordneter Vorgang | Gemeinsamer Rahmen für Kauf + Transport + Montage; Grundlage auch für die KI. |

## Keine Abweichung von Beschlüssen gefunden bei
Kunde wählt keine Transportart · Datenschutz bei Adressen · 8 % als Zielgrundlage · KI ohne erfundene Preise/Zusagen · vierstufige Grundstruktur.
