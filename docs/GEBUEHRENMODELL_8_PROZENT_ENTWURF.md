# Entwurf: Gebührenmodell 8 % (Transport, Montage, Kurier)

**Status:** Entwurf zur Prüfung durch den Eigentümer. **Nichts davon ist umgesetzt oder aktiviert.** Der Code rechnet weiter nach dem abgelösten Modell (10 % + 2 €, Abschnitt 2). Umsetzung erst, wenn alle Punkte in Abschnitt 4 entschieden sind und der Eigentümer die Umsetzung gesondert freigibt (Freigaberegeln 21.12.2026, `DECISIONS.md`).

Abschnitt 4 enthält Vorschläge (**V**) und offene Fragen (**OFFEN**). Ein Vorschlag ist keine Entscheidung. Rechtliche, steuerliche und kaufmännische Fragen (Abschnitt 7) bleiben ausdrücklich offen, bis sie fachlich geprüft sind.

---

## 1. Was beschlossen ist

Beschlüsse vom 17.12.2026, bestätigt am 21.12.2026:

| | Regel |
|---|---|
| **Transport, Montage, Kurier** | BringMove erhält **8 % Provision auf den Betrag, den der Anbieter erhalten möchte**. Die Provision wird auf den Anbieterpreis **aufgeschlagen**. Beispiel: Anbieter 100,00 € → Kunde zahlt 108,00 € → Anbieter erhält 100,00 €. |
| **Kombinierte Aufträge** | 8 % jeweils auf die einzelnen Anbieterbeträge. |
| **Servicepauschale** | Entfällt. Es gibt keine zusätzliche Pauschale. |
| **Warenverkauf (Marktplatz, auch gewerbliche Händler und Shops)** | **Nicht** Teil des 8-%-Modells. Es bleibt die Marktplatzregel: Käufer zahlt 5 % Servicegebühr (mind. 0,50 €), Verkäufer erhält den vollen Warenpreis. Private Zahlung bleibt gebührenfrei. Eine Händlerprovision auf Ware ist **nicht** beschlossen. |
| **Shop mit Lieferung über BringMove** | 8 % auf den Betrag des Lieferdienstleisters. Die Regel für die Ware ändert sich dadurch nicht. |
| **Transparenz** | Der Kunde sieht vorher den vollständigen Endpreis. Der Anbieter sieht vor der Annahme seinen Betrag. |

---

## 2. Ist-Zustand im Code (abgelöstes Modell)

| Stelle | Heute |
|---|---|
| `backend/src/pricing.ts` | Kunde zahlt **Fahrerpreis + 2,00 €** (`SERVICE_FEE_CENTS`, `customerCents`, `orderCustomerCents`). Die Pauschale wird bei Bestätigung in `orders.service_cents` festgeschrieben. |
| `backend/src/payouts.ts` (`bookEarning`) | Provision **10 % vom Fahrerpreis wird abgezogen** (`PLATFORM_FEE_PERCENT`). Der Fahrer erhält also 90 % (`orders.fee_cents`, `orders.driver_earning_cents`). |
| `backend/src/payments.ts` | Bei Bestätigung wird der Kundenpreis (Fahrerpreis + Pauschale) vorgemerkt, bei der Übergabe eingezogen, bei Storno vorher freigegeben. Echtes Geld fließt noch nicht (Testzahlung). |
| `backend/src/receipts.ts` | Der Kundenbeleg zeigt den Endpreis „inkl. Servicepauschale“, ohne Provision. Der Anbieterbeleg zeigt Preis, Provision und Auszahlung („wird mit deinem Verdienst verrechnet“). |
| `backend/src/refunds.ts` | Teilerstattungen nehmen erst den Preisanteil, die Pauschale zuletzt. Provision und Verdienst werden nur bei Verantwortung „Fahrer“ zurückgenommen. |
| `backend/src/orders.ts` | Richtwert `priceHintFor` und Kundenschätzung `estimateFor` rechnen mit Fahrerpreis + Pauschale. Mindestpreis `minPriceFor` gilt für den Fahrerpreis (60 % des unteren Richtwerts + 8 € je Helfer + 8 € je Montageseite, mind. 5 €). |
| `backend/src/listings.ts`, `email.ts`, `privacy.ts`, Mitteilungen | Kunden sehen überall Fahrerpreis + Pauschale. |
| Website | Heute 10 % + 2 €. PR #121 zeigt schon 8 % (`site.config.mjs → pricing`), dieser Stand ist nicht gemergt. |
| Marktplatz (`pricing.ts`, `marketFeeCents`) | 5 %, mind. 0,50 €, auf Cent gerundet. **Bleibt unverändert.** |

### Geldfluss alt und neu

| Anbieterpreis | **Heute:** Kunde zahlt | Anbieter erhält | BringMove* | **8 %:** Kunde zahlt | Anbieter erhält | BringMove* |
|---|---|---|---|---|---|---|
| 100,00 € | 102,00 € | 90,00 € | 12,00 € | 108,00 € | 100,00 € | 8,00 € |
| 35,00 € | 37,00 € | 31,50 € | 5,50 € | 37,80 € | 35,00 € | 2,80 € |
| 20,00 € | 22,00 € | 18,00 € | 4,00 € | 21,60 € | 20,00 € | 1,60 € |
| 5,00 € (Mindestpreis) | 7,00 € | 4,50 € | 2,50 € | 5,40 € | 5,00 € | 0,40 € |

\* Jeweils vor Zahlungsgebühren, Steuern und sonstigen Kosten.

Die Umstellung bringt **zwei** Änderungen gleichzeitig:
- Der Anbieter bekommt künftig seinen **vollen** Preis statt 90 %.
- Der Kunde zahlt bei Preisen über 25 € mehr als heute, darunter weniger.

Die Rechnung dazu: Heute zahlt der Kunde Preis + 2 €, künftig Preis + 8 %. Beides ist gleich bei 25 € Anbieterpreis.

---

## 3. Begriffe

- **Anbieterbetrag:** der Betrag, den der Anbieter erhalten möchte. Das ist sein Angebotspreis bzw. Festpreis, inklusive mitgebrachter Helfer und Montage, wenn er sie mit anbietet.
- **Provision:** 8 % vom Anbieterbetrag.
- **Kundenpreis (Endpreis):** Anbieterbetrag + Provision.

---

## 4. Was vor der Umsetzung festgelegt werden muss

### 4.1 Berechnungsgrundlage
- **V:** Grundlage ist der gesamte Anbieterbetrag eines Angebots, also inklusive Helfer, Montage, Stockwerke und Strecke. Diese Teile sind heute schon im Angebotspreis enthalten.
- **V:** Bei einem kombinierten Auftrag wird die Provision je Anbieterbetrag gerechnet und nicht auf die Summe.
- **OFFEN:** Festpreis-Angebote (`listings`): Gilt der eingetragene Festpreis als Anbieterbetrag? **V:** ja.
- **OFFEN:** Unternehmen mit Team: Die Provision hängt am Vertragspartner, also am Firmenkonto (`orders.driver_id`). **V:** ja, wie heute.
- **OFFEN:** Trinkgeld, Wartezeit oder spätere Zuschläge, falls es sie geben soll: Fallen sie unter die Provision? Heute gibt es so etwas nicht.

### 4.2 Zahler
- **Beschlossen:** Der Kunde zahlt die Provision mit dem Endpreis. Der Anbieter erhält den Anbieterbetrag ungekürzt.
- **OFFEN:** Wer trägt die Gebühren des Zahlungsanbieters (Mollie)? **V:** BringMove, aus der Provision. Folgen siehe 6.

### 4.3 Rundung
- **V:** Provision = 8 % des Anbieterbetrags in Cent, kaufmännisch auf ganze Cent gerundet. Bei mehreren Anbieterbeträgen wird je Betrag gerundet. Das entspricht der heutigen Marktplatz-Rundung (`Math.round`).
  - Beispiel: 12,34 € → 0,9872 € → 0,99 € Provision → Kunde zahlt 13,33 €.
- **OFFEN:** Sollen Endpreise „glatt“ wirken (z. B. auf 10 Cent)? **V:** nein. Glätten würde den Anbieterbetrag oder die 8 % verändern.
- **OFFEN:** Dürfen Anbieter weiter frei in Cent anbieten, oder nur in ganzen Euro? Heute ist der Preis frei.

### 4.4 Mindestbetrag
- **OFFEN:** Mindestprovision je Auftrag, ja oder nein? Ohne Mindestwert bleiben bei kleinen Aufträgen nach Zahlungsgebühren nur Cent-Beträge oder ein Verlust (6). Der Marktplatz hat zum Vergleich mind. 0,50 €.
  - Mögliche Varianten:
    - (a) keine Mindestprovision
    - (b) feste Mindestprovision, z. B. 0,50 € oder 1,00 €
    - (c) höherer Mindestpreis für Anbieter
  - Eine Entscheidung des Eigentümers steht aus.
- **OFFEN:** Bezieht sich der bestehende Mindestpreis gegen Dumping (`minPriceFor`, mind. 5 €) weiter auf den **Anbieterbetrag**? **V:** ja, damit bleibt er eine Untergrenze für den Anbieter.
- **OFFEN:** Die Werte von Richtwert und Mindestpreis wurden mit 10 % Abzug kalkuliert. Weil der Anbieter jetzt 100 % erhält, könnten Anbieter niedriger anbieten. Sollen Richtwerte angepasst werden? **V:** erst nach Pilotdaten.

### 4.5 Belege
- **Kundenbeleg:**
  - **V:** Endpreis plus Aufschlüsselung „davon Leistung des Anbieters X €, davon Vermittlungsprovision BringMove Y €“.
  - **OFFEN:** Soll der Kunde die Provision sehen? Heute sieht er sie nicht, nur „inkl. Servicepauschale“. Ob eine Ausweisung erforderlich oder sinnvoll ist, ist rechtlich zu prüfen (7).
- **Anbieterbeleg:**
  - **V:** „Dein Betrag X €, wird voll ausgezahlt. Der Kunde zahlte X € + 8 % Vermittlungsprovision.“
  - Der Satz „Provision wird mit deinem Verdienst verrechnet“ entfällt.
- **OFFEN:** Wer stellt wem worüber eine Rechnung? Vermittlungsleistung an den Kunden oder an den Anbieter, Umsatzsteuer, Kleinunternehmerstatus, Gutschriftverfahren. Das bleibt bis zur steuerlichen Prüfung offen (7). Bis dahin gilt weiter die Festlegung vom 30.11.2026: Belege statt Rechnungen.

### 4.6 Stornierungen

| Fall | Heute | **V** künftig | |
|---|---|---|---|
| Kunde storniert **vor** der Bestätigung eines Angebots | Nichts gezahlt, nichts berechnet | unverändert | |
| Kunde storniert **nach** der Bestätigung, vor der Abholung | Die Zahlung ist nur vorgemerkt (eingezogen wird erst bei der Übergabe) und wird freigegeben – nichts berechnet | unverändert: nichts berechnet, **auch keine Provision** | **OFFEN:** Soll es Stornogebühren geben (Fristen, Höhe, wer erhält sie)? Heute gibt es keine. |
| Anbieter storniert | Auftrag wird wieder geöffnet, Kunde zahlt nichts | unverändert, keine Provision | |
| Abholung gescheitert (Verkäufer nicht da usw.) | eigene Regeln im Ablauf „gescheiterte Abholung“ | **OFFEN:** Bekommt der Anbieter eine Ausfallentschädigung, und fällt darauf Provision an? | |

### 4.7 Erstattungen (`refunds.ts`)
- **V:** Bei einer Teilerstattung wird die Provision **anteilig** mit erstattet. Beispiel: 50 % des Anbieterbetrags erstattet → 50 % der Provision ebenfalls erstattet. Die Regel „Pauschale zuletzt“ fällt weg, weil es keine Pauschale mehr gibt.
- **V:** Die Verantwortungsregeln vom 16./17.12.2026 bleiben unverändert:
  - Standard ist „ungeklärt“.
  - Eine Rückforderung an den Anbieter gibt es nur nach Prüfung und Stellungnahme (7 Tage).
  - Es gibt keine stille Verrechnung und nie einen negativen Kontostand.
- **OFFEN:** Bei Verantwortung „Plattform“ oder „Kulanz“ erstattet BringMove dem Kunden. Trägt BringMove dann auch den Anbieteranteil, oder nur die Provision? Heute trägt BringMove die Erstattung, der Verdienst des Fahrers bleibt.
- **OFFEN:** Bei einer Erstattung behält der Zahlungsanbieter seine Gebühr in der Regel ein. Wer trägt sie? **V:** BringMove.

### 4.8 Übergang vom alten zum neuen Modell
- **V:** Stichtag-Regel: Es zählt der Zeitpunkt der **Bestätigung** des Auftrags.
  - Aufträge, die vor dem Stichtag bestätigt wurden, behalten ihre festgeschriebenen Werte (`service_cents`, `fee_cents`, `driver_earning_cents`). Sie werden nie umgerechnet.
  - Offene Angebote ohne Bestätigung werden beim Stichtag nach dem neuen Modell angezeigt. **OFFEN:** Sollen Anbieter vorher informiert werden, oder werden offene Angebote zurückgezogen?
- **V:** Die neue Provision wird bei Bestätigung genauso festgeschrieben wie heute die Pauschale. Dafür ist eine neue Spalte nötig, z. B. `orders.commission_cents`. Das wäre eine **neue Migration und braucht eine eigene Freigabe.**
- **V:** Statistik, Cockpit, Export und Belege rechnen alte Aufträge weiter mit den alten Werten (`orderMoney`).

### 4.9 Abgrenzung zum Marktplatz
- Die Warengebühr (5 %, mind. 0,50 €) und die Transportprovision (8 %) sind **zwei getrennte Positionen**. Sie werden nie zusammengerechnet und nie aufeinander berechnet.
- Bei „Artikel + Transport in einer Zahlung“ (06.12.2026) entstehen zwei Positionen:
  - Ware + 5 % Käufergebühr
  - Transport-Anbieterbetrag + 8 %
- Werbepakete für Inserate bleiben unverändert.

---

## 5. Betroffene Stellen bei einer späteren Umsetzung

Nur eine Übersicht, **keine Freigabe.** Die Liste ist nicht vollständig:
- **Backend:**
  - `pricing.ts`, `payouts.ts` (`bookEarning`), `payments.ts`
  - `receipts.ts`, `refunds.ts` (`orderMoney`), `orders.ts` (`estimateFor`, `priceHintFor`, Angebote, Bestätigung)
  - `listings.ts`, `email.ts`, `messaging.ts`, `privacy.ts`, `cockpit.ts`, Statistik in `staff.ts`
  - `config.ts`: `PLATFORM_FEE_PERCENT`, `SERVICE_FEE_CENTS`
  - neue Migration
- **App:**
  - Angebots- und Auftragsansicht, Richtwert in der Anfrage, Festpreis-Seiten
  - Verdienst (`driver/earnings.tsx`), Belege, FAQ- und Hilfetexte
- **Konsole:** Erstattungskarte, Statistik, Belege.
- **Website:** Preis-FAQ und Fahrer-Seite. Heute 10 % + 2 €, PR #121 zeigt 8 %. Website und App müssen am selben Tag umgestellt werden.
- **Tests:**
  - Backend: payments, flow, refunds, receipts, modes, profile
  - e2e: Preise in Angebot, Beleg und Verdienst
  - Neue Tests:
    - Rundung
    - Mindestprovision (falls beschlossen)
    - Teil- und Vollerstattung mit Provision
    - Altaufträge bleiben unverändert
    - Anbieter erhält immer 100 %
    - Zahlungseingang ≥ Anbieterbetrag

---

## 6. Wirtschaftliche Einordnung (kaufmännisch offen)

Die echten Konditionen des Zahlungsanbieters sind **noch nicht bekannt**. Zur Veranschaulichung eine **Annahme**: 0,25 € fest + 1,5 % vom Zahlbetrag je Zahlung.

| Anbieterbetrag | Provision 8 % | Zahlungsgebühr (Annahme) | BringMove nach Zahlungsgebühr |
|---|---|---|---|
| 100,00 € | 8,00 € | ca. 1,87 € | ca. 6,13 € |
| 35,00 € | 2,80 € | ca. 0,82 € | ca. 1,98 € |
| 20,00 € | 1,60 € | ca. 0,57 € | ca. 1,03 € |
| 5,00 € | 0,40 € | ca. 0,33 € | ca. 0,07 € |

Was die Annahme zeigt:
- Kleine Aufträge, vor allem Kurier zu Fuß oder per Rad, decken kaum die Zahlungskosten. Darum braucht die Frage zur Mindestprovision (4.4) eine Entscheidung.
- Noch nicht eingerechnet:
  - Umsatzsteuer auf die Provision
  - Kosten für SMS, Server und Support
  - Erstattungen, die BringMove trägt

Eine belastbare Rechnung ist erst mit den echten Konditionen und den steuerlichen Antworten möglich.

---

## 7. Ausdrücklich offene rechtliche, steuerliche und kaufmännische Fragen

Diese Punkte sind **nicht** geklärt und werden hier nicht entschieden. Sie gehören in die fachliche Prüfung (Anwalt bzw. Steuerberatung, `HUMAN_TASKS.md`, `docs/LEGAL_CHECKLIST.md`):

1. **Umsatzsteuer:**
   - Ist die Provision eine Vermittlungsleistung an den Kunden, an den Anbieter oder an beide?
   - Wie wird sie besteuert (Kleinunternehmerregelung, ggf. Wechsel bei Wachstum)?
   - Wie behandelt man private Anbieter ohne Umsatzsteuer?
2. **Preisangaben gegenüber Verbrauchern:** Wie muss der Gesamtpreis angezeigt werden, und müssen oder dürfen Bestandteile ausgewiesen werden?
3. **Rechnungen und Gutschriften:** Wer stellt sie wem aus? Ist ein Gutschriftverfahren für Anbieter sinnvoll? Ab wann reichen Belege nicht mehr?
4. **AGB für Kunden und Anbieter:**
   - Provisionsregel, Stornierungen, Stornogebühren
   - Erstattungen, Rückforderungen mit Stellungnahmefrist 7 Tage (H-21, R-14)
5. **Zahlungsabwicklung:**
   - Aufteilung Anbieterbetrag/Provision über Mollie Connect (Split, Zurückhalten, Erstattung, Gebührenträger)
   - Vertragskonditionen
   - aufsichtsrechtliche Fragen (ZAG) über den Anbieter
6. **Meldepflichten für Plattformbetreiber** gegenüber Finanzbehörden zu Anbietern und deren Umsätzen: ob, ab wann, welche Daten.
7. **Kurier zu Fuß oder per Rad:** Gewerbe- bzw. Kleingewerbepflicht, Versicherung und Mindestalter (schon in `IDEEN_KURIER_SHOPS_FOTOS.md` als offen vermerkt).
8. **Kaufmännisch:**
   - Mindestprovision (4.4) und Stornogebühren (4.6)
   - Wer trägt Zahlungsgebühren und Kulanzerstattungen?
   - Anpassung der Richtwerte
   - Stichtag der Umstellung
   - Kommunikation an bestehende Anbieter (sie erhalten künftig 100 % statt 90 %)

---

## 8. Nächste Schritte (je mit eigener Freigabe)

1. Der Eigentümer entscheidet die OFFEN-Punkte aus Abschnitt 4, gestützt auf die fachliche Prüfung aus Abschnitt 7.
2. Danach: technischer Umsetzungsplan mit Migration, betroffenen Dateien und Tests. **Kein Code ohne Freigabe.**
3. Website (PR #121), App und Backend werden gemeinsam umgestellt und geprüft. Deployment nur mit eigener Freigabe.
