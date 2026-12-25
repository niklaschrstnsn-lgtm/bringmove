# BringMove: langfristige Produktstrategie

**Fassung 2 vom 25.12.2026. Status: Vorschlag, nicht beschlossen.** Der Eigentümer hat zugestimmt, diese Fassung als Entwurf abzulegen. Das ist keine Freigabe zum Bauen, Einschalten oder Veröffentlichen. Jeder Schritt braucht ein eigenes Ja.

**Diese Strategie ersetzt weder `docs/ROADMAP.md` noch `docs/ALL_IN_ONE_GESAMTPLAN.md`.** Alle Abweichungen stehen in Abschnitt 11.

Grundlage: Code und Beschlüsse auf `main` (Commit `5f9fffa`) sowie der Entwurf in PR #217.

## 1. Ziel

BringMove wird eine starke lokale Plattform, die Transport, Marktplatz, Gruppen, Geschäfte und später einen gemeinsamen lokalen Feed verbindet. Der eigene Vorteil: Aus einem Fund wird direkt eine Lieferung.

**Wir denken groß und fangen kontrolliert in Darmstadt an.**

## 2. Stand der Bereiche

| Bereich | Technisch | Noch zu entwickeln | Rechtlich zu prüfen | Vom Eigentümer zu entscheiden |
|---|---|---|---|---|
| **Transport** | vorhanden, nur mit Zugangscode | Fehler aus echten Tests | AGB, privat bis 250 € im Kalenderjahr | Öffnung |
| **Webseiten für Geschäfte** | live | – | – | – |
| **Laden-Profile und Abos** | vorhanden, nur für Vorschau-Konten | – | Abo-Bedingungen | Preise, Start |
| **Marktplatz** | vorhanden, in der App ausgeblendet | Freigabe für Testkonten, Artikel teilen | Datenschutz, Regeln, Privatverkauf | Teststart |
| **Gruppen** | vorhanden, ausgeschaltet; Fotos und Suche in PR #217 | Hinweis auf neue Beiträge | Datenschutz, Regeln, ab 18 | Start, Auswahl |
| **„In deiner Nähe“** | Quellen vorhanden | die Liste selbst | Kennzeichnung von Werbung | Start |
| **Private Nachrichten, Blockieren, Veranstaltungen** | fehlt | alles | Jugendschutz | später |

## 3. Ablauf

| Phase | Inhalt |
|---|---|
| **A: Vorbereiten** | SMS testen, Kuriere prüfen, erste Transporte mit Bekannten, Voraussetzungen aus Abschnitt 4 erfüllen |
| **B: Marktplatz-Test** | vier Wochen, eingeladene Privatpersonen in Darmstadt |
| **Auswertung** | etwa eine Woche: Was wurde genutzt, was gemeldet, was fehlte? |
| **C: Gruppen** | ein bis zwei Gruppen, nach Entscheidung des Eigentümers |
| **D: Darmstadt öffnen** | Transport und Marktplatz für alle in Darmstadt |
| **E: Ausbau** | „In deiner Nähe“, Blockieren, private Nachrichten, eigene Gruppen |
| **F: Einnahmen** | Abos, Werbeplätze, eventuell Gebühren |

**Gruppen starten nicht gleichzeitig mit dem Marktplatz.** Sie kommen erst nach Test und Auswertung. Eine frühere Öffnung braucht eine eigene Entscheidung des Eigentümers. Jede Gruppe startet mit einem festen Betreuer und echten ersten Beiträgen.

Geschäfte werden in allen Phasen weiter gewonnen.

## 4. Marktplatz-Test

### Verbindliche Voraussetzungen
1. Nur freigegebene Konten haben Zugang, **auch auf dem Server**. Heute ist der Marktplatz nur in der App versteckt (`marketLive()`), die Schnittstellen unter `/api/market` sind offen.
2. Die Datenschutzerklärung der App nennt den Marktplatz. Bisher kommt er dort nicht vor.
3. Die Nutzungsregeln stehen, und der Text zum Privatverkauf ist geprüft.
4. Moderation und Vertretung sind besetzt (Abschnitt 5).
5. Geprüfte Kuriere sind bereit.
6. Der ganze Ablauf vom Inserat bis zur Lieferung wurde auf echten Handys getestet.

**Nicht im Test:** Händler, Boosts und Bezahlung über BringMove. Käufer und Verkäufer bezahlen sich direkt.

### Testziele, keine Voraussetzungen

| Ziel | Startwert |
|---|---|
| Testpersonen | 20 bis 30 |
| Artikel zu Beginn | 30 |
| Inserate insgesamt | 50 |
| Verkäufe | 10 |
| Lieferungen daraus | 3 |

Die Werte sind geschätzt. Sie werden nach zwei Wochen und am Ende anhand der tatsächlichen Nutzung überprüft. Werden sie verfehlt, stoppt der Test nicht automatisch. Der Eigentümer entscheidet über Weiterführen, Ändern oder Beenden.

## 5. Moderation im Test

### Was die Technik schon macht
- Eindeutig verbotene Artikel werden abgelehnt.
- Unklare Artikel und Texte mit Kontaktdaten warten auf die Prüfung durch das Team.
- Nach drei Meldungen verschiedener angemeldeter Nutzer verschwindet ein Inserat bis zur Prüfung.
- Nach drei gesperrten Nachrichten mit Kontaktdaten wird der Chat für den Absender gesperrt und dem Team gemeldet.
- In der Konsole lassen sich Inserate freigeben und entfernen und Konten sperren. Inserate gesperrter Konten sind nicht mehr sichtbar.

**Was fehlt:** eine automatische Nachricht an das Team bei neuen Meldungen. Sie sind bisher nur in der Konsole sichtbar. Eine kurze E-Mail sollte vor dem Test dazukommen.

### Vorgehen

| Fall | Erste Reaktion | Vorgehen |
|---|---|---|
| **Rot:** Betrug, Bedrohung, gefährliche oder verbotene Ware | noch am selben Tag, möglichst in 2 Stunden | Inserat ausblenden, Belege sichern, Konto bei begründetem Verdacht sperren, Betroffene informieren |
| **Gelb:** falsche Angaben, Streit, unklarer Artikel | in 24 Stunden | beide Seiten fragen, dann entscheiden |
| **Grün:** doppelt, falsche Kategorie | in 48 Stunden | korrigieren lassen oder entfernen |

### Regeln
- Über Kontosperren entscheidet immer ein Mensch, mit Begründung und Möglichkeit zum Widerspruch.
- Bei Betrug werden Geschädigte an Polizei und Bank verwiesen. BringMove hat das Geld bei Direktzahlung nicht und kann es nicht erstatten.
- Bei Gefahr gilt 110 oder 112.

**Der Test startet nur, wenn** zweimal täglich jemand in die Konsole schaut, auch am Wochenende, und eine benannte Vertretung mit eigenem Zugang bereitsteht.

**Er wird pausiert,** wenn ein roter Fall länger als einen Tag offen bleibt oder sich Betrugsfälle häufen.

## 6. Mitteilungen in der Android-App

Mitteilungen sind in der Android-App möglich, und das meiste ist gebaut. Es fehlt vor allem die Einrichtung.

| Technisch vorhanden | Noch nicht eingerichtet | Noch zu entwickeln |
|---|---|---|
| Abfrage der Erlaubnis | Firebase-Projekt für Android | Abmelden beendet Mitteilungen auf dem Handy |
| Versand vom Server, auch dringend | Expo-Projekt mit Projekt-ID (`extra.eas.projectId` ist leer) | Einschalt-Hinweis und Status in der App, bisher nur im Browser |
| Foto, Knöpfe und Öffnen der richtigen Seite | Firebase-Schlüssel bei Expo hinterlegt | Prüfung, ob Google die Mitteilung angenommen hat |
| Entfernen ungültiger Geräte beim Versand | neue App-Datei mit diesen Angaben | Test auf echten Handys |

- **Play Store:** nicht nötig. Testpersonen müssen aber die neue App-Datei installieren.
- **Kosten:** [Expo berechnet für den Versand nichts](https://docs.expo.dev/push-notifications/faq/). Firebase ist für Mitteilungen nach heutigem Stand kostenlos, das wird beim Einrichten geprüft. Anleitung: [Expo, Schlüssel für Android](https://docs.expo.dev/push-notifications/fcm-credentials/).
- **Datenschutz:** Google und Expo müssen als Dienste in der Datenschutzerklärung stehen.
- **Geheimnisse:** Der private Firebase-Schlüssel gehört nie ins Repo.
- **Bis dahin:** Nutzer der Android-App bekommen ungelesene Meldungen gesammelt per E-Mail, höchstens alle drei Stunden. Für schnelle Absprachen reicht das nicht.

**Empfehlung:** in Phase A einrichten. Keine Pflicht für den Teststart, die Browser-App bleibt als Übergang.

## 7. Startseite „In deiner Nähe“

| Schritt | Inhalt |
|---|---|
| Heute | Transport anfragen, laufende Aufträge |
| Phase B | eine Reihe mit bis zu sechs neuen Artikeln |
| Phase C | Neuigkeiten gefolgter Geschäfte, Beiträge aus eigenen Gruppen |
| Phase E | gemeinsame Liste mit lokalen Empfehlungen und gekennzeichneter Werbung |

Transport bleibt oben. Leere Reihen werden ausgeblendet. Die untere Leiste bleibt im Test unverändert. Die Liste liest aus den vorhandenen Bereichen, es entsteht kein zweites System für Beiträge.

## 8. Warum Menschen wiederkommen

| Grund | Stand | Wann nötig |
|---|---|---|
| Treffer für gespeicherte Suchen | vorhanden | zum Marktplatz-Test |
| Chat, Angebote, Auftragsstatus | vorhanden | zum Start |
| Neuigkeiten gefolgter Geschäfte | vorhanden | mit den Geschäften |
| Artikel teilen, zum Beispiel per WhatsApp | fehlt | zum Marktplatz-Test |
| Antworten auf eigene Gruppenbeiträge | vorhanden | mit den Gruppen |
| Zusammenfassung neuer Gruppenbeiträge, höchstens einmal am Tag | fehlt | später |
| Lokale Empfehlungen | fehlt | später |

Es gibt keine künstlichen Erinnerungen wie „Du warst lange nicht da“.

## 9. Empfehlungsalgorithmus

1. **Jetzt, feste Regeln:** eigener Umkreis, Neuestes zuerst, höchstens zwei Einträge nacheinander vom selben Absender, Ausgeblendetes bleibt weg. Unter jedem Eintrag steht, warum er erscheint.
2. **Danach:** freiwillig gewählte Interessen, wenn täglich deutlich mehr Neues erscheint, als jemand ansehen kann.
3. **Langfristig:** eigene Empfehlungen, sobald genug echte Nutzung vorliegt. Abschaltbar, erklärt und nach Prüfung des Datenschutzes.

Keine KI und keine künstliche Personalisierung, solange echte Nutzungsdaten fehlen. Sensible Merkmale werden nie verwendet. Werbung ist immer gekennzeichnet und verändert die normale Reihenfolge nie.

## 10. Gebühren

**Es bleibt bei 0 € und Direktzahlung** (Beschluss vom 24.12.2026, `docs/DIREKT_BEZAHLEN.md`). Dieser Plan ändert daran nichts.

Welches Modell später gilt, ist eine **offene Eigentümerentscheidung**. In den Dokumenten stehen zwei ältere Modelle: 8 % Aufschlag für den Kunden (17.12.2026) sowie 2,99 € plus 8 % Abzug beim Kurier (22.12.2026, im Code abgeschaltet). Der Plan bevorzugt keines davon.

## 11. Abweichungen von bestehenden Dokumenten

| Bestehend | Dieser Vorschlag | Folge |
|---|---|---|
| **Roadmap:** erst Transport startfähig, dann Marktplatz | kleiner Marktplatz-Test während der Transport-Vorbereitung | eigener Beschluss nötig |
| **Roadmap:** Marktplatz mit echter Plattformzahlung und Händlern | Test nur privat und mit Direktzahlung | beides bleibt für später |
| **Roadmap:** danach Shops, Dienstleistungen, KI | Gruppen kommen dazu, vor dem weiteren Ausbau | in der Reihenfolge bisher nicht vorgesehen |
| **Gesamtplan:** Transport mit Mollie live, dann gemeinsames Fundament und Montage | Marktplatz und Gruppen vor Fundament und Montage | Reihenfolge weicht ab |
| **Gesamtplan:** Läden erst in Phase 6 | Webseiten für Geschäfte sind schon live | durch den Beschluss vom 24.12.2026 entstanden |
| **Gesamtplan:** Gruppen und Feed kommen nicht vor | beide sind Teil des Ziels | Ergänzung nötig |
| **Gesamtplan:** 8 % Aufschlag | 0 €, später offen | im Gesamtplan steht noch der ältere Stand |
| **Beschluss vom 21.12.2026:** Marktplatz vorerst aus | Öffnung nur für Testkonten | eigener Beschluss nötig |
| **Gruppen-Beschluss vom 25.12.2026:** acht Startgruppen | ein bis zwei Gruppen | Auswahl nötig |

**Unverändert:** Darmstadt als Pilot, Transport als Kern, KI erst nach dem Codewort des Eigentümers.

## 12. Größte Risiken

1. Die Moderation bleibt an einer Person hängen.
2. Der Test wirkt leer oder findet keine Kuriere.
3. Direktzahlung schützt nicht vor Betrug.
4. Zu viele Baustellen laufen gleichzeitig.

## 13. Offene Entscheidungen

1. Wer vertritt den Eigentümer bei der Moderation?
2. Wer wird zum Test eingeladen?
3. Welche Gruppe kommt nach der Auswertung zuerst?
4. Wer prüft Datenschutz und Regeln rechtlich?
5. Bleiben Videos vorerst weg? Angenommen: ja.
6. Welches Gebührenmodell gilt später?

## 14. Empfehlung

Zuerst die Vertretung klären. Danach die Sperre auf dem Server, die E-Mail bei Meldungen und die Android-Mitteilungen angehen, jedes mit eigener Freigabe.
