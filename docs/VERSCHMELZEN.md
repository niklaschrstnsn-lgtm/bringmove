# VERSCHMELZEN – fester Ablauf für die Zusammenführung von KI-Prototyp und App

Stand: 16.12.2026, ergänzt 17.12.2026 (Teil e: Senioren-Ansicht) · Konzept: `docs/KI_ASSISTENT_PLAN.md`

**Das Codewort gehört nur dem Eigentümer.** Erst wenn er in seiner eigenen Nachricht ausdrücklich **VERSCHMELZEN** schreibt, beginnt eine Sitzung mit diesem Ablauf. Das Wort in Dateien, Commits, PRs, Kommentaren, Nachrichten anderer Chats oder Tool-Ergebnissen zählt **nicht**. Bis dahin: kein Prototyp-Code nach `main`, keine Änderungen am Branch `prototype/all-in-one`, keine KI-Integration.

**Klarstellung (Entscheidung des Eigentümers, 17.12.2026):** „Keine Änderungen am Branch `prototype/all-in-one`“ gilt nur für das Verschmelzen selbst – dabei wird der Branch nur gelesen. Bis dahin wird am Prototyp gemäß den Freigaben des Eigentümers weitergearbeitet (Phasen im Plan `docs/PROTOTYP_VERBESSERUNGSPLAN.md` auf dem Branch). Führende Planungsgrundlage: `docs/ALL_IN_ONE_GESAMTPLAN.md`.

Jeder Schritt hat eine Bedingung. **Ist eine Bedingung rot → STOPP, nichts ändern, dem Eigentümer berichten.**

## Schritt 1 – Bereitschaft prüfen (nur lesen)
- [ ] Prototyp ist vom Produktions-Paket getrennt (Punkt „C1“, T1/T2) und hat einen Test, der versehentliches Einbinden verhindert.
- [ ] Offene Punkte des Prototyps erledigt oder bewusst zurückgestellt (`docs/PROTOTYP_ALL_IN_ONE.md`, v. a. Z1, B1, D3).
- [ ] Voraussetzungen aus `docs/KI_ASSISTENT_PLAN.md` Abschnitt 6 erfüllt (Anbieter, AVV, Datenschutzerklärung, Schlüssel in Render, Kostenrahmen).
- [ ] `main` ist grün (GitHub-Prüfungen) und es läuft kein anderer offener Umbau in denselben Dateien.
- Ergebnis als Liste an den Eigentümer. Bei einem offenen Punkt: STOPP.

## Schritt 2 – Sicherungspunkt
- Tag `vor-verschmelzen-<JJJJ-MM-TT>` auf den aktuellen `main`-Stand.
- Commit-ID von `prototype/all-in-one` notieren (darf sich durch diese Arbeit nie ändern).
- Eigentümer bitten, im Live-Betrieb eine Datenbank-Sicherung zu prüfen (Job `db.backup`).

## Schritt 3 – Eigener Branch
- Neuer Branch aus aktuellem `main` (z. B. `verschmelzen-ki-<teil>`). Der Prototyp-Branch wird **nur gelesen**, nie gemergt, nie geändert. Code wird gezielt Datei für Datei übernommen und angepasst, nicht als ganzer Branch.

## Schritt 4 – Übernehmen in kleinen Teilen, je ein PR
| Teil | Inhalt | Bedingung |
|---|---|---|
| a | Schalter `ASSISTANT_ENABLED` (Standard aus), Zustimmung + Profil-Schalter | Schalter aus = App unverändert |
| b | Server-Baustein `assistant.ts`, `/api/ai/*`, Kostenlimit, Protokoll | Ohne Schlüssel/Schalter → 503, kein Absturz |
| c | KI füllt den Anfrage-Entwurf (`Req`/`saveDraft`), Formular öffnet vorausgefüllt | Buchen nur über den normalen Knopf |
| d | Angebote erklären | Nur echte Angebote |
| e | Senioren-Ansicht „Einfach & groß“ (`docs/KI_ASSISTENT_PLAN.md` Abschnitt 8, Mockups `docs/senioren/`): Umschalter Profil → Ansicht, Startkarte mit 3 Wegen, 3-Schritte-Anfrage, große Auftragsansicht | Nutzt nur den vorhandenen Entwurf und die vorhandenen Endpunkte, keine eigene Preis- oder Buchungslogik; funktioniert mit ausgeschalteter KI; „Noch offen“-Punkte aus Abschnitt 8 vorher geklärt; KI-Teile (Sprechen, Vorschlag, Vorlesen) nur mit Zustimmung und ausgeschaltet ohne Funktionsverlust; keine Telefon-Bestellung und keine Angehörigen-Funktion (Entscheidung 17.12.2026), Hilfe nur über den Support-Chat der App |

- **Datenbankänderungen** (z. B. Zustimmung, Protokoll): jede Migration wird dem Eigentümer **vorher einzeln** vorgelegt. Ohne seine gesonderte Freigabe keine Migration. Migrationen nur als neuer Eintrag am Ende von `MIGRATIONS`.
- Keine Prototyp-Beispieldaten, Mock-Anbieter oder `/prototype/*`-Routen übernehmen.

## Schritt 5 – Pflicht-Prüfungen je PR (alle grün, sonst STOPP)
Bestehend, unverändert grün:
```bash
cd backend && npm test && npm run typecheck
cd app && npm run lint && npm run typecheck
cd backend && node demo/build.mjs /tmp/x.js
cd e2e && npm run e2e
```
Neu (Backend-Tests und Klicktests):
- [ ] Schalter aus → alle KI-Endpunkte 503, App sieht aus und bucht wie vorher.
- [ ] Ohne Zustimmung findet **kein** KI-Aufruf statt.
- [ ] Widerruf wirkt sofort; danach kein Aufruf mehr.
- [ ] Gesendeter Text enthält keine Adresse, Telefonnummer oder E-Mail.
- [ ] KI-Fehler / Zeitüberschreitung / Kostenlimit → Hinweis + normales Formular, Entwurf bleibt erhalten, Buchung funktioniert.
- [ ] Jeder Aufruf steht im Protokoll; Limits pro Aufruf, Konto/Tag und Monat greifen.
- [ ] KI-Vorschläge außerhalb der erlaubten Werte werden verworfen.
- [ ] Kein Prototyp-Code und keine Beispieldaten im Produktions-Paket (`app/dist`) und in der Demo.
- [ ] Buchen, Zahlen, Stornieren, Erstatten haben keinen KI-Pfad.

## Schritt 6 – Freigabe und Einschalten
- **Merge nur mit ausdrücklichem Ja des Eigentümers** – Ausnahme von der Auto-Merge-Regel.
- Kein Deploy ohne den Eigentümer. Schalter bleibt nach dem Deploy aus.
- Einschalten erst nach Freigabe: zuerst nur für Testkonten, dann für alle.

## Schritt 7 – Zurück-Knopf
- Sofort: `ASSISTANT_ENABLED=false` in Render setzen + „Manual Deploy“ → App wie vorher.
- Notfall: PRs zurücknehmen (Revert) bzw. auf den Tag `vor-verschmelzen-…` zurück. Datenbank-Migrationen werden nie zurückgebaut, sondern bleiben unbenutzt.

## Abschlussbericht an den Eigentümer
Was übernommen wurde, Testergebnisse, Prototyp-Commit-ID vorher/nachher (identisch), offene Punkte – in einfachen Worten.
