# BringMove All-in-One – Marktstart

**Stand:** 16.12.2026 · **Status:** Vorschlag, nicht entschieden, nichts aktiviert.
**Zugehörig:** [Konzept](ALL_IN_ONE_KONZEPT.md) · [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md) · [Recht & Sicherheit](ALL_IN_ONE_RECHT.md)
**Startgebiet (Entscheidung 13.12.2026):** BringMove kommt bundesweit; gestartet wird zuerst dort, wo sich die meisten Interessenten eintragen. Dieses Dokument legt keine Stadt fest.

Kennzeichnung: **A** = Annahme, **E** = Einschätzung.

---

## 1. Vorschlag: „Kaufen – Liefern – Aufbauen“

Der Start ist ein zusammenhängender Ablauf rund um Möbel und Großes:

| Schritt | Inhalt | Stand |
|---|---|---|
| Kaufen | Marktplatz-Inserat bei BringMove oder Anzeigen-Link von außen („Online gekauft? Link einfügen“, `adlink.ts`) | vorhanden |
| Liefern | Transport durch geprüfte Fahrer, Transportarten, Verfügbarkeit, Team | vorhanden |
| Aufbauen | Montage beim Empfänger durch einen eigenen Anbieter mit eigenem Vertrag | **neu** (heute gibt es nur die Fahrer-Option `orders.assembly`) |

Dazu kommt das **gegenseitige Matching** nur für Fahrer und Monteure: Beide bekommen passende Einladungen, Kunden sehen „BringMove sucht für dich“. Es arbeitet regelbasiert, ohne Sprachmodell.

**Warum das kein Rückfall in eine reine Transport-App ist:** Der Ablauf testet die Kernidee der Vision im Kleinen. Mehrere Anbieter, ein Vorgang, getrennte Verträge und Matching in beide Richtungen sind genau die Bausteine, die später alle Kategorien tragen.

## 2. Begründung (E)
- **Echter Bedarf mit wenigen Spezialisten.** Wer gebraucht kauft, braucht fast immer Transport und oft Aufbau. Marktplätze lösen den Transport meist nicht selbst, Transportbörsen den Aufbau nicht.
- **Höhere Auftragswerte** als Kurier, Essen oder Lebensmittel. Ein positiver Deckungsbeitrag ist hier am ehesten möglich ([Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md)).
- **Baut auf Vorhandenem auf.** Neu ist nur der dritte Baustein und die Klammer über die drei Teile.
- **Überschaubares Rechtsrisiko.** Einfache Möbelmontage ist nach meiner Einschätzung kein zulassungspflichtiges Handwerk (prüfen). Elektro-, Wasser- und Gasanschlüsse werden per Regel ausgeschlossen.

## 3. Benötigte Anbieter (Startziele = A, vor Beginn festlegen)

| Gruppe | Ziel (A) | Voraussetzungen |
|---|---|---|
| Fahrer (Auto, Transporter, einige Lastenräder) | 15–25 aktiv, verteilt über das Startgebiet | wie heute: Prüfung, Gewerbe, Versicherungsbestätigung |
| Monteure / handwerklich versierte Helfer | 5–10 | Gewerbe, Betriebshaftpflicht, Positivliste der Tätigkeiten |
| Gewerbliche Gebraucht- und Möbelhändler | 3–5 | Händlerfreigabe (`business_sellers`), Impressum |
| Versicherungsmakler | 1 | Deckungskonzept für Transport und Montage, **Voraussetzung** |

**Anbieter gewinnen:**
- Warteliste (Rollen Fahrer und Firma)
- Gespräche mit Second-Hand- und Sozialkaufhäusern
- Handwerkerinnungen und Hausmeisterdienste
- Studentische Jobbörsen (nur für Gewerbetreibende)

## 4. Kunden gewinnen (keine neuen bezahlten Dienste ohne Freigabe)
- Semesterbeginn und Umzugszeiten an den Hochschulen im Startgebiet, Aushänge in Wohnheimen.
- Käufer auf Kleinanzeigen und eBay: „Anzeige gefunden? Link einfügen – wir liefern und bauen auf.“ Das nutzt die vorhandene Funktion.
- Gebrauchtmöbel-Händler: Flyer oder QR-Code an der Kasse („Lieferung und Aufbau über BringMove“).
- Bestehende Warteliste, lokale Gruppen.
- Werbung nach dem bestehenden Werbeplan, Kosten pro Eintrag in `#/campaigns`.
- **Höchstens tragbare Kosten je Neukunde** siehe [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md), Abschnitt 1.

## 5. Kennzahlen (Zielwerte = Vorschlag A, vor Start festlegen)

| Kennzahl | Warum | Vorschlag |
|---|---|---|
| Anfragen mit ≥ 2 echten Angeboten innerhalb von 3 Std. | Liquidität, wichtigste Zahl | ≥ 70 % |
| Anteil gebuchter Anfragen | Passen Preis und Angebot? | nach 4 Wochen festlegen |
| Ohne Problemfall erledigt | Qualität | ≥ 95 % |
| Schadenfälle je 100 Aufträge | Versicherung, Haftung | Grenze mit dem Makler festlegen |
| Ø Bewertung beider Seiten | Vertrauen | ≥ 4,5 |
| Deckungsbeitrag je Vorgang | Wirtschaftlichkeit | > 0 nach Zahlungs-, Support- und Schadenkosten |
| Supportzeit je Vorgang | Belastung für den Eigentümer | messen, Obergrenze festlegen |
| Aufträge je aktivem Anbieter und Monat | Bleiben Anbieter? | ≥ 3 |
| Hinweise auf Umgehung (Kontaktdaten im Chat, Abbrüche nach Kontakt) | Umgehung | beobachten |
| Wiederkauf oder Weiterempfehlung in 90 Tagen | Bindung | messen |
| Anteil Vorgänge mit Montage | Nutzen des neuen Bausteins | messen |

**Mindestumfang vor einer Bewertung (A): 100 abgeschlossene Vorgänge.** Darunter sind Prozentwerte nicht aussagekräftig.

**Misserfolg** wäre zum Beispiel, wenn nach 12 Wochen
- die Liquidität dauerhaft unter 50 % liegt, oder
- der Deckungsbeitrag negativ bleibt, oder
- wiederholt ungedeckte Schäden auftreten.

Dann wird der Ablauf angepasst oder gestoppt, bevor neue Kategorien dazukommen.

## 6. Freigabekriterien für eine weitere Kategorie
Alle Punkte müssen erfüllt sein:
1. Die Kernkennzahlen des laufenden Bereichs werden 8 Wochen am Stück erreicht.
2. Der Deckungsbeitrag ist dort positiv.
3. Der Supportaufwand ist für den Eigentümer tragbar.
4. Die Rechtsprüfung für die neue Kategorie ist abgeschlossen ([Recht](ALL_IN_ONE_RECHT.md)).
5. Es gibt eine Versicherungsdeckung für die neue Kategorie.
6. Genug Anbieter haben sich vorab über die Warteliste gemeldet.
7. Die neue Kategorie nutzt mindestens zur Hälfte vorhandene Anbieter oder Kunden.

## 7. Vorgeschlagene Reihenfolge (E)

| # | Kategorie | Warum an dieser Stelle |
|---|---|---|
| 1 | Kaufen – Liefern – Aufbauen | Start |
| 2 | Kleine Umzüge, Entrümpelung | gleiche Fahrer und Helfer, höherer Auftragswert |
| 3 | Verleih + Party (Biertische, Getränke) | gleiche Fahrer, erste Projekte mit mehreren Teilen |
| 4 | Lokale Geschäfte mit Lieferung (Blumen, Geschenke, Einzelhandel) | Fahrerpool vorhanden; braucht aktuelle Sortimentsdaten |
| 5 | Wiederkehrende Dienste (Reinigung, Garten) | eigenes Gebührenmodell gegen Umgehung nötig |
| 6 | Zulassungspflichtiges Handwerk | Nachweisprüfung nötig |
| 7 | Private Alltagshilfe, Senior-Assistenz (ohne Angehörigen-Funktion) | hohe Sicherheitsanforderungen |
| 8 | Restaurants, Lebensmittel | starke Konkurrenz, geringe Marge; eventuell über Partner |

Die Reihenfolge ist ein Vorschlag. Maßgeblich sind die Kennzahlen und die Kriterien in Abschnitt 6.

## 8. Voraussetzungen vor dem ersten echten Pilot-Auftrag
- Rechtsprüfung der Punkte für Transport und Montage ([Recht](ALL_IN_ONE_RECHT.md)).
- Versicherungsdeckung bestätigt.
- Zahlungsanbieter angeschlossen (Mollie Connect) oder bewusst Testzahlung mit Kennzeichnung.
- AGB für Montage als eigene Leistung.
- **Gesonderte Freigabe des Eigentümers** für jede Änderung an der bestehenden App.
