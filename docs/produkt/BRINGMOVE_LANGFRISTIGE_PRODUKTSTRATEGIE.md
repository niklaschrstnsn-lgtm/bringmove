# BringMove: langfristige Produktstrategie

**Status: Entwurf vom 25.12.2026, vom Eigentümer noch nicht beschlossen.** Dieser Plan ändert keine Entscheidung und ist keine Freigabe zum Bauen. Jeder Schritt braucht ein eigenes Ja des Eigentümers. Die verbindliche Reihenfolge in `docs/ROADMAP.md` (21.12.2026) und der Gesamtplan `docs/ALL_IN_ONE_GESAMTPLAN.md` gelten weiter.

Grundlage: Code auf `main` (Commit `7d2e243`) und die Entwürfe in den offenen PRs. Zeichen: ✅ gebaut und live · 🔒 gebaut, aber ausgeschaltet · 📝 als Entwurf fertig · ❌ fehlt.

## 1. Kurzfassung

- **Ziel:** eine lokale Plattform für Transport, Marktplatz, Gemeinschaft und Geschäfte. „Menschen verbinden. Dinge bewegen.“
- **Der Vorteil von BringMove** ist der Weg vom Fund zur Haustür: Ein Artikel, ein Laden oder ein Beitrag führt direkt zu einer Transportanfrage.
- **Marktplatz und Gruppen sind weitgehend gebaut.** Was fehlt, sind Nutzer.
- **Empfohlene Reihenfolge:** Transport und Geschäfte in Darmstadt → Marktplatz → wenige Gruppen → kleine Startseite mit Neuem → Werbung ausbauen.
- **Kein großer Social Feed am Anfang.** Er braucht täglich viele Beiträge. Er kommt erst, wenn Gruppen, Läden und Markt genug davon liefern.
- **Die nächste Phase beginnt erst, wenn die Zahlen der vorigen stimmen** (Abschnitt 6).

## 2. Bestandsaufnahme

| Bereich | Was es gibt | Stand | Was fehlt |
|---|---|---|---|
| **Transport** | Anfrage, Angebote, Buchung, Abholcode, Übergabe-Code, Live-Standort, Bewertung, Transportarten Auto, Lastenrad, Rad, zu Fuß, Teams für Unternehmen | 🔒 für Kunden und Kuriere nur mit Zugangscode | echte Aufträge, geprüfte AGB, Test durch fremde Nutzer |
| **Geschäfte: Webseite** | kostenlose Seite je Geschäft, Design je Branche, Besucherzahlen | ✅ offen für Geschäfte | erste echte Geschäfte |
| **Geschäfte: Profil und Abo** | Artikel, Aktionen, Reservierung, Neuigkeiten an Follower, Werbeplätze, Statistik, Filialen | 🔒 nur Vorschau-Konten | Preisentscheidung, Freigabe für alle |
| **Marktplatz** | Kaufen, verkaufen, verschenken, Gesuche, Suche, Filter, Umkreis, Suchaufträge, Merkliste, Chat, Verkäuferprofil, Transport aus Kauf | 🔒 in der App ausgeblendet, kein Schalter für den Live-Betrieb | Schalter, Prüfung der Regeln, Entscheidung |
| **Gruppen** | acht Startgruppen, Beiträge, Antworten, Rollen, Melden | 🔒 `GROUPS` aus | Admins, Ergänzung der Datenschutzerklärung |
| **Gruppen, Schritt 1** | Titelbilder, Suche, Fotos, Gesuche, Verschenken, „Gefällt mir“ | 📝 PR #217 | Freigabe |
| **Private Nachrichten, Blockieren** | – | ❌ | alles; Voraussetzung für private Nachrichten |
| **Eigene Gruppen, Veranstaltungen** | – | ❌ | alles |
| **Beiträge außerhalb von Gruppen, Videos, Personen folgen** | – | ❌ | alles |
| **Werbung** | Hochschieben, Hervorheben, Top-Anzeige im Marktplatz; Werbeplätze für Läden, immer als „Anzeige“ | 🔒 mit den Bereichen | Zahlungsweg |
| **Prüfen und Melden** | Meldungen mit Ampel, Sperren, Wortlisten, Filter für Kontaktdaten, Support-Konsole | ✅ | Menschen, die prüfen |

### Was sich überschneidet
1. **Verschenken und Gesuche** gibt es im Marktplatz und künftig auch in Gruppen. Gefahr: doppelte Suche, zwei Regelwerke.
2. **Neuigkeiten von Läden** und **Gruppenbeiträge** wären im Feed dasselbe, liegen aber in getrennten Tabellen (`shop_posts`, `community_posts`).
3. **Folgen** gibt es zweimal: beim Laden-Profil (`shop_follows`) und bei der Webseite (`local_follows`).
4. **Laden-Profil und Webseite** beschreiben dasselbe Geschäft.

**Empfehlung:** Beiträge und Artikel nicht zusammenlegen. Eine gemeinsame Startseite liest aus allen Quellen, jede Quelle behält ihre eigenen Regeln. Ein Gesuch oder Geschenk in der Gruppe bekommt später den Knopf „Auch im Marktplatz zeigen“.

## 3. Widersprüche zwischen Vision und Projektstand

| Thema | Vision | Heute | Was zu entscheiden ist |
|---|---|---|---|
| **Gebühr** | 8 % auf den Wunschbetrag des Kuriers, zahlt der Kunde zusätzlich | Beschluss vom 17.12., am 21.12. zuerst bestätigt, danach ersetzt: seit 22.12. 2,99 € plus 8 % **Abzug** beim Kurier. Seit 24.12. gilt vorerst **0 €** und Direktzahlung | welches Modell gilt, wenn Gebühren wieder eingeführt werden |
| **Navigation** | Start · Gruppen · Erstellen · Markt · Profil | Start · Aufträge · Anfragen · Nachrichten · Profil | siehe Abschnitt 4 |
| **Reihenfolge** | vier Bereiche gleichberechtigt | Transport → Marktplatz → Shops → Dienstleistungen → KI | ob Gruppen vor oder nach den Shops kommen |
| **Marktplatz** | Kernbereich | „vorerst aus“ (21.12.) | wann er öffnet |
| **Boosts für Private** | vorgesehen | gebaut, aber es gibt keinen Zahlungsanbieter für echte Zahlungen | wie Private bezahlen |
| **Abos** | Unternehmen zahlen für mehr Funktionen | Tarife gebaut, Zahlung per Überweisung vorbereitet | Preise und Start |

## 4. Navigation

**Vorschlag, solange Transport das Hauptgeschäft ist:** Die heutige Leiste bleibt. „Entdecken“ kommt auf die Startseite.

| Zeitpunkt | Leiste |
|---|---|
| Phase 1 | Start · Aufträge · **Anfragen** · Nachrichten · Profil (wie heute) |
| Phase 2, Marktplatz offen | Start · Markt · **Erstellen** · Nachrichten · Profil |
| Phase 4, Gruppen lebendig | Start · Markt · **Erstellen** · Gruppen · Profil, Nachrichten oben rechts neben der Glocke |

Regeln dafür:
- **„Transport anfragen“ steht immer an erster Stelle** im Erstellen-Fenster und auf der Startseite.
- **Laufende Aufträge** stehen immer ganz oben auf der Startseite, sobald es welche gibt. Erst dann darf „Aufträge“ aus der Leiste.
- Kuriere und Geschäfte behalten ihre eigenen Leisten.
- Die Ansicht „Einfach & groß“ bekommt keinen Feed und keine Gruppen.

[OFFEN] Der Wechsel in Phase 2 ändert eine Entscheidung vom 21.12.2026 („Aufträge darf nicht verschwinden“) und braucht ein eigenes Ja.

## 5. Startseite mit Neuem: „In deiner Nähe“

Kein endloser Feed, sondern eine kurze Liste mit höchstens 20 Einträgen aus Markt, Läden und den eigenen Gruppen.

**Sortierung in dieser Reihenfolge, ohne KI:**
1. Nur Inhalte aus dem gewählten Umkreis und den eigenen Gruppen.
2. Neueste zuerst.
3. Höchstens zwei Einträge hintereinander vom selben Absender.
4. Was die Person ausgeblendet oder gemeldet hat, erscheint nicht mehr.

**Grundsätze**
- Unter jedem Eintrag steht kurz der Grund, zum Beispiel „Neu in Bessungen“ oder „Du folgst Blumen Müller“.
- Umschalter „Nur Neueste“ ohne jede weitere Regel.
- „Gefällt mir“ verändert die Reihenfolge am Anfang nicht. So lohnen sich gekaufte oder verabredete Klicks nicht.
- Anzeigen haben einen festen Platz, höchstens eine auf zehn Einträge, und tragen immer das Wort „Anzeige“. Sie verschieben nichts anderes.
- Alter, Geschlecht, Gesundheit, Religion, Herkunft, politische Meinung und Zahlungsverhalten werden nie für die Sortierung verwendet.
- Interessen gibt die Person freiwillig selbst an. Es entsteht kein verstecktes Profil.

Erweitert wird erst, wenn täglich mehr als 20 neue Einträge im Umkreis zusammenkommen.

## 6. Phasen

Aufwand für Programmierung und Tests durch Claude Code, grob nach den bisherigen Umbauten geschätzt: **S** = unter einer Stunde, **M** = einige Stunden, **L** = ein Tag oder mehr. Die Kalenderzeit hängt fast nur von echten Nutzern, Freigaben und Anwalt ab.

### Phase 1: Darmstadt zum Laufen bringen (jetzt)
**Ziel:** beweisen, dass Menschen BringMove wirklich brauchen.

| Aufgabe | Wer | Aufwand |
|---|---|---|
| Registrierung mit echter SMS durch fremde Personen testen | Eigentümer | – |
| Geschäfte in Darmstadt persönlich ansprechen | Eigentümer | – |
| AGB und Datenschutz prüfen lassen | Eigentümer, Anwalt | – |
| Fehler aus den ersten echten Registrierungen beheben | Claude Code | S bis M |
| App für Kunden und Kuriere in Darmstadt öffnen | Eigentümer entscheidet | S |

**Weiter erst, wenn:** 10 Geschäfte eine fertige Seite haben **und** 20 echte Transporte abgeschlossen sind.
**Datenbank:** keine Änderung.

### Phase 2: Marktplatz öffnen
**Kleinste sinnvolle Fassung:** verkaufen, verschenken, suchen, Chat, „Liefern lassen“ an jedem Artikel. Bezahlt wird direkt untereinander.
**Nicht dabei:** Käuferschutz, Bezahlung über BringMove, Boosts, Versand.

| Aufgabe | Aufwand |
|---|---|
| Schalter für den Live-Betrieb, zuerst nur Darmstadt | S |
| Alle Marktplatz-Seiten im heutigen Design durchgehen | M |
| Knopf „Liefern lassen“ mit Richtwert direkt am Artikel | S |
| Navigation nach Abschnitt 4 | M |
| Hinweise zu Betrug und verbotenen Artikeln, Meldungen in der Konsole prüfen | S |

**Weiter erst, wenn:** 100 aktive Inserate in Darmstadt **und** mindestens jeder zehnte Transport aus dem Marktplatz kommt.
**Datenbank:** voraussichtlich keine Änderung.

### Phase 3: wenige Gruppen
**Kleinste sinnvolle Fassung:** zwei oder drei Gruppen, zum Beispiel „Zu verschenken Darmstadt“ und die TU Darmstadt, mit Fotos und je einem festen Admin.
**Nicht dabei:** eigene Gruppen von Nutzern, private Nachrichten, Veranstaltungen.

| Aufgabe | Aufwand |
|---|---|
| Entwurf PR #217 prüfen und übernehmen | S |
| Übrige Startgruppen ausblenden | S |
| Knopf „Transport anfragen“ an Gesuchen und Geschenken | S |
| Datenschutzerklärung ergänzen (Eigentümer, Anwalt) | – |

**Weiter erst, wenn:** in zwei Gruppen über vier Wochen fast täglich jemand schreibt.
**Datenbank:** die neuen Tabellen aus PR #217.

### Phase 4: „In deiner Nähe“ und mehr Gemeinschaft

| Aufgabe | Aufwand |
|---|---|
| Startseite mit Neuem nach Abschnitt 5 | M |
| Blockieren von Personen, danach private Nachrichten | L |
| Eigene Gruppen, zuerst nur nach Prüfung durch das Team | M |
| Veranstaltungen in Gruppen | M |
| „Auch im Marktplatz zeigen“ | S |

**Datenbank:** neue Tabellen für Blockierungen, ausgeblendete Einträge, freiwillige Interessen und Veranstaltungen. Bestehende Tabellen bleiben unverändert.

### Phase 5: Einnahmen ausbauen
1. Abos für Geschäfte öffnen, sobald sie eigene Besucherzahlen sehen.
2. Werbeplätze für Geschäfte in der Liste „In deiner Nähe“.
3. Boosts für Private, erst mit einem echten Zahlungsanbieter.

**Aufwand:** M. Die Funktionen gibt es größtenteils, offen sind Zahlung und Rechnungen.

### Bewusst zurückgestellt
- **Videos:** hohe Kosten für Speicher und Datenverkehr, schwer zu prüfen.
- **Freie Beiträge und Personen folgen:** erst prüfen, wenn Phase 4 gut läuft.
- **Selbst lernende Sortierung und KI:** kein Bedarf bei wenigen Beiträgen. KI bleibt außerdem an das Codewort des Eigentümers gebunden.
- **Logistikpartner:** erst mit regelmäßigen Aufträgen von Geschäften.

## 7. Technik

| Frage | Empfehlung |
|---|---|
| Datenbank | SQLite reicht für Darmstadt. Wechsel erst bei mehreren Servern oder spürbar langsamen Antworten |
| Fotos | bleiben auf dem Server. Vor Phase 3 Speicherplatz und Datensicherung prüfen |
| Startseite | eine Schnittstelle, die vorhandene Tabellen liest. Kein zweites System für Beiträge |
| Schalter | jeder neue Bereich startet ausgeschaltet und lässt sich ohne Datenverlust wieder ausschalten |
| Migrationen | nur neue Tabellen am Ende der Liste, nichts Bestehendes ändern |
| Neue Dienste | keine kostenpflichtigen Dienste in Phase 1 bis 4 geplant |

## 8. Sicherheit, Recht und Datenschutz

Diese Punkte ersetzen keine Rechtsberatung.

- **Regeln für Plattformen (DSA):** Kleine Unternehmen sind von einem Teil der Zusatzpflichten ausgenommen ([Art. 19](https://dejure.org/gesetze/DSA/19.html)). Meldeweg und Kontaktstelle bleiben nach unserem Stand trotzdem Pflicht. [ANWALT] Genauer Umfang, auch für Werbung und Sortierung.
- **Prüfung von Inhalten:** Es braucht jeden Tag jemanden, der Meldungen ansieht. Ohne diese Person keine Gruppen öffnen.
- **Jugendschutz:** Gruppen sind heute ab 18 mit eigener Bestätigung. [ANWALT] Reicht das? Dies gilt besonders für „Familien“ und private Nachrichten.
- **Fotos:** Nur eigene Bilder, keine fremden Personen ohne Zustimmung. Aufnahmeort wird beim Hochladen entfernt.
- **Private Verkäufer und Händler:** klare Kennzeichnung, Pflichtangaben bei Händlern. [ANWALT]
- **Meldepflicht für Einnahmen (PStTG):** Mit dem Marktplatz kommen Verkäufer dazu. [STEUERBERATER]
- **Mitfahrten und bezahlte Hilfe in Gruppen:** [ANWALT] vor dem Öffnen.
- **Datenschutzerklärung:** vor jeder Phase ergänzen, bevor der Bereich eingeschaltet wird.

## 9. Größte Risiken

| Risiko | Folge | Gegenmittel |
|---|---|---|
| Zu viele Bereiche mit wenigen Nutzern | App wirkt leer | eine Phase nach der anderen, Bereiche erst mit Inhalt zeigen |
| Transport gerät in den Hintergrund | der eigene Vorteil geht verloren | „Transport anfragen“ überall an erster Stelle |
| Prüfung überfordert eine Person | Betrug, Streit, rechtliche Folgen | wenige Gruppen, feste Admins, Tagesgrenzen |
| Wechselnde Gebührenmodelle | Misstrauen, Fehler in Texten | ein Modell festlegen, bevor wieder Geld fließt |
| Mehrere Sitzungen bauen gleichzeitig | Widersprüche, doppelte Arbeit | ein Thema je Konto, offene PRs zuerst abschließen |
| Kleinanzeigen mit Kurierlieferung | weniger kleine Aufträge | Schwerpunkt große Sachen und Geschäfte |

## 10. Tests je Phase

- Servertests für Rechte: Wer darf lesen, schreiben, löschen, melden?
- Klicktests für jeden neuen Ablauf, am Handy und in der Ansicht „Einfach & groß“.
- Startseite: Reihenfolge, Kennzeichnung „Anzeige“, Ausblenden, gesperrte Konten, leerer Zustand.
- Datenauskunft und Kontolöschung schließen jeden neuen Bereich ein.
- Vor dem Öffnen: Test mit fünf bis zehn fremden Personen aus Darmstadt.

## 11. Gestaltung

- Farben, Logo und Symbole der heutigen App bleiben. Kein neues Design je Bereich.
- Ruhige, helle Flächen, wenig Kästen, echte Fotos, gut lesbare Schrift.
- Leere Bereiche erklären in einem Satz, was hier entsteht, und bieten eine Handlung an. Es gibt keine erfundenen Beiträge oder Zahlen.
- Das in der Vision erwähnte Bild lag für diesen Entwurf nicht vor. Eine Gestaltung danach steht noch aus.

## 12. Das muss der Eigentümer entscheiden

1. Gilt die Reihenfolge Transport → Marktplatz → Gruppen → „In deiner Nähe“?
2. Kommen Gruppen vor oder nach den Shops? Die Roadmap nennt Gruppen bisher nicht.
3. Welches Gebührenmodell gilt, wenn Gebühren zurückkommen?
4. Darf „Aufträge“ in Phase 2 aus der unteren Leiste auf die Startseite wandern?
5. Sind die Zielzahlen aus Abschnitt 6 passend?
6. Wer prüft jeden Tag die Meldungen?
7. Bleiben Videos vorerst weg?

Die Zielzahlen sind Vorschläge ohne eigene Erfahrungswerte. Nach den ersten vier Wochen echter Nutzung sollten sie angepasst werden.
