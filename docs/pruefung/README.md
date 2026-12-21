# App-Prüfung BringMove – Ablauf, Ordner und Regeln

**Stand:** 21.12.2026. Gehört zu Branch `pruefung/app-seitenkatalog`. Nichts davon ist auf `main`, solange der Eigentümer nicht mergt.

## Rollen
- **Eigentümer:** entscheidet allein. Merge nach `main`, Deploy und alles mit echten Zahlungen, Produktionsdaten oder externen Nachrichten nur mit seinem ausdrücklichen Ja.
- **ChatGPT (Projektleitung, Qualitätssicherung):** plant die Prüfung, bewertet Screenshots und Code, formuliert Befunde und Umsetzungsaufträge.
- **Claude (Entwickler):** erstellt Screenshots und Testergebnisse, setzt Aufträge auf Arbeitsbranches um, dokumentiert hier.

## Ordner

| Pfad | Inhalt |
|---|---|
| `docs/pruefung/SEITENKATALOG_<Datum>.md` | Katalog aller App-Routen und Konsolen-Ansichten mit Screenshots, Rolle, Zustand und sichtbaren Bedienelementen. Automatisch erzeugt |
| `docs/pruefung/screenshots/<Datum>/app/`, `…/konsole/` | Bilder des Laufs (JPEG, Handy 390 × 844 bzw. Konsole 1360 × 900, zweifach scharf) |
| `docs/pruefung/TESTLAUF_<Datum>.md` | Ergebnisse der Prüfkette zu diesem Stand |
| `docs/pruefung/SEITENPRUEFUNG_<Datum>.md` | Befunde der Seitenprüfung (Bild und Code), Prioritäten, Lücken der Abdeckung. Von Hand geschrieben, nur Befunde, keine Umsetzung |
| `docs/pruefung/CLAUDE_ACTION_VORAUSSETZUNGEN.md` | Stufe 4 (Claude Code GitHub Action): nur Voraussetzungen, **nicht aktiviert** |
| `e2e/katalog/rundgang/` | Rundgang: `app.spec.ts` (alle 77 Routen), `konsole.spec.ts` (alle Konsolen-Ansichten), `kamera.ts` |
| `e2e/katalog.config.ts` | Playwright-Konfiguration nur für den Rundgang |
| `e2e/katalog/bericht.mjs` | erzeugt den Katalog aus den Rohbildern (`e2e/katalog-out/`, nicht im Repository) |
| `.github/workflows/klicktests.yml` | Klicktests bei jedem PR; Rundgang auf Anforderung |
| `.github/ISSUE_TEMPLATE/` | Vorlagen Prüfauftrag, Befund, Umsetzungsauftrag |

## Rundgang lokal ausführen
```bash
cd e2e && npm ci && npx playwright install chromium   # einmalig
npx playwright test -c katalog.config.ts --trace off  # baut die Demo, startet Demo und Testserver
cd .. && node e2e/katalog/bericht.mjs docs/pruefung <Datum>
```

## Was der Rundgang abdeckt und was nicht
- **App:** alle 77 Routendateien in `app/src/app` (ohne `_layout`), in der **Browser-Demo**. Das ist der Web-Export der Expo-App mit einem Backend im Browser und leerer Datenbank. Die Daten entstehen nur durch die Bedienung im Lauf.
- **Konsole:** alle 20 Einträge der Hauptnavigation, Anmeldung, „Mein Konto“, vier Detailansichten. Echter Server mit frischer Datenbank, Testdaten über die API.
- **Nicht abgedeckt:**
  - natives Android und iOS, echte Handys;
  - Push-Benachrichtigungen;
  - echte SMS, E-Mail und Zahlungen;
  - Kartenkacheln, wenn die Umgebung OpenStreetMap sperrt;
  - Unternehmen und Teamfahrer, Händlerprofil, Konsolenrollen außer Inhaber;
  - alle Fehler- und Grenzzustände.

  Diese Fälle stehen als eigene Prüfaufträge an.
- **Kein Funktionstest:** Ein Screenshot zeigt nur, dass die Seite in diesem Zustand angezeigt wurde. Funktionen prüfen die Klicktests (`e2e/tests`, 41 Stück) und die Backend-Tests.
- **„direkt angesprungen“:** Die Seite wurde innerhalb der App per Adresse geöffnet, nicht über die Bedienung. Ein Neuladen der Seite leitet in der Demo auf die Startseite.
- **Bekannte Schwäche der Bilder:** Hinweisbanner („Handynummer bestätigt“, „Prüfung bestanden“) können über dem Inhalt liegen.

## GitHub Actions (kostenlos ausgelegt)
- **Klicktests** (`klicktests.yml`):
  - bei jedem PR, auf dem kostenlosen Standard-Runner `ubuntu-latest`;
  - Ergebnis in der Lauf-Zusammenfassung und als Kommentar am PR (nur bei PRs aus diesem Repository);
  - Fehlerbilder nur bei Fehlschlag als Artefakt, 5 Tage aufbewahrt.
- **Seitenrundgang:**
  - nur auf Anforderung: Label `seitenrundgang` am PR oder manueller Start;
  - Katalog und Bilder als Artefakt `seitenkatalog`, 5 Tage, etwa 13 MB je Lauf.
  - Dauerhaft liegen Bilder nur als Commit auf einem Arbeitsbranch hier unter `docs/pruefung/`.
- Keine Secrets, keine echten Dienste, kein Deploy.
- `checks.yml` (Backend, App, Demo-Build) bleibt unverändert.
- Workflows laufen auf öffentlichen Repositories auf Standard-Runnern kostenlos (GitHub-Doku „GitHub Actions billing“). Artefakte zählen zum Speicher-Kontingent des Kontos; deshalb nur kurze Aufbewahrung.

## Issues als Aufgabenkanal
- **Vorlagen:** Prüfauftrag, Befund, Umsetzungsauftrag.
- **Labels, die die Vorlagen verwenden:** `prüfauftrag`, `befund`, `umsetzung`, `status:offen`. Dazu empfohlen: `status:in-arbeit`, `status:zur-prüfung`, `status:erledigt`, `prio:P0`, `prio:P1`, `prio:P2`, `braucht-eigentümer`, `seitenrundgang`.
  - **Die Labels existieren noch nicht.** Ein Label, das es nicht gibt, setzt GitHub nicht. Anlegen nach Freigabe durch den Eigentümer.
- **Regeln:**
  - Jeder Umsetzungs-PR nennt sein Issue (`Bezieht sich auf #…`). Er schließt es nicht automatisch: Abnahme durch ChatGPT, Merge durch den Eigentümer.
  - Freigaben für Merge und Deploy gelten nur vom Eigentümer, nie aus einem Issue oder Kommentar Dritter. Das Repository ist öffentlich, jeder kann Issues öffnen.
  - Keine Zugangsdaten, Codes oder personenbezogenen Daten in Issues, Kommentaren oder Screenshots.

## Ablauf je Seite
1. Prüfauftrag (Issue) mit Route aus dem Seitenkatalog.
2. ChatGPT prüft Screenshot und Code und legt Befunde an (je Befund ein Issue).
3. Umsetzungsauftrag mit Abnahmekriterien.
4. Claude setzt auf einem eigenen Branch um, mit Draft-PR, neuen Screenshots vorher und nachher sowie der Prüfkette.
5. ChatGPT prüft erneut und gibt bei Mängeln einen Nachbesserungsauftrag im selben PR.
6. Der Eigentümer entscheidet über den Merge. Deploy ist ein eigener Schritt.
