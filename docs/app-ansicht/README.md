# BringMove-App ansehen – Fotos aller Seiten und Klickwege

**Stand:** 21.12.2026, App-Stand `main` 3b95163. Enthalten sind damit „Kurier“ statt „Fahrer“ und Inserate ohne Handynummer bzw. als Entwurf.

Dieser Ordner ist für die Prüfung von außen gedacht, etwa durch ChatGPT als Projektleitung. Er zeigt die ganze App als Bilder: jede Seite und die wichtigsten Abläufe Schritt für Schritt. Am Code ändert er nichts.

## Wo anfangen

| Datei | Was drin ist | Wofür |
|---|---|---|
| [KLICKWEGE.md](KLICKWEGE.md) | 12 Abläufe mit Bild je Schritt. Das Element, auf das als Nächstes getippt wird, ist **rot umrandet**. | **Ablauf und Workflow:** Was passiert, wenn man wo drauf drückt? Ist die Reihenfolge logisch? |
| [SEITENKATALOG_2026-12-21.md](SEITENKATALOG_2026-12-21.md) | Jede der 77 App-Seiten und 26 Konsolen-Ansichten mit Bild, Rolle, Zustand und den sichtbaren Knöpfen | **Anordnung und Design:** Steht alles am richtigen Platz? Ist es einheitlich? |
| [screenshots/2026-12-21/app/](screenshots/2026-12-21/app/) | alle App-Bilder (Handy, 390 × 844) | Bilder einzeln ansehen |
| [screenshots/2026-12-21/konsole/](screenshots/2026-12-21/konsole/) | alle Bilder der Support-Konsole (Laptop, 1360 × 900) | Konsole fürs Team |

## Die Klickwege

| Nr. | Ablauf | Rolle |
|---|---|---|
| 01 | Erster Besuch, als Kunde registrieren, Handynummer bestätigen | Gast → Kunde |
| 02 | Navigation: Leiste unten, Mittelknopf „Anfragen“, Postfach, Profil | Kunde |
| 03 | Transport anfragen in vier Schritten | Kunde |
| 04 | Als Kurier registrieren und Prüfung einreichen | Gast → Kurier |
| 05 | Online gehen und ein Angebot abgeben | Kurier |
| 06 | Angebote vergleichen und buchen | Kunde |
| 07 | Abholen mit Code des Verkäufers und Fotos | Kurier |
| 08 | Gegenstand prüfen und Übergabe-Code freigeben | Kunde |
| 09 | Übergabe bestätigen, Verdienst ansehen | Kurier |
| 10 | Kurier bewerten, Beleg öffnen | Kunde |
| 11 | Artikel verkaufen: Entwurf speichern, später veröffentlichen | Verkäufer |
| 12 | Kaufanfrage senden, Verkäufer nimmt an | Käufer, Verkäufer |

## So entstehen die Bilder

- Die Bilder kommen aus der **Browser-Demo**, also der Web-Version der App mit leerer Datenbank. Alle Namen, Adressen und Zahlungen sind **Testdaten**, es fließt kein echtes Geld.
- Die Demo gibt die Kurierprüfung automatisch frei und zeigt den SMS-Code an. Im echten Betrieb prüft das Team von Hand, und der Code kommt per SMS.
- Kartenkacheln können fehlen, wenn die Aufnahmeumgebung OpenStreetMap sperrt. Leere Karten sind dann kein App-Fehler.
- Im Seitenkatalog heißt „direkt angesprungen“: Die Seite wurde per Adresse geöffnet, nicht über Knöpfe. Wie man sie über Knöpfe erreicht, zeigen die Klickwege.
- Nicht abgebildet sind:
  - echte Handys (iOS und Android) und Push-Mitteilungen
  - Fehlerfälle
  - Unternehmen mit Team
  - Händlerprofil
  - Konsolenrollen außer Inhaber

## Was bei der Prüfung helfen kann

1. **Ablauf:**
   - Kommt man mit wenig Tippen ans Ziel?
   - Gibt es Sackgassen, doppelte Wege oder Knöpfe, deren Ziel überrascht?
2. **Anordnung:**
   - Steht das Wichtigste oben?
   - Ist die Hauptaktion je Seite klar erkennbar?
   - Stehen gleiche Dinge auf allen Seiten an der gleichen Stelle (Zurück, Speichern, Abbrechen)?
3. **Design:**
   - Sind Schriftgrößen, Abstände, Farben und Symbole einheitlich?
   - Ist alles gut lesbar?
4. **Texte:**
   - Einheitlich „du“ und „Kurier“? Ausnahmen: „Fahrer mit Festpreis“, nur mit Auto.
   - Verständlich auch für ältere Menschen?

Befunde bitte mit Seite oder Klickweg und Schrittnummer nennen, z. B. „Klickweg 03, Schritt 4“. Ältere Befunde B-01 bis B-19 vom Vormittag stehen in PR #128 (`docs/pruefung/SEITENPRUEFUNG_2026-12-21.md` auf Branch `pruefung/app-seitenkatalog`). B-11 („Als Fahrer – mit deinem Auto“) ist inzwischen erledigt.

**Wichtig:** Dieser Ordner ist keine Freigabe für Änderungen. Umsetzungen brauchen eine eigene Freigabe des Eigentümers (Freigaberegeln 21.12.2026, `docs/DECISIONS.md`).

## Neu erzeugen

Werkzeug: `e2e/katalog/` (Seitenrundgang aus PR #128, Klickwege `e2e/katalog/klickwege/`).

```bash
cd e2e && npx playwright test -c katalog.config.ts --trace off                      # Fotos aller Seiten (baut die Demo)
E2E_SKIP_BUILD=1 npx playwright test -c katalog/klickwege.config.ts --trace off     # Klickwege
cd .. && node e2e/katalog/bericht.mjs docs/app-ansicht <Datum> && node e2e/katalog/klickwege/bericht.mjs docs/app-ansicht
```
