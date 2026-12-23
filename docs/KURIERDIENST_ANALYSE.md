# Kurier- und Lieferdienst: Bestandsaufnahme und Zielbild

Stand: 23.12.2026, geprüft auf `main` (`3213e9f`). **Nur Analyse. Es wurde kein Code geändert und nichts eingeschaltet.**

So wurde geprüft: Backend, App, Konsole und Doku gelesen. Zusätzlich wurde ein Dokumentenauftrag mit erfundenen Testkonten durch das echte Backend geschickt (Datenbank nur im Arbeitsspeicher, danach gelöscht). Nicht geprüft: Live-Server, echte Handys, echte Zahlungen. Die Rechtsfragen in Kapitel 7 sind Recherche, keine Rechtsberatung.

## Das Wichtigste vorab

1. **BringMove ist technisch schon ein Kurierdienst, nur nicht so benannt.** Im Test lief ein Auftrag „Vertragsunterlagen“ mit einem Fahrradkurier von der Anfrage über Angebot, Buchung und Abholung bis an die Haustür. Kunde zahlt im Beispiel 8,00 € + 2,99 € = 10,99 €. Es braucht keine neue Anwendung, sondern Ergänzungen.
2. **Es fehlen vor allem fünf Dinge:** passende Fragen je Lieferart, ein Empfänger auch für Privatkunden, ein sauberer Ablauf bei gescheiterter Zustellung, wiederkehrende Aufträge und der Einkauf für jemanden.
3. **Der Einkauf ist das schwierigste Stück.** Die heutige Zahlung kennt nur einen festen Betrag je Auftrag. Fremdes Geld für Waren wirft außerdem Fragen im Zahlungsrecht auf.
4. **Eine Rechtsfrage steht vor allen anderen:** Wer gewerbsmäßig adressierte Briefe oder Pakete bis 31,5 kg befördert, muss nach dem Postgesetz im Anbieterverzeichnis der Bundesnetzagentur stehen. Ob und für wen das bei BringMove gilt, ist offen. Es könnte auch heutige kleine Transporte betreffen (7.1).
5. **Vier Punkte des Auftrags widersprechen früheren Entscheidungen** und brauchen ein Ja oder Nein des Eigentümers (Kapitel 11): freie Preise, Kunde wählt den Kurier selbst, Reihenfolge der Roadmap, KI erst nach dem Codewort.

---

## 1. Welche Kurier- und Lieferfunktionen existieren bereits?

### 1.1 Dienstarten

| Gewünscht | Stand | Beleg |
|---|---|---|
| Kurierfahrten, lokale Lieferaufträge | **vorhanden** | `orders.ts` |
| Fuß-, Fahrrad-, Autokurier, dazu Lastenrad | **vorhanden** | `modes.ts` |
| Transporterkurier | **vorhanden** über Fahrzeugklasse und Fahrzeugbedarf | `vehicles.ts`, `vehicleneed.ts` |
| Dokumente | **teilweise**: geht als „Sonstiges, Größe XS“, ohne eigene Fragen. Kategorie „Dokumente“ wird abgelehnt | Test, `domain.ts` |
| Kleine Pakete | **teilweise**: Größe, Anzahl, Gewichtsklasse, zerbrechlich vorhanden. Kein Gewicht in kg, keine Maße | `items.ts`, `details.ts` |
| Fertigen Einkauf oder Ware im Geschäft abholen | **teilweise**: Abholort „Geschäft“ und Kachel „Waren abholen lassen“ vorhanden. Bestellnummer, Öffnungszeit und „schon bezahlt“ fehlen | `details.ts`, `CustomerHome.tsx` |
| Privat an Privat | **teilweise**: Kontakt am Abhol- und am Lieferort möglich, der Empfänger bekommt aber nichts | `details.ts` |
| Express | **teilweise**: Lieferung in 2 Stunden, 15 Minuten Angebotszeit, Anfrage 8–18 Uhr | `express.ts` |
| Geplant | **vorhanden**: bis 14 Tage voraus, Zeitfenster von 2 Stunden | `domain.ts` |
| Einkaufen für jemanden | **fehlt** | – |
| Wiederkehrend | **fehlt** (nur „Ähnlichen Transport erneut anfragen“) | `PastList.tsx` |

### 1.2 Die 23 Schritte des Auftragsablaufs

| Nr. | Schritt | Stand |
|---|---|---|
| 1–2 | Erstellen, Pflichtangaben prüfen | **vorhanden**, auch als Entwurf speicherbar |
| 3 | Preis oder Preisvorschlag | **vorhanden** als unverbindlicher Richtwert |
| 4 | Kunde bestätigt | **vorhanden** |
| 5 | Zahlung | **vorhanden, andere Reihenfolge**: erst wenn der Kunde ein Angebot annimmt, weil vorher kein Preis feststeht |
| 6–8 | Freigabe, Suche, Kurier wird informiert | **vorhanden**: Mitteilung an alle passenden Kuriere gleichzeitig |
| 9 | Kurier nimmt an | **anders**: Kurier macht ein Angebot, der Kunde nimmt es an. Nur bei Direktbuchung bestätigt der Kurier |
| 10–13 | Bestätigung, Anfahrt, Ankunft, Übernahme | **vorhanden**, 6-stelliger Abholcode |
| 14 | Abholung dokumentieren | **vorhanden**: 2 Pflichtfotos, Uhrzeit, Abhakliste |
| 15–16 | Unterwegs, Kunde sieht Fortschritt | **vorhanden**, Live-Standort nur mit Zustimmung des Kuriers |
| 17–19 | Ankunft, Übergabe, Bestätigung | **vorhanden**, 4-stelliger Übergabecode |
| 20 | Liefernachweis | **teilweise**: Code, Uhrzeit und 2 Fotos werden gespeichert. Name der empfangenden Person und Unterschrift fehlen |
| 21–23 | Abschluss, Abrechnung, gegenseitige Bewertung | **vorhanden** (Zahlungen nur im Testmodus) |

### 1.3 Die 14 gewünschten Status

Ein zweites Statussystem ist nicht nötig. Zwölf der vierzehn Anzeigen lassen sich aus dem Bestand ableiten.

| Gewünschte Anzeige | Heute |
|---|---|
| Auftrag erstellt, Kurier wird gesucht | `open` |
| Zahlung ausstehend | Zahlungsstatus im Moment der Angebotsannahme (`payments.ts`), kein Auftragsstatus |
| Auftrag bestätigt, Kurier gefunden | `confirmed` |
| Kurier unterwegs zur Abholung | **fehlt**: zwischen `confirmed` und `at_pickup` gibt es kein Signal |
| Am Abholort angekommen | `at_pickup` |
| Sendung übernommen, Lieferung unterwegs | `in_transit` |
| Am Lieferort angekommen | `at_dropoff` |
| Zugestellt | `delivered` |
| Problem bei der Zustellung | Vermerk am Auftrag (`issue_at`, `issue_stage`), Status bleibt stehen |
| Auftrag abgebrochen | `cancelled`, dazu `expired` für nicht vermittelt |
| Rückgabe erforderlich | **fehlt** |

### 1.4 Nachweise

| Nachweis | Stand |
|---|---|
| Übergabebestätigung, Zustellcode, Zeitstempel | **vorhanden** |
| Zustellfoto | **vorhanden**, aber mit 2 Fotos Pflicht statt freiwillig |
| Name der empfangenden Person | **fehlt** |
| Digitale Unterschrift | **fehlt** |
| Dokumentierter Zustellversuch | **teilweise**: Problemmeldung mit Uhrzeit und Fall, aber nur die letzte Meldung steht am Auftrag |

### 1.5 Vermittlung: die zehn Kriterien

| Kriterium | Stand |
|---|---|
| Entfernung zum Abholort, Strecke | **vorhanden**, geschätzt als Luftlinie zwischen Postleitzahlgebieten |
| Verfügbarkeit | **vorhanden** (Wochentage, Zeiten, Abwesenheit) |
| Transportmittel, Größe | **vorhanden** (Tabelle unten) |
| Gewicht | **teilweise**: nur leicht, mittel, schwer, unbekannt |
| Zeitliche Anforderungen | **vorhanden** |
| Express | **teilweise**, siehe 3.5 |
| Erfahrung und Freigaben | **teilweise**: Prüfung des Kuriers ja, Freigabe je Dienstart nein |
| Laufende Aufträge | **vorhanden**, aber streng: ein Einzelkurier hat je Zeitfenster nur eine Fahrt |
| Erreichbarkeit der Orte | **fehlt**: Öffnungszeiten von Geschäften sind unbekannt |

| Transportart | Größe bis | Gewicht bis | Strecke bis | Teile bis |
|---|---|---|---|---|
| Zu Fuß | XS | 5 kg | 2 km | 2 |
| Fahrrad | S | 15 kg | 8 km | 3 |
| Lastenrad | M | 40 kg | 8 km | 6 |
| Auto/Transporter | je nach Fahrzeugklasse | – | Umkreis des Kuriers | – |

Mehrfache verbindliche Annahme ist ausgeschlossen: Bei einer Buchung werden die anderen Angebote abgelehnt und Angebote des Kuriers im selben Zeitfenster zurückgezogen.

### 1.6 Umfeld

- **Kurierbereich:** Verfügbarkeit, Aufträge, aktive Fahrt, Verdienst, Auszahlung, Bewertungen, Navigation, Onboarding und Fahrzeugprüfung sind vorhanden.
- **Kundenbereich:** aktuelle und frühere Aufträge, Chat, Verfolgung, Problem melden, Storno, Beleg, Bewertung sind vorhanden.
- **Unternehmen:** geprüftes Händlerprofil mit Lieferung an Endkunden samt E-Mail und Verfolgungslink (`recipients.ts`). Transportunternehmen mit Teamfahrern (`team.ts`).
- **Konsole:** Aufträge, Zahlungen, Fälle, Statistik, Prüfungen, Protokoll und Rechte sind vorhanden. Nachweise und Zuordnungen lassen sich dort je Auftrag erweitern.

---

## 2. Welche vorhandenen Transportworkflows können wiederverwendet werden?

| Baustein | Verwendung für Kurieraufträge |
|---|---|
| `orders` mit Statusmaschine | **unverändert** für alle Lieferarten. Kein eigener „Kurierauftrag“ |
| Angebote, Direktbuchung, Festpreis-Angebote | **unverändert**. Ein Kurier kann „Dokumente in Darmstadt, 8 €“ schon heute als Festpreis-Angebot einstellen |
| `modes.ts`, `vehicleneed.ts` | **unverändert**. Entscheidet automatisch zwischen Fuß, Rad, Lastenrad, Auto, Transporter |
| `notifyNearby` | **unverändert**, ergänzt um die Lieferart im Text |
| `items.ts` | Paketliste sofort nutzbar. Vorbild für die Einkaufsliste |
| `details.ts` | zerbrechlich, Abholort, Übergabeort, Ansprechpartner |
| `recipients.ts` | Grundlage für Empfänger bei Privatkunden |
| `issues.ts` | Grundlage für Zustellversuch und Rückgabe |
| `express.ts` | Grundlage für Expresslieferungen |
| `jobs.ts` | führt wiederkehrende Aufträge aus, kein neuer Dienst nötig |
| `payments.ts`, `payouts.ts`, `refunds.ts`, `receipts.ts`, `tips.ts` | **unverändert** für die Lieferung selbst |
| Chat, Mitteilungen, Bewertungen, Fälle, Konsole | **unverändert** |

Bewährtes Muster im Projekt: Jede Ergänzung bekommt ein eigenes Modul und eine eigene neue Tabelle. **Fehlt dort die Zeile, verhält sich der Auftrag wie bisher.** So bleiben alte Aufträge und ältere App-Versionen heil.

---

## 3. Welche Funktionen fehlen?

### 3.1 Auftragserstellung
- Auswahl der Lieferart als erster Schritt und danach nur passende Fragen.
- Persönliche Übergabe oder vereinbarte andere Übergabe.
- Beim Abholen: „Ich bin selbst der Absender“. Heute spricht das Formular vom „Verkäufer“, auch wenn jemand eigene Unterlagen verschickt.
- Abholung im Geschäft: Name des Geschäfts, Bestellnummer, „bereits bezahlt“.
- Gewicht in kg und Maße als freiwillige Angabe.

### 3.2 Sperrliste trifft Falsches
Der Filter für verbotene Gegenstände sucht nur nach Wortteilen. Im Test:

| Gesperrt, obwohl harmlos | Erlaubt, obwohl zu klären |
|---|---|
| „Sor**tier**te Unterlagen“, „Stoff**tier**“, „Quar**tier**plan“ | „Bier und Wein“ |
| „**Hund**ert Flyer“, „**Hund**ekorb“ | „Bargeld“ |
| „**Lebensmittel**einkauf“ | „Restaurantbestellung“, „Brötchen vom Bäcker“ |

Die harmlosen Treffer sind ein bestehender Fehler. Er lässt sich klein und unabhängig beheben.

### 3.3 Empfänger
- Privatkunden bekommen bei einem Empfänger die Meldung „für freigegebene Händlerkonten möglich“. Sie müssen den Übergabecode heute selbst weitergeben.
- Der Empfänger braucht zwingend eine E-Mail-Adresse. Für ältere Menschen ist das eine Hürde.

### 3.4 Einkaufen für jemanden
Es fehlt komplett: Geschäft, Einkaufsliste mit Marke und Menge, Alternativen erlauben oder verbieten, Budget, Rückfrage mit Antwort des Kunden, Kassenbon, Abrechnung der Waren und mehrere Geschäfte.

### 3.5 Express
Der Sofort-Transport wird auch angenommen, wenn **kein einziger Kurier online ist** (im Test bestätigt). Der Kunde erfährt erst nach 15 Minuten, dass niemand kommt. Der Auftrag verlangt das Gegenteil.

### 3.6 Ablehnen und Weitergeben
Eine offene Anfrage kann ein Kurier nicht ablehnen oder ausblenden. Nur bei der Direktbuchung gibt es „Ablehnen“, danach geht die Anfrage an alle. Weil immer alle passenden Kuriere gleichzeitig informiert werden, blockiert eine Absage niemanden. **Anders bei der Direktbuchung:** Antwortet der gewählte Kurier gar nicht, gibt es keine Frist. Andere Kuriere sehen die Anfrage nicht, und sie läuft erst mit dem Ende des Zeitfensters ab. Hier muss sie nach einer Wartezeit automatisch an alle gehen.

### 3.7 Problemfälle

| Problemfall | Heute | Lücke |
|---|---|---|
| Kurier erscheint nicht | Hilfe über Support | eigene Meldung des Kunden mit Folge |
| Kunde nicht erreichbar | Grund vorhanden | – |
| Empfänger nicht erreichbar | über denselben Grund „Kunde nicht angetroffen“ | eigener Grund, Zustellversuch zählen |
| Abhol- oder Lieferadresse falsch | Grund vorhanden | Adresse korrigieren, Mehrweg regeln |
| Geschäft geschlossen | nur „Anderer Grund“ | eigener Grund |
| Ware nicht verfügbar | nur „Anderer Grund“ | Teil des Einkaufsablaufs |
| Zu groß oder zu schwer | „Passt nicht ins Fahrzeug“ | „zu schwer“ für Fuß und Rad |
| Kunde storniert | bis zur Abholung kostenlos | danach nur über den Support |
| Kurier storniert | Anfrage wird wieder offen, alte Angebote gelten wieder | – |
| Verzögerung | vorhanden, **nur bis zur Abholung** | auch unterwegs |
| Beschädigung | Fall, Foto, Erstattung, Haftung | – |
| Verlust | Support | eigener Grund |
| Annahme verweigert | nur „Anderer Grund“ | eigener Grund und Rückgabe |
| Zustellung nicht möglich | neuer Termin | Rückgabe, Ablageort, Kosten |
| Zahlung schlägt fehl | Auftrag wird nicht bestätigt | beim Einkauf neu zu regeln |
| Internet fällt aus | Fehlermeldung, erneut versuchen | bewusst einfach lassen, siehe Risiken |

**Größte Lücke:** Scheitert die Zustellung, liegt die Sendung beim Kurier und der Kunde kann nur einen neuen Termin wählen. Ein Storno wird abgelehnt, eine Rückgabe gibt es nicht. Bei einem Sofa ist das selten, bei Dokumenten und Essen Alltag.

### 3.8 Weitere Lücken
- Wiederkehrende Aufträge mit Pause, Überspringen, Ende und Stammkurier.
- Mehrere kleine Aufträge eines Einzelkuriers im selben Zeitfenster.
- Mehrere Stopps in einem Auftrag, Sammeltouren.
- Geschäftskunden: gespeicherte Adressen, Sammelauftrag, Mitarbeiterzugänge, Rechnungsübersicht.
- KI-Unterstützung in der App (bewusst noch nicht, siehe Kapitel 11).

---

## 4. Welche Datenbank- und Backend-Komponenten müssen erweitert werden?

Vorschlag: **keine bestehende Tabelle ändern**, nur neue Tabellen am Ende von `migrations.ts`. Jede Migration braucht eine eigene Freigabe.

| Neue Tabelle | Inhalt | Modul |
|---|---|---|
| `order_service` | Lieferart, Übergabeart, Geschäft, Bestellnummer, „bezahlt“, freiwillig Gewicht und Maße | neu `delivery.ts` |
| `order_receivers` | Empfänger bei Privatkunden: Name, freiwillig E-Mail, Verfolgungslink | `recipients.ts` erweitern |
| `order_proofs` | Nachweise: empfangende Person, Unterschrift, Art der Übergabe | neu `proofs.ts` |
| `order_attempts` | jeder Zustellversuch mit Zeit, Grund und Ergebnis | `issues.ts` erweitern |
| `order_returns` | Rückgabe: Grund, Termin, vereinbarte Kosten, Abschluss | neu `returns.ts` |
| `order_series`, `order_series_dates` | Wiederholung und einzelne Termine | neu `series.ts` |
| `offer_skips` | „Nicht interessiert“ des Kuriers | `area.ts` und Markt |
| `shopping_orders`, `shopping_items`, `shopping_questions` | Einkaufsliste, Budget, Rückfragen, Kassenbon | neu `shopping.ts` |
| `business_addresses`, `business_members` | Adressbuch und Mitarbeiterrechte | `business.ts` erweitern |

Warum `order_receivers` neben `order_recipients`? Die bestehende Tabelle verlangt eine E-Mail-Adresse. Sie zu ändern hieße, eine Live-Tabelle umzubauen. Beide werden über **eine** Funktion gelesen, damit kein zweites System entsteht. Alternative: ein leerer Text als E-Mail. Das wäre kürzer, aber unsauber.

**Anzupassende Stellen**

| Stelle | Änderung |
|---|---|
| `domain.ts` | Sperrliste mit ganzen Wörtern |
| `orders.ts` `createOrder` | neue freiwillige Angaben annehmen. Fehlen sie, bleibt alles gleich |
| `orders.ts` `confirmPickup`/`confirmDelivery` | Zahl der Pflichtfotos je Lieferart, nur mit Zustimmung |
| `orders.ts` `slotTaken` | mehrere kleine Aufträge je Zeitfenster, nur für Kurierlieferungen |
| `express.ts` | vorher prüfen, ob passende Kuriere online sind |
| `orders.ts` Direktbuchung | nach einer Wartezeit ohne Antwort an alle freigeben |
| `issues.ts` | neue Gründe und Zustellversuch |
| `privacy.ts` | neue Daten in Auskunft und Löschung aufnehmen |
| `staff.ts` | neue Angaben im Auftrag der Konsole |

**Rückgabe ohne neuen Auftragsstatus:** Ein neuer Wert in `orders.status` würde alle Abfragen und ältere App-Versionen betreffen. Sicherer ist es, die Rückgabe wie heute das „Problem“ als Vermerk neben dem Status zu führen und in der App als „Rückgabe erforderlich“ anzuzeigen.

---

## 5. Welche Benutzeroberflächen müssen angepasst oder neu erstellt werden?

| Seite | Anpassung |
|---|---|
| Startseite Kunde (`CustomerHome.tsx`) | verständlicher Einstieg „Etwas liefern lassen“ neben „Transport anfragen“, im bestehenden Kachelstil |
| Anfrage (`customer/request.tsx`) | **dasselbe Formular**, Fragen je Lieferart. Die Möbelfragen (Stockwerk, Montage, Tragen) entfallen bei Dokumenten |
| Auftrag des Kunden (`order/[id].tsx`) | Lieferart, Empfänger, Nachweis ansehen, Rückgabe |
| Kurier: Angebotsansicht (`driver/job`) | Lieferart, geschätzte Dauer, „Nicht interessiert“ |
| Kurier: Abholung und Übergabe | Name der empfangenden Person, bei Bedarf Unterschrift |
| Kurier: Problem melden (`driver/issue`) | passende Gründe je Lieferart |
| Verfolgungsseite `/sendung/…` | auch für private Empfänger |
| Konsole, Auftragsdetail | Nachweise, Zustellversuche, Rückgabe, Rückfragen |

**Neu:** Einkaufsliste mit Rückfragen (Kunde und Kurier), „Regelmäßige Lieferungen“ (Kunde), Adressbuch und Mitarbeiter (Geschäftskunden), Übersicht „Wiederkehrende Aufträge“ (Konsole).

Gestaltung: vorhandene Bausteine aus `ui.tsx`, ruhig, wenig Text, große Tippflächen. Keine neue Farbwelt und keine zweite Startseite.

---

## 6. Welche Abhängigkeiten bestehen zu Zahlung, Vermittlung, Benachrichtigung und Tracking?

### Zahlung
- Für alle Lieferungen **ohne** Einkauf ist keine Änderung nötig: Lieferpreis + 2,99 € Servicegebühr, 8 % Provision vom Lieferpreis.
- `payments.ts` kennt **einen festen Betrag je Auftrag**. Er wird bei der Buchung eingezogen und nach dem Übergabecode freigegeben. Teilbeträge, Nachzahlung und Budget gibt es nicht.
- Auf den Warenwert eines Einkaufs dürfen keine 8 % berechnet werden. Sonst zahlt der Kurier Provision auf fremdes Geld.
- Bei Kleinaufträgen fällt die Servicegebühr stark ins Gewicht: Bei 8 € Lieferpreis macht sie rund 27 % des Gesamtpreises aus. Keine Änderung vorgeschlagen, aber im Piloten beobachten.
- Echte Zahlungen sind noch nicht angeschlossen.

### Vermittlung
- Es gibt **keine automatische Zuteilung**. Alle passenden Kuriere erfahren gleichzeitig von der Anfrage, machen Angebote, und der Kunde wählt. Das bleibt der einzige Weg, auch für Kurieraufträge.
- Die Sperre „eine Fahrt je Zeitfenster“ schützt vor Verspätungen, verhindert aber heute das Kuriergeschäft mit mehreren kleinen Sendungen.

### Benachrichtigung
- App-Mitteilung, E-Mail, SMS und Sammel-E-Mail sind vorhanden. Neu nötig: Rückfrage beim Einkauf (dringend, mit Frist), nicht vermittelter Serientermin, Rückgabe.
- SMS an Empfänger kosten Geld und brauchen Guthaben. Deshalb zuerst E-Mail oder Code zum Weitergeben.

### Tracking
- Verfolgung läuft je Auftrag getrennt. Damit ist auch bei mehreren Lieferungen eines Kuriers jede Sendung einzeln sichtbar.
- Liefert ein Kurier mehrere Sendungen, darf kein Kunde an der Karte die Adresse eines anderen erkennen. Vor Touren ist das eigens zu prüfen.
- Ankunftszeiten sind Schätzungen und müssen so heißen.

---

## 7. Welche rechtlichen Fragen sind noch offen?

Die amtlichen Seiten waren aus dieser Umgebung nicht direkt abrufbar. Die Angaben stammen aus Suchergebnissen zu diesen Seiten und müssen vor einer Entscheidung am Original geprüft werden.

### 7.1 Postgesetz (neu, bisher nirgends dokumentiert)
Gefunden:
- Postdienstleistungen dürfen nur Anbieter erbringen, die im Anbieterverzeichnis der Bundesnetzagentur stehen. Der Antrag ist **vor** Beginn zu stellen (§ 4 PostG). [Q1]
- Pakete sind adressierte Sendungen bis 31,5 kg. Anbieter können auch einzelne Personen sein. [Q2]
- Kurierdienste, bei denen eine Sendung persönlich begleitet direkt gefahren wird, ordnen ältere Berichte der Bundesnetzagentur den Postdienstleistungen zu. Die IHK Cottbus nennt auch Kurierfahrer und Subunternehmer. [Q3, Q4]
- Geprüft werden Zuverlässigkeit, Leistungsfähigkeit und Fachkunde. Eine Übergangsfrist lief im August 2026 ab. [Q5]
- Ein Anbieter darf nur eingetragene Anbieter beauftragen. [Q1]

Offen:
1. Muss **jeder Kurier** eingetragen sein, auch zu Fuß, mit dem Rad oder als Privatperson?
2. Ist **BringMove als Vermittler** selbst Anbieter, oder ist die reine Vermittlung ausgenommen?
3. Fallen nur Briefe und Pakete darunter, oder auch ein Stuhl, ein Schlüssel oder ein Einkauf?
4. **Betrifft das schon die heutigen kleinen Transporte (Größe XS und S)?**
5. Welche Pflichten folgen aus dem Postgeheimnis, zum Beispiel für Fotos, auf denen Absender und Empfänger lesbar sind?

Empfehlung: schriftliche Anfrage an die Bundesnetzagentur und den Anwalt, bevor „Dokumente“ und „Pakete“ beworben oder live geschaltet werden. Bauen und testen ist davon unabhängig möglich.

### 7.2 Einkauf und fremdes Geld
- Darf BringMove Warengeld einziehen und an den Kurier weitergeben? Das berührt das Zahlungsdiensteaufsichtsgesetz und geht voraussichtlich nur über den Zahlungsanbieter.
- Wer ist Käufer der Ware? Wer trägt das Risiko bei Rückgabe, Mangel oder falscher Marke?
- Wie wird der Auslagenersatz beim Kurier steuerlich behandelt, und zählt er bei der Meldung an das Finanzamt mit?

### 7.3 Besondere Waren

| Ware | Stand der Recherche | Vorschlag bis zur Klärung |
|---|---|---|
| Rezeptpflichtige Medikamente | Boten der Apotheke sind zulässig (§ 17 ApBetrO). Ob ein Plattformkurier im Auftrag des Kunden darf, ist nicht geklärt [Q6] | gesperrt lassen |
| Alkohol, Tabak | Mehrere Quellen verlangen eine Alterskontrolle bei der Übergabe, Einzelheiten sind umstritten [Q7] | sperren |
| Verpackte Lebensmittel | Registrierungspflicht für Lebensmittelunternehmer. Ob Kuriere darunter fallen, blieb offen [Q8] | erst nach Auskunft der Lebensmittelüberwachung |
| Warme oder gekühlte Speisen | Hygiene und Kühlkette | später |
| Bargeld, Schmuck, Ausweise | Haftung ungeklärt | ausschließen |

### 7.4 Weitere Fragen
- **Plattformarbeit:** Die Umsetzungsfrist der EU-Richtlinie lief am 2.12.2026 ab. Laut Berichten bis November 2026 lag kein deutscher Entwurf vor. [Q9] Vorgegebene Preise, automatische Zuteilung und Strafen für Ablehnung können als Kontrolle gelten.
- **Versicherung:** Deckt die Versicherung der Kuriere Dokumente, Schlüssel und Lebensmittel? Was gilt bei Rad und zu Fuß? Bis dahin nichts versprechen.
- **Private Kuriere:** Heute ist nur eine Fahrtkostenbeteiligung mit dem Auto vorgesehen. Passt das zu regelmäßigen Kurierfahrten?
- **Datenschutz:** Empfänger haben kein Konto. Nötig sind Information, Löschfrist und Datenschutztext. Eine Unterschrift ist ein zusätzliches Personendatum, deshalb nur bei Bedarf.
- **Einkaufslisten** können Rückschlüsse auf Gesundheit zulassen, zum Beispiel bei Windeln oder Diabetikerprodukten. Kurze Löschfrist vorsehen.

---

## 8. Wie sieht der vollständige neue Soll-Workflow aus?

### 8.1 Gemeinsamer Ablauf

```
Kunde: Was möchtest du liefern lassen?
  Dokument/Schlüssel · Paket · Abholung im Geschäft · Einkauf erledigen lassen · Möbel/Transport (wie heute)
        ↓ nur passende Fragen
Abholung (Absender) → Lieferung (Empfänger) → Zeit (sofort, geplant, regelmäßig) → Übersicht
        ↓
[open]        passende Kuriere werden informiert, sie machen Angebote
              Kunde nimmt eines an und zahlt (heutiger Ablauf)
[confirmed]   Empfänger wird informiert, wenn angegeben
[at_pickup]   Abholcode und Foto
[in_transit]  Verfolgung für Kunde und Empfänger
[at_dropoff]  ├─ übergeben: Code, wenn gewünscht Name oder Unterschrift → [delivered]
              └─ nicht möglich: Zustellversuch wird festgehalten
                   ├─ neuer Termin → [in_transit]
                   ├─ andere Übergabe (z. B. Nachbar) nach Zustimmung des Kunden → [delivered]
                   └─ Rückgabe an den Absender → Abschluss über den Fall
```

### 8.2 Je Lieferart

| Lieferart | Fragt zusätzlich | Fragt nicht | Nachweis (Vorschlag) |
|---|---|---|---|
| Dokument/Schlüssel | persönliche Übergabe, Empfänger, vertraulich | Größe, Gewicht, Montage, Tragen | Code + Name der empfangenden Person, Unterschrift auf Wunsch |
| Paket | Größe, Gewicht, Anzahl, zerbrechlich | Montage | Code + Foto |
| Abholung im Geschäft | Geschäft, Bestellnummer, bezahlt ja/nein | Abholkontakt privat | Code + Foto |
| Privat an Privat | Absender, Empfänger | – | Code |
| Einkauf | siehe 8.3 | – | Code + Kassenbon |

Vertrauliche Dokumente sollen auf Fotos nicht lesbar sein. Statt zwei Fotos reicht dort der verschlossene Umschlag.

### 8.3 Einkauf für jemanden

1. Kunde nennt Geschäft (oder „egal“), Artikel, Marke, Menge und Höchstbudget.
2. Je Artikel: „Nur genau das“ oder „Ähnliches ist in Ordnung“ oder „Bitte erst fragen“. **Voreinstellung: erst fragen.**
3. Kuriere nennen ihren Preis für Einkauf und Lieferung. Der Warenwert steht daneben als eigener Betrag.
4. Kurier hakt im Geschäft ab. Fehlt etwas, bekommt der Kunde Foto, Preis und die Knöpfe „Nehmen“ oder „Weglassen“. **Ohne Antwort wird der Artikel weggelassen.**
5. Kurier fotografiert den Kassenbon. Über das Budget hinaus darf nichts gekauft werden.
6. Übergabe mit Code. Der Beleg zeigt Ware, Lieferung und Servicegebühr getrennt.

Für die Bezahlung der Ware gibt es drei Wege:

| Weg | Vorteil | Nachteil |
|---|---|---|
| A. Kunde bezahlt direkt beim Geschäft, Kurier holt nur ab | sofort möglich, kein fremdes Geld | nicht jedes Geschäft bietet das an |
| B. Kurier legt aus, Kunde erstattet ihm die Ware direkt gegen Kassenbon | keine Änderung an der BringMove-Zahlung | kein Schutz über die Plattform, Risiko beim Kurier |
| C. Budget wird über den Zahlungsanbieter zurückgelegt und nach Kassenbon abgerechnet | bester Schutz für beide | neue Zahlungslogik, Rechtsprüfung und echter Zahlungsanbieter nötig |

**Empfehlung: mit A starten, C erst mit echtem Zahlungsanbieter bauen.** Weg B nicht anbieten, bevor ein Anwalt ihn geprüft hat.

### 8.4 Express
Vor der Auswahl prüft das System, ob mindestens ein geprüfter Kurier online ist, im Umkreis liegt, zur Sendung passt und keine Fahrt hat. Wenn nicht: „Gerade ist kein Kurier verfügbar“ mit den nächsten freien Zeitfenstern. Angezeigt werden keine Namen und keine Anzahl. Der Text lautet „Kuriere sind gerade online“, nicht „Lieferung garantiert“.

### 8.5 Wiederkehrend
- Eine Serie ist nur der Plan. Für jeden Termin entsteht rechtzeitig ein **ganz normaler Auftrag**. Zahlung, Codes und Status bleiben damit unverändert.
- Stammkurier: Er bekommt den Termin zuerst als Direktbuchung. Lehnt er ab oder antwortet nicht, geht die Anfrage an alle.
- Findet sich niemand, gilt der Termin als „nicht vermittelt“ und der Kunde wird informiert. Er wird nie als erledigt gezählt.
- Kunden können pausieren, fortsetzen, einen Termin überspringen oder ändern und die Serie beenden.
- Offen: Die Zahlung braucht je Termin eine Zustimmung oder eine vorher erteilte Vollmacht. Im ersten Schritt bestätigt der Kunde jeden Termin mit einem Tipp.

---

## 9. Welche Umsetzungsschritte sind notwendig?

Jedes Paket ist klein, bekommt einen eigenen PR mit Tests und Vorher-Nachher-Bildern und wird **einzeln freigegeben**.

| Paket | Inhalt | Neue Tabellen | Voraussetzung |
|---|---|---|---|
| **0** | Sperrliste reparieren („Stofftier“, „Hundert Flyer“) | keine | Freigabe |
| **1** | Lieferart wählen, passende Fragen für Dokument, Paket, Abholung im Geschäft und Privat an Privat | `order_service` | E1, E2 |
| **2** | Empfänger für Privatkunden, Name der empfangenden Person, Unterschrift auf Wunsch | `order_receivers`, `order_proofs` | Paket 1, Datenschutztext |
| **3** | Gescheiterte Zustellung: neue Gründe, Zustellversuch, Rückgabe | `order_attempts`, `order_returns` | E5 |
| **4** | Express nur mit verfügbarem Kurier, Antwortfrist bei Direktbuchung, „Nicht interessiert“ | `offer_skips` | – |
| **5** | Mehrere kleine Aufträge je Zeitfenster | keine | E4 |
| **6** | Regelmäßige Lieferungen | `order_series`, `order_series_dates` | Paket 1 |
| **7** | Geschäftskunden: Adressbuch, Sammelauftrag, Mitarbeiter | `business_addresses`, `business_members` | Paket 6 |
| **8** | Einkauf für jemanden | `shopping_*` | E3, Rechtsprüfung, Zahlungsanbieter |
| **9** | Sammeltouren als Vorschlag | später | genug echte Aufträge |
| **10** | KI füllt den Entwurf aus | später | Codewort VERSCHMELZEN |

Pakete 0 bis 4 bringen am meisten und ändern Zahlung und Preise nicht. Alles Neue bleibt hinter einem Schalter, bis der Eigentümer es freigibt.

### Testszenarien

| Szenario | Heute | Mit Paket |
|---|---|---|
| 1 Dokument verschicken | läuft als „Sonstiges“ (im Test bis zum Lieferort) | 1, 2 |
| 2 Kleines Paket | läuft | 1 |
| 3 Einkauf abholen | teilweise | 1 |
| 4–6 Marke, Alternative erlaubt oder verboten | fehlt | 8 |
| 7 Expressauftrag annehmen | läuft über Angebot | 4 |
| 8–9 Ablehnen, zweiter Kurier | läuft bei Direktbuchung nach Ablehnung, nicht bei fehlender Antwort | 4 |
| 10 Geplante Lieferung | läuft | – |
| 11–12 Wiederkehrend, Termin überspringen | fehlt | 6 |
| 13 Zustellcode | läuft | – |
| 14–15 Empfänger nicht da, Zustellung scheitert | teilweise, nur neuer Termin | 3 |
| 16 Storno | läuft bis zur Abholung | – |
| 17 Zahlungsfehler | Auftrag wird nicht bestätigt | – |
| 18 Mehrere Aufträge getrennt verfolgen | läuft | 5 |

Bei jedem Paket laufen zusätzlich alle vorhandenen Tests, damit Transport und Montage sicher weiter funktionieren.

---

## 10. Welche Risiken und Seiteneffekte müssen verhindert werden?

| Risiko | Schutz |
|---|---|
| Bestehende Aufträge ändern ihr Verhalten | neue Angaben freiwillig, keine Zeile = wie bisher, eigener Test dafür |
| Ältere App-Versionen brechen | keine neuen Statuswerte, bestehende Antworten nur ergänzen |
| Doppelte Gebühr oder Provision auf Waren | Warenwert nie in `price_cents`, `pricing.ts` bleibt unverändert |
| Zweites System entsteht | Kurierauftrag ist immer ein normaler Eintrag in `orders` |
| Kurier nimmt zu viel an und kommt zu spät | Obergrenze je Zeitfenster und Strecke, Möbel bleiben bei einer Fahrt |
| Express verspricht zu viel | Prüfung vor der Auswahl und erneut beim Absenden |
| Kunde und Kurier zahlen am System vorbei | Schutz der Kontaktdaten bleibt, kein Weg B ohne Entscheidung |
| Vertrauliche Unterlagen auf Fotos | Hinweis vor dem Foto, Umschlag statt Inhalt, Löschfrist |
| Missbrauch für verbotene Waren | bessere Sperrliste, Meldung durch Kuriere, Kurier darf ablehnen |
| Fremde Empfängerdaten | nur nötige Angaben, Löschung in Auskunft und Aufräumjob |
| Code ohne Verbindung bestätigen | bewusst nicht vorgesehen. Der Server muss Codes prüfen, sonst ließen sie sich fälschen |
| Serien erzeugen doppelte Aufträge | je Serie und Tag höchstens ein Auftrag, in der Datenbank erzwungen |
| Zu viele Fragen im Formular | je Lieferart nur nötige Felder, höchstens vier Schritte wie heute |
| Zu viele Baustellen vor dem Start | kleine Pakete, Darmstadt zuerst, Stopp nach jedem Paket möglich |

---

## 11. Entscheidungen des Eigentümers

| Nr. | Frage | Möglichkeiten | Empfehlung |
|---|---|---|---|
| **E1** | Kurierdienst jetzt? Die Roadmap sagt: erst Transport startfähig machen | a) jetzt voll · b) nur Pakete 0–4 · c) später | **b**, weil sie den vorhandenen Transport mit verbessern |
| **E2** | Lebensmittel erlauben? Das Wort ist gesperrt, „Restaurantbestellung“ nicht | a) gesperrt lassen · b) verpackte, bezahlte Einkäufe erlauben · c) alles | **a** bis zur Auskunft, danach b. Medikamente und Alkohol gesperrt |
| **E3** | Wie wird die Ware beim Einkauf bezahlt? | Wege A, B, C aus 8.3 | **A**, später C |
| **E4** | Mehrere kleine Aufträge je Zeitfenster? | a) nein · b) bis zu 3 bei Fuß, Rad und kleinen Sendungen | **b**. Die Zahl 3 ist eine Annahme für den Piloten |
| **E5** | Wer zahlt eine Rückgabe? | a) kostenlos · b) Kurier und Kunde vereinbaren einen Preis · c) Support entscheidet | **c** im Piloten, danach feste Regel mit Anwalt |
| **E6** | Automatischer Preis mit Zuschlägen? Beschlossen ist: Kurier nennt seinen Preis | a) Richtwert mit Aufschlüsselung · b) fester Plattformpreis | **a**. b ändert das Geschäftsmodell und erhöht das Risiko bei der Plattformarbeit |
| **E7** | Automatische Zuteilung? Heute wählt der Kunde | a) so lassen · b) System teilt zu | **a**, aus demselben Grund |
| **E8** | Zwei Pflichtfotos bei Dokumenten? | a) wie heute · b) ein Foto vom verschlossenen Umschlag | **b** |
| **E9** | KI im Kurierdienst? | a) nach Codewort VERSCHMELZEN · b) sofort | **a**. Alles muss ohne KI funktionieren |

Bis zu einer Antwort gilt jeweils der heutige Stand.

---

## Quellen der Rechtsrecherche (Suche am 23.12.2026)

- **Q1** § 4 PostG: https://www.gesetze-im-internet.de/postg_2024/__4.html
- **Q2** § 3 PostG: https://www.gesetze-im-internet.de/postg_2024/__3.html
- **Q3** Tätigkeitsbericht Post 2018/2019 der Bundesnetzagentur (vor der Gesetzesänderung): https://data.bundesnetzagentur.de/Bundesnetzagentur/SharedDocs/Mediathek/Berichte/2019/post_20182019.pdf
- **Q4** IHK Cottbus, KEP und Postdienste: https://www.ihk.de/cottbus/wirtschaftsregion/branchen/verkehr/aktuelle-brancheninformationen/kurier-express-und-paketdienste-kep-postdienste-6254876
- **Q5** Anbieterverzeichnis der Bundesnetzagentur: https://www.bundesnetzagentur.de/DE/Fachthemen/Post/Anbieterverzeichnis/start.html
- **Q6** § 17 ApBetrO: https://www.gesetze-im-internet.de/apobetro_1987/__17.html und Gutachten des Bundestags: https://www.bundestag.de/blob/490510/24ee6bf1c2877d171fca3ed7c96d5b46/wd-9-075-16-pdf-data.pdf
- **Q7** IT-Recht Kanzlei zu Alkohol im Online-Verkauf: https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html
- **Q8** IT-Recht Kanzlei zur Registrierung von Lebensmittelunternehmen: https://www.it-recht-kanzlei.de/registrierungspflicht-lebensmittelunternehmen-haendler.html
- **Q9** Bericht zur Plattformarbeitsrichtlinie: https://www.pressebox.de/pressemitteilung/validato-ag/plattformarbeit-in-deutschland-die-eu-richtlinie-die-frist-am-2-dezember-2026-und-das-fehlende-deutsche-umsetzungsgesetz/boxid/1320991
