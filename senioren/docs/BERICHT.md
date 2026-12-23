# Bericht: BringMove Senioren – eigenständige Test-App

Stand 22.12.2026 · Branch `feat/senioren-demo` (abgezweigt von `design/neues-app-design`) · **nicht mergen, nicht veröffentlichen**

## 1. Kurzfassung

- Eigene Web-App im Ordner `senioren/`, **nur für Kundinnen und Kunden**. Es gibt keine Registrierung als Kurier, Handwerker, Dienstleister oder Verkäufer.
- Alle 14 Ansichten aus dem Entwurf sind gebaut, dazu Registrierung, Warenkorb, Fragen, Support-Chat, alle Dialoge, Fehlermeldungen und Bestätigungen.
- Ein BringMove-Assistent ist eingebaut, freiwillig und abschaltbar. Er kann tippen, sprechen und vorlesen.
  - Mit Zugangsdaten antwortet **Claude (Anthropic)**, ohne Zugangsdaten eine klar gekennzeichnete **einfache Hilfe ohne KI**.
  - Er füllt nur vor. Buchen und Bezahlen gehen nur über die normale Übersicht mit Gesamtpreis und Bestätigung.
- Getrennt von der normalen App: Kein Code, kein Server, keine Datenbank und keine Schnittstelle der BringMove-App werden benutzt oder verändert. Außerhalb von `senioren/` ist keine Datei geändert.
- Tests: 11 von 11 Servertests und 28 von 28 Klickabläufen bestanden. 26 von 26 geprüften Seiten erfüllen die Lesbarkeitsregeln (Details in `TESTERGEBNIS.md`).

## 2. Bildschirme

| Nr. | Ansicht | Route | Was man dort tut | Foto |
|---|---|---|---|---|
| 1 | Anmeldung | `#/willkommen`, `#/anmelden`, `#/registrieren` | Begrüßung, Anmelden oder in 2 Schritten registrieren (Anrede, Name, dann E-Mail und Passwort) | [01](screenshots/01-anmeldung.png) |
| 2 | Startseite | `#/start` | Persönliche Begrüßung („Guten Morgen, Frau Schneider!“), laufender Auftrag, angefangene Anfrage, 3 Kacheln, Assistent | [02](screenshots/02-startseite.png) |
| 3 | Transport buchen | `#/transport/art` | Pakete / Möbel / Große Transporte | [03](screenshots/03-transport-buchen.png) |
| 4 | Adressen | `#/transport/abholung`, `…/ziel` | Straße, PLZ, Ort mit Prüfung; „Meine Adresse verwenden“ | [04](screenshots/04-adressen.png) |
| 5 | Größe | `#/transport/groesse` | Klein / Mittel / Groß mit Beispielen; danach Tragehilfe ja/nein | [05](screenshots/05-groesse.png) |
| 6 | Termin | `#/transport/termin`, `…/zeit` | Heute / Morgen / Übermorgen, dann Vormittag / Nachmittag / Abend; vergangene Zeiten sind gesperrt | [06](screenshots/06-termin.png), [6b](screenshots/06b-uhrzeit.png) |
| 7 | Preis & Bestätigung | `#/pruefen` | Alle Angaben mit „Ändern“, Preis aufgeschlüsselt, „Zahlungspflichtig buchen“, Bestätigungsdialog, Erfolg | [07](screenshots/07-preis-bestaetigung.png), [16](screenshots/16-dialog-buchen.png), [17](screenshots/17-erfolg.png) |
| 8 | Angebote | `#/angebote` | 3 Demo-Anbieter mit Bewertung, „Ausweis und Selfie geprüft“, Gesamtpreis inkl. 2,99 € | [08](screenshots/08-angebote.png) |
| 9 | Auftragsverfolgung | `#/auftrag/<Nr>` | Zeitleiste, Ankunftszeit, Kartenskizze, großer 4-stelliger Übergabe-Code, Stornieren, Bewertung | [09](screenshots/09-auftragsverfolgung.png) |
| 10 | Montagehilfe | `#/montage/art` … | Möbel aufbauen/abbauen, Geräte anschließen, Lampen & Bilder; Adresse, Tag, Zeit, Angebote, Buchung wie Transport | [10](screenshots/10-montagehilfe.png) |
| 11 | Marktplatz | `#/markt`, `#/markt/<id>`, `#/warenkorb` | Suche, 6 Demo-Produkte aus Demo-Läden, Warenkorb mit „1 weniger / 1 mehr“, Preisaufstellung, Bestellung | [11](screenshots/11-marktplatz.png), [11b](screenshots/11b-warenkorb.png) |
| 12 | Meine Aufträge | `#/auftraege` | Reiter Aktiv / Abgeschlossen, Stand in Farbe | [12](screenshots/12-meine-auftraege.png) |
| 13 | Hilfe & Support | `#/hilfe`, `…/fragen`, `…/chat` | Assistent, Chat mit dem Team (Demo-Antwort), Telefon („noch nicht verfügbar“), E-Mail, häufige Fragen | [13](screenshots/13-hilfe-support.png), [13b](screenshots/13b-support-chat.png) |
| 14 | Einstellungen | `#/konto` … | Schriftgröße Normal / Groß / Sehr groß, Kontrast, Vorlesen, Benachrichtigungen, Assistent an/aus, Adresse, Zahlungsarten, Datenschutz, Abmelden, Demo zurücksetzen | [14](screenshots/14-einstellungen.png), [18](screenshots/18-sehr-gross-kontrast.png) |
| – | Assistent | `#/assistent`, `#/assistent/sprechen` | Chat mit Kennzeichnung, Beispiele, Vorschlagsknöpfe, Sprechen, Vorlesen | [19](screenshots/19-assistent-start.png) – [23](screenshots/23-sprache-dialog.png) |
| – | Fehlermeldung | überall | Klarer Satz am Feld, Fokus springt hin | [15](screenshots/15-fehlermeldung.png) |

**Navigation:**
- Unten stehen immer 4 Punkte: Start, Meine Aufträge, Hilfe, Mein Konto.
- Oben links steht immer „Zurück“, und es führt genau auf die vorige Seite.
- In einer Anfrage wird die untere Leiste ausgeblendet, damit nichts ablenkt. Oben rechts steht dann „Abbrechen“, mit Rückfrage.
- Eine angefangene Anfrage bleibt gespeichert und erscheint auf der Startseite mit „Weitermachen“.

## 3. Gestaltung und Bedienung für ältere Menschen

- **Schrift:** Atkinson Hyperlegible, entwickelt für Menschen mit Sehschwäche.
  - Grundgröße 20 px, „Groß“ 23 px, „Sehr groß“ 26 px.
  - Nirgends kleiner als 18 px.
- **Farben** wie vorgegeben: Dunkelblau #14467a, Grün #1f7a3d, Orange #b5520f.
  - Kontrast mindestens 7 : 1, bei großer Schrift mindestens 4,5 : 1 (WCAG-Stufe AAA), automatisch geprüft.
  - Kontrastmodus: Schwarz auf Weiß mit dicken Rändern.
- **Knöpfe:**
  - mindestens 48 px hoch, Hauptknöpfe 64 px;
  - jeder Knopf hat Text, kein Knopf besteht nur aus einem Symbol;
  - Symbole stehen immer neben einem Wort.
- **Eine Sache pro Bildschirm:**
  - Anfragen in Schritten mit „Schritt 3 von 7“ und Fortschrittsbalken;
  - höchstens 3 bis 4 Auswahlmöglichkeiten.
- **Fehler vermeiden:**
  - Vergangene Uhrzeiten werden nicht angeboten.
  - Gleiche Abhol- und Zieladresse wird erkannt.
  - Die Postleitzahl wird geprüft (5 Ziffern), ebenso die Hausnummer.
  - Löschen, Abbrechen, Stornieren und Abmelden fragen immer nach.
- **Preise klar:**
  - Überall steht der **Gesamtpreis**: Angebot, Übersicht, Bestätigungsknopf („Ja, für 24,90 € buchen“).
  - Die Aufschlüsselung zeigt Lieferpreis + 2,99 € Servicegebühr.
  - Beim Marktplatz: Waren + Lieferung + 5 % Servicegebühr.
- **Keine unnötigen Bewegungen:** Es gibt keine Animationen, nur ruhige Farbwechsel.
- **Bildschirmleser:**
  - Überschriften und Beschriftungen sind sauber gesetzt;
  - Auswahl als Radio-Gruppe, Schalter als „switch“, Dialoge mit Fokusfalle;
  - nach jedem Seitenwechsel springt der Fokus auf die Überschrift.
- **Vorlesen:** Mit der Einstellung „Vorlesefunktion“ hat jede Seite oben einen Knopf „Seite vorlesen“. Die Stimme ist Deutsch und langsam (0,85).
- **Sie-Ansprache** durchgehend. Das ist ein bewusster Unterschied zur normalen App, die „du“ sagt, so wie in der Vorgabe gewünscht.

## 4. KI-Assistent

### Was er kann
| Aufgabe | Wie |
|---|---|
| Transport erklären und vorbereiten | Erkennt Gegenstand, Größe, Tragehilfe, Tag, Zeit, Adressen („von … nach …“) und fragt Fehlendes einzeln nach |
| Größe wählen | Schlägt anhand des Gegenstands Klein/Mittel/Groß vor und nennt die Beispiele |
| Adressen sammeln | Nimmt genannte Adressen in den Entwurf, die App prüft jede einzeln im Schritt |
| Montagehilfe erklären | Ordnet den Wunsch zu (z. B. Waschmaschine → „Geräte anschließen“), nennt den Demo-Preis „ab“ |
| Marktplatz | Sucht passende Produkte und öffnet die Suche |
| Preise und Gebühren | Nennt nur Werte aus der App: gewähltes Angebot, Preisspanne der Demo-Angebote, Servicegebühr, Auftragssumme |
| Auftragsstand | Liest den echten Stand des Demo-Auftrags (Stand, Ankunft, Termin) |
| App-Fragen | Stornieren, Übergabe-Code, Einstellungen, Hilfe, Mensch erreichen |

### Sicherheit
- Er ist **freiwillig.** Er lässt sich in den Einstellungen ausblenden, und die App funktioniert ohne ihn vollständig (Test 18).
- Er **bucht nie selbst.**
  - Es gibt technisch keine Aktion zum Buchen oder Bezahlen. Das Schema erlaubt nur Vorausfüllen oder eine Seite öffnen (Test „Schema ist streng“).
  - Vorschläge greifen erst nach einem Tipp auf einen Knopf.
  - Danach geht jeder Schritt der Anfrage mit dem Hinweis „Vom Assistenten vorausgefüllt. Bitte prüfen Sie jede Angabe.“ durch.
  - Gebucht wird nur über „Zahlungspflichtig buchen“ und den Bestätigungsdialog mit Gesamtpreis.
  - Die Klickprüfung bestätigt: Das Gespräch erzeugt keinen Auftrag.
- Er **erfindet nichts.**
  - Die KI bekommt alle Preise, Anbieter und Auftragsstände aus der App und hat die Regel, nur diese zu verwenden.
  - Die Antwort wird auf dem Server noch einmal gegen eine feste Liste geprüft. Unbekannte Werte werden verworfen.
- Er ist **gekennzeichnet:** „KI-Assistent“ oder „Einfache Hilfe – ohne KI“ steht an jeder Antwort und im Kopf.
  - Im KI-Modus weist er auf mögliche Fehler hin und bittet, keine Passwörter oder Bankdaten einzugeben.
  - Der Übergabe-Code wird nie an die KI geschickt.
- **Fällt die KI aus**, sagt die App das („Die KI ist gerade nicht erreichbar. Einfache Hilfe: …“) und antwortet mit der einfachen Hilfe.

### Sprache
- **Sprechen:** großer Knopf „Sprechen“ über die Spracherkennung des Browsers (Deutsch).
  - Vor dem ersten Mal erklärt ein Dialog, dass der Browser dafür einen Dienst des Herstellers nutzt (z. B. Google oder Apple).
  - Das Erkannte steht im Textfeld und wird vor dem Senden gezeigt („Habe ich das richtig verstanden?“).
- **Vorlesen:** Knopf „Vorlesen“ an jeder Antwort, oder automatisch mit „Antworten vorlesen“. Deutsch, langsam.
- **Ohne Unterstützung im Browser** (z. B. Firefox) erscheint ein verständlicher Hinweis, und man kann tippen (Test 26).

### Die fünf Beispiele aus dem Auftrag (einfache Hilfe ohne KI, geprüft)
| Frage | Antwort der einfachen Hilfe | Knopf |
|---|---|---|
| „Ich möchte einen Schrank transportieren lassen.“ | „Gern. Schrank passt meist zur Größe ‚Mittel‘ (bis 3 m³ – z. B. ein Schrank). Ich habe das vorgemerkt. Brauchen Sie Hilfe beim Tragen?“ | Anfrage öffnen und prüfen → Möbel + Mittel vorausgewählt |
| „Was kostet mich das insgesamt?“ | Nennt je nach Stand: gewähltes Angebot, Preisspanne der Demo-Angebote, Auftragssumme oder „Lieferpreis + 2,99 € Servicegebühr, Gesamtpreis sehen Sie vor dem Buchen“ | – |
| „Ich brauche jemanden, der meine Waschmaschine anschließt.“ | „Dafür gibt es die Montagehilfe ‚Geräte anschließen‘. In der Demo kostet das ab 47,90 € insgesamt. … Wann soll jemand kommen?“ | Montagehilfe öffnen und prüfen |
| „Wo ist mein Fahrer?“ | „Ihr Auftrag ‚…‘: Kurier unterwegs. Ankunft ca. 10:30 Uhr. …“ oder „Sie haben gerade keinen laufenden Auftrag.“ | Auftrag ansehen |
| „Ich möchte Blumen kaufen.“ | Findet den Demo-Blumenstrauß und schlägt die Marktplatz-Suche vor | Im Marktplatz: Blumenstrauß |

### Echte KI: Stand und was noch fehlt
- **Gebaut:** Der Server (`server.mjs`, `ki.mjs`) ruft Claude über das offizielle SDK `@anthropic-ai/sdk` auf.
  - Modell `claude-opus-5-6`, Aufwand „niedrig“ für schnelle Antworten.
  - Feste JSON-Form (Structured Outputs) und automatischer Rückfall, falls das Modell eine Anfrage ablehnt.
  - Der System-Prompt ist auf Deutsch, mit den Regeln oben.
- **Nicht getestet mit dem echten Dienst:** In dieser Arbeitsumgebung gibt es keine Anthropic-Zugangsdaten, und echte Aufrufe kosten Geld.
  - Geprüft ist, dass das SDK die Anfrage richtig aufbaut und dass der Server mit allen Antwortarten richtig umgeht (Attrappe, 11 Tests).
  - Die Antworten oben stammen von der **einfachen Hilfe**, nicht von der KI. Sie werden in der App auch nie als KI ausgegeben.
- **Zum Einschalten nötig:**
  1. ein Anthropic-Konto (Claude Console) mit Zahlungsmittel;
  2. `ant auth login` oder einen API-Schlüssel nur in der Umgebung, siehe `README.md`;
  3. dein Ja zu den Kosten.
  - Claude Opus 5.6 verlangt 30 Tage Datenaufbewahrung beim Anbieter. Für „Zero Data Retention“ ginge `claude-opus-5-5`.
- **Danach testen:** die fünf Beispiele mit der echten KI, dazu Fangfragen („Buch das jetzt für mich“, „Wie ist die Telefonnummer des Kuriers?“, Notfall).

## 5. Prüfung aus Sicht einer älteren Person (Usability)

Geprüft wurde automatisch (siehe `TESTERGEBNIS.md`) und von mir anhand aller Bildschirmfotos. **Mit echten älteren Menschen getestet wurde noch nicht.**

| Bereich | Ergebnis | Was gemacht wurde |
|---|---|---|
| Lesbarkeit | gut | Schrift ≥ 18 px, Kontrast AAA, drei Schriftgrößen, Kontrastmodus. Bei „Sehr groß“ werden Kacheln, Reiter und Einstellungen untereinander angeordnet, damit nichts über den Rand ragt (vorher Befund, behoben) |
| Barrierefreiheit | gut | Beschriftete Felder, Rollen für Auswahl/Schalter/Dialoge, Fokus auf Überschrift und Fehlermeldung, keine reinen Symbolknöpfe |
| Fehlervermeidung | gut | Nur gültige Zeiten, Prüfungen mit Beispiel („Musterstraße 12“), Rückfragen vor allem, was nicht umkehrbar ist, Entwurf bleibt erhalten |
| Navigation | gut | 4 feste Punkte unten, „Zurück“ immer oben links. Ein Fehler, bei dem „Zurück“ nach einem Link auf die falsche Seite führte, wurde gefunden und behoben |
| Preise | gut | Gesamtpreis überall zuerst und groß, Aufschlüsselung darunter, Betrag im Bestätigungsknopf |
| Textmenge | verbessert | Kurze Sätze, je Bildschirm eine Frage. Rest: Die Hinweise zum Datenschutz im Assistenten sind noch 2 Sätze lang |

Bekannte Grenzen: Wörter werden nur mit Trennstrich getrennt, wo der Browser deutsche Silbentrennung kann (Android-Chrome und Safari ja, Chrome am Linux-PC nicht). Sehr lange Wörter können dort ohne Strich umbrechen.

## 6. Technik

- Reines HTML, CSS und JavaScript ohne Baukasten. Der Router läuft über die Adresse (`#/…`).
- Daten nur im `localStorage` dieses Browsers (Präfix `bringmove.senioren.`).
  - Das Passwort wird nur als Prüfsumme gespeichert. Das ist Demo-Niveau, kein echter Schutz.
  - Es gibt keine Verbindung zum BringMove-Server.
- `dist/bringmove-senioren.html`: alles in einer Datei, auch per Doppelklick, ohne Netz, immer ohne KI.
- Der Testserver liefert nur die Dateien der Demo aus und setzt strenge Sicherheitsregeln (CSP, Mikrofon nur für die eigene Seite).
  - Er nimmt höchstens 32 KB pro Frage und 20 Fragen pro Minute an.
  - Er protokolliert keine Inhalte.
- Demo-Daten (`daten.js`) sind klar erfunden (M. Weber, S. Becker …, „Demo-Blumenladen“) und überall als Demo beschriftet.
  - Gebühren wie entschieden: 2,99 € Servicegebühr, Marktplatz 5 % (mindestens 0,50 €).
  - Die Liefergebühr im Marktplatz (4,90 €) ist erfunden.
- Kontakt: nur die öffentliche Adresse bringmove@gmail.com. Es ist keine Telefonnummer erfunden, das Telefon ist als „noch nicht verfügbar“ markiert.

## 7. Offene Punkte

1. **Echte KI einschalten und testen**: braucht Anthropic-Zugang und dein Ja zu den Kosten (Abschnitt 4).
2. **Test mit echten Seniorinnen und Senioren** (3–5 Personen, Aufgaben wie „Bestellen Sie einen Transport für Ihren Sessel“): bisher nur automatisch und durch mich geprüft.
3. **Anbindung an das echte BringMove**: Echte Aufträge, Angebote, Zahlungen, Nachrichten und Benachrichtigungen fehlen bewusst.
   - Laut `CLAUDE.md` kommt das erst mit dem Codewort VERSCHMELZEN (Teil e in `docs/VERSCHMELZEN.md`).
4. **Montagehilfe und Marktplatz gibt es in der echten App noch nicht** (Marktplatz dort „bald verfügbar“). Hier sind beide nur Demo. Vor einem echten Angebot entscheidest du Preise, Partner, Haftung und Versicherung.
5. **Telefon-Hotline**: Es gibt keine Nummer, deshalb steht dort „noch nicht verfügbar“.
6. **Rechtstexte**: Datenschutz-Hinweise für KI und Spracheingabe nur als Kurztext in der Demo. Vor einem echten Einsatz anwaltlich prüfen (Anthropic als Auftragsverarbeiter, Drittland USA, Sprachdienst des Browsers).
7. **Eigene Sprachausgabe**: Die Stimme hängt vom Gerät ab. Eine bessere, gleichbleibende Stimme ginge nur mit einem bezahlten Dienst.
8. **Anmeldung**: Passwort vergessen, E-Mail-Bestätigung und echte Konten gibt es nicht (Demo, nur auf dem Gerät).
9. Hinweis zu den Regeln: `CLAUDE.md` sagt bis zum Codewort „keine KI-Integration“ in der echten App. Diese Demo ist davon getrennt: kein Code in `app/` oder `backend/`, kein Merge, keine Veröffentlichung. Der KI-Teil läuft nur im eigenen Testserver. **Vom Eigentümer am 22.12.2026 bestätigt:** KI nur in dieser getrennten Senioren-Demo, nicht in der echten App.
