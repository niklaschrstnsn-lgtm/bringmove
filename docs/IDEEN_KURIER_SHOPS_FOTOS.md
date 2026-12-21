# Ideen des Eigentümers vom 21.12.2026: Kurier, Shop-Abos, Fotoerkennung

**Status: nur Plan, kein Code.** Jede Umsetzung braucht eine eigene Freigabe des Eigentümers. Teil 1 (Fotoerkennung) und die KI-Teile von Teil 2 fallen zusätzlich unter die Regel **VERSCHMELZEN** (`CLAUDE.md`, `docs/VERSCHMELZEN.md`): KI in der echten App erst nach dem Codewort, vom Eigentümer selbst geschrieben.

Grundlage ist der Gesamtplan [ALL_IN_ONE_GESAMTPLAN.md](ALL_IN_ONE_GESAMTPLAN.md). Dort stehen schon das Rosen-Beispiel (4.1), Läden mit Katalog (1.4, 2.2), Alltagshilfe (4.4, Phase 8) und Möbel mit passendem Fahrzeug (4.2). Diese Datei ergänzt nur die drei Punkte, die dort noch fehlen.

---

## 1. Fotoerkennung beim Inserieren und bei Transportanfragen

**Ziel:** Kunden sollen weniger tippen. Sie laden ein Foto hoch, und BringMove schlägt Titel, Kategorie, Farbe, Material, Größe (S/M/L), grobe Maße und Gewicht vor. Bei erkennbarer Marke oder erkennbarem Modell (z. B. Bett, Sofa) kommen ggf. die Herstellermaße dazu.

**So soll es sich anfühlen:**
- Foto hochladen → Hinweis „Vorschlag übernehmen?“ mit den erkannten Feldern.
- Der Kunde sieht jeden Vorschlag, kann ihn ändern und bestätigt selbst. Nichts wird ungefragt veröffentlicht oder gebucht.
- Es baut auf `adGuess` (Anzeigen-Link) und dem Entwurf-Speichern (21.12.2026) auf: Vorschläge landen nur im Formular bzw. im Entwurf.

**Technik (Skizze):**
- Eine Schnittstelle `suggestFromPhoto(uploadId)` im Backend, austauschbar (Testmodus ohne KI liefert nichts).
- Bildanalyse über ein Sprachmodell mit Bildeingabe. Maße „googeln“ heißt: Suche nach Hersteller und Modell. Das braucht eine Websuche, die extra kostet.
- Nur Fotos, die der Kunde für genau diesen Zweck hochlädt. Keine Fotos von Prüfunterlagen, nie `purpose=document`.

**Offene Entscheidungen:**
- Anbieter und laufende Kosten je Foto (Kostenfreigabe nötig, vgl. ROADMAP P3 / H-10).
- Datenschutz: Hinweis, dass das Foto zur Analyse an einen Dienst geht; Personen und Kennzeichen auf Fotos.
- Was passiert bei falschen Maßen? Die Haftung bleibt beim Kunden, der Vorschlag ist nur eine Hilfe.

**Tests (wenn umgesetzt):**
- Vorschlag überschreibt keine Eingaben, die schon da sind.
- Ohne KI-Schlüssel bleibt alles wie heute.
- Klicktest „Foto → Vorschlag übernehmen → ändern → veröffentlichen“.

---

## 2. Läden und Firmen: drei Abo-Stufen mit eigenem Shop

**Ziel:** Ein Laden (z. B. Blumenladen) oder eine Firma legt einen eigenen Shop in BringMove an. Kunden kaufen dort, ein Kurier aus der Nähe holt ab und liefert. Der Kunde zahlt einen Gesamtpreis.

**Vorschlag Abo-Stufen (Namen und Preise offen):**

| Stufe | Für wen | Inhalt |
|---|---|---|
| Start | kleine Läden, ausprobieren | Shop-Seite mit Impressum, bis ca. 20 Artikel von Hand, Lieferung über BringMove-Kuriere |
| Plus | aktive Läden | unbegrenzte Artikel, Bestand und Öffnungszeiten, Abholung im Laden, Statistik, Hervorhebung im Markt |
| Pro | Läden mit eigener Webseite, Firmen mit Team | Artikel von der eigenen Webseite übernehmen (Import), mehrere Mitarbeiterzugänge, Belege und Export, eigene Liefergebiete |

**Webseite übernehmen (Pro):**
- Ohne KI: Import über eine Produktliste (CSV) oder einen Shop-Feed (z. B. aus Shopify oder WooCommerce).
- Mit KI (erst nach VERSCHMELZEN): Die Webseite wird einmalig gelesen, Artikel werden erkannt und als **Entwurf** angelegt. Der Laden prüft und veröffentlicht selbst; es werden keine Preise erfunden (Gesamtplan 4.1).

**Bestehendes, das genutzt wird:**
- Händlerprofil `business.ts` (Impressum, Freigabe)
- Marktplatz `items` und Entwürfe `item_drafts`
- Team `team.ts`
- Transport aus Kauf (`transportFor`/`linkTransport`)
- Liefergebiete `serviceareas.ts`

**Offene Entscheidungen:**
- Abo **statt** oder **zusätzlich** zu den Gebühren? Laut Gesamtplan 6: Warenverkauf folgt den Marktplatz-Regeln (5 %, mind. 0,50 €), Lieferung 8 %, „Paket mit Abo“ für Unternehmen ist nur eine Option. Ein Abo muss mit diesen Gebühren abgestimmt sein, sonst zahlt der Laden doppelt.
- Monatspreise und kostenloser Testzeitraum.
- Wiederkehrende Zahlung über Mollie (noch nicht angeschlossen).
- Verderbliche Ware (Blumen): Lieferfenster und wer haftet, wenn die Ware leidet.
- Rechtliches: AGB für gewerbliche Shops, Widerrufsrecht beim Laden.

---

## 3. „Kurier“ statt „Fahrer“ als allgemeine Rolle

**Stand 21.12.2026:** 3.1 und 3.2 sind in App und Backend-Mitteilungen umgesetzt (Freigabe des Eigentümers). Offen: Website, 3.3 und die offenen Entscheidungen unten.

**Heute:**
- Wer liefern will, registriert sich als **Fahrer** (oder Transportunternehmen).
- Die Transportarten zu Fuß, Fahrrad, Lastenrad und Auto gibt es schon (`modes.ts`), aber nur im Fahrerkonto. Ohne Auto braucht man keinen Führerschein und kein Fahrzeug.

**Ziel:** Jeder kann liefern, nicht nur Autofahrer. Der Name soll das zeigen: **Kurier** als Oberbegriff, die Transportart sagt, womit.

**Vorschlag:**
1. **Sprache:** In App, Website und E-Mails „Kurier“ statt „Fahrer“, wo alle gemeint sind. „Fahrer“ bleibt nur, wo es wirklich ums Auto geht. Technisch bleibt `role = 'driver'`, kein Datenbank-Umbau.
2. **Registrierung:** Statt „Fahrer“ heißt die Wahl „Kurier (zu Fuß, Rad oder Auto)“. Der Schritt „Wie bist du unterwegs?“ kommt zuerst.
3. **Später, eigene Entscheidung:** Kundenkonten können zusätzlich Kurier werden, ohne zweites Konto. Das ist ein Mehrfachrollen-Umbau und wurde bisher bewusst nicht gemacht (CLAUDE.md „Händler“).

**Offene Entscheidungen:**
- Gilt die Kleingewerbe-Pflicht (`trade.ts`) auch für Kuriere zu Fuß oder mit dem Rad, die nur selten liefern?
- Versicherung für Rad- und Fußkuriere.
- Mindestalter.
- Soll die Website (Seite `/fahrer/`) umbenannt werden? Die Website-Sitzung (PR #121) arbeitet gerade an der Ausrichtung, das wäre vorher mit ihr abzustimmen.

**Aufwand:** Teil 1 (Sprache) ist klein bis mittel: viele Texte und Klicktests, die Texte suchen. Teil 2 ist mittel. Teil 3 ist groß.

---

## Reihenfolge (Vorschlag)

1. „Kurier“ in der Sprache (3.1 und 3.2): ohne KI, ohne neue Anbieter möglich.
2. Shop-Stufe „Start“ ohne Abo-Zahlung, aufbauend auf dem Händlerprofil, sobald Läden mitmachen wollen.
3. Fotoerkennung und Webseiten-Import erst nach VERSCHMELZEN und Kostenfreigabe.
