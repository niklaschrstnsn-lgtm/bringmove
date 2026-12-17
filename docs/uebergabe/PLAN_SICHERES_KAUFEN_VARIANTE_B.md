Ich habe den Marktplatz-Code auf dem aktuellen Stand von `main` (`eb0ccac`) nur gelesen und nichts geändert. Hier ist der Arbeitsplan.

# Arbeitsplan Variante B: Sicheres Kaufen zwischen Kunden

## 1. Die neue Regel
| Übergabe | Bezahlung über BringMove | Private Bezahlung |
|---|---|---|
| **Lieferung mit BringMove** | ✅ Pflicht | ❌ nicht mehr möglich |
| **Abholung beim Verkäufer** | ✅ möglich | ✅ möglich, mit deutlicher Warnung: bar, erst nach dem Ansehen |
| **Verschenkt** (Preis 0 €) | – | unverändert, es fließt kein Geld |

Der Grund: Bei Lieferung sehen sich Käufer und Verkäufer nie. Genau dort passiert der typische Betrug, also Vorkasse ohne Ware oder Ware ohne Geld.

## 2. Wichtiger Fund vorab: Im Live-Betrieb fließt noch kein echtes Geld
Die Bezahlung über BringMove läuft heute nur im **Testmodus**, weil Mollie noch nicht angeschlossen ist. Das gilt auch im Live-Betrieb.

Gilt die Pflicht sofort, passiert bei einem Kauf mit Lieferung Folgendes: Der Käufer „bezahlt“ mit Testgeld, und der Verkäufer gibt den Artikel heraus, bekommt aber **kein echtes Geld**. Der Auszahlungsschutz aus PR #115 würde die Auszahlung zu Recht sperren.

**Mein Vorschlag:** Solange keine echte Zahlung angeschlossen ist, wird „Lieferung mit BringMove“ bei bezahlten Artikeln im Live-Betrieb **nicht angeboten**. Der Hinweis dazu lautet: „Lieferung gibt es für gekaufte Artikel, sobald die sichere Zahlung startet.“
- Abholung und Verschenktes bleiben möglich.
- In der Testumgebung und der Demo funktioniert alles wie gewohnt mit Testzahlung.
- Sobald Mollie live ist, öffnet sich die Lieferung automatisch.

Das ist die vorsichtige Wahl und passt zum Auszahlungsschutz. Darüber entscheidest du (E1).

## 3. Was sich im Backend ändert
**Nur eine Stelle:** die bestehende Kaufanfrage `POST /market/items/:id/buy` in `backend/src/market.ts` (Prüfung um Zeile 1000–1012).
- **Lieferung + private Zahlung:** Die Anfrage wird abgelehnt. Fehler `400 platform_required` mit dem Text „Bei Lieferung mit BringMove bezahlst du sicher über BringMove – so ist dein Geld geschützt, bis du den Artikel hast.“
- **Lieferung im Live-Betrieb ohne echte Zahlung:** Fehler `409 delivery_unavailable`, nur wenn du E1 zustimmst.
- **Abholung + private Zahlung:** bleibt erlaubt. Die Bestätigung „ohne Käuferschutz“ bleibt Pflicht.

⚠️ **Dafür brauche ich deine ausdrückliche Freigabe.** Das ändert das Verhalten eines bestehenden Endpunkts und hebt einen Teil der Entscheidung vom 06.12.2026 auf („private Zahlung gebührenfrei“ und „Marktplatz-MVP startet mit privater Zahlung“).

**Bleibt unverändert:**
- keine Migration und keine Tabellenänderung, nur eine zusätzliche Prüfung;
- Treuhand-Ablauf (`marketpay.ts`), Erstattungen (`refunds.ts`), Gebühren (5 % / mind. 0,50 €), Auszahlungen und alle anderen Endpunkte;
- **Bestehende Käufe mit Lieferung und privater Zahlung** bleiben, wie sie sind, und laufen normal zu Ende; auch die Transportbuchung funktioniert weiter. Die Regel gilt nur für neue Kaufanfragen.
- „Online gekauft? Link einfügen“ (Transport für Käufe außerhalb von BringMove) ist kein Marktplatzkauf und bleibt außen vor.

## 4. App: Hinweise und Warnungen
1. **Kaufdialog** (`app/src/app/market/item/[id].tsx`)
   - Bei „Lieferung“ verschwindet die private Zahlung. Stattdessen steht dort: „Bei Lieferung bezahlst du über BringMove. Wir halten das Geld zurück, bis du den Erhalt bestätigst.“
   - Bei „Abholung“ wird die Warnung schärfer: „Nur bar und erst, wenn du den Artikel gesehen hast. Weder Käufer noch Verkäufer sind über BringMove geschützt. Zahle nie im Voraus.“
2. **Kaufseite für den Verkäufer** (`market/purchase/[id].tsx`), neuer Hinweis: „Übergib den Artikel erst, wenn hier ‚Bezahlt‘ steht. Screenshots, E-Mails oder SMS über eine Zahlung sind kein Beweis. BringMove schickt dir nie einen Link, um Geld zu empfangen.“
3. **Chat-Warnung** (`backend/src/contact.ts` und `app/src/lib/format.ts`, gleiche Muster in beiden Dateien)
   - Zusätzlich erkannt werden sollen Links (`http`, `www.`, fremde Domains) und typische Betrugssätze wie „sicher bezahlen“, „Zahlungslink“, „Geld freischalten“ oder „Versand bezahlen“.
   - Es bleibt beim **Hinweis**; nichts wird blockiert, wie am 06.12.2026 entschieden.
   - Auch hier gilt: Die Warnung erscheint öfter als bisher. Das ändert eine bestehende Funktion und braucht deine Freigabe.
4. **Konsole:** Es ist keine Änderung nötig. Die Zahlungsart wird dort schon angezeigt.

## 5. Tests
- **Bestehende Tests, die angepasst werden müssen**, weil sie genau den künftig verbotenen Fall nutzen:
  - `backend/test/market.test.ts` Zeilen 142–143 und 285: Lieferung + privat wird auf Abholung umgestellt;
  - e2e `e2e/tests/app/market.spec.ts` Zeile 160 („Bücherregal“): Lieferung wird über BringMove bezahlt.
  - Ich ändere nur die Eingaben dieser Tests, nicht was sie prüfen.
- **Neue Backend-Tests**, unter anderem:
  - Lieferung + privat wird abgelehnt;
  - Lieferung + BringMove funktioniert;
  - Abholung + privat funktioniert, die Bestätigung bleibt Pflicht;
  - Verschenktes mit Lieferung funktioniert;
  - ein bestehender Kauf mit Lieferung + privat lässt sich weiter abschließen und Transport buchen;
  - die Sperre im Live-Betrieb ohne echte Zahlung (E1);
  - die neuen Chat-Muster: Link, „Zahlungslink“, und keine Fehlalarme bei normalen Sätzen.
- **Neuer e2e-Test:** Wer im Kaufdialog „Lieferung“ wählt, sieht die private Zahlung nicht. Der Verkäufer sieht den Hinweis „erst nach ‚Bezahlt‘ übergeben“.

## 6. Dokumentation
- **`docs/DECISIONS.md`:**
  - neue Zeile vom 17.12.2026 mit der neuen Regel und dem Grund (Betrugsschutz);
  - die beiden Zeilen vom 06.12.2026 bekommen den Vermerk „**Teilweise abgelöst** durch …“, so wie es bei der Provisionszeile schon gemacht wurde.
- **FAQ/Hilfetexte zum Marktplatz:** falls dort „privat bezahlen bei Lieferung“ steht, wird das angepasst. Das prüfe ich im Worktree.
- **`docs/SECURITY.md`:** ein kurzer Abschnitt „Betrugsschutz Marktplatz“.

## 7. Offene Punkte (getrennter späterer Schritt, alles **Annahmen**)
| Thema | Offen |
|---|---|
| **Mollie Connect** | Wie lange darf Geld zurückgehalten werden (Annahme: bis 3 Tage nach Erhalt plus Streitzeit)? Wie prüft Mollie die Identität privater Verkäufer? Wer trägt die Gebühren? |
| **Rückbuchungen** | Lastschrift (SEPA) kann der Käufer bis 8 Wochen zurückholen. Vorschlag: Lastschrift für Marktplatzkäufe **ausschließen**. Bei Kreditkarten-Rückbuchungen: Wer trägt das Risiko? |
| **Gebühren** | Ob 5 % Käufergebühr Mollie-Kosten und Support decken, ist **unbekannt**, bis der Vertrag vorliegt. |
| **DAC7 / Steuer** | Ab wann müssen Verkäuferdaten (Steuer-ID) erhoben und gemeldet werden? Steuerberater fragen. |
| **Anwalt** | Formulierung von „Käuferschutz“ und Haftung, wenn trotz Hinweis betrogen wird. |

## 8. Ablauf nach deiner Freigabe
1. Neuer Worktree vom aktuellen `origin/main` (`eb0ccac`) mit Branch `feat/market-safe-delivery`. `prototype/all-in-one`, PR #110 und PR #115 bleiben unberührt.
2. Umsetzung wie oben.
3. Prüfungen:
   - Backend-Tests und Typprüfung;
   - App-Lint und -Typprüfung;
   - Demo-Builds;
   - e2e;
   - Screenshots von Kaufdialog (Lieferung/Abholung), Verkäuferseite und Chat-Warnung, die ich mir selbst ansehe.
4. Bericht mit Diff und Screenshots an dich. **Dann STOPP.** Commit, Push und PR gibt es nur mit deinem Ja; Merge und Bereitstellung gibt es ohnehin nicht ohne dich.

## Deine Entscheidungen
- **E1:** Live-Betrieb ohne echte Zahlung: Lieferung bei bezahlten Artikeln vorerst nicht anbieten? (Empfehlung: **ja**)
- **E2:** Ich darf die bestehende Kaufanfrage um die neue Prüfung erweitern und damit die Entscheidung vom 06.12.2026 teilweise ablösen?
- **E3:** Die Chat-Warnung darf zusätzlich bei Links und Betrugssätzen erscheinen, weiterhin nur als Hinweis?
- **E4:** Ich darf die drei genannten bestehenden Tests in ihren Eingaben anpassen?

Gibst du E1 bis E4 frei und darf ich danach mit der Umsetzung im neuen Worktree beginnen?