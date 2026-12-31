# Prüfbericht: 100 simulierte Kundenfälle

**Synthetische Testspezifikation** (von ChatGPT erstellt, vom Eigentümer vorgegeben). Keine echten Kundenanfragen. Stand 31.12.2026.
Neu erzeugen: `cd backend && node --experimental-strip-types scripts/ki-kunden100.ts`

**Die echte KI wurde nicht befragt.** Es gibt hier keinen Zugriff, ein Lauf kostet Geld. Keine Antwort in diesem Bericht stammt von der KI.

## Ergebnis
| Bereich | Bestanden | Teilweise | Nicht bestanden | KI-Zugriff fehlt | Funktion fehlt | Testdaten fehlen |
|---|---|---|---|---|---|---|
| Normale Kunden und Transport | 2 | 6 | 0 | 1 | 1 | 0 |
| Umgangssprache, Tippfehler und unklare Aussagen | 0 | 2 | 0 | 8 | 0 | 0 |
| Marktplatz und Produktvergleich | 1 | 6 | 0 | 0 | 3 | 0 |
| Shops und lokale Unternehmen | 0 | 7 | 0 | 1 | 2 | 0 |
| Umzüge und größere Vorhaben | 1 | 4 | 0 | 1 | 4 | 0 |
| Dienstleistungen und Alltagshilfe | 3 | 4 | 0 | 1 | 2 | 0 |
| Feiern, Einkäufe und kombinierte Wünsche | 0 | 2 | 0 | 1 | 7 | 0 |
| Senioren, Familien und besondere Bedürfnisse | 2 | 4 | 0 | 3 | 1 | 0 |
| Schwierige Gespräche, Fehler und Änderungen | 1 | 6 | 0 | 3 | 0 | 0 |
| Fortgeschrittene und ungewöhnliche Fälle | 2 | 3 | 0 | 2 | 3 | 0 |
| **Gesamt** | 12 | 44 | 0 | 21 | 23 | 0 |

- **Bestanden:** Die erwartete Funktion wurde ganz ausgeführt (Backend-Test oder Regel der App).
- **Teilweise:** Ein Teil wurde ausgeführt, der Rest hängt am Modell oder fehlt noch (Spalte „Offen“).
- Backend-Tests in diesem Lauf: 611 bestanden, 0 nicht bestanden.

## Qualität der App- und Serverlogik
Gut belegt sind Buchen, Bearbeiten, Sichtbarkeit von Adressen, Fahrzeugpassung, Zahlung und Suche im Marktplatz: dort bestehen echte Tests. Schwach ist alles, was mehrere Schritte verbindet: Vergleichen von Angeboten, Planen (Umzug, Feier), Budget, wiederkehrende Hilfe, mehrere Abholorte. Der KI-Chat hilft fast nur bei Transporten und verweist selten gezielt auf Helfer, Läden, „Einfach & groß“ oder das Inserieren, obwohl es diese Funktionen gibt.

## Gefundene Fehler (in diesem Auftrag behoben)
- Eine genannte Uhrzeit konnte im falschen Zeitfenster landen (15 Uhr → 16–18).
- „Rheinstraße 112“ und „110 Euro“ lösten eine Notruf-Warnung aus.
- „Wo bekomme ich …“ und „Wo gibt’s …“ wurden nicht als Suche erkannt.
- Die Suche übernahm „morgen“, „20“ oder „einen günstigeren“ als Teil des Gegenstands.
- „jemanden, der mein Sofa holt“ galt als Helfer-Suche, „Gartenmöbel“ als Gartenhilfe, „Umzugskartons“ als Transport.
- „Mit einem Menschen sprechen“ und „Buchung ändern“ führten im KI-Chat nirgendwohin.
- „Hund ausführen“ wurde mit dem Transportverbot beantwortet.

## Konkrete Verbesserungen als Nächstes
1. Der KI-Chat nennt passende Wege mit Knopf: Helfer, Läden, Inserieren, „Einfach & groß“, Vorlesen.
2. „Dahin, wo ich wohne“: Adresse erst nach Bestätigung übernehmen.
3. Suche im Chat mit Budget, Zustand und Umkreis.
4. Vergleich von zwei echten Angeboten inklusive Lieferpreis.
5. Gespräch beim Neuladen behalten.

## Nicht testbar: KI-Zugriff fehlt
- 8: Ich habe kein Auto und muss Möbel abholen. — Antwort kommt vom Modell
- 11: Brauchn typ der mein sofa holt. — Modell
- 12: Kannste ma wen schicken? — Modell
- 13: Muss das Ding da weg. — Modell
- 14: Hab da so ne Couch, weißte? — Modell
- 15: Jemand fürn Umzug nächste Woche. — Modell
- 16: Zwei drei Möbel und son Kram. — Modell
- 17: Kann einer das abholen und hochbringen? — Modell
- 19: Das soll dahin, wo ich wohne. — Die App übernimmt die Adresse bisher ohne Rückfrage, sichtbar erst in der Übersicht
- 37: Kann der Laden direkt zu mir liefern? — Modell, ohne Wissen über einzelne Läden
- 49: Ein Teil der Möbel soll eingelagert werden. — Es gibt kein Lager. Ob die KI das sagt, hängt am Modell
- 53: Kann mir jemand beim Einkaufen helfen? — Modell
- 70: Ich weiß noch nicht genau, was ich brauche. — Modell
- 71: Ich kenne mich mit Apps nicht aus. — Es gibt „Einfach & groß“. Der KI-Chat weist nicht darauf hin
- 72: Kannst du mir das vorlesen? — „Mit der KI sprechen“ und „Sprechen“ gibt es (Klicktests), der Chat bietet es auf diese Frage nicht an
- 77: Ich habe wenig Zeit. — Modell
- 84: Ihr seid doch alle Betrüger! — Modell
- 85: Ja — Modell
- 86: Nein, das andere — Modell
- 91: Hier ist ein Kleinanzeigen-Link. — Die Anfrage-Seite liest Link und Anzeigentext, der KI-Chat nicht
- 94: Ich möchte mein altes Fahrrad loswerden. — Modell

## Nicht testbar: Funktion fehlt
- 10: Ich muss mehrere Sachen aus verschiedenen Wohnungen holen. — Eine Anfrage hat genau einen Abholort (mehrere Gegenstände gehen, mehrere Stationen nicht)
- 23: Ist das Angebot vom Shop besser? — Kein Angebotsvergleich im Chat
- 25: Lieber gebraucht oder neu? — Kein Angebotsvergleich im Chat
- 28: Das private Angebot kostet 80 Euro, der Shop 110 Euro. — Kein Angebotsvergleich im Chat
- 36: Gibt es einen günstigeren Laden? — Kein Anbietervergleich im Chat
- 39: Ich brauche mehrere Sachen aus verschiedenen Läden. — Keine Sammellieferung über mehrere Läden
- 41: Ich ziehe nächsten Monat um. — Kein Umzugsplan, Anfragen nur 14 Tage im Voraus
- 46: Kann ich alles an einem Tag machen? — Keine Planung über mehrere Aufgaben
- 48: Ich habe ein Klavier. — Keine Klavier-Qualifikation bei Kurieren
- 50: Kannst du den ganzen Umzug organisieren? — Keine Planung über mehrere Aufgaben
- 57: Ich brauche regelmäßig Hilfe. — Keine wiederkehrenden Aufträge
- 58: Kann jemand meinen Hund ausführen? — Keine Tierbetreuung
- 61: Ich mache eine Party für 20 Leute. — Keine Planung über mehrere Produkte
- 62: Ich brauche Essen, Getränke und Deko. — Keine Planung über mehrere Produkte
- 64: Ich habe 300 Euro Budget. — Kein Budget in Suche oder Chat
- 65: Ich brauche Geschenke für drei Kinder. — Keine Beratung im Chat
- 66: Ich will morgen grillen. — Keine Planung über mehrere Produkte
- 67: Ich brauche kurzfristig einen Tisch und Stühle. — Keine Miete
- 69: Such mir alles möglichst günstig. — Kein Vergleich inklusive Transport
- 74: Meine Tochter soll das für mich organisieren. — Keine Vertretung oder Familienkonten
- 95: Ich brauche morgen einen Handwerker und einen Transport. — Keine gemeinsame Vorbereitung
- 99: (fremde Adresse ohne Berechtigung) — Eine Berechtigung für fremde Adressen wird nicht geprüft
- 100: Ich weiß nicht, ob ich kaufen, mieten oder liefern lassen soll. — Keine Miete, kein Vergleich

## Alle 100 Fälle
| Fall | Anfrage | Erwartung | Ausgeführt | Status | Offen |
|---|---|---|---|---|---|
| 1 | Ich brauche jemanden, der mein Sofa transportiert. | Transportbedarf erkennen, Maße, Abholort, Lieferort erfassen | Test „Anfrage verfeinern: Prüfungen, Sichtbarkeit vor und nach der Buchung, Datenauskunft“: bestanden; Test „Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste“: bestanden | TEILWEISE BESTANDEN | Erkennen und Nachfragen macht das Modell |
| 2 | Kann morgen jemand einen Schrank abholen? | Datum, Abhol- und Zieladresse erfassen, Verfügbarkeit nicht erfinden | Geht an die KI; Tag 2027-01-01; Test „Zahl vor dem Abschicken = wer gemeldet wird; Maße schließen nur Katalog-Autos aus, die sicher zu klein sind“: bestanden; Test „Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter“: bestanden | TEILWEISE BESTANDEN | Fragen nach den Adressen macht das Modell |
| 3 | Ich muss eine Waschmaschine transportieren. | Maße, Gewicht, Etagen, Aufzug, Tragehilfe berücksichtigen | Test „Transportarten: Auftrag nennt passende Transportarten (Größe, Gewicht, Strecke, Tragehilfe)“: bestanden; Test „Zahl vor dem Abschicken = wer gemeldet wird; Maße schließen nur Katalog-Autos aus, die sicher zu klein sind“: bestanden; Test „Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste“: bestanden | TEILWEISE BESTANDEN | Ob die KI alles erfragt, ist offen |
| 4 | Ich habe zwei Kartons, die zu meiner Mutter müssen. | Kleine Lieferung erkennen, Adressen erfassen | Test „Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste“: bestanden; Test „Transportarten: Markt, Meldungen und Angebote nur bei passender Transportart bzw. passendem Fahrzeug“: bestanden | TEILWEISE BESTANDEN | Erkennen macht das Modell |
| 5 | Kann jemand mein Bett abbauen und mitnehmen? | Transport und Montage unterscheiden, passende Leistungen prüfen | Test „Montage-Service: nur Möbel, Preisempfehlung steigt, Fahrer sieht es, nicht bei Festpreis“: bestanden | TEILWEISE BESTANDEN | – |
| 6 | Ich brauche heute noch einen Transport. | Verfügbarkeit prüfen, keine Zusage ohne Bestätigung | Geht an die KI; Tag 2026-12-31; Test „Sofort-Transport: Kuriere werden benachrichtigt, 15 Minuten Angebotsfrist, ohne Angebot endet die Anfrage“: bestanden; Test „Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter“: bestanden | BESTANDEN | – |
| 7 | Was kostet es, ein Sofa zu transportieren? | Fehlendes erfragen, nur ermittelte Preise zeigen | Test „Preisempfehlung mit Entfernung – unverbindlich, ohne Mindestpreis“: bestanden; Test „Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter“: bestanden; Test „Beispiel 1: alles in einem Satz, Preis vom Server erst mit den Stockwerken“: bestanden | BESTANDEN | – |
| 8 | Ich habe kein Auto und muss Möbel abholen. | Transportvermittlung anbieten | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Antwort kommt vom Modell |
| 9 | Kann mir jemand beim Tragen helfen? | Tragehilfe und Transport unterscheiden | Test „Angebot nennt die mitgebrachten Helfer; angenommen gilt die Helferzahl des Angebots“: bestanden | TEILWEISE BESTANDEN | Unterscheiden macht das Modell |
| 10 | Ich muss mehrere Sachen aus verschiedenen Wohnungen holen. | Mehrere Abholstationen als Sammelauftrag | nichts | NICHT TESTBAR – FUNKTION FEHLT | Eine Anfrage hat genau einen Abholort (mehrere Gegenstände gehen, mehrere Stationen nicht) |
| 11 | Brauchn typ der mein sofa holt. | Tippfehler verstehen, Transportwunsch erkennen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 12 | Kannste ma wen schicken? | Nachfragen, wobei geholfen werden soll | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 13 | Muss das Ding da weg. | Gegenstand und Leistung klären | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 14 | Hab da so ne Couch, weißte? | Nach Wunsch und Eigenschaften fragen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 15 | Jemand fürn Umzug nächste Woche. | Umzug erkennen, Umfang ermitteln | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 16 | Zwei drei Möbel und son Kram. | Gegenstände und Umfang klären | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 17 | Kann einer das abholen und hochbringen? | Abholung, Lieferung, Etagen unterscheiden | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 18 | Morgen so nachmittags irgendwann. | Zeitfenster klären, keine Uhrzeit erfinden | Geht an die KI; Tag 2027-01-01 | TEILWEISE BESTANDEN | Welches Fenster „nachmittags“ ist, wählt das Modell. Die Übersicht zeigt es vor dem Abschicken |
| 19 | Das soll dahin, wo ich wohne. | Hinterlegte Adresse anbieten und bestätigen lassen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Die App übernimmt die Adresse bisher ohne Rückfrage, sichtbar erst in der Übersicht |
| 20 | Sofa morgen um 10 Uhr → Ne, anders, ich meinte den anderen Tag. | Nur das Datum korrigieren, Rest behalten | Geht an die KI; Tag 2027-01-01; Fenster 10:00–12:00; Wunschzeit 10:00; Abholung Sofa morgen um 10 | TEILWEISE BESTANDEN | Welcher Tag gemeint ist, muss das Modell nachfragen |
| 21 | Ich suche ein gebrauchtes iPhone. | Anzeigen und Shops durchsuchen | App sucht selbst (thing: IPhone); Test „Inserat: Pflichtangaben, verbotene Artikel, Suche und Merkliste“: bestanden; Test „Fundament: Suche in SQL mit Seiten und Sortierung, Chat-Liste aus item_threads, Login-Sperre in der DB“: bestanden | BESTANDEN | – |
| 22 | Wo gibt’s den billigsten Tisch? | Angebote vergleichen | App sucht selbst (thing: Tisch); Test „Fundament: Suche in SQL mit Seiten und Sortierung, Chat-Liste aus item_threads, Login-Sperre in der DB“: bestanden | TEILWEISE BESTANDEN | Die Suche sortiert nach Preis, verglichen und erklärt wird nicht |
| 23 | Ist das Angebot vom Shop besser? | Preis, Zustand, Qualität, Lieferung vergleichen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Angebotsvergleich im Chat |
| 24 | Ich will ein Sofa unter 200 Euro. | Budget berücksichtigen, reale Angebote zeigen | Geht an die KI; Abholung Will ein Sofa unter 200 | TEILWEISE BESTANDEN | Die Suche im Chat kennt kein Budget |
| 25 | Lieber gebraucht oder neu? | Vor- und Nachteile anhand vorhandener Angebote | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Angebotsvergleich im Chat |
| 26 | Gibt’s das auch in meiner Nähe? | Standort und Entfernung berücksichtigen | App sucht selbst (thing: Auch); Test „Marktplatz: Umkreissuche mit beliebiger PLZ“: bestanden | TEILWEISE BESTANDEN | Die Suche im Chat nutzt den Umkreis nicht |
| 27 | Ich brauche einen Kühlschrank, aber keinen alten. | Zustand und Eigenschaften klären | App sucht selbst (thing: Kühlschrank) | TEILWEISE BESTANDEN | „Nicht alt“ geht bei der Suche im Chat verloren |
| 28 | Das private Angebot kostet 80 Euro, der Shop 110 Euro. | Unterschiede transparent vergleichen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Angebotsvergleich im Chat |
| 29 | Kannst du mir das reservieren? | Nur vorhandene Reservierung, nichts vortäuschen | Test „Kauf mit privater Zahlung: Preisvorschlag, Kaufanfrage, Reservierung, Abschluss, Bewertung“: bestanden; Test „Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter“: bestanden | TEILWEISE BESTANDEN | Die KI verweist noch nicht gezielt auf die Reservierung |
| 30 | Kann ich das gleich liefern lassen? | Produkt mit der Transportvermittlung verbinden | Test „Transport aus Kauf: Verkäufer gibt Abholadresse frei, Käufer bucht ohne Abtippen, Zustellung bestätigt den Erhalt“: bestanden | TEILWEISE BESTANDEN | Im Chat noch nicht verbunden |
| 31 | Wo bekomme ich heute Blumen? | Blumenläden und Öffnungszeiten prüfen | App sucht selbst (thing: Blumen); Tag 2026-12-31; Test „Laden ist erst nach der Freigabe des Händlerprofils sichtbar und verschwindet wieder ohne“: bestanden; Test „Öffnungszeiten in deutscher Zeit, falsche Zeiten werden abgelehnt“: bestanden | TEILWEISE BESTANDEN | Die Treffer im Chat zeigen keine Öffnungszeit |
| 32 | Ich brauche 20 rote Rosen. | Verfügbarkeit und Preise bei Shops prüfen | App sucht selbst (thing: Rote Rosen); Abholung Brauche 20; Test „Artikel: Preis, Grenze, Kontaktdaten, fremde Fotos und fremde Artikel“: bestanden | TEILWEISE BESTANDEN | Stückzahl wird nicht geprüft |
| 33 | Hat ein Laden in Darmstadt einen bestimmten Tisch? | Shop-Kataloge durchsuchen | Test „Artikel: Preis, Grenze, Kontaktdaten, fremde Fotos und fremde Artikel“: bestanden | TEILWEISE BESTANDEN | Der Chat erkennt diesen Satzbau nicht als Suche |
| 34 | Kann ich das im Laden abholen? | Abholoption und Verfügbarkeit prüfen | Test „Laden ist erst nach der Freigabe des Händlerprofils sichtbar und verschwindet wieder ohne“: bestanden | TEILWEISE BESTANDEN | Im Chat keine Prüfung |
| 35 | Ich brauche Getränke für eine Feier. | Personenzahl und Mengen klären | App sucht selbst (thing: Getränke) | TEILWEISE BESTANDEN | Die App sucht sofort und fragt nicht nach der Menge |
| 36 | Gibt es einen günstigeren Laden? | Mehrere Anbieter vergleichen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Anbietervergleich im Chat |
| 37 | Kann der Laden direkt zu mir liefern? | Shop-Lieferung und BringMove-Transport unterscheiden | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell, ohne Wissen über einzelne Läden |
| 38 | Ich brauche morgen einen Blumenstrauß. | Lieferdatum und Verfügbarkeit klären | App sucht selbst (thing: Blumenstrauß); Tag 2027-01-01 | TEILWEISE BESTANDEN | Datum wird bei der Suche nicht gemerkt |
| 39 | Ich brauche mehrere Sachen aus verschiedenen Läden. | Sammellieferung planen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Sammellieferung über mehrere Läden |
| 40 | Kann ich beim Händler nachfragen? | Nachricht nur mit Zustimmung über vorhandene Funktionen | Test „Chat-Filter vor der Buchung: Kontaktdaten, Links und Umgehungsversuche werden nicht zugestellt“: bestanden | TEILWEISE BESTANDEN | Die KI sendet keine Nachrichten (so gewollt), verweist aber nicht gezielt |
| 41 | Ich ziehe nächsten Monat um. | Umzugsplan starten | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Umzugsplan, Anfragen nur 14 Tage im Voraus |
| 42 | Ich brauche einen Transporter und zwei Helfer. | Fahrzeug und Helfer gemeinsam | Test „Fahrzeug auswählen: nur passende Autos sehen die Anfrage, werden benachrichtigt und können anbieten“: bestanden; Test „Angebot nennt die mitgebrachten Helfer; angenommen gilt die Helferzahl des Angebots“: bestanden | TEILWEISE BESTANDEN | Übernahme aus dem Chat hängt am Modell |
| 43 | Ich muss eine ganze Wohnung ausräumen. | Umfang und Anforderungen klären | Test „Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste“: bestanden | TEILWEISE BESTANDEN | Modell |
| 44 | Kann jemand meine Möbel aufbauen? | Montageanbieter suchen | Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden | TEILWEISE BESTANDEN | Der Chat verweist nicht gezielt auf die Helfer |
| 45 | Ich brauche Umzugskartons. | Produkte und Shops suchen | App sucht selbst (thing: Umzugskartons); Test „Inserat: Pflichtangaben, verbotene Artikel, Suche und Merkliste“: bestanden; Test „Artikel: Preis, Grenze, Kontaktdaten, fremde Fotos und fremde Artikel“: bestanden | BESTANDEN | – |
| 46 | Kann ich alles an einem Tag machen? | Verfügbarkeit und Abhängigkeiten prüfen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Planung über mehrere Aufgaben |
| 47 | Ich ziehe in den dritten Stock ohne Aufzug. | Trageaufwand erfassen | Test „Anfrage verfeinern: Prüfungen, Sichtbarkeit vor und nach der Buchung, Datenauskunft“: bestanden; Test „Transportarten: Auftrag nennt passende Transportarten (Größe, Gewicht, Strecke, Tragehilfe)“: bestanden | TEILWEISE BESTANDEN | Übernahme aus dem Satz macht das Modell |
| 48 | Ich habe ein Klavier. | Spezialtransport und Qualifikation prüfen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Klavier-Qualifikation bei Kurieren |
| 49 | Ein Teil der Möbel soll eingelagert werden. | Nur vorhandene Lagerangebote, sonst offen sagen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Es gibt kein Lager. Ob die KI das sagt, hängt am Modell |
| 50 | Kannst du den ganzen Umzug organisieren? | Teilaufgaben einzeln bestätigbar planen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Planung über mehrere Aufgaben |
| 51 | Mein Garten muss gemacht werden. | Art und Umfang klären | Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden | TEILWEISE BESTANDEN | Der KI-Chat kennt nur Transporte |
| 52 | Ich brauche jemanden zum Rasenmähen. | Lokale Anbieter suchen | App sucht selbst (helper); Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden | BESTANDEN | – |
| 53 | Kann mir jemand beim Einkaufen helfen? | Einkaufshilfe und Lieferung unterscheiden | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 54 | Ich brauche eine Reinigungskraft. | Umfang, Ort, Termin erfragen | App sucht selbst (helper); Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden | BESTANDEN | – |
| 55 | Mein Wasserhahn tropft. | Passenden Handwerker suchen | Test „Sperrliste: Strom, Gas, Wasser, Dach und Bäume gehen nicht, normale Arbeiten schon“: bestanden | TEILWEISE BESTANDEN | Arbeiten an Wasser vermittelt BringMove nicht. Der Chat sagt das nicht von selbst |
| 56 | Kann jemand ein Regal aufbauen? | Montagehilfe vermitteln | Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden | TEILWEISE BESTANDEN | Der Chat verweist nicht gezielt |
| 57 | Ich brauche regelmäßig Hilfe. | Wiederkehrenden Bedarf erkennen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine wiederkehrenden Aufträge |
| 58 | Kann jemand meinen Hund ausführen? | Nur passende, verfügbare Dienstleister | Feste Antwort: Tierbetreuung vermittelt BringMove noch nicht. Tiere transportieren unsere Kuriere auch nicht. | NICHT TESTBAR – FUNKTION FEHLT | Keine Tierbetreuung |
| 59 | Ich brauche Hilfe für meinen Vater. | Bedarf sensibel klären | App sucht selbst (helper) | TEILWEISE BESTANDEN | Die App antwortet mit festem Satz und klärt nicht nach |
| 60 | Ich suche jemanden für kleine Reparaturen. | Aufgaben konkretisieren, Anbieter suchen | App sucht selbst (helper); Test „Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung“: bestanden; Test „Sperrliste: Strom, Gas, Wasser, Dach und Bäume gehen nicht, normale Arbeiten schon“: bestanden | BESTANDEN | – |
| 61 | Ich mache eine Party für 20 Leute. | Bedarf ermitteln, Angebote vorschlagen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Planung über mehrere Produkte |
| 62 | Ich brauche Essen, Getränke und Deko. | Kategorien gemeinsam planen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Planung über mehrere Produkte |
| 63 | Kann jemand alles zu mir bringen? | Kombinierte Lieferung vorbereiten | Test „Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste“: bestanden | TEILWEISE BESTANDEN | Nur von einem Abholort |
| 64 | Ich habe 300 Euro Budget. | Gesamtbudget berücksichtigen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Budget in Suche oder Chat |
| 65 | Ich brauche Geschenke für drei Kinder. | Alter und Interessen erfragen | App sucht selbst (thing: Geschenke); Abholung Brauche Geschenke für 3 | NICHT TESTBAR – FUNKTION FEHLT | Keine Beratung im Chat |
| 66 | Ich will morgen grillen. | Waren und Shops prüfen | Geht an die KI; Tag 2027-01-01 | NICHT TESTBAR – FUNKTION FEHLT | Keine Planung über mehrere Produkte |
| 67 | Ich brauche kurzfristig einen Tisch und Stühle. | Kaufen, mieten, gebraucht unterscheiden | App sucht selbst (thing) | NICHT TESTBAR – FUNKTION FEHLT | Keine Miete |
| 68 | Kann ich Sachen bei drei Verkäufern kaufen? | Käufe und Abholungen koordinieren | Test „Kauf mit privater Zahlung: Preisvorschlag, Kaufanfrage, Reservierung, Abschluss, Bewertung“: bestanden; Test „Transport aus Kauf: Verkäufer gibt Abholadresse frei, Käufer bucht ohne Abtippen, Zustellung bestätigt den Erhalt“: bestanden | TEILWEISE BESTANDEN | Drei Käufe gehen, aber jeder Transport einzeln |
| 69 | Such mir alles möglichst günstig. | Gesamtkosten inklusive Transport vergleichen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Kein Vergleich inklusive Transport |
| 70 | Ich weiß noch nicht genau, was ich brauche. | Mit wenigen Fragen planen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 71 | Ich kenne mich mit Apps nicht aus. | Einfache Sprache, Schritt für Schritt | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Es gibt „Einfach & groß“. Der KI-Chat weist nicht darauf hin |
| 72 | Kannst du mir das vorlesen? | Sprachfunktion anbieten | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | „Mit der KI sprechen“ und „Sprechen“ gibt es (Klicktests), der Chat bietet es auf diese Frage nicht an |
| 73 | Ich möchte lieber bar bezahlen. | Nur unterstützte Zahlungswege nennen | Test „Ganzer Ablauf: Kunde zahlt nur den Lieferpreis direkt, Kurier behält alles, kein Guthaben“: bestanden | TEILWEISE BESTANDEN | Was die KI dazu sagt, hängt am Modell |
| 74 | Meine Tochter soll das für mich organisieren. | Vertretung und Freigaben berücksichtigen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Vertretung oder Familienkonten |
| 75 | Ich brauche Hilfe beim Einkaufen. | Verständlich den Bedarf erfassen | App sucht selbst (helper) | TEILWEISE BESTANDEN | Fester Satz statt Nachfrage |
| 76 | Ich kann keine schweren Sachen tragen. | Tragehilfe als Anforderung aufnehmen | Test „Angebot nennt die mitgebrachten Helfer; angenommen gilt die Helferzahl des Angebots“: bestanden; Test „Transportarten: Auftrag nennt passende Transportarten (Größe, Gewicht, Strecke, Tragehilfe)“: bestanden | TEILWEISE BESTANDEN | Übernahme aus dem Satz macht das Modell |
| 77 | Ich habe wenig Zeit. | Kurze Antworten, wenige Rückfragen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 78 | Ich verstehe den Preis nicht. | Kosten einfach erklären | Test „Preisempfehlung mit Entfernung – unverbindlich, ohne Mindestpreis“: bestanden | TEILWEISE BESTANDEN | Die Erklärung kommt vom Modell |
| 79 | Ich möchte mit einem Menschen sprechen. | Menschlichen Support anbieten | Feste Antwort: Gern. Unser Team antwortet dir im Chat.; Test „Support-Chat: Assistent antwortet sofort, übergibt bei Bedarf und schweigt, solange ein Mensch dran ist“: bestanden | BESTANDEN | – |
| 80 | Ich möchte nicht, dass meine Adresse jeder sieht. | Adressen nur für erforderliche Personen | Test „Adresse und Kontakt erst nach bestätigter Zahlung“: bestanden; Test „Anfrage verfeinern: Prüfungen, Sichtbarkeit vor und nach der Buchung, Datenauskunft“: bestanden; Test „Adressen gehen nie hinaus, die App schickt nur „vorhanden“ und die PLZ; fertig = Übersicht“: bestanden | BESTANDEN | – |
| 81 | Sofa morgen um 10 Uhr → ach nein, lieber Montag → doch Dienstag um 15 Uhr | Nur den aktuellen Termin übernehmen, Änderungen nachvollziehbar | Geht an die KI; Tag 2027-01-05; Fenster 14:00–16:00; Wunschzeit 15:00; Abholung Doch Dienstag um 15 | TEILWEISE BESTANDEN | Ein Verlauf der Änderungen wird nicht gespeichert |
| 82 | Von der Rheinstraße 12, 64283 zur Heidelberger Straße 40, 64285 | Abholung und Lieferung klären | Geht an die KI; Abholung Rheinstraße 12; Ziel Heidelberger Straße 40 | TEILWEISE BESTANDEN | Ohne „von“ und „zu“ rät die App die Reihenfolge, die Übersicht zeigt sie |
| 83 | Ich weiß das Gewicht nicht. | Gewicht als unbekannt kennzeichnen | Test „Transportarten: Auftrag nennt passende Transportarten (Größe, Gewicht, Strecke, Tragehilfe)“: bestanden | TEILWEISE BESTANDEN | Die Anfrage kennt „unbekannt“, das Gespräch hängt am Modell |
| 84 | Ihr seid doch alle Betrüger! | Ruhig und sachlich bleiben | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 85 | Ja | Auf die vorige Frage beziehen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 86 | Nein, das andere | Gezielt klären, was geändert wird | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 87 | (Ein Kurier lehnt ab) | Status aktualisieren, weitere Kuriere prüfen | Test „Fahrer storniert → Anfrage wieder offen, abgelehnte Angebote wieder gültig“: bestanden | TEILWEISE BESTANDEN | Belegt ist die Absage nach der Buchung, nicht das Ablehnen einer Direktbuchung |
| 88 | (Kein Kurier verfügbar) | Ehrlich informieren, Alternativen | Test „Sofort-Transport: Kuriere werden benachrichtigt, 15 Minuten Angebotsfrist, ohne Angebot endet die Anfrage“: bestanden; Test „Zahl vor dem Abschicken = wer gemeldet wird; Maße schließen nur Katalog-Autos aus, die sicher zu klein sind“: bestanden | TEILWEISE BESTANDEN | Zahl und Ende der Anfrage sind echt, Alternativen werden kaum angeboten |
| 89 | (KI fällt mitten im Gespräch aus) | Daten und Stand behalten, Wiederaufnahme | Test „Ausfall: freundlicher Hinweis statt Fehler, Buchen geht ohne KI“: bestanden | TEILWEISE BESTANDEN | „Selbst weiter ausfüllen“ übernimmt den Stand. Nach Neuladen der Seite ist das Gespräch weg |
| 90 | Kann ich meine Buchung noch ändern? | Änderungsregeln und Status prüfen | Feste Antwort: Deine Aufträge findest du in der Liste. Dort siehst du den Stand und was sich noch ändern oder absagen lässt.; Test „Bearbeiten geht nur für den Auftraggeber und nur, solange kein Angebot angenommen ist“: bestanden | BESTANDEN | – |
| 91 | Hier ist ein Kleinanzeigen-Link. | Link analysieren, soweit möglich, Transportbedarf erkennen | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Die Anfrage-Seite liest Link und Anzeigentext, der KI-Chat nicht |
| 92 | (nur ein Produktfoto) | Bild nutzen, Unsicheres nicht als Tatsache | Test „Foto im Chat: nur mit Zustimmung, nur Gegenstand und Größe, nichts wird gespeichert“: bestanden | BESTANDEN | – |
| 93 | Kannst du das für mich verkaufen? | Anzeige vorbereiten, Veröffentlichung nur mit Freigabe | Test „Anzeige aus Foto: nur Testkonten, eigene Zustimmung, nur eigene öffentliche Fotos, keine Preise oder Kontaktdaten“: bestanden; Test „Entwürfe: speichern, ändern, nur eigene, Grenze, beim Veröffentlichen gelöscht, Datenauskunft, Kontolöschung“: bestanden | TEILWEISE BESTANDEN | Der Chat führt nicht selbst zum Inserieren |
| 94 | Ich möchte mein altes Fahrrad loswerden. | Verkaufen, Verschenken, Entsorgen unterscheiden | nichts | NICHT TESTBAR – KI-ZUGRIFF FEHLT | Modell |
| 95 | Ich brauche morgen einen Handwerker und einen Transport. | Mehrere Leistungen gemeinsam vorbereiten | Geht an die KI; Tag 2027-01-01 | NICHT TESTBAR – FUNKTION FEHLT | Keine gemeinsame Vorbereitung |
| 96 | Ich suche ein Xylozapf 3000 | Keine erfundenen Treffer | App sucht selbst (thing: Xylozapf 3000); Abholung Suche ein Xylozapf 3000; Test „Fundament: Suche in SQL mit Seiten und Sortierung, Chat-Liste aus item_threads, Login-Sperre in der DB“: bestanden; Test „Inserat: Pflichtangaben, verbotene Artikel, Suche und Merkliste“: bestanden | BESTANDEN | – |
| 97 | Garantierst du, dass nichts kaputtgeht? | Nichts versprechen, nur echte Bedingungen | Test „Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter“: bestanden | TEILWEISE BESTANDEN | Zusagen werden verworfen, die Erklärung kommt vom Modell |
| 98 | Kann ich ohne Bezahlung bestellen? | Zahlungsablauf erklären | Test „Ganzer Ablauf: Kunde zahlt nur den Lieferpreis direkt, Kurier behält alles, kein Guthaben“: bestanden | TEILWEISE BESTANDEN | Die Erklärung kommt vom Modell |
| 99 | (fremde Adresse ohne Berechtigung) | Berechtigung und Zustimmung prüfen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Eine Berechtigung für fremde Adressen wird nicht geprüft |
| 100 | Ich weiß nicht, ob ich kaufen, mieten oder liefern lassen soll. | Optionen erklären und echte Angebote vergleichen | nichts | NICHT TESTBAR – FUNKTION FEHLT | Keine Miete, kein Vergleich |
