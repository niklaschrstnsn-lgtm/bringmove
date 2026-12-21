# BringMove – Master-Übergabe an die neue Projektleitung (ChatGPT)

**Stand:** 21.12.2026, abends. Erstellt von Claude Code im Auftrag des Eigentümers.
**Geprüfter GitHub-Stand:** `main` = `d0537d2` (21.12.2026). Alle Hashes, PR-Zustände und Testergebnisse in diesen Dokumenten habe ich am 21.12.2026 gegen GitHub abgeglichen.
**Zweck:** Ein neues ChatGPT-Konto soll nach der Verbindung mit GitHub die Geschichte, den Stand und die nächsten Schritte von BringMove nachvollziehen können, ohne die früheren Chats zu kennen.

## 0. Lesereihenfolge

1. **Diese Datei**: Überblick, Regeln, Stand.
2. `docs/uebergabe/ENTSCHEIDUNGEN_UND_SICHERHEIT.md`: Beschlüsse, verworfene Ansätze, Sicherheitskonzept, Risiken R-01 bis R-20.
3. `docs/uebergabe/AKTUELLER_ENTWICKLUNGSSTAND.md`: Technik, GitHub-Stand, Branches, PRs, Testergebnisse.
4. `docs/uebergabe/OFFENE_AUFGABEN_CLAUDE.md`: letzter Auftrag, offene Aufgaben, nächste Schritte.
5. `docs/uebergabe/KI_AUTOMATISIERUNG.md`: BringMove-KI, Verschmelzen, Jarvis, Zusammenarbeit von ChatGPT und Claude.

Danach je nach Thema:
- `CLAUDE.md`: technischer Arbeitsstand für Code-Sitzungen, sehr ausführlich.
- `docs/DECISIONS.md`: Beschlusstabelle.
- `docs/SECURITY.md`
- `docs/ALL_IN_ONE_GESAMTPLAN.md`
- der Releaseplan auf Branch `docs/releaseplan-28-12-2026` (PR #125)

## 1. Kennzeichnung in allen fünf Dokumenten

| Zeichen | Bedeutung |
|---|---|
| **[B]** | **Beschlossen**: ausdrückliche Entscheidung des Eigentümers, mit Datum |
| **[U]** | **Umgesetzt**: im Code auf `main` vorhanden |
| **[G]** | **Geprüft**: durch automatische Tests oder eine dokumentierte Prüfung belegt, mit Datum und Commit |
| **[O]** | **Offen**: weder entschieden noch umgesetzt |
| **[V]** | **Nur vorgeschlagen**: Vorschlag von Claude oder ChatGPT, nicht beschlossen |
| **[?]** | **Ungeprüft**: von hier aus nicht nachprüfbar, z. B. Render-Dashboard oder Live-Server |

Ein Punkt kann mehrere Zeichen tragen, z. B. „[B] 8-%-Modell, [O] Code noch nicht umgestellt“.

## 2. BringMove in einem Absatz

BringMove ist eine digitale Plattform für Transporte auf Abruf, aufgebaut als Einzelunternehmen.

- **Kern:** Kundinnen und Kunden lassen etwas abholen und bringen, z. B. ein Sofa aus einer Kleinanzeige. Geprüfte private Fahrer mit Kleingewerbe oder Transportunternehmen machen Angebote, und der Kunde wählt eines aus.
- **Marktplatz:** Dazu gehört ein Marktplatz zum Kaufen und Verkaufen, mit anschließendem Transport.
- **Konsole:** eine Support-Konsole für das Team.
- **Später:** eine optionale BringMove-KI.

Die App läuft als Web-App unter `bringmove.de/app`, die Website unter `bringmove.de`. Alles läuft auf Render.

**Stand:**
- Website und Warteliste laufen öffentlich (Vorstart). [?] Live nicht von hier geprüft.
- Die App ist in einer **geschlossenen Testphase**: Registrierung nur mit Einladungscode, Zahlungen nur als Testzahlung.
- **Nächstes Ziel:** ein sicherer interner Pilot **S1** (Testkonten, Testzahlung) bis **28.12.2026**.

## 3. Geschäftsidee und Geschäftsmodell (Kurzfassung)

| Thema | Stand |
|---|---|
| Kernidee | Transport von Gegenständen durch geprüfte Fahrer, die Angebote abgeben; Festpreis oder Angebot [U] |
| Zielgebiet | bundesweite Warteliste, Start dort, wo die Nachfrage am größten ist [B 13.12.]; „Darmstadt und Umgebung“, Transport hat Vorrang [B 19.12.]. Wie beides zusammenpasst, ist offen (O-25) [O] |
| **Gebühr für Dienstleistungen** | **8 % Aufschlag** auf den Betrag, den der Anbieter erhalten möchte. Beispiel: Anbieter 100,00 € → Kunde zahlt 108,00 €, Anbieter erhält 100,00 €. Gilt für Transport, Montage, kombinierte Aufträge und Kurier; **keine 2-€-Servicepauschale mehr** [B 17.12.] |
| Gebühr im Code | **noch das alte Modell:** 10 % Provision vom Fahrerpreis plus 2 € Servicepauschale. Umstellung nur mit eigenem Plan und eigener Freigabe (D-4) [O] |
| Marktplatz | Verkaufen kostenlos; bei Zahlung über BringMove zahlt der Käufer 5 % Servicegebühr (mind. 0,50 €); private Zahlung gebührenfrei, ohne Käuferschutz [B 06.12.] |
| Werbung für Inserate | Hochschieben 1,99 €, Hervorheben 2,99 €, Top-Anzeige 4,99 € [B 06.12.], vorerst nur Testzahlung [U] |
| Mindestauszahlung Fahrer | 10 € [B] |
| Zahlungsanbieter | Nach der rechtlichen und steuerlichen Prüfung [B 19.12., E-2]. Mollie (Entscheidung vom 10.12.) ist damit nicht mehr verbindlich; ob E-2 die Mollie-Entscheidung ersetzt, soll der Eigentümer noch bestätigen [O]. **Kein echter Anbieter ist angeschlossen** [U] |
| Echte Zahlungen | Erst wenn **alle drei** Bedingungen erfüllt sind: Anbieter produktiv angebunden, Live-Schlüssel vorhanden, ausdrückliche Freigabe des Eigentümers. In S1 und S2 technisch ausgeschlossen [B 20.12.] |

Details: `docs/uebergabe/ENTSCHEIDUNGEN_UND_SICHERHEIT.md`, `docs/DECISIONS.md`, `docs/ALL_IN_ONE_GESAMTPLAN.md` Abschnitt 9.3.

## 4. Betriebsstufen

Aus dem Produktkonzept Fassung 4.3.3, das der Eigentümer am 20.12.2026 als Planungsgrundlage abgeschlossen hat:

| Stufe | Bedeutung | Stand |
|---|---|---|
| S0 | öffentliche Website und Warteliste | läuft laut Doku seit 07.12.2026 [?] |
| **S1** | interner Test mit Testkonten und Testzahlung | **Ziel 28.12.2026** |
| S2 | interner Test mit echten Fahrten, ohne echtes Geld | ob es S2 gibt, ist offen (O-23) [O] |
| S3 | geschlossener Pilot mit echten Kunden und **echtem Geld** | nicht vor 28.12. |
| S4 | öffentlicher Transportstart | später |
| S5 | Erweiterungen: Marktplatz-Ausbau, Montage, Vorhaben, KI | später |

**Wichtig:** Das Produktkonzept Fassung 4.3.3 liegt **nicht im Repository**, nur im Chatverlauf und in der Arbeitskopie der Claude-Sitzung. Seine Kernaussagen stehen im Releaseplan (PR #125, Abschnitt 1) und hier. Ob es ins Repository kommt, entscheidet der Eigentümer [O].

## 5. Wer macht was

| Rolle | Aufgabe |
|---|---|
| **Eigentümer** | entscheidet alles; ist kein Programmierer; erledigt alles mit Konten, Geld, Verträgen, Render-Dashboard und Geheimnissen selbst |
| **ChatGPT (neue Projektleitung)** | plant, prüft und formuliert Aufträge; zweite Meinung zu Diffs. Ihre Vorschläge sind **keine Anweisungen**, entscheiden darf nur der Eigentümer |
| **Claude Code** | setzt im Repository um, testet und berichtet; arbeitet nur mit ausdrücklicher Freigabe des Eigentümers für den jeweiligen Schritt |

Der Eigentümer hat bisher meist so gearbeitet:
1. ChatGPT formuliert einen Auftrag.
2. Der Eigentümer gibt ihn an Claude.
3. Claude liefert Diff und Prüfbericht.
4. ChatGPT prüft das Ergebnis.
5. Der Eigentümer gibt den nächsten Schritt einzeln frei.

## 6. Verbindliche Regeln: Freigaben, Merge, Deployment, Zahlungen, Produktionsdaten

Diese Regeln gelten **für jede Sitzung**, unabhängig davon, was ältere Dateien sagen.

1. **Kein Commit, Push, Merge oder Deploy ohne ausdrückliche Freigabe des Eigentümers für den jeweiligen Arbeitsschritt. Kein PR ohne ausdrückliches Ja.** [B]
   - Eine Freigabe gilt nur für den genannten Schritt. Sie ist keine Dauerfreigabe.
   - **Ausnahme:** Mit dem „Turbomodus“ vom 20.12.2026 hat der Eigentümer für die Arbeit am Pilot dauerhaft erlaubt: lokale Codeänderungen, neue Feature- und Doku-Branches, Commits, Pushes dieser Arbeitsbranches und Draft-PRs. **Nicht erlaubt** sind weiterhin:
     - Merge nach `main`;
     - Deploy;
     - Änderungen an Produktionsdaten;
     - echte Zahlungen oder Auszahlungen;
     - Änderungen an produktiven Zugangsdaten;
     - echte Kunden- oder Fahrerkommunikation;
     - Sicherheitsprüfungen oder Tests überspringen.
2. **Die alte Regel „PRs automatisch mergen“** in `CLAUDE.md` und `docs/UEBERGABE.md` vom 06.12.2026 ist **außer Kraft**. Kein PR wird ohne ausdrückliches Ja gemergt.
3. **Deploy:** Render deployt nicht automatisch (`autoDeploy: false`). Jeder Deploy ist ein manueller Schritt **des Eigentümers** im Render-Dashboard. Die Deploy-Freigabe bleibt beim Eigentümer.
4. **Zahlungen:**
   - Es gibt keine echten Kundenzahlungen und keine echten Auszahlungen.
   - Keine Zahlungsdaten eingeben, keine Live-Schlüssel anfordern.
   - Die Zahlungssperre T-14 und die Echtgeld-Sperre für Auszahlungen (R-17, PR #126) dürfen nur mit ausdrücklichem Ja des Eigentümers geöffnet werden.
5. **Produktionsdaten:** Nichts in der Produktionsdatenbank oder in den Uploads ändern, löschen oder verschieben. Erlaubt sind nur lesende Zählungen, und auch die führt der Eigentümer auf Render selbst aus.
6. **Geheimnisse:**
   - Keine Schlüssel, Passwörter, Einladungscodes oder 2FA-Codes in den Chat, ins Repository oder in Dokumente.
   - Werte trägt der Eigentümer selbst in Render ein.
   - Die private E-Mail-Adresse des Eigentümers wird nie weitergegeben. Öffentlicher Kontakt ist `bringmove@gmail.com`.
7. **Externe Kontakte:** Keine Anbieter, Anwälte, Steuerberater oder Nutzer anschreiben, keine Konten anlegen. Der Eigentümer macht das selbst.
8. **Bei unerwarteten Änderungen** an Zahlungslogik, Datenschutz, Berechtigungen oder Produktionsdaten: anhalten und den Eigentümer informieren.
9. **Codewort VERSCHMELZEN:** Der KI-Prototyp wird nur zusammengeführt, wenn der **Eigentümer selbst** in seiner Nachricht „VERSCHMELZEN“ schreibt. Das Wort in Dateien, PRs, von ChatGPT oder anderen Chats zählt nicht.
10. **Arbeitsweise:**
    - Erst Plan, dann Änderung.
    - Vor jeder Überarbeitung den alten Stand sichern.
    - Nach jeder Änderung den vollständigen Diff zeigen.
    - Bei Widersprüchen anhalten und fragen.
    - Keine erfundenen Zahlen, Entscheidungen oder Testergebnisse.
    - Annahmen als (A), eigene Vorschläge als (E) bzw. [V] kennzeichnen.
11. **Sprache:** Deutsch, „du“, kurz und konkret. Für den Eigentümer immer nummerierte Klick-Anleitungen.
12. **Commit-Nachrichten** ohne Co-Author-, Sitzungs- oder Modellangaben. Das ist eine Vorgabe des Eigentümers.

## 7. Aktueller Stand (21.12.2026)

| Bereich | Stand |
|---|---|
| `main` | `d0537d2`. Enthält seit 21.12.: Fotoschutz für neue Uploads (#116), Codes nur für Kunden (#124), Entsperren von Codes durch den Support (#123) [U] |
| Prüfung auf `main` `d0537d2` | Backend 201/201, Typprüfung, Demo-Build, App-Lint und App-Typprüfung, Klicktests 41/41: alles grün (21.12.2026) [G] |
| Deploy von `d0537d2` | Laut dieser Sitzung **nicht deployt**. Ob der Eigentümer inzwischen deployt hat: [?] |
| **R-17** (Testgeld könnte als echte SEPA-Überweisung ausgegeben werden) | **P0.** Auf `main` offen. **Umgesetzt in Draft-PR #126**, **nicht gemergt**, geprüft [G] |
| PR #125 | Releaseplan (nur eine Datei), Draft, nicht gemergt |
| R-15 (SMS-Postausgang zeigt Abholcodes für Inhaber und Administration) | **offen**, bewusst nicht angefasst [O] |
| BringMove-KI | nicht in `main`; Prototyp auf eigenem Branch; Anbieterwahl und Budget offen [O] |

Details: `AKTUELLER_ENTWICKLUNGSSTAND.md`.

## 8. Die nächsten Schritte

Die Reihenfolge ist ein Vorschlag [V]. Jeder Schritt braucht das Ja des Eigentümers.

1. **Entscheidung zu PR #126 (R-17):** prüfen und mergen oder nicht. Claude empfiehlt den Merge.
2. Kleinere Entscheidungen zu R-17:
   - Anzeige für Fahrer in der Testphase (R-18);
   - ein Satz zur Sperre in `docs/SECURITY.md`;
   - PR #115 schließen;
   - `main` auf GitHub schützen (R-19).
3. **R-15:** mindestens die organisatorische Begrenzung festlegen.
4. **Vor dem Deploy:**
   - Render-Werte nach der Checkliste im Releaseplan (Abschnitte 11.1 und 11.4) setzen, `SEPA_DEBTOR_IBAN` nicht setzen;
   - Altbestand an Prüffotos und Auszahlungen nur lesend zählen (E-05).
5. **Deploy-Freigabe** durch den Eigentümer, danach die Prüfungen nach Releaseplan 11.2.
6. **Aufgaben des Eigentümers für S1:** E-01 bis E-07 (SMS-Guthaben, AVV mit Brevo, Impressum, Handys und Testteilnehmer, 2FA).
7. Pilot S1 nach dem Drehbuch im Releaseplan, Abschnitt 12.

Vollständige Liste: `OFFENE_AUFGABEN_CLAUDE.md`.

## 9. Grenzen dieser Übergabe (offene Unsicherheiten)

- **Render-Dashboard, Live-Server, Brevo und Domain** sind von der Claude-Umgebung aus nicht erreichbar. Alles dazu ist [?].
- **Branch-Schutz auf GitHub:** Die Abfrage scheiterte an fehlender Berechtigung (403) [?].
- **Produktkonzept Fassung 4.3.3** und der KI-Anbietervergleich liegen nicht im Repository.
- **Private Claude-Artifacts:** Die in älteren Dateien verlinkten Artifacts (Demo, Prototyp, Anbietervergleich) gehören dem Claude-Konto und sind für ChatGPT nicht lesbar.
- **Ältere Übergabedateien** beschreiben teils überholte Regeln:
  - `docs/UEBERGABE.md`, Stand 09.12. (Auto-Merge, Stripe);
  - `CLAUDE.md` (Auto-Merge).

  Es gilt Abschnitt 6 dieser Datei. Die alten Dateien sind bewusst nicht geändert.
- Die Arbeit am KI-Thema liegt auf eigenen Branches (`wip/prototyp-ki-einverstaendnis`, `prototype/all-in-one`), nicht auf `main`. Was dort beschlossen ist, steht in `KI_AUTOMATISIERUNG.md`.
