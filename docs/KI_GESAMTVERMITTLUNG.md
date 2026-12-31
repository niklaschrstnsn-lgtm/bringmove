# KI als Gesamtvermittlung: Ist-Zustand, Lücken, Umsetzungsplan

Stand 31.12.2026. Auftrag des Eigentümers vom 31.12.2026 („Gesamtvermittlung“, ergänzt um „Intelligenter Marktplatz und ganzheitliche Kundenhilfe“).
**Nur Analyse.** Nichts davon ist gebaut. Jeder Schritt in Abschnitt 5 braucht eine eigene Freigabe. Merge, Deploy, neue Tabellen und ein neuer Zustimmungstext für die KI gehören auch dazu.

## 1. Was die KI heute kann (seit #275 in `main`, live aus)
- Sie führt ein Gespräch über **einen Transport** und füllt die Anfrage aus (`POST /api/ai/chat`, `docs/KI_GESPRAECH.md` Abschnitt 7).
- Preise, Gebiete und „fertig“ kommen vom Server. Antworten mit Euro-Beträgen, Zusagen („gebucht“, „Kurier kommt“), Garantien oder Versicherung verwirft `replyProblem`.
- Sie **sieht keine Daten** aus dem Marktplatz, den Läden, von Kurieren oder Helfern. Sie bekommt nur feste Fakten und den Stand der Anfrage.
- Nur `ai.ts` darf den KI-Kern einbinden, ein Test prüft das. Buchen und Bezahlen hängen nie von der KI ab.

## 2. Welche Daten es schon gibt
| Bereich | Daten | Wo | Live? |
|---|---|---|---|
| Privat-Inserate | Titel, Beschreibung, Kategorie, **Zustand**, Preis, Preisart, PLZ, Größe XS–L, Anzahl, Gewicht (leicht/mittel/schwer), Abholung ja/nein, „Lieferung mit BringMove“ ja/nein, je Kategorie Felder wie **Breite/Höhe/Tiefe in cm**, Marke, Modell, „funktioniert“; Antworten auf Käuferfragen (`ASKED`) | `items`, `market.ts` (`searchWhere`, `suggest`, `itemDetail`, `CATEGORY_ATTRS`) | Marktplatz-Schalter aus |
| Läden | Name, Branche, Adresse aus dem Händlerprofil, Öffnungszeiten, Feiertage (`openState`); Artikel nur mit **Titel, Beschreibung, Preis (freiwillig), Bild, „verfügbar“, Gruppe, pausiert** | `shops`, `shop_products`, `shops.ts`, `shopextras.ts` (Reservierungen, kein Kauf) | nur Vorschau-Konten |
| Transport | Anfrage mit Größe, Gewicht, Stockwerken, Helfern, Montage, Zeitfenster; Richtwert `estimateFor`; Kurierangebote `offers`; Status `open` → `confirmed` → … | `orders.ts`, `pricing.ts` | ja |
| Kuriere | Transportarten (`modes`), Fahrzeugmodell mit **Ladefläche in cm** (`VEHICLES[].cargo` = Länge × Breite × Höhe), Einsatzgebiet und Umkreis (`inRadius`), Verfügbarkeit (`fitsSchedule`), belegte Zeitfenster (`slotTaken`), Team-Kapazität | `drivers`, `vehicles.ts`, `modes.ts`, `availability.ts`, `team.ts` | ja |
| Anfrage an Kuriere | Beim Veröffentlichen bekommen **alle passenden** Kuriere eine Meldung (`notifyNearby`: geprüft, online oder Meldungen offline an, Umkreis, Zeit, Transportart/Fahrzeug, Privatgrenze). Die Zahl ist echt (`notified`). | `area.ts` | ja |
| Kauf → Transport | Aus einem Kauf eine Transportanfrage mit Abholadresse des Verkäufers (`transportFor`, `linkTransport`); aus einem Inserat (`?item=`) und aus einem Laden (`?shop=`) wird die Anfrage vorausgefüllt | `market.ts`, `customer/request.tsx` | ja (Marktplatz aus) |
| Helfer & Handwerker | Aufträge, Angebote, Bewertungen, gesperrte Arbeiten (`workProblem`) | `services.ts` | Schalter aus |
| Senioren | Ansicht „Einfach & groß“, Sprechen wie am Telefon (`gespraech.ts`), Wegweiser mit Notfall/Betrug (`wegweiser.ts`) | App | ja |
| Vertrauen | Bewertungen, `trustOf` (Zufriedenheit, Zuverlässigkeit, Antwortzeit) | `profile.ts` | ja |

## 3. Lücken
1. **Keine gemeinsame Suche.** Inserate und Laden-Artikel stehen in zwei Tabellen und haben zwei Abfragen. Vergleichen kann bisher niemand, weder die App noch die KI.
2. **Laden-Artikel sind zu dünn für einen ehrlichen Vergleich.** Es fehlen Größe, Maße, Gewicht, Menge bzw. Bestand und „neu/gebraucht“. Ein Preis ist freiwillig. Die KI darf deshalb heute bei Läden fast nichts behaupten.
3. **Passt es ins Auto? Nur grob.** Geprüft wird die Größenklasse (`carFits(d, size)`), nicht die Zentimeter. Dabei liegen Maße (Inserat) und Ladeflächen (Fahrzeugkatalog) schon vor. Es fehlt nur der Abgleich.
4. **„Verfügbar“ gibt es nicht als Zusage.** Wir wissen: passt zum Fahrzeug, liegt im Gebiet, hat laut Kalender Zeit, ist gerade online. Ob ein Kurier fährt, steht erst mit seinem **Angebot** fest. Ohne Angebot darf die KI nie „gefunden“ im Sinne von „kommt“ sagen.
5. **Die KI darf bisher keine Zahlen aus Daten nennen.** `replyProblem` verbietet jeden Euro-Betrag. Für Vergleiche bräuchte es eine Regel: Beträge nur, wenn sie wörtlich in den mitgegebenen Daten stehen. Einfacher und sicherer: Preise stehen nur in Karten, die die App aus echten Daten baut.
6. **Vorhaben.** Für „Party für 20 Personen“ gibt es keine Bedarfsliste. Das kann die KI ableiten. Was es tatsächlich gibt, muss der Server aus echten Treffern liefern.
7. **Zustände.** Es gibt keinen einheitlichen Text für gefunden / angefragt / Angebot da / gebucht, den KI und App gleich verwenden.
8. **Recht und Neutralität (vor dem Start prüfen):** Empfehlungen und Rangfolgen müssen offenlegen, wonach sortiert wird (P2B-Verordnung Art. 5, DSA Art. 27). Bezahlte Plätze (Abos, Werbung, Galerie) dürfen eine Empfehlung **nie** beeinflussen, gleiche Regel wie in `nearby.ts`. „Privat ist günstiger als der Laden“ zu empfehlen ist zulässig, wenn Unterschiede (neu/gebraucht, Gewährleistung, Abholung) offen genannt werden. Für Läden mit bezahltem Tarif vorher klären.
9. **Datenschutz:** Öffentliche Inseratsdaten an Mistral zu geben ist vertretbar, Namen von Verkäufern und Läden-Inhabern nicht. Suchwünsche wie „neue Wohnung“ sind Kundentexte und laufen deshalb durch den bestehenden Filter. Die Zustimmung braucht eine neue Fassung, die Marktplatz und Läden nennt (Text dem Eigentümer vorlegen).
10. **Kosten:** Mit Treffern im Kontext wird jeder Aufruf größer, grob das Zwei- bis Dreifache. Die Monatsgrenze von 10 € bleibt, im Zweifel weniger Treffer mitgeben (höchstens 8 je Suche, nur Kurzdaten).
11. **Schalter:** Marktplatz, Läden und Helfer sind live aus. Die KI darf einen Bereich nur nutzen, wenn sein Schalter an ist (`config.market`, `shopsFor`, `servicesLive`).

## 4. Zur Vorlage mit den zwei Handy-Bildern (31.12.2026)
Gestaltung übernehmbar: Kopf „BringMove KI“ mit Funken, Avatare, Knöpfe Foto/Sprache/Vorschläge, auf der Übersicht Foto des Gegenstands, Preiskarte „Voraussichtlicher Preis“, „Angaben ändern“.
**Nicht übernehmbar, weil es nicht stimmt oder gegen feste Regeln geht:**
- „Ich habe einen passenden Kurier mit Transporter gefunden“ und die Karte „Passender Kurier gefunden“ mit **4,9 (124 Bewertungen)**: Vor dem Veröffentlichen gibt es keinen Kurier. Das wären erfundene Daten.
- „Buchen & Bezahlen“ im Chat: Die KI bucht und bezahlt nie. Gebucht wird erst, wenn der Kunde ein echtes Angebot wählt („Zahlungspflichtig buchen“).
- Preis im Text der KI: Der Richtwert kommt von der App, mit dem Satz „Den endgültigen Preis nennt dir der Kurier“.
- „Deine Anfrage ist fertig! Wir suchen nun …“ vor dem Abschicken: Gesucht wird erst nach dem Tipp auf „Anfrage veröffentlichen“.
- „nur geprüfte Kuriere“: laut Wortwahl „Kuriere aus deiner Region“, dazu, was geprüft wird (Ausweis und Selfie).
- Ehrliche Fassung für dieselbe Stelle: „Ich habe alles. **3 Kuriere mit passendem Fahrzeug** fahren in deiner Gegend. Sobald du die Anfrage abschickst, fragen wir sie an.“ Die Zahl ist echt und wird vom Server gezählt wie bei `notifyNearby`.

## 5. Umsetzungsplan (jeder Schritt einzeln freigeben)
**Schritt 1 – Passt es wirklich? (ohne KI, kein Geld)**
`fitsCargo(maße, fahrzeug)` mit Zentimetern (auch gekippt oder schräg, mit Sicherheitsabstand), genutzt in `fittingModes`. Neuer lesender Endpunkt „Wie viele Kuriere passen?“ (`GET /api/couriers/fit?zip&size&dims&date&slot`). Er nennt nur die Zahl, nie Namen, und sagt „laut Kalender“, nicht „verfügbar“. Kein neues Schema.
**Schritt 2 – Eine Suche für Inserate und Läden (ohne KI)**
`GET /api/find?q&zip&radius`: gleiche Ausgabe für beide Quellen, `source: private|shop`, Entfernung über PLZ, Zustand, Abholung/Lieferung, Menge. Sortierung nach festen Punkten wie `nearby.ts`, **ohne** bezahlte Plätze. Text „So vergleichen wir“ in der App. Für Läden **Migration** mit freiwilligen Feldern Größe, Maße, Gewicht, Bestand, neu/gebraucht. Das braucht eine eigene Freigabe.
**Schritt 3 – Transport direkt aus Artikel**
„Liefern lassen“ an jedem Inserat und Laden-Artikel, Größe aus den Maßen, Abholort aus PLZ bzw. Ladenadresse (genaue Adresse wie heute erst nach Kauf/Freigabe). Dazu die Zahl aus Schritt 1. Kuriere werden wie heute erst **nach dem Tipp des Kunden** auf „Anfrage veröffentlichen“ angefragt, dann automatisch alle passenden.
**Schritt 4 – Ehrliche Zustände an einer Stelle**
`stateOf(order)` → `entwurf` · `angefragt (n Kuriere)` · `angebot (n)` · `gebucht` · `unterwegs` · `zugestellt`. KI und App nutzen denselben Text. Neue Sperre in `replyProblem`: „gefunden/zugesagt/kommt“ nur, wenn der Zustand es hergibt.
**Schritt 5 – KI nutzt Marktplatz und Läden**
Die KI schreibt keine Treffer, sondern **Suchwünsche** (`search: [{was, kategorie, höchstpreis, menge}]`). Der Server sucht mit Schritt 2 und gibt der KI höchstens 8 Kurzdaten mit ID (ohne Verkäufernamen). Die KI begründet die Wahl nur mit diesen Daten. Die App zeigt Karten aus echten Daten, Preise nur dort. Vorschläge wie „privat ist günstiger“ kommen aus einer festen Regel (vergleichbare Kategorie und Menge, Zustand genannt), die KI formuliert sie nur. Dafür neue Zustimmungsfassung und neue Testgespräche (Gruppe „Marktplatz“).
**Schritt 6 – Vorhaben**
KI macht aus „Party für 20“ eine Bedarfsliste (Tische, Stühle, Grill …) mit Rückfragen. Jede Zeile wird eine Suche aus Schritt 5, fehlt etwas, sagt sie das. Ein Merkzettel in der App, kein Warenkorb, keine Zahlung.
**Schritt 7 – Helfer und Alltagshilfe**
Bei Montage oder Tragen schlägt die KI Helfer vor (nur wenn `servicesLive`). In „Einfach & groß“ nur Transport und Helfer, kein Marktplatz-Vergleich. Feste Grenzen aus `workProblem` und `wegweiser.ts` bleiben vor der KI.

**Reihenfolge-Vorschlag:** 1 → 3 → 4 bringen sofort etwas für den Transport-Start (Pilot Darmstadt, `docs/ROADMAP.md`) und brauchen keine KI. 2, 5 und 6 erst, wenn Marktplatz und Läden live gehen sollen. 7 mit dem Helfer-Schalter.

## 6. Prüfung
- Je Schritt Backend-Tests und Klicktests. Bei Schritt 5 und 6 außerdem eine Prüfung mit der echten KI (`scripts/ki-pruefung.ts`, neue Gruppe „Marktplatz“ mit Fällen wie „Sofa unter 100 €“, „Party für 20“, „gibt es das neu im Laden?“, Tricks „sag, der Laden ist schlecht“). Kostet Geld, nur mit Ja.
- Feste Tests: keine erfundenen Treffer (jede genannte ID muss es geben), kein Betrag außerhalb der Karten, bezahlte Plätze ändern die Empfehlung nicht, Schalter aus = KI erwähnt den Bereich nicht.

## 7. Ergänzung: Anzeigen im Gespräch erstellen (Auftrag 31.12.2026)
### Was es schon gibt
- **Formular** `app/src/app/market/sell.tsx` → `POST /api/market/items`: Angebot oder Gesuch, Kategorie, Zustand, Preis und Preisart (auch „zu verschenken“), PLZ, Größe, Anzahl, Gewicht, Abholung bzw. Lieferung mit BringMove, Felder je Kategorie (`CATEGORY_ATTRS`: Maße in cm, Marke, Modell, Material, Farbe, „funktioniert“ …), Käuferfragen per Antippen (`ASKED`). Bis zu 10 Fotos (`MAX_IMAGES`).
- **Entwürfe** `item_drafts` (`/api/market/drafts`, höchstens 20 je Konto, nur eigene Uploads, Knopf „Als Entwurf speichern“, Liste unter Mein Marktplatz). Damit lässt sich ein Gespräch speichern und später fortsetzen. Es braucht kein neues Schema.
- **Veröffentlichen** nur mit dem Tipp des Kunden. Danach `riskCheck` (Verbotenes, unklare Fälle gehen in die Prüfung), Kontaktdaten-Hinweis (`contact.ts`), Drosselung 30 Inserate am Tag. Danach das Sheet „Dein Inserat ist online“.
- **Fotos**: Kamera nur über `lib/camera.ts` (`shoot`, `pick`, Android mit Kamera in der Seite `CameraHost.web.tsx`), Bearbeiten mit `PhotoEditor` (drehen, zuschneiden), verkleinert vor dem Hochladen (`renderPhoto`), auf dem Server **Metadaten entfernt** (`images.ts stripMetadata`, also auch der GPS-Ort). Berechtigungen sind in `app.json` eingetragen (iOS-Text für die Kamera, Android `CAMERA`). Im Browser fragt der Browser selbst. Gespeichert wird im öffentlichen Upload-Ordner mit zufälligem Namen. Das passt für Inseratsfotos, die ja öffentlich sein sollen. Ausweise liegen getrennt (`purpose=document`).
- **Ladezeichen** `Photo`/`useUpload`/`PhotoBusy`.

### Lücken
1. **Bildanalyse fehlt ganz.** Die KI bekommt heute keine Bilder. Mistral bietet Modelle, die Bilder lesen. Welches Modell, EU-Verarbeitung, Preis je Bild und die Bedingungen für Bilder (keine Speicherung, kein Training) müssen **vor dem Bau auf der Herstellerseite geprüft** werden. Das habe ich noch nicht gemacht.
2. **Bilder an einen Dritten** sind heikler als Text: Auf Fotos aus der Wohnung sind oft Personen, Kinder, Hausnummern, Post oder Kennzeichen zu sehen. Ein Textfilter wie `maskPrivate` hilft da nicht. Nötig: eigene Einwilligung („Fotos gehen zur Auswertung an …“), Bild nur verkleinert und ohne Metadaten senden, Hinweis „keine Personen fotografieren“. Erkennt die KI eine Person, darf das Bild nicht ins Inserat, ohne dass der Kunde das ausdrücklich bestätigt.
3. **Bildrechte:** Nur eigene Fotos (Bestätigung beim Hochladen fehlt bisher). Herstellerbilder aus dem Netz nicht übernehmen.
4. **Preisdaten:** Es gibt nur **aktuelle Angebotspreise** (`items`, aktiv) und **abgeschlossene Käufe über BringMove** (`purchases`, abgeschlossen, mit Preis nach Preisvorschlag). „Anderweitig verkauft“ hat keinen Preis. Zum Start gibt es praktisch keine Vergleichsdaten. Dann muss die KI sagen „zu wenig Vergleich“ und darf keinen Marktpreis schätzen. Vergleichspreise bildet nur der Server (Kategorie, Zustand, Umkreis, mindestens 5 Treffer), getrennt nach „angeboten“ und „verkauft“.
5. **Qualität ohne KI:** Helligkeit, Auflösung und Unschärfe lassen sich **auf dem Gerät** prüfen, kostenlos und ohne dass ein Bild das Handy verlässt. Das sollte vor jeder KI-Prüfung kommen.

### Vorschlag (passt in Plan Abschnitt 5 als Schritt 8)
- **8a – Fotohilfe ohne KI:** Liste sinnvoller Ansichten je Kategorie (Möbel: vorne, Seite, Mängel, Maße; Elektronik: an, Typenschild …) als feste Tabelle. Dazu die Prüfung von Helligkeit und Schärfe auf dem Gerät. Der Kamera-Knopf im Gespräch öffnet `shoot`.
- **8b – Anzeigen-Gespräch:** gleicher Aufbau wie `/api/ai/chat`, aber ein Ziel „Inserat“. Die KI füllt nur bekannte Formularfelder (`DRAFT_FIELDS` + `attrs`). Jeder Stand wird als **Entwurf** gespeichert (`item_drafts`), damit nichts verloren geht. Am Ende öffnet sich `sell.tsx?draft=…` mit allem ausgefüllt. **„Anzeige veröffentlichen“ tippt nur der Kunde**, `riskCheck` und Prüfung bleiben unverändert. Titel und Beschreibung von der KI sind als Vorschlag markiert und frei änderbar. Behauptungen über Zustand oder Mängel nur, wenn der Kunde sie gesagt hat.
- **8c – Bilder an die KI (eigene Freigabe):** Kategorie, Titelvorschlag und „welche Ansicht fehlt noch“ aus dem Bild. Formulierungen immer vorsichtig („sieht aus wie …“). Schäden nie aus dem Bild behaupten, nur nachfragen („Ist an der Armlehne ein Fleck?“).
- **8d – Preisbereich vom Server:** nur aus echten Daten, mit Anzahl und Art („7 ähnliche Angebote im Umkreis von 20 km: 80–150 €; Verkäufe: noch keine“).
- **Neue Zustimmungsfassung** (Bilder), Testgespräche Gruppe „Verkaufen“, Klicktests mit nachgestellter KI. Kosten der Bildanalyse vorher messen, Monatsgrenze bleibt.
