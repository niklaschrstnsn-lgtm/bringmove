# BringMove All-in-One – Wirtschaftlichkeit je Kategorie (vorläufig)

**Stand:** 16.12.2026, ergänzt 17.12.2026 (Provisionsmodell 8 %) · **Status:** Beispielrechnungen mit Annahmen. Das ist keine Prognose und keine Erwartung.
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

**Entschiedene Gebühren:**
- **Provisionsmodell (Beschluss des Eigentümers, 17.12.2026):** Transport, Montage, kombinierte Aufträge und Kurierdienste: 8 % Provision auf den Betrag, den der Anbieter erhalten möchte, auf den Anbieterpreis aufgeschlagen. Keine Servicepauschale. Bei kombinierten Aufträgen 8 % je Anbieterbetrag. Weitere neue Dienstleistungskategorien können 8 % als Grundmodell erhalten, sofern sie nicht zum unveränderten Marktplatzgeschäft gehören; Abweichungen nur per Geschäftsentscheidung. Liefert ein Shop über BringMove, gilt 8 % für den Lieferdienstleister, nicht für die Ware. Details: [Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.3. **Im Code noch nicht umgesetzt** (`backend/src/pricing.ts` rechnet 10 % + 2 €).
- Marktplatz mit BringMove-Zahlung (unverändert, **nicht Teil des 8-%-Modells**; gilt auch für gewerbliche Händler und Shops): Käufer zahlt 5 %, mindestens 0,50 €. Private Zahlung bleibt ohne Gebühr. Die bestehenden Regeln für gewerbliche Verkäufer und die Werbepakete bleiben unverändert.
- *Bisheriges Modell (abgelöst):* Transport: 10 % Provision vom Fahrerpreis + 2 € Servicepauschale im Kundenpreis.

Die Marktplatz-Regel wird **nicht** auf andere Kategorien übertragen, und das 8-%-Modell wird **nicht** auf den Warenverkauf übertragen. Abweichende Modelle in der Tabelle unten (z. B. 12 %, Abo) und die Shop- und Händler-Provisionen beim Warenverkauf sind nur Optionen bzw. Annahmen für eine spätere, bewusste Geschäftsentscheidung des Eigentümers.

## 3. Kategorien

| Kategorie | Modell | Ø Wert (A) | Plattformumsatz | Abzüge (A) | DB (rechnerisch) | Aufträge/Kunde/Jahr (A) | Umgehung (E) | Einschätzung (E) |
|---|---|---|---|---|---|---|---|---|
| **Transport groß** | **8 % auf den Fahrerbetrag (Beschluss 17.12.2026)** · bisher: 10 % + 2 € | Fahrerpreis 45 € | **3,60 €** (bisher 6,50 €) | Zahlung 1,27 (bisher 1,24) · Support 0,25 × 5 = 1,25 · Erstattung 0,20 · Versicherung/Schaden 0,50 | **≈ 0,38 €** (bisher ≈ 3,30 €) | 1,5 | gering bis mittel | knapp über null; höchstens ≈ 0,50 € je Neukunde tragbar (bisher ≈ 4–5 €) |
| **Marktplatz privat** | 5 %, mind. 0,50 € (bestehend); private Zahlung gebührenfrei | Artikel 80 € | 4,00 € (nur bei BringMove-Zahlung) | Zahlung 1,98 · Support 1,00 · Streitfälle 0,30 | **≈ 0,70 €** | 2 | **hoch** (gebührenfreie Privatzahlung ist eingebaut) | allein kaum tragfähig; lohnt als Zubringer für Transport und Montage |
| **Marktplatz gewerblich** | Händler-Provision (A 6–10 %) oder Händler-Abo; Käufergebühr prüfen (Vorschlag aus der Vorplanung, nicht entschieden; **nicht Teil des 8-%-Provisionsmodells**, die bestehenden Marktplatz-Regeln bleiben unverändert) | Artikel 150 € | A 8 % = 12 € (Annahme innerhalb 6–10 %, kein Bezug zum Provisionsmodell) | Zahlung 3,30 · Support 1,00 | ≈ 7,70 € | unbekannt | mittel | positiv, wenn Händler mitmachen; deren Interesse unbekannt |
| **Montage** (neu) | **8 % auf den Monteurbetrag (Beschluss 17.12.2026)** · bisher vorgeschlagen: 12 % vom Monteurpreis | 60 € | **4,80 €** (bisher 7,20 €) | Zahlung 1,30 (fester Anteil geteilt; bisher 1,20) · Support 1,50 · Schaden 1,00 | **≈ 1,00 €** (bisher ≈ 3,50 €) | 1 | mittel | knapp positiv; zusammen mit Transport ≈ 1,40 € je Vorgang (bisher ≈ 7 €) |
| **Kauf + Transport + Montage** (Startablauf) | Marktplatzkauf 5 % (unverändert) + je 8 % auf Fahrer- und Monteurbetrag, keine Servicepauschale | 80 + 45 + 60 € | **12,40 €** (bisher ≈ 17,70 €) | Zahlung 4,25 · Support 2,00 · Erstattung 0,50 · Versicherung/Schaden 1,50 (bisher ≈ 7–8 € zusammen) | **≈ 4,15 €** (bisher ≈ 10 €) | 1,5 | mittel | höchster DB je Vorgang unter den Startbausteinen (bisher: „bestes Verhältnis, deshalb Start“) |
| **Kurier klein / Besorgungen** | **8 % auf den Fahrerbetrag (Beschluss 17.12.2026)** · bisher: Mindestpreis statt 10 % + 2 € | Fahrerpreis 9 € | **0,72 €** (bisher 2,90 €) | Zahlung 0,49 (bisher 0,52) · Support 0,75 · Erstattung 0,20 | **≈ −0,72 €** (bisher ≈ 1,40 €) | 4 | gering | rechnerisch negativ; nur mit Bündelung (Touren), weniger Support oder Mindestpreisen tragfähig – eine Mindestprovision wäre eine eigene Geschäftsentscheidung |
| **Kleine Umzüge** | **8 % auf den Fahrerbetrag (Beschluss 17.12.2026, Transport)** · bisher: 10 % + Pauschale (A: Pauschale höher als 2 €?) | 300 € | **24 €** (bisher 32 €) | Zahlung 6,78 (bisher 6,30) · Support 2,50 · Schaden 5,00 | **≈ 9,70 €** (bisher ≈ 18 €) | 0,3 | mittel | je Auftrag stark, aber selten und mit hohem Schadenrisiko |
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

**Hinweis zum Provisionsmodell (17.12.2026):** Neu gerechnet sind Transport, Montage, Kauf + Transport + Montage, Kurier und kleine Umzüge (Transport); die Werte „bisher“ zeigen das abgelöste Modell. In den Zeilen Verleih, Blumen und Getränke ist der Liefer- bzw. Transportanteil noch mit dem bisherigen Modell gerechnet; nach dem Beschluss gilt dafür 8 % auf den Betrag des Lieferdienstleisters (nicht neu gerechnet). Für neue Dienstleistungskategorien (Reinigung/Garten, Handwerk, Alltagshilfe) kann 8 % das Grundmodell sein; die abweichenden Angaben in der Spalte „Modell“ sind nur Optionen für eine spätere Geschäftsentscheidung. **Ausgenommen vom 8-%-Modell ist der Verkauf von Waren:** Marktplatz privat und gewerblich sowie die Ware von Shops (Blumen/Geschenke, Getränke, Restaurants, Lebensmittel, Einzelhandel). Dafür bleiben die Angaben in der Tabelle unverändert; die Shop-Provisionen sind weiter nur Annahmen. Ob die Miete beim Verleih unter das 8-%-Modell fällt, ist nicht entschieden. Die Marktplatz-Zeilen und die Werbung sind unverändert.

## 4. Rechenbeispiele im Detail

Alle Kosten sind die Annahmen aus Abschnitt 2 (A).

### 4.1 Provisionsmodell (8 %, Beschluss vom 17.12.2026)

**Transport groß**
- Der Fahrer möchte 45,00 € erhalten. Provision 8 % = 3,60 €. Der Kunde zahlt 48,60 €, der Fahrer erhält 45,00 €. Plattformumsatz: 3,60 €.
- Abzüge:
  - Zahlung: 2 % × 48,60 € + 0,30 € ≈ 1,27 €.
  - Support: 0,25 Kontakte × 5 € = 1,25 €.
  - Erstattung: 0,20 €.
  - Versicherung und Schaden: 0,50 €.
- **DB ≈ 0,38 €.** Tragbar je Neukunde: 0,38 € × 1,5 × (1 − 0,15) ≈ 0,48 €.

**Montage allein**
- Der Monteur möchte 60,00 € erhalten. Provision 4,80 €. Der Kunde zahlt 64,80 €.
- Abzüge:
  - Zahlung: 2 % × 64,80 € ≈ 1,30 € (fester Anteil im gemeinsamen Bezahlvorgang geteilt, wie bisher).
  - Support: 1,50 €.
  - Schaden: 1,00 €.
- **DB ≈ 1,00 €.**

**Kauf + Transport + Montage (ein Bezahlvorgang)**
- Marktplatzkauf 80 € (unverändert: Käufer zahlt 84,00 €) · Transport 45 € → 48,60 € · Montage 60 € → 64,80 €. Der Kunde zahlt insgesamt 197,40 €. Verkäufer erhält 80 €, Fahrer 45 €, Monteur 60 €.
- Umsatz: 4,00 € (Käufergebühr) + 3,60 € (Transport) + 4,80 € (Montage) = 12,40 €.
- Abzüge:
  - Zahlung: 2 % × 197,40 € + 0,30 € ≈ 4,25 €.
  - Support: 0,4 Kontakte × 5 € = 2,00 €.
  - Erstattung: 0,50 €.
  - Versicherung und Schaden: 1,50 €.
- **DB ≈ 4,15 €.** Tragbar je Neukunde: 4,15 € × 1,5 × (1 − 0,25) ≈ 4,67 €.

**Kurier klein**
- Der Fahrer möchte 9,00 € erhalten. Provision 0,72 €. Der Kunde zahlt 9,72 €.
- Abzüge:
  - Zahlung: 2 % × 9,72 € + 0,30 € ≈ 0,49 €.
  - Support: 0,75 €.
  - Erstattung: 0,20 €.
- **DB ≈ −0,72 €.** Bei diesen Annahmen trägt ein einzelner kleiner Kurierauftrag seine Kosten nicht.

**Kleine Umzüge**
- Der Fahrer möchte 300,00 € erhalten. Provision 24,00 €. Der Kunde zahlt 324,00 €.
- Abzüge: Zahlung 2 % × 324 € + 0,30 € ≈ 6,78 € · Support 2,50 € · Schaden 5,00 €.
- **DB ≈ 9,70 €.**

### 4.2 Marktplatz (unverändert)

Gilt unverändert auch für gewerbliche Händler und Shops; nicht Teil des 8-%-Modells.

**Marktplatz privat allein**
- Umsatz: 5 % × 80 € = 4,00 €.
- Abzüge:
  - Zahlung: 2 % × 84 € + 0,30 € = 1,98 €.
  - Support: 1,00 €.
  - Streitfälle: 0,30 €.
- **DB ≈ 0,72 €.** Zahlt der Käufer privat, ist der Umsatz 0 €.

### 4.3 Bisheriges Modell (abgelöst am 17.12.2026, nur zur Nachvollziehbarkeit)

**Transport groß (10 % + 2 €)**
- Der Kunde zahlt 45 € + 2 € = 47 €. Das ergibt den Plattformumsatz: 4,50 € + 2,00 € = 6,50 €.
- Abzüge:
  - Zahlung: 2 % × 47 € + 0,30 € = 1,24 €.
  - Support: 0,25 Kontakte × 5 € = 1,25 €.
  - Erstattung: 0,20 €.
  - Versicherung und Schaden: 0,50 €.
- **DB ≈ 3,31 €.** Tragbar je Neukunde: 3,31 € × 1,5 × (1 − 0,15) ≈ 4,22 €.

**Kauf + Transport + Montage (ein Bezahlvorgang; Transport 10 % + 2 €, Montage mit vorgeschlagenen 12 %)**
- Umsatz: 4,00 € (Käufergebühr) + 6,50 € (Transport) + 7,20 € (Montage) = 17,70 €.
- Abzüge:
  - Zahlung: 2 % × (84 + 47 + 60) € + 0,30 € ≈ 4,12 €.
  - Support: 0,4 Kontakte × 5 € = 2,00 €.
  - Erstattung: 0,50 €.
  - Versicherung und Schaden: 1,50 €.
- **DB ≈ 9,58 €.** Tragbar je Neukunde: 9,58 € × 1,5 × (1 − 0,25) ≈ 10,78 €.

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
- Keine endgültigen Gebühren ohne gemessene Kosten. Ausnahme: das 8-%-Provisionsmodell ist eine bewusste Geschäftsentscheidung des Eigentümers (17.12.2026); seine Folgen mit den Annahmen stehen in Abschnitt 4.1.
- Keine doppelte Gebühr für dieselbe Leistung. Keine versteckten Gebühren. Keine Servicepauschale zusätzlich zur Provision.
- Der Warenverkauf über den Marktplatz (privat, gewerbliche Händler, Shops) bleibt beim bestehenden Modell; das 8-%-Modell gilt dort nicht. Liefert ein Shop über BringMove, gilt 8 % nur für die Lieferung.
- Kunden sehen den vollständigen Endpreis vor der Buchung (Preisangabenrecht). Anbieter sehen vor der Annahme, welchen Betrag sie erhalten.
- Anbieter zahlen erst nach erfolgreichem Abschluss.
- Bestehende Preisregeln und Zahlungslogik (`pricing.ts`, `payments.ts`, `marketpay.ts`) bleiben unverändert. Neue Kategorien bekommen später eigene, versionierte Gebührenregeln. Das Provisionsmodell wird erst nach eigenem Plan und eigener Freigabe im Code umgesetzt.
