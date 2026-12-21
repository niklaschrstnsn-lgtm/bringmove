# BringMove – Offene Aufgaben (Claude und Eigentümer)

**Stand:** 21.12.2026. Zeichen wie in `MASTER_UEBERGABE_CHATGPT.md`.

Diese Liste hält fest, was Claude zuletzt erledigt hat, worauf Claude wartet und was nur der Eigentümer tun kann. Claude beginnt keine der vorbereiteten Aufgaben ohne ausdrückliche Freigabe des Eigentümers für den jeweiligen Schritt.

## 1. Letzter Arbeitsauftrag an Claude und sein Stand

| Auftrag | Stand |
|---|---|
| R-17 untersuchen und dauerhaft absichern (Freigabe A/B/C vom 21.12.) | erledigt: Draft-PR #126, Branch `fix/r17-auszahlungssperre`, Commits `5d1d746` (Übernahme von PR #115 mit gelösten Konflikten) und `13ecc93` (Echtgeld-Sperre) |
| Unabhängige Abschlussprüfung von PR #126 gegen `main` `d0537d2` | erledigt; Prüfbericht im Releaseplan Abschnitt 14.10 (Commit `2791cee`, PR #125) |
| Diese Übergabedokumentation | dieser Draft-PR |

**Danach wartet Claude auf Entscheidungen.** Es gibt keinen weiteren freigegebenen Auftrag.

## 2. Entscheidungen, auf die Claude wartet

| Nr. | Entscheidung | Hintergrund |
|---|---|---|
| D1 | **Merge von PR #126** (R-17) | P0 vor jedem Deploy. Aus Claudes Sicht spricht nichts dagegen. Merge nur nach ausdrücklichem Ja |
| D2 | **R-18 Fahreranzeige**: Vorschläge 1–4 aus Releaseplan 14.10 umsetzen? | Vorschlag [V]: Hinweis „Testphase – Auszahlungen sind derzeit nicht möglich. Dein Verdienst aus Testfahrten wird nicht ausgezahlt.“ Punkt 3 berührt die Zahlungslogik |
| D3 | Satz zur Echtgeld-Sperre in `docs/SECURITY.md` ergänzen, im selben PR #126 | Das Verfahren für gestörte Exporte nennt „von Hand ausgezahlt“, das bei geschlossener Sperre nicht mehr geht |
| D4 | PR #115 schließen (ersetzt durch #126) | Nicht schließen, bevor der Eigentümer entschieden hat |
| D5 | `main` auf GitHub schützen (R-19) | Nur über die Einstellungen des Eigentümers; Claude konnte den Schutz nicht prüfen (403) |
| D6 | Merge von PR #125 (Releaseplan) | Draft, enthält nur die Releaseplan-Datei |
| D7 | **Deploy-Freigabe** für den dann aktuellen `main` | Bleibt beim Eigentümer; Reihenfolge und Rückweg im Releaseplan Abschnitt 11 |
| D8 | R-15 SMS-Postausgang: Vorgehen | Ausdrücklich offen. Organisatorische Begrenzung [V]: nur das Inhaberkonto, `ADMIN_KEY` nicht benutzen, 2FA |
| D9 | S2 anstreben? (O-23) | – |
| D10 | Weitere offene PRs: #121 (Website-Stand), #118 (KI-Einverständnis), #117 (Löschregeln, Zählskript für den Altbestand) | Keiner ist für S1 zwingend. #117 hilft beim Zählen des Altbestands (E-05) |

## 3. Aufgaben, die nur der Eigentümer erledigen kann

| Nr. | Aufgabe | Warum |
|---|---|---|
| E-01 | SMS-Guthaben bei Brevo kaufen | Ohne SMS ist keine Registrierung möglich |
| E-02 | Render-Werte nach Releaseplan 11.1 und 11.4 setzen. **Keine SEPA-Werte** setzen. `PAYMENT_PROVIDER` gar nicht setzen oder `test` | Erst nach den Merges und zusammen mit der Deploy-Freigabe |
| E-03 | Vertrag zur Auftragsverarbeitung mit Brevo; Datenschutzhinweise für die Testteilnehmer | R-05 |
| E-04 | Impressum online prüfen | Rechtspflicht |
| E-05 | Altbestand an Prüffotos auf dem Server **nur lesend** zählen und Claude die Zahlen geben | R-03; Anleitung im Releaseplan 14.8. Ob der Render-Plan eine Shell hat, ist ungeprüft |
| E-06 | Zwei Handys, Testteilnehmer und Einladungscode (`BETA_CODE`) bereitstellen | Pilot-Drehbuch im Releaseplan Abschnitt 12 |
| E-07 | 2FA für den eigenen Konsolen-Zugang einschalten | R-15 |
| – | Vor dem Deploy Auszahlungen und Zahlungen auf dem Server nur lesend zählen | Die Sperre ändert keine Altdaten |
| – | Rechtliche und steuerliche Prüfung beauftragen | Vor S2/S3; Unterlage `docs/recht/ANWALTLICHE_GESAMTPRUEFUNG_BRINGMOVE.md` auf `wip/prototyp-ki-einverstaendnis` |
| – | Testgebiet in der Konsole aktivieren | Sonst kann niemand buchen |

## 4. Vorbereitete Aufgaben für Claude (erst nach Freigabe)

Alle Punkte sind nur Vorschläge [V] oder bekannte Lücken [O]. Keine ist freigegeben.

| Aufgabe | Bezug | Hinweis |
|---|---|---|
| Fahreranzeige in der Testphase (R-18) | D2 | Berührt die Zahlungslogik: vorher genaue Rückmeldung |
| Satz zur Sperre in `SECURITY.md` | D3 | Reine Doku |
| Gebühr im Code auf 8-%-Aufschlag umstellen (D-4) | Beschluss 17.12. | Berührt die Zahlungslogik: eigener PR mit Tests |
| Stellungnahmefrist fest auf 7 Tage | Beschluss 17.12. | Heute je Fall 1–90 Tage |
| Zahlungssperre T-14 bauen | Beschluss 20.12. | Echte Abbuchungen auch technisch sperren |
| Echtgeld-Sperre auf Marktplatz-Auszahlungen ausweiten (R-20) | vor S3 | – |
| R-15 technisch: Codes im SMS-Postausgang unkenntlich, Löschfrist | D8 | Nur nach Entscheidung; Zugriffsregel nicht eigenständig ändern |
| Codes gehasht speichern (R-07), sichere Zufallszahlen (R-08) | P1 | – |
| Externe Sicherung und Überwachung (R-06) | P1 | Braucht einen Dienst, also eine Entscheidung des Eigentümers |
| Veraltete Doku angleichen (R-14) | P2 | Z. B. `CLAUDE.md`: Regel „PRs automatisch mergen“ gilt nicht mehr |
| KI-Fahrplan Stufen B–D | `KI_AUTOMATISIERUNG.md` | Vorher Arbeitsplan vorlegen und fragen |

## 5. Konkrete nächste Schritte (empfohlene Reihenfolge)

1. Eigentümer prüft PR #126 und entscheidet über den Merge (D1), dazu D3 und D2.
2. Nach dem Merge: Claude prüft `main` vollständig (Backend-Tests, Typprüfung, Klicktests, Ablaufprüfung).
3. Eigentümer erledigt E-01, E-03, E-04, E-05, E-07 und die Zählung der Auszahlungen.
4. Eigentümer gibt den Deploy frei und setzt die Render-Werte (E-02) nach Checkliste 11.1 und 11.2.
5. Nach dem Deploy: Prüfung nach Releaseplan 11.2 auf dem Live-System.
6. Interner Pilot S1 nach dem Drehbuch im Releaseplan Abschnitt 12 (E-06).
7. Danach: R-15, R-06, D-4 und die KI-Stufen nach Freigabe.

**Ziel:** sicherer S1-Pilot bis 28.12.2026. Ob der Termin hält, hängt vor allem an D1, E-01, E-03, E-05 und am ersten Deploy auf Render.
