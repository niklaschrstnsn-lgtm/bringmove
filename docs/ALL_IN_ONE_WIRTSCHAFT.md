# BringMove All-in-One – Wirtschaftlichkeit je Kategorie (vorläufig)

**Stand:** 16.12.2026 · **Status:** Beispielrechnungen mit Annahmen. Das ist keine Prognose und keine Erwartung.
**Zugehörig:** [Konzept](ALL_IN_ONE_KONZEPT.md) · [Marktstart](ALL_IN_ONE_MARKTSTART.md) · [Recht & Sicherheit](ALL_IN_ONE_RECHT.md)

Kennzeichnung: **A** = Annahme, **E** = Einschätzung. Marktgrößen, Umsätze und Erfolgsaussichten werden bewusst nicht genannt.

---

## 1. Rechenweg (für jede Kategorie gleich)

```text
Deckungsbeitrag je Auftrag (DB) = Plattformumsatz
                                 − Zahlungsgebühr
                                 − Supportkosten          (Kontakte je Auftrag × Kosten je Kontakt)
                                 − Erstattungen, die BringMove selbst trägt
                                 − Versicherung und Schaden (anteilige Prämie + Selbstbehalt)

Höchste tragbare Kosten je Neukunde = DB × Aufträge je Kunde in 12 Monaten × (1 − Umgehungsquote)
```

So muss nichts über Kundengewinnungskosten erfunden werden. Die Formel zeigt, wie viel ein Neukunde **höchstens** kosten darf. Liegt der gemessene Wert (Konsole `#/campaigns`) darüber, verliert die Kategorie Geld.

## 2. Gemeinsame Annahmen (alle **A**, später durch Vertrag oder Messung ersetzen)

| Nr. | Annahme | Wert im Beispiel | Ersetzen durch |
|---|---|---|---|
| A-1 | Zahlungsgebühr je Zahlung, von BringMove getragen | 2 % + 0,30 € | Mollie-Vertrag |
| A-2 | Bei einem gemeinsamen Bezahlvorgang für mehrere Teile fällt der feste Anteil nur einmal an | ja | Mollie-Vertrag (Split-Zahlung) |
| A-3 | Kosten je Supportkontakt (Zeit des Eigentümers, bewertet) | 5 € | Zeitmessung im Pilot |
| A-4 | Versicherungsprämie je Auftrag | Platzhalter je Kategorie | Makler-Angebot |
| A-5 | Ø Auftragswerte, Kontakte, Erstattungen, Schäden, Aufträge je Kunde | je Kategorie unten | Pilot-Daten |
| A-6 | Umgehungsquote | Einschätzung je Kategorie | Pilot: Kontaktdaten-Erkennung, Abbrüche |

**Bestehende, entschiedene Gebühren** (nur Transport und Marktplatz, `backend/src/pricing.ts`):
- Transport: 10 % Provision vom Fahrerpreis + 2 € Servicepauschale im Kundenpreis.
- Marktplatz mit BringMove-Zahlung: Käufer zahlt 5 %, mindestens 0,50 €. Private Zahlung bleibt ohne Gebühr.

Diese Werte werden **nicht** automatisch auf andere Kategorien übertragen. Alle anderen Modelle sind Vorschläge, über die der Eigentümer entscheidet.

## 3. Kategorien

| Kategorie | Vorgeschlagenes Modell | Ø Wert (A) | Plattformumsatz | Abzüge (A) | DB (rechnerisch) | Aufträge/Kunde/Jahr (A) | Umgehung (E) | Einschätzung (E) |
|---|---|---|---|---|---|---|---|---|
| **Transport groß** (bestehend) | 10 % + 2 € (bestehend) | Fahrerpreis 45 € | 6,50 € | Zahlung 1,24 · Support 0,25 × 5 = 1,25 · Erstattung 0,20 · Versicherung/Schaden 0,50 | **≈ 3,30 €** | 1,5 | gering bis mittel | knapp positiv; höchstens ≈ 4–5 € je Neukunde tragbar |
| **Marktplatz privat** | 5 %, mind. 0,50 € (bestehend); private Zahlung gebührenfrei | Artikel 80 € | 4,00 € (nur bei BringMove-Zahlung) | Zahlung 1,98 · Support 1,00 · Streitfälle 0,30 | **≈ 0,70 €** | 2 | **hoch** (gebührenfreie Privatzahlung ist eingebaut) | allein kaum tragfähig; lohnt als Zubringer für Transport und Montage |
| **Marktplatz gewerblich** | Händler-Provision (A 6–10 %) oder Händler-Abo; Käufergebühr prüfen | Artikel 150 € | A 8 % = 12 € | Zahlung 3,30 · Support 1,00 | ≈ 7,70 € | unbekannt | mittel | positiv, wenn Händler mitmachen; deren Interesse unbekannt |
| **Montage** (neu) | Provision 12 % vom Monteurpreis; keine Kundenpauschale bei Kombination mit Transport | 60 € | 7,20 € | Zahlung 1,20 (fester Anteil geteilt) · Support 1,50 · Schaden 1,00 | **≈ 3,50 €** | 1 | mittel | positiv; zusammen mit Transport ≈ 7 € je Vorgang |
| **Kauf + Transport + Montage** (Startablauf) | Summe der drei Teile, keine Doppelgebühr | 80 + 45 + 60 € | ≈ 17,70 € | ≈ 7–8 € zusammen | **≈ 10 €** | 1,5 | mittel | bestes Verhältnis, deshalb Start |
| **Kurier klein / Besorgungen** | Mindestpreis statt 10 % + 2 € | Fahrerpreis 9 € | 2,90 € | Zahlung 0,52 · Support 0,75 · Erstattung 0,20 | ≈ 1,40 € | 4 | gering | knapp; nur gebündelt (Touren) oder mit Mindestpreis |
| **Kleine Umzüge** | 10 % + Pauschale (A: Pauschale höher als 2 €?) | 300 € | 32 € | Zahlung 6,30 · Support 2,50 · Schaden 5,00 | ≈ 18 € | 0,3 | mittel | je Auftrag stark, aber selten und mit hohem Schadenrisiko |
| **Verleih + Party** | Provision auf die Miete (A 12 %) + Transport bestehend | Miete 40 € + Transport | 4,80 € + Transport-DB | Kaution, Schäden, Rückgabe | ≈ 6 € gesamt | 1 | mittel | ergänzt Projekte; Kautionsabwicklung ist aufwendig |
| **Blumen / Geschenke** (Shop) | Shop-Provision auf Ware (A 10–15 %) + Lieferung bestehend | Ware 35 € + Lieferung 6 € | 4,20 € + 2,60 € | Zahlung 1,16 · Support 1,00 · Erstattung 0,50 | ≈ 4,10 € | 2 | mittel (nächstes Mal direkt beim Laden) | möglich; starke Konkurrenz, Zahlungsbereitschaft der Läden unbekannt |
| **Getränke** | geringe Shop-Provision (A 5 %) + Lieferung | 80 € | 4 € + Lieferung | schwer, Auto nötig, Altersprüfung bei Alkohol | ≈ 3–5 € | 2 | gering | passt zu Party-Projekten, allein schwach |
| **Restaurants** | Provision (A) | 30 € | durch Konkurrenz begrenzt | hohe Erstattungs- und Supportquote, Spitzenzeiten | **unsicher bis negativ** | unbekannt | gering | nicht selbst aufbauen; später höchstens über Partner |
| **Lebensmittel** | Liefergebühr des Kunden + geringe Shop-Provision (A) | 50 € | gering (kleine Margen im Handel) | Kommissionierung, Ersatzartikel, Kühlkette | **unsicher bis negativ** | unbekannt | gering | zuletzt; Senior-Einkaufshilfe gesondert prüfen |
| **Reinigung / Garten** (wiederkehrend) | Gebühr für die erste Buchung + Anbieter-Abo statt Dauer-Provision | 90 € | erste Buchung A 12 % = 10,80 € | Zahlung 2,10 · Support, Vertretung, Minijob-Frage | ≈ 7 € einmalig | 1 (danach meist direkt) | **sehr hoch** | Provision trägt nicht; nur Abo oder Mehrwert (Versicherung, Vertretung, Zahlung) |
| **Handwerk** (zulassungspflichtig) | Kontaktgebühr oder Abo; Provision schwer durchzusetzen | 250 € | A | Nachweisprüfung, Haftung | A | 0,5 | **hoch** | später; Abo-Modell prüfen |
| **Private Alltagshilfe** | geringe Provision (A 10 %) | 30 € | 3 € | Zahlung 0,90 · Sicherheit, Prüfung, Support hoch | ≈ 0–1 € | 4 | hoch | eher sozialer als wirtschaftlicher Wert; Partner (Vereine, Wohlfahrt) prüfen |
| **Senior-Funktionen** | keine eigene Gebühr (Querschnitt) | – | – | Entwicklung, Prüfung | – | – | – | Teil der Barrierefreiheit; später eventuell Partner wie Pflegedienste |
| **Werbung / Hervorhebungen** | bestehende Pakete (`PROMOTIONS`) | – | erst mit Reichweite | gering | – | – | – | Zusatz, keine tragende Säule |
| **Geschäftspakete** | Abo für Händler und Geschäfte (A) | – | A | Vertrieb, Betreuung | – | – | – | erst, wenn Geschäfte messbar Kunden bekommen |

## 4. Rechenbeispiele im Detail

**Transport groß**
- Der Kunde zahlt 45 € + 2 € = 47 €. Das ergibt den Plattformumsatz: 4,50 € + 2,00 € = 6,50 €.
- Abzüge:
  - Zahlung: 2 % × 47 € + 0,30 € = 1,24 €.
  - Support: 0,25 Kontakte × 5 € = 1,25 €.
  - Erstattung: 0,20 €.
  - Versicherung und Schaden: 0,50 €.
- **DB ≈ 3,31 €.** Tragbar je Neukunde: 3,31 € × 1,5 × (1 − 0,15) ≈ 4,22 €.

**Kauf + Transport + Montage (ein Bezahlvorgang)**
- Umsatz: 4,00 € (Käufergebühr) + 6,50 € (Transport) + 7,20 € (Montage) = 17,70 €.
- Abzüge:
  - Zahlung: 2 % × (84 + 47 + 60) € + 0,30 € ≈ 4,12 €.
  - Support: 0,4 Kontakte × 5 € = 2,00 €.
  - Erstattung: 0,50 €.
  - Versicherung und Schaden: 1,50 €.
- **DB ≈ 9,58 €.** Tragbar je Neukunde: 9,58 € × 1,5 × (1 − 0,25) ≈ 10,78 €.

**Marktplatz privat allein**
- Umsatz: 5 % × 80 € = 4,00 €.
- Abzüge:
  - Zahlung: 2 % × 84 € + 0,30 € = 1,98 €.
  - Support: 1,00 €.
  - Streitfälle: 0,30 €.
- **DB ≈ 0,72 €.** Zahlt der Käufer privat, ist der Umsatz 0 €.

## 5. Hebel und Warnzeichen (E)

**Hebel**
1. **Mehrere Teile in einem Vorgang:** Der feste Zahlungsanteil fällt nur einmal an, und der Umsatz je Kunde steigt.
2. **Wenig Support** durch klare Abläufe, gute Beschreibungen und vollständige Angaben vor der Buchung.
3. **Schutz gegen Umgehung durch echten Mehrwert:** Versicherung, Zahlungsschutz, Terminverwaltung, Bewertungen, Belege.
4. **Mindestpreise** für Kleinaufträge statt rein prozentualer Gebühren.

**Warnzeichen** (dann Modell überprüfen)
- Der DB bleibt nach 100 Vorgängen negativ.
- Die Kosten je Neukunde liegen dauerhaft über dem tragbaren Wert.
- Nach dem ersten Kontakt laufen viele Kunden direkt zum Anbieter.
- Die Schadenquote liegt über der mit dem Makler vereinbarten Grenze.

## 6. Grundsätze für alle Gebühren
- Keine endgültigen Gebühren ohne gemessene Kosten.
- Keine doppelte Gebühr für dieselbe Leistung. Keine versteckten Gebühren.
- Kunden sehen den vollständigen Endpreis vor der Buchung (Preisangabenrecht).
- Anbieter zahlen erst nach erfolgreichem Abschluss.
- Bestehende Preisregeln und Zahlungslogik (`pricing.ts`, `payments.ts`, `marketpay.ts`) bleiben unverändert. Neue Kategorien bekommen später eigene, versionierte Gebührenregeln.
