# Verbesserungsplan Prototyp „BringMove All-in-One“ (Entwurf, 16.12.2026)

**Status:** Grundlage sind die offenen Punkte in `docs/PROTOTYP_ALL_IN_ONE.md`. Reihenfolge laut Entscheidung des Eigentümers (16.12.2026): 1 Simulationskennzeichnung · 2 Datenschutz/KI-Zustimmung · 3 technische Trennung vom Anmeldemodul + Tests · 4 Matching und zweite Runde · 5 Buchungsabläufe/Storno/Ersatz/Teilerstattung · 6 Seniorenfreundlichkeit. **Umgesetzt: 1, 2, 3; 4a gebaut und zur Prüfung vorgelegt** (Entscheidungen vom 17.12.2026: 3 je Runde, höchstens 2 Runden, zweite Runde sofort oder nach 30 Minuten, keine Mindestpunktzahl, anonyme Kundensicht, verspätete Angebote bis zur Buchung, Zustimmung vor jeder Einladung, Gewichtung als Annahme). **4b nicht begonnen** – erst nach eigener Freigabe. **Seit 17.12.2026:** Führende Planungsgrundlage ist `docs/ALL_IN_ONE_GESAMTPLAN.md`. Laut Entscheidung des Eigentümers wird der Prototyp parallel zum Transport-Start fertiggestellt: B (Montage-Wahl „Fahrer mit Aufbauhilfe“ oder „eigener Monteur“, Servicepauschale einmal je Projekt nur mit Transport), C (Phase 4b), danach Phase 5 und 6 – jeder Schritt mit eigenem Plan und eigener Freigabe. Stand in der Tabelle „Offene Punkte“. Die Abschnitte unten sind nach Themen geordnet, nicht nach dieser Reihenfolge.

## Rahmen für die gesamte Umsetzung
- Änderungen nur in Prototyp-Dateien (`app/src/prototype/`, seit Phase 3 `app/src/prototype-root/` statt `app/src/app/prototype/`, `e2e/tests/prototype/`, `demo/build-prototype.mjs`, Prototyp-Doku). Einzige freigegebene Ausnahme: eine Schalter-Zeile in `app/app.config.ts` (Phase 3, C1), ohne Schalter wirkungslos.
- Kein Eingriff in Backend, Zahlungen, Rollen, Migrationen, Tabellen, APIs oder die reguläre App.
- Kein Merge, kein Deployment.
- **Keine Gebührenentscheidung.** Gebühren außerhalb des Transports bleiben als „Annahme – nicht beschlossen“ gekennzeichnet; Stornoregeln ebenso.
- Jede Phase einzeln freigeben. Danach: Lint, Typprüfung, Prototyp-Tests, reguläre Tests (Backend, Demo-Bundle, Klicktests aller Rollen), Push auf `prototype/all-in-one`, das Artifact nur auf Nachfrage aktualisieren.

Größe: **S** = wenige Texte bzw. eine Stelle · **M** = ein Ablauf mit Tests · **L** = neuer Ablauf über mehrere Ansichten.

---

## Phase 1 – Ehrliche Kennzeichnung (S1, S2, S3, Z2) · Größe S
| Nr. | Änderung | Test |
|---|---|---|
| S1 | Jedes Angebot im Projekt trägt ein Etikett: „Simuliert (automatisch)“ oder „Test – von dir als Anbieter abgegeben“. Kein Angebot ohne Etikett. | Klicktest: Angebot in der Anbieter-Rolle abgeben → Etikett beim Projekt sichtbar |
| S2 | Erfolgsmeldung: „Die Anfrage ist im simulierten Anbieterbereich angekommen. Es wurde niemand benachrichtigt.“ | Text im Klicktest prüfen |
| S3 | „N Beispiel-Fahrer passen zu deinem Zeitfenster (simuliert)“; der Tag kommt aus der Angabe der Kundin („heute“/„morgen“), auch im Plantext. | Regeltest: Tag „Morgen“ → kein „heute“ im Text |
| Z2 | Jede Belegkarte bekommt oben den Vermerk „Testbeleg – keine Zahlung, kein Vertrag“. | Klicktest nach Buchung |

## Phase 2 – Datenschutz-Transparenz (D1, D2, D4, D5; D3 als Frage) · Größe M
| Nr. | Änderung | Test |
|---|---|---|
| D1 | Vor der ersten Nutzung von Mikrofon oder Claude erscheint eine kurze Karte in einfacher Sprache: was übertragen wird, wohin, und „Nur ohne KI weiter“ (dann übernehmen die festen Regeln). Die Wahl bleibt gespeichert und ist im Menü änderbar. Neben dem Mikrofon steht dauerhaft die Quelle. | Klicktest mit Test-Ersatz für `window.claude`: Karte erscheint, „Ohne KI“ → kein Aufruf |
| D2 | Ein Sprach-Schalter für den ganzen Prototyp (Menü + Senior-Ansicht zeigen denselben Wert); ist er aus, sind alle Mikrofone ausgeblendet. | Klicktest: Schalter aus → kein Mikrofon auf Start und im Assistenten |
| D4 | Datensparsamkeit: An Claude gehen nur die Angaben, die zum Einordnen nötig sind. Adresse und Grußkartentext werden als „angegeben“ markiert statt im Wortlaut gesendet. Vorlesen nennt keine Adresse. | Test mit Test-Ersatz: der gesendete Text enthält keine Adresse und keinen Grußtext |
| D5 | Hinweis im Menü, was im Browser liegt; die Daten verfallen automatisch nach einer Frist (**Vorschlag 7 Tage – deine Entscheidung**). | Regeltest: abgelaufener Zustand wird verworfen |
| D3 | Nicht per Code lösbar. Frage an Anthropic bzw. in der Dokumentation der Diktierfunktion klären; bis dahin bleibt der Hinweis „Verarbeitung durch den Sprachdienst, Speicherung dort unbekannt“. | – |

## Phase 3 – Matching korrekt machen (M1, M2, M3, B1) · Größe M
| Nr. | Änderung | Test |
|---|---|---|
| M1 | Zweite Welle wie im Regeltext: nach 30 Minuten (simulierte Uhr mit Knopf „30 Minuten später“) **oder** wenn alle geantwortet haben, jeweils bei weniger als 2 Angeboten. **Alternative:** nur den Regeltext an das heutige Verhalten anpassen. | Regeltest: Ein Eingeladener schweigt → nach 30 Minuten kommt die zweite Welle |
| M2 | Vor jeder neuen Welle werden die Anbieter neu geprüft (Pause, Kapazität, Tageslimit), und jede Einladung zählt zum Tageslimit. | Regeltest: Anbieter am Limit wird in Welle 2 nicht eingeladen |
| M3 | Gewichtung bleibt, wird aber in der Ansicht als „Annahme, vor dem Start festzulegen“ gekennzeichnet und in der Doku begründet. | – |
| B1 | Bekommt ein Teil nach allen Wellen kein Angebot, sieht die Kundin das klar und wählt selbst: „Erneut suchen (anderer Tag)“, „Diesen Teil weglassen“ oder „Später entscheiden“. Der Rest bleibt buchbar. | Klicktest: alle Monteure sagen ab → Teil weglassen → Buchung nur für Kauf und Transport |

## Phase 4 – Nach der Buchung (Z1, B2, Z3, Z5) · Größe L, der größte Block
Grundsatz: Jeder Teil ist ein eigener Vertrag, also auch eine eigene Stornierung und Erstattung. Nichts geschieht ohne ausdrückliche Bestätigung der Kundin.

| Nr. | Ablauf | Test |
|---|---|---|
| Z1a | **Kundin storniert einen Teil** (z. B. nur den Aufbau). Anzeige: welcher Vertrag endet, welcher Betrag zurückkommt, was mit abhängigen Teilen passiert (ohne Transport kein Aufbau). Stornoregel = **Platzhalter „Annahme – nicht beschlossen“**, keine Stornogebühr festgelegt. | Klicktest: Aufbau stornieren → Transport bleibt, Beleg zeigt Erstattung (Test) |
| Z1b | **Anbieter sagt nach der Buchung ab** (simuliert, z. B. Monteur krank). Kundin wird informiert; BringMove sucht nach denselben Regeln Ersatz; der Ersatz ist **erst nach ihrer Bestätigung** gebucht, bei anderem Preis mit Vergleich alt/neu. Ohne Ersatz: Erstattung dieses Teils. | Klicktest: Absage → Ersatzangebot → Kundin bestätigt → neuer Vertrag, alter beendet |
| Z1c | **Teilerstattung** bei einem gemeldeten Problem (z. B. Kratzer): Kundin meldet, Anbieter stimmt zu oder Team entscheidet (simuliert); Betrag nur für diesen Teil. | Regeltest: Erstattung ≤ Teilbetrag, andere Teile unverändert |
| B2 | **Fahrer- oder Monteurwechsel auf Wunsch** = Stornierung dieses Teils + neue Suche (Z1a + Z1b), ein Ablauf statt Sonderweg. | in Z1-Tests enthalten |
| Z3 | Der Kauf-Teil bekommt Status (reserviert → bezahlt (Test) → übergeben) und einen eigenen Testbeleg. | Klicktest |
| Z5 | Schalter „Störfall simulieren“ (Absage, Verspätung, Problem), damit die Abläufe oben vorführbar sind. Standard aus. | Klicktest |

## Phase 5 – Verständlich für ältere Menschen (B3) · Größe M
- Mindestschrift 14 pt in Kunden-Ansichten (Anbieter-Ansichten mindestens 13 pt).
- Begriffe ersetzen: „Welle“ → „Runde“; „Matching“ → „passende Anbieter finden“; „Servicepauschale“ mit kurzer Erklärung beim ersten Auftreten.
- Weniger Etiketten gleichzeitig: Status oben, Details aufklappbar.
- Prüfung: Screenshots 390 × 844 und Desktop, Browser-Zoom 200 %, Screenreader-Bezeichnungen.

## Phase 6 – Technik und Tests (T1, T2, T3) · Größe M
| Nr. | Änderung |
|---|---|
| T1 | Prototyp nutzt nur Bausteine ohne Anmeldemodul (z. B. eigene schlanke Kopie von `Logo`/`Sheet` im Prototyp-Ordner); Test: das gebaute Prototyp-Paket enthält keinen `/me`-Aufruf. |
| T2 | Festhalten: Der Branch wird **nicht** in `main` gemergt. Eine spätere Anbindung geht nur über den in Plan v3 beschriebenen Weg (eigene Endpunkte, eigener Bau). |
| T3 | Klicktests mit einem Test-Ersatz für `window.claude` (`sample`, `dictation`, `tts`): prüfen, was gesendet wird (D4), dass ohne Zustimmung nichts gesendet wird (D1) und dass „Ablehnen“ respektiert wird. Dazu Tests für Strecken-Fahrer, zweite Welle und Senior-Ansicht. |

---

## Entscheidungen, die ich vor der Umsetzung von dir brauche
1. **Montagegebühr (Z4):** Wie soll der Prototyp sie zeigen, solange nichts beschlossen ist?
   a) Monteurpreis ohne Gebühr, Gebühr als eigene Zeile „BringMove-Gebühr: noch nicht festgelegt“ (ohne Betrag) – **mein Vorschlag**;
   b) eigene Zeile mit Beispielbetrag, deutlich „Annahme, nicht beschlossen“;
   c) gar keine Gebühr anzeigen.
2. **Stornoregeln (Z1):** nur Platzhalter ohne Beträge (**Vorschlag**) oder Beispielregeln als Annahme?
3. **Zweite Welle (M1):** Verhalten an den Text anpassen (simulierte Uhr, **Vorschlag**) oder Text an das Verhalten?
4. **Speicherfrist im Browser (D5):** 7 Tage, eine andere Frist oder nur der Hinweis?
5. **KI standardmäßig:** Claude erst nach Zustimmung in der Karte (**Vorschlag**) oder wie heute direkt?
6. **Reihenfolge:** Vorschlag 1 → 2 → 3 → 6 → 4 → 5 (erst Ehrlichkeit und Datenschutz, dann Korrektheit, dann der große Ablauf).
