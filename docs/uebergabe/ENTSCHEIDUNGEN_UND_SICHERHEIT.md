# BringMove – Entscheidungen und Sicherheit

**Stand:** 21.12.2026. Zeichen wie in `MASTER_UEBERGABE_CHATGPT.md`, Abschnitt 1:
- [B] beschlossen;
- [U] umgesetzt auf `main`;
- [G] geprüft;
- [O] offen;
- [V] nur vorgeschlagen;
- [?] ungeprüft.

Die vollständige Beschlusstabelle steht in `docs/DECISIONS.md`. Diese Datei fasst sie zusammen und ergänzt Beschlüsse, die nur im Produktkonzept 4.3.3, in den KI-Unterlagen oder in Chat-Freigaben stehen. Die Quelle steht jeweils dabei. **Entscheidungen trifft nur der Eigentümer.** Wo „CEO“ oder „App-Chat“ als Entscheider steht, hat damals eine Claude-Sitzung mit Übertragung des Eigentümers entschieden.

## 1. Geltende Beschlüsse nach Thema

### 1.1 Grundsätze und Reihenfolge

| Datum | Beschluss | Quelle |
|---|---|---|
| 01.12. | Erst die App vollständig bauen; Anbindungen an Drittanbieter und Rechtliches erst am Ende | DECISIONS |
| 06.12. | Masterplan: Kauf-, Verkaufs- und Transportplattform; Transport zuerst | DECISIONS, `docs/MASTERPLAN.md` |
| 06.12. | Schnellstart als **Web-App** auf Render | CLAUDE.md |
| 06.12. | Keine Testkonten, kein Seed, keine erfundenen Daten in App und Demo | CLAUDE.md |
| 06.12., bestätigt 17.12. und 19.12. | Keine Mehrfachrollen je Konto vor dem tatsächlichen Transportstart | DECISIONS |
| 13.12. | Bundesweite Warteliste; Start dort, wo die meisten sind | CLAUDE.md |
| 17.12. | Gesamtplan All-in-One (`docs/ALL_IN_ONE_GESAMTPLAN.md`) führend; spätere Beschlüsse gehen vor | Produktkonzept 4.3.3 |
| 19.12. | E-1 bis E-4: 8-%-Aufschlag; Zahlungsanbieter offen; keine Merges ohne Ja; neue Phasenfolge 1–10 als **Planungsgrundlage, keine Freigabe zur Umsetzung** | Produktkonzept 4.3.3 |
| 19.12. | Darmstadt und Umgebung; Transport hat Vorrang; das Gesamtprodukt wird vollständig geplant; manueller Betrieb ohne KI | Produktkonzept 4.3.3 |
| 19.12. | SQLite im Pilot, mit externer Sicherung und Wiederherstellungstests | Produktkonzept 4.3.3 |
| 20.12. | Produktkonzept Fassung 4.3.3 als Planungsgrundlage abgeschlossen; keine weiteren Verbesserungsrunden | Chat-Freigabe |
| laufend | Kein Commit, Push, Merge oder Deploy ohne ausdrückliche Freigabe für den jeweiligen Schritt; kein PR ohne ausdrückliches Ja | Chat, KI-Übergabe, Produktkonzept |

### 1.2 Gebühren und Geld

| Datum | Beschluss | Umsetzung |
|---|---|---|
| 17.12. | **8 % Aufschlag** auf den gewünschten Auszahlungsbetrag des Anbieters (Anbieter 100,00 € → Kunde 108,00 €). Gilt für Transport, Montage, kombinierte Aufträge und Kurier; **keine Servicepauschale mehr**. Ausgenommen ist der Warenverkauf über den Marktplatz | [O] Code rechnet noch 10 % und 2 € (D-4) |
| 06.12. | Marktplatz: Käufer zahlt bei Zahlung über BringMove 5 % (mind. 0,50 €), Verkäufer erhält den vollen Preis; private Zahlung gebührenfrei | [U] im Testmodus |
| 06.12. / 07.12. | Werbepreise für Inserate und Erstattungsregeln dazu | [U] im Testmodus |
| vor 11/2026 | Mindestauszahlung 10 € | [U] |
| 16.12. | Erstattungen nach **Plan A**: Verantwortung je Erstattung, Standard „ungeklärt“; Rückforderung an Fahrer nur nach Prüfung, Stellungnahme und Widerspruchsmöglichkeit; keine stille Verrechnung; nie ein negativer Kontostand | [U] [G] |
| 17.12. | Stellungnahmefrist **7 Kalendertage** | [O] technisch noch je Fall 1–90 Tage |
| 17.12. | Auszahlungsschutz Variante B, SEPA-Prüfregel immer aktiv, Mollie-Testkennzeichen, Verhältnis zu Plan A, eigener SEPA-Exportschlüssel (fünf Zeilen in DECISIONS) | [U] nur in PR #126, nicht auf `main` |
| 19.12. | Zahlungsanbieter erst nach rechtlicher und steuerlicher Prüfung (E-2) | [O] kein Anbieter angebunden |
| 20.12. | **Echte Abbuchungen** erst, wenn **alle drei** Bedingungen erfüllt sind: Anbieter produktiv angebunden, Live-Schlüssel vorhanden, ausdrückliche Freigabe. Sandbox-Schlüssel nur für Tests. In S1 und S2 echte Zahlungen technisch ausgeschlossen. Zahlungssperre T-14 standardmäßig aktiv | [U] heute nur dadurch, dass kein Anbieter angebunden ist; die bewusste Sperre T-14 ist noch nicht gebaut [O] |
| 21.12. | **R-17 als P0:** Testgeld darf nie zu einer echten Auszahlung führen; die Sperre muss serverseitig und unabhängig von Render greifen. Blockierte Auszahlungen nie von Hand „ausgezahlt“ | [U] nur in PR #126 [G] |

### 1.3 Sicherheit und Datenschutz

| Datum | Beschluss | Umsetzung |
|---|---|---|
| 30.11. | Support-Konsole getrennt von der App; Rollen Inhaber > Administration > Support > Nur lesen; Audit jeder schreibenden Aktion; `/api/admin/*` nur für Inhaber und Administration | [U] [G] |
| 08.12. | Kunden bestätigen nur die Handynummer; Fahrer und Unternehmen werden **manuell** geprüft; private Fahrer brauchen Kleingewerbe und Versicherung (Selbstauskunft) | [U] |
| 17.12. | Fotoschutz nur für **neue** Uploads; Altbestand wird ohne Freigabe weder verschoben noch gelöscht | [U] seit 21.12. (#116) |
| 20.12. | Support darf eine Code-Sperre aufheben (Recht `orders.manage` ab Support); neuer Abholcode nicht per SMS, der Kunde gibt ihn weiter; Entsperren nur mit persönlichem Konto, nicht mit dem Admin-Schlüssel | [U] [G] (#123) |
| 20.12. | Mitarbeiter sehen über die API **keine** Abhol- und Übergabecodes (R-01) | [U] [G] (#124) |
| 21.12. | **R-15 bleibt ausdrücklich offen.** Nicht als erledigt markieren, die Zugriffsregel nicht eigenständig ändern | – |

### 1.4 KI

Die Details stehen in `KI_AUTOMATISIERUNG.md`.

| Datum | Beschluss |
|---|---|
| 16.12. | Codewort **VERSCHMELZEN**: Der KI-Prototyp kommt nur nach dem Codewort des Eigentümers in die App; die KI ist ein freiwilliger Zusatz und bucht oder zahlt nie |
| 17.12. | KI bucht und schreibt nur mit Einverständnis (D-1): Buchen immer per eigenem Tipp, jede Nachricht einzeln freigegeben, Geld, Sperren und Streitfälle bleiben beim Menschen |
| 17.12. und 18.12. | Regeln des KI-Testkatalogs (Fassung 12, Abschnitt 9.1): Sicherheitsvorprüfung vor **jedem** Modellaufruf; ein Treffer führt zu keinem Modellaufruf, sondern zu einem internen Supportfall; Freigabe der Vorprüfung nur bei 100 % im Prüfsatz; höchstens ein offener Supportfall je Gespräch und Kriterium |
| 19.12. | KI standardmäßig aus, zuerst nur in einer geschlossenen Testgruppe; Anbieter und Budget erst nach den internen Prüfungen |

### 1.5 Produkt

| Datum | Beschluss |
|---|---|
| 06.12. | Kein Höchstwert für den Warenwert (Haftung in den AGB mit dem Anwalt klären) |
| 17.12. | Montage: **entweder** Fahrer mit Aufbauhilfe **oder** eigenständiger Monteur, nie beides gleichzeitig |
| 10.12. | Mollie als Zahlungsanbieter. Laut Produktkonzept 4.3.3 durch E-2 (19.12.) ersetzt; die Bestätigung durch den Eigentümer steht aus [O] |

## 2. Verworfene oder abgelöste Ansätze

| Ansatz | Abgelöst durch | Wann |
|---|---|---|
| 10 % Provision vom Fahrerpreis | 8-%-Aufschlag | 17.12. |
| 2 € Servicepauschale, auch „einmal je Projekt“ | 8-%-Aufschlag, keine Pauschale | 17.12. |
| Warenwert höchstens 100 € | keine Obergrenze | 06.12. |
| Stripe als Zahlungsanbieter | Stripe hat abgelehnt → Mollie (10.12.) → Anbieter offen (E-2, 19.12.) | 10.12. / 19.12. |
| **PRs automatisch mergen** (CLAUDE.md, UEBERGABE.md vom 06.12.) | Kein Merge ohne ausdrückliches Ja | spätestens 17.12. |
| Pilot nur in Darmstadt | bundesweite Warteliste (13.12.); dann „Darmstadt und Umgebung“, Transport zuerst (19.12.). Das Verhältnis ist offen (O-25) | 13.12. / 19.12. |
| Empfehlungsprogramm „Freunde werben Freunde“ | entfernt (#111); PR #103 geschlossen, nicht gemergt | 17.12. |
| Senioren-Ansicht mit Angehörigen oder Telefonbestellung | „alles über die App“ (#109) | 17.12. |
| Beispiel-Inserate, Beispiel-Bewertungen, öffentliche Testkonten | bewusst nicht umgesetzt (keine Fake-Daten) | 09.12. |
| Meta-Pixel und Tracking | kein Tracking; Auswertung nur über die Konsole „Werbung“ | 11.12. |
| Leere `SEPA_DEBTOR_IBAN` als Schutz | nur Übergangssicherung; dauerhaft die Sperre im Code (PR #126) | 21.12. |

## 3. Sicherheitskonzept (Ist-Zustand auf `main`)

- **Anmeldung:**
  - Tokens mit serverseitiger Sitzungstabelle.
  - App-Login nach 10 Fehlversuchen in 15 Minuten gesperrt.
  - Konsole nach 5 Fehlversuchen für 15 Minuten gesperrt.
  - Konsole mit 2FA (TOTP) und Passkeys [U].
- **Rollen:** In der Konsole hat jede Rolle nur die nötigen Rechte. Support sieht Telefonnummern nur maskiert. `/api/admin/*` nur für Inhaber, Administration und den `ADMIN_KEY` [U] [G].
- **Audit:** jede schreibende Mitarbeiteraktion und jede Ansicht eines Profils [U].
- **Codes:**
  - Abhol- und Übergabecode nur für den Kunden [U] [G].
  - Sperre nach Fehlversuchen, Entsperren nur durch Support mit persönlichem Konto, alles mit Audit [U] [G].
  - Codes liegen im Klartext in der Datenbank (R-07).
- **Prüfunterlagen:** Neue Uploads liegen privat, die Ausgabe gibt es nur in der Konsole mit Recht `documents.read`. Nie eingereichte Fotos werden nach 24 Stunden gelöscht, bei Kontolöschung ebenfalls [U] [G]. Altbestand offen (R-03).
- **IBAN:** verschlüsselt gespeichert (`PAYOUT_ENCRYPTION_KEY`), in Listen nur maskiert [U].
- **Zahlungen:** nur Testzahlung; kein echter Anbieter [U]. Die Zahlungssperre T-14 fehlt noch [O]. Die Echtgeld-Sperre für Auszahlungen gibt es nur in PR #126.
- **Webserver:**
  - strenge CSP;
  - die Konsole hat eigene Header;
  - das Mikrofon ist nur für Jarvis freigegeben [U].
- **Drosselung:** Limits für Nachrichten, Uploads, Inserate und Registrierung über `ratelimit.ts` [U].
- **Sicherung:** täglich lokal auf derselben Festplatte (`db.backup`, 7 Tage). **Keine externe Sicherung**, keine Überwachung (R-06) [O].
- **Branch-Schutz auf GitHub:** [?] (R-19).

## 4. Risiken

| Nr. | Risiko | Priorität | Stand |
|---|---|---|---|
| R-01 | Codes für alle Mitarbeiter lesbar | – | **erledigt** (#124, 21.12.) [G] |
| R-02 | Ausweisfoto vor dem Absenden öffentlich; Fotos bleiben nach Kontolöschung | – | **erledigt für neue Uploads** (#116); wirksam erst nach dem Deploy |
| R-03 | Altbestand echter Prüffotos unbekannt, alte Dateien öffentlich abrufbar, wenn jemand den Link kennt | P0 vor S1 | [O] Zählung E-05 durch den Eigentümer (Anleitung im Releaseplan 14.8; Skript in PR #117) |
| R-04 | Falsche Anzeige nach einem neuen Abholcode | – | **erledigt** (#123) |
| R-05 | Brevo verarbeitet personenbezogene Daten, Status des AVV unbekannt | P0 | [O] E-03 |
| R-06 | Keine externe Sicherung, keine Überwachung | P1 | [O] |
| R-07 | Codes im Klartext; `SECURITY.md` beschreibt das falsch | P1 | [O] |
| R-08 | Erstcodes per `Math.random` | P1 | [O] |
| R-09 | Übrige Fotos ohne Anmeldung abrufbar (Links nicht erratbar) | P2 | [O] |
| R-10 | Keine Löschfristen für Fälle, Chats, Fotos, Audit | P1, mit Anwalt | [O] |
| R-11 | `PAYMENT_PROVIDER=mollie` verhält sich widersprüchlich | P1 | [O] |
| R-12 | Ungedrosselte Audit-Einträge bei abgelehnten Entsperr-Versuchen | P2 | [O] |
| R-13 | OpenStreetMap-Kacheln ohne eigenen Kartendienst | P2 | [O] |
| R-14 | Veraltete Doku (`PROJECT_STATUS.md`, `CLAUDE.md` zu Mollie und Auto-Merge) | P2 | [O] |
| **R-15** | **SMS-Postausgang** `/api/admin/sms` speichert jede SMS mit vollem Text, darunter Abholcodes an Verkäufer und Bestätigungscodes. Lesbar für Inhaber, Administration und den `ADMIN_KEY`, nicht für Support und Nur lesen (getestet) | P1 | **[O] ausdrücklich offen.** Empfehlung [V] im Releaseplan 14.8: organisatorisch nur das Inhaberkonto, kein Konto mit Rolle Administration, `ADMIN_KEY` nicht benutzen, 2FA; technisch später Codes im gespeicherten Text unkenntlich machen, Route abschalten, Löschfrist |
| R-16 | `PAYMENT_PROVIDER` als leerer Wert: kein Hinweis „Testmodus“ im Log | P1 | [O]; Render-Wert nicht setzen oder `test` |
| **R-17** | Testgeld-Verdienste werden als echte SEPA-Datei ausgegeben, sobald die SEPA-IBAN gesetzt ist | **P0 vor dem Deploy** | auf `main` offen; **umgesetzt in Draft-PR #126**, geprüft, nicht gemergt. Bis dahin: `SEPA_DEBTOR_IBAN` nicht setzen |
| R-18 | Fahreranzeige in der Testphase missverständlich („Auszahlungen ab … möglich“); die Sperre ist nicht sichtbar | P1 | [O]; Vorschlag [V] im Releaseplan 14.10 |
| R-19 | Die Echtgeld-Sperre öffnet nur eine Codeänderung; ob `main` geschützt ist, ist ungeprüft | P1 | [?]; Eigentümer prüft die GitHub-Einstellungen |
| R-20 | Die Echtgeld-Sperre erfasst Marktplatz-Auszahlungen an Verkäufer (`sellerpay.ts`) nicht; heute gibt es dort keinen echten Weg | P1 vor S3 | [O] |

Zusätzlich gilt: Wer Zugriff auf den Server oder die Datenbank hat, kann Daten direkt ändern. Dagegen hilft keine Sperre im Code.

## 5. Rechtliche Prüfaufträge (Auswahl, nichts davon erledigt)

- Anwaltliche Gesamtprüfung: Unterlage `docs/recht/ANWALTLICHE_GESAMTPRUEFUNG_BRINGMOVE.md` auf Branch `wip/prototyp-ki-einverstaendnis`. Sie ist **keine rechtliche Freigabe**.
- AGB und Datenschutz der App sind nur Entwürfe (gleicher Branch, `docs/recht/`).
- Offen sind:
  - die Vermittlerrolle (L-1a, L-1b);
  - die Versicherung;
  - Haftung und Warenwert;
  - DSA, P2B und DAC7;
  - die Umsatzsteuer auf den 8-%-Aufschlag;
  - die Fahrerbedingungen mit der 7-Tage-Frist;
  - der AVV mit Brevo;
  - die KI (L-6).
- Vollständige Liste: Produktkonzept 4.3.3, Abschnitt 13.3 (nicht im Repo) und `docs/LEGAL_CHECKLIST.md`.
