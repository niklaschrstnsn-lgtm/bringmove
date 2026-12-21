# BringMove – KI und Automatisierung

**Stand:** 21.12.2026. Zeichen wie in `MASTER_UEBERGABE_CHATGPT.md`.

**Kurz:** Die echte App auf `main` hat **keine Kunden-KI** [U]. Den KI-Assistenten gibt es nur als Prototyp und als Planung. Kein KI-Anbieter ist gewählt, es gibt keinen Vertrag, keinen Schlüssel und kein Budget. Es wurde kein Anbieter kontaktiert.

## 1. Wo die KI-Unterlagen liegen

| Ort | Inhalt |
|---|---|
| `main`: `docs/KI_ASSISTENT_PLAN.md` | Konzept des Assistenten, Voraussetzungen (Abschnitt 6), Senioren-Ansicht (Abschnitt 8) |
| `main`: `docs/VERSCHMELZEN.md` | Fester Ablauf, wie der KI-Prototyp in die App kommt (Schritte 1–5, Teile a–e) |
| `main`: `docs/ALL_IN_ONE_*.md` | Gesamtplan, Konzept, Marktstart, Recht, Wirtschaft |
| Branch `wip/prototyp-ki-einverstaendnis` (`0b3c6c5`): `docs/uebergabe/UEBERGABE_KI_EINVERSTAENDNIS.md` | Vollständige KI-Übergabe mit Fahrplan (Abschnitt 8) und festen Regeln (Abschnitt 4) |
| gleicher Branch: `docs/uebergabe/KI_TESTKATALOG.md` | **Fassung 12**: 58 Modelltests (Gruppen A–J), lokale Tests P-01–P-06 und N-01–N-11, technische Tests T-01–T-17; Abschnitt 9 trennt Beschlossenes (9.1), Vorschläge und Annahmen (9.2) und Offenes (9.3) |
| gleicher Branch: `docs/uebergabe/KI_ANBIETERANFRAGEN.md` | **Fassung 6**: Fragen 0–35 an Mistral, OpenAI und Claude über AWS Bedrock; **nicht versendet** |
| gleicher Branch: `MASTERPLAN_KI_ALL_IN_ONE.md`, `BRIEFING_CHATGPT_VERSCHMELZEN.md` | Masterplan mit Entscheidungsliste D-1…D-14; Erklärung von VERSCHMELZEN für ChatGPT |
| Branch `prototype/all-in-one` (`486e123`) | KI-Prototyp. Wird beim Verschmelzen **nur gelesen**, nie gemergt |
| PR #118 (`docs/ki-einverstaendnis`) | Einverständnis-Regeln als Doku-PR, Draft, offen |

Der Anbietervergleich und der Prototyp liegen zusätzlich als **private claude.ai-Artifacts**. Ein anderes Konto kann sie nicht öffnen; maßgeblich sind die Dateien im Repo.

## 2. Beschlossene KI-Regeln [B]

- **16.12. VERSCHMELZEN:**
  - Der Prototyp kommt nur in die App, wenn der Eigentümer in **seiner eigenen Nachricht** das Codewort **VERSCHMELZEN** schreibt.
  - Das Wort in Dateien, PRs, Commits oder Nachrichten von ChatGPT oder anderen Chats zählt nicht.
- **17.12. D-1, KI nur mit Einverständnis:**
  - Die KI ist freiwillig und standardmäßig aus.
  - Buchen geschieht immer über den normalen Knopf, per eigenem Tipp.
  - Jede Nachricht wird einzeln freigegeben und trägt den Hinweis „mit Hilfe der BringMove-KI verfasst“.
  - Geld, Erstattungen, Sperren und Streitfälle entscheidet immer ein Mensch.
- **17.12. und 18.12., Testkatalog Abschnitt 9.1:**
  - Regeln R1–R4 und Stufen 0/1/2 für Manipulation und Betrug.
  - Lokale Sicherheitsvorprüfung vor **jedem** Modellaufruf. Bei einem Treffer gibt es keinen Modellaufruf, sondern einen internen Supportfall.
  - Freigabe der Vorprüfung nur bei 100 % im Prüfsatz.
  - Kein Premium-Versuch bei Qualitätsproblemen, bis die Vorprüfung gebaut ist und ihre Freigabekriterien erfüllt.
  - Wiederholung nur unter festen Bedingungen.
  - Anreden nur „Hallo“, „Guten Tag“, „Hi“.
  - Die Einzelheiten stehen dort.
- **19.12.:**
  - Die KI ist zunächst nur in einer geschlossenen Testgruppe, standardmäßig aus.
  - Anbieter und Budget werden erst nach den internen Prüfungen festgelegt.
  - Manueller Betrieb ohne KI ist der Standard.
- **Senioren-Ansicht (17.12.):** keine Telefonbestellung und keine Angehörigen-Funktion. Hilfe nur über den Support-Chat der App.

## 3. Nicht beschlossen

- **Nur Vorschläge oder Annahmen [V]** (Testkatalog 9.2): z. B. Fehlalarmquote 2 % und der Vorschlag 95 %/240 Fälle.
- **Vorläufige Richtung des Eigentümers, keine Entscheidung:**
  - EU-Verarbeitung bevorzugt. Anbieter außerhalb der EU sind nicht ausgeschlossen, aber gesondert zu prüfen.
  - Praxistest-Kandidaten: Mistral (EU-Endpunkt), OpenAI (EU-Datenresidenz), Claude über AWS Bedrock (derzeit vorgesehene Variante; keine Google-Cloud-Anfrage, solange die AWS-Antwort aussteht).
- **Offen [O]:**
  - D-9: Budget je Monat und Limit je Konto.
  - D-4: Gebühr im Code.
  - G-09.
  - Erkennungsraten des Datenschutzfilters.
  - Modell-IDs.
  - Ob und an wen die Anbieteranfragen versendet werden.
  - Voraussetzungen vor einem Versand: rechtlicher Geschäftsname und Anschrift, erreichbares Impressum, Antwortadresse und Zuständigkeit, Umsatzsteuerfrage.

## 4. Fahrplan für die KI

Die Reihenfolge ist fest. Für jede Stufe legt Claude vorher einen Arbeitsplan vor und fragt.

| Stufe | Inhalt | Stand |
|---|---|---|
| A | Prototyp „KI-Einverständnis“ | erledigt (17.12.) |
| B | Entscheidungen einholen (D-6, D-7, D-8, D-9, D-11, D-2) | D-8 (Anbietervergleich) in Arbeit, nicht entschieden; die anderen offen |
| C | Vorarbeit nur als Dokumente: Anbietervergleich, Kostenbremse, Liste für den Eigentümer, Testkatalog, Vorschlag für `VERSCHMELZEN.md` | Testkatalog und Anfragen fertig; der Rest offen |
| D | Verschmelzen nach `docs/VERSCHMELZEN.md` | Erst nach dem Codewort. Schritt 1 (Bereitschaftsprüfung) wäre heute **rot**: Anbieter, Vertrag, Schlüssel und Budget fehlen |

Beim Verschmelzen gilt:
- jeder Teil (a–e) als eigener PR, Merge nur mit Ja;
- jede Datenbank-Migration wird einzeln vorgelegt;
- kein Deploy, der Schalter `ASSISTANT_ENABLED` bleibt aus;
- keine Beispieldaten, Mock-Anbieter oder `/prototype/*`-Routen.

## 5. Jarvis (eigener Sprachassistent des Inhabers)

- [U] seit 19.12.: Konsolen-Seite `jarvis.html` mit Recht `stats.read` und Konsolen-Anmeldung, Sprachdienst ElevenLabs.
- Jarvis **liest nur** (Cockpit, Werbung) und ändert nichts. Er ist keine Kunden-KI.
- Ob `ELEVENLABS_API_KEY` auf Render gesetzt ist, ist [?]; ohne den Schlüssel funktioniert Jarvis nicht.
- Details: `jarvis/README.md`, `CLAUDE.md`.

## 6. Automatisierung heute

| Was | Stand |
|---|---|
| GitHub-Prüfungen (`.github/workflows/checks.yml`) | Bei jedem Push und PR: Backend-Tests und Typprüfung; App-Lint und -Typprüfung; Demo-Build [U]. Klicktests (`e2e/`) laufen **nicht** in GitHub, nur lokal durch Claude |
| Hintergrund-Jobs im Backend | z. B. tägliche Datenbank-Sicherung `db.backup` (lokal, 7 Tage), Löschen nie eingereichter Prüffotos nach 24 Stunden [U] |
| Deploy | Render mit `autoDeploy: false`. Nur von Hand und nur nach Freigabe des Eigentümers |
| Automatischer Merge | **Nicht erlaubt.** Die alte Regel „PRs automatisch mergen“ in `CLAUDE.md` und `UEBERGABE.md` gilt nicht mehr |

## 7. Zusammenarbeit ChatGPT – Claude – Eigentümer

- **Der Eigentümer entscheidet allein.** Vorschläge von ChatGPT oder Claude sind Vorschläge.
- **Claude** arbeitet im Repository: Code, Tests, Doku, Branches, Draft-PRs, jeweils nur mit Freigabe für den konkreten Schritt.
- **ChatGPT** prüft Diffs und Berichte und formuliert Aufträge an Claude für den Eigentümer.
- Gute Praxis aus den bisherigen Runden:
  - Diffs vollständig zeigen lassen;
  - Fassungen nummerieren;
  - jede Freigabe eng begrenzen („ausschließlich …“);
  - Git-Schritte (Commit, Push, PR, Merge, Deploy) einzeln freigeben.
- **Nie über den Chat:** Zugangsdaten, Schlüssel, Passwörter, 2FA-Codes. Schlüssel hinterlegt nur der Eigentümer selbst in Render.
