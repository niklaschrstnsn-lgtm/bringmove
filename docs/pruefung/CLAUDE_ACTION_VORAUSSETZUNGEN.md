# Stufe 4: Claude Code GitHub Action – Voraussetzungen und Berechtigungen

**Status: nicht aktiviert.**
- Kein Workflow für die Claude-Action in diesem Branch.
- Kein Token, kein Secret, keine GitHub App installiert.
- Diese Datei dokumentiert nur, was vorher geklärt und erledigt werden muss.

Quellen, gelesen am 21.12.2026 (die Seiten zeigen kein Aktualisierungsdatum):
- code.claude.com/docs/en/github-actions
- code.claude.com/docs/en/authentication
- code.claude.com/docs/en/code-review
- code.claude.com/docs/en/code-review-costs
- github.com/anthropics/claude-code-action (README, docs/setup.md, docs/security.md)
- GitHub-Doku „GitHub Actions billing“, gelesen über den öffentlichen Quelltext github/docs

## 1. Kosten
- **Anmeldung mit Abo statt API-Schlüssel:** `CLAUDE_CODE_OAUTH_TOKEN` „authenticates with your Claude subscription, available on Pro, Max, Ultra, Team, and Enterprise plans“. Mit diesem Token „runs use your Claude subscription instead of API billing“.
  - Das Token erzeugt man lokal mit `claude setup-token`. Es gilt ein Jahr.
- **GitHub:** Die Action läuft auf GitHub-Runnern. Standard-Runner sind für öffentliche Repositories kostenlos.
- **Nicht kostenlos:** Claude „Code Review“ (automatische PR-Prüfung). Gibt es nur für Team und Enterprise, Abrechnung über Nutzungsguthaben zusätzlich zum Abo. Nicht vorgesehen.
- **Ungeprüft:**
  - Ob Läufe der Action dasselbe Nutzungskontingent verbrauchen wie Chat und Claude Code. Die Doku sagt nur „nutzt das Abo“; wahrscheinlich ja.
  - Ob die Nutzungsbedingungen automatisierte Läufe mit dem Abo-Token einschränken. Die gelesenen Seiten sagen dazu nichts.
  - Welches Abo der Eigentümer hat.

## 2. Berechtigungen
- **Claude GitHub App (offiziell)** verlangt: Actions R/W, Administration R, Checks R/W, Contents R/W, Dependabot alerts R, Discussions R/W, Issues R/W, Members R, Merge queues R, Metadata R, Pull requests R/W, Repository creation R/W, Repository hooks R/W, Statuses R, Workflows R/W.
  - Eine Teilauswahl lässt GitHub nicht zu.
  - Die Action selbst nutzt nur Contents, Issues und Pull requests, jeweils Lesen und Schreiben.
- **Alternative:** eine eigene GitHub App nur mit diesen drei Rechten. Mehr Aufwand, weniger Rechte.
- **Workflow-Rechte im Beispiel der Doku:** `contents: write`, `pull-requests: write`, `issues: write`, `id-token: write`, `actions: read`.
- **Wer auslösen darf:** standardmäßig nur Personen mit Schreibrecht am Repository; Bots nur, wenn ausdrücklich erlaubt. PRs aus Forks werden standardmäßig übersprungen, und Secrets erhalten sie nicht.

## 3. Sicherheitsregeln für BringMove (Vorschlag)
1. **`main` per Regelsatz schützen, bevor die Action aktiv wird.** Änderungen nur per PR, Prüfungen müssen grün sein, kein Force-Push, kein Löschen. Auf öffentlichen Repositories ist das auch im Free-Plan kostenlos. Ob `main` heute geschützt ist, ist ungeprüft (R-19).
2. **Auslöser:** nur `@claude` in Issues und PR-Kommentaren von Personen mit Schreibrecht. Kein `allowed_non_write_users`, keine Fork-PRs, keine Zeitpläne.
3. **Werkzeuge** über `--allowedTools` eng begrenzen: Lesen, Bearbeiten, Tests, Push nur auf Arbeitsbranches. `--max-turns`, ein Zeitlimit und nur ein Lauf gleichzeitig (`concurrency`).
4. **Kein Merge, kein Deploy, keine Secrets in Ausgaben.** Die Protokolle öffentlicher Repositories sind öffentlich; `show_full_output` bleibt aus.
5. **Fremde Texte sind keine Aufträge.** Texte aus Issues und Kommentaren Dritter (öffentliches Repository) können versteckte Anweisungen enthalten. Freigaben gelten nur vom Eigentümer.
6. **Grenzen bleiben:** nichts an Zahlungslogik, Datenschutz, Berechtigungen oder Produktionsdaten ohne vorherige Frage an den Eigentümer.

## 4. Was nur der Eigentümer tun kann (erst nach seiner Entscheidung)
1. Abo und Nutzungsbedingungen prüfen.
2. Regelsatz für `main` anlegen.
3. Auf dem eigenen Rechner `claude setup-token` ausführen und das Token **selbst** als Repository-Secret `CLAUDE_CODE_OAUTH_TOKEN` eintragen. Nie in einen Chat, ein Issue oder eine Datei.
4. Claude GitHub App installieren oder eine eigene App anlegen.
5. Den Workflow-PR für Stufe 4 mergen. Workflows für Issue- und Kommentar-Ereignisse laufen nur vom Standardbranch.

## 5. Abwägung
- **Vorteil:** Aufträge über `@claude` direkt in GitHub, ohne Umweg über den Eigentümer.
- **Nachteile:**
  - Die Läufe verbrauchen Abo-Kontingent.
  - Die Claude-Instanz in der Action kennt nur das Repository (`CLAUDE.md`, Übergabe, diese Dateien), nicht den Gesprächsverlauf.
  - Die App bekommt mehr Rechte als nötig.
- **Alternative ohne Einrichtung:** Claude in einer Cloud-Sitzung beobachtet einen PR, und neue Kommentare wecken die Sitzung. Das geht nur, solange die Sitzung lebt.
