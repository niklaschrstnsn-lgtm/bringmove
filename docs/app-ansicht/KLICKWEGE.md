# Klickwege der App

Automatisch erzeugt aus `e2e/katalog/klickwege/` (Browser-Demo, leere Datenbank, nur Testdaten und Testzahlung). **Nicht von Hand bearbeiten**: neu erzeugen.

**So liest du die Bilder:** Jeder Schritt zeigt den Bildschirm so, wie man ihn sieht. Das Element, auf das als Nächstes getippt wird, ist **rot umrandet**. Darunter steht, was getippt wird; das nächste Bild zeigt, wohin es führt.

## Übersicht

| Nr. | Weg | Rolle | Schritte | Status |
|---|---|---|---|---|
| 01 | [Erster Besuch: als Kunde registrieren und Handynummer bestätigen](#01-kunde-registrieren) | Gast → Kunde | 5 | vollständig |
| 02 | [Navigation des Kunden: Leiste, Anfragen-Knopf, Postfach, Profil](#02-kunde-navigation) | Kunde | 10 | vollständig |
| 03 | [Transport anfragen in vier Schritten](#03-transport-anfragen) | Kunde | 7 | vollständig |
| 04 | [Als Kurier registrieren und Prüfung einreichen](#04-kurier-werden) | Gast → Kurier | 14 | vollständig |
| 05 | [Kurier geht online und gibt ein Angebot ab](#05-kurier-angebot) | Kurier | 4 | vollständig |
| 06 | [Kunde vergleicht Angebote und bucht](#06-kunde-bucht) | Kunde | 5 | vollständig |
| 07 | [Kurier holt ab (Code des Verkäufers + Fotos) und fährt zum Lieferort](#07-kurier-abholung) | Kurier | 5 | vollständig |
| 08 | [Kunde prüft den Gegenstand und gibt den Übergabe-Code frei](#08-kunde-uebergabecode) | Kunde | 4 | vollständig |
| 09 | [Kurier bestätigt die Übergabe und sieht den Verdienst](#09-kurier-uebergabe) | Kurier | 6 | vollständig |
| 10 | [Kunde bewertet den Kurier und öffnet den Beleg](#10-kunde-bewerten-beleg) | Kunde | 8 | vollständig |
| 11 | [Artikel verkaufen: als Entwurf speichern, später veröffentlichen](#11-verkaufen-entwurf) | Kunde als Verkäufer | 9 | vollständig |
| 12 | [Käufer findet den Artikel und sendet eine Kaufanfrage; Verkäufer nimmt an](#12-kaufen) | Käufer / Verkäufer | 11 | vollständig |

---

<a id="01-kunde-registrieren"></a>
## 01 · Erster Besuch: als Kunde registrieren und Handynummer bestätigen

**Rolle:** Gast → Kunde

### Schritt 1: Startseite für Gäste (ohne Anmeldung, ohne Tab-Leiste)

<img src="klickwege/01-kunde-registrieren/01.jpg" width="300" alt="Startseite für Gäste (ohne Anmeldung, ohne Tab-Leiste)">

Adresse: `/`  
➡️ **Tippen auf „Als Kunde registrieren“**

### Schritt 2: Registrierung ausgefüllt (Auge zeigt das Passwort, Wiederholung, Zustimmung)

<img src="klickwege/01-kunde-registrieren/02.jpg" width="300" alt="Registrierung ausgefüllt (Auge zeigt das Passwort, Wiederholung, Zustimmung)">

Adresse: `/register?role=customer`  
➡️ **Tippen auf „Konto erstellen“**

### Schritt 3: Handynummer bestätigen (Pflicht für Kunden vor dem Buchen)

<img src="klickwege/01-kunde-registrieren/03.jpg" width="300" alt="Handynummer bestätigen (Pflicht für Kunden vor dem Buchen)">

Adresse: `/customer/verify`  
➡️ **Tippen auf „Code per SMS senden“**

### Schritt 4: Code eingegeben (Demo zeigt den SMS-Code an)

<img src="klickwege/01-kunde-registrieren/04.jpg" width="300" alt="Code eingegeben (Demo zeigt den SMS-Code an)">

Adresse: `/customer/verify`  
➡️ **Tippen auf „Bestätigen“**

### Schritt 5: Übersicht des Kunden nach der Registrierung (kein Punkt der Leiste aktiv)

<img src="klickwege/01-kunde-registrieren/05.jpg" width="300" alt="Übersicht des Kunden nach der Registrierung (kein Punkt der Leiste aktiv)">

Adresse: `/customer`


---

<a id="02-kunde-navigation"></a>
## 02 · Navigation des Kunden: Leiste, Anfragen-Knopf, Postfach, Profil

**Rolle:** Kunde

### Schritt 1: Übersicht

<img src="klickwege/02-kunde-navigation/01.jpg" width="300" alt="Übersicht">

Adresse: `/customer`  
➡️ **Tippen auf „Aufträge“ in der Leiste**

### Schritt 2: Aufträge (Laufend / Vergangen), noch leer

<img src="klickwege/02-kunde-navigation/02.jpg" width="300" alt="Aufträge (Laufend / Vergangen), noch leer">

Adresse: `/customer/orders`  
➡️ **Tippen auf „Markt“**

### Schritt 3: Marktplatz mit Suchkopf, Schnellfiltern und Kategorien

<img src="klickwege/02-kunde-navigation/03.jpg" width="300" alt="Marktplatz mit Suchkopf, Schnellfiltern und Kategorien">

Adresse: `/customer/market`  
➡️ **Tippen auf den Mittelknopf „Anfragen“**

### Schritt 4: Auswahl „Was möchtest du machen?“: Transport anfragen (Hauptfunktion), Artikel verkaufen oder Gesuch aufgeben

<img src="klickwege/02-kunde-navigation/04.jpg" width="300" alt="Auswahl „Was möchtest du machen?“: Transport anfragen (Hauptfunktion), Artikel verkaufen oder Gesuch aufgeben">

Adresse: `/customer/market`  
➡️ **Schließen und „Nachrichten“ antippen**

### Schritt 5: Nachrichten (Support-Chat ist immer da)

<img src="klickwege/02-kunde-navigation/05.jpg" width="300" alt="Nachrichten (Support-Chat ist immer da)">

Adresse: `/customer/messages`  
➡️ **Tippen auf „Profil“**

### Schritt 6: Profil: Postfach, Verlauf, Marktplatz, Einstellungen, Hilfe & Support, Datenschutz, Abmelden

<img src="klickwege/02-kunde-navigation/06.jpg" width="300" alt="Profil: Postfach, Verlauf, Marktplatz, Einstellungen, Hilfe & Support, Datenschutz, Abmelden">

Adresse: `/customer/profile`

### Schritt 7: Profil

<img src="klickwege/02-kunde-navigation/07.jpg" width="300" alt="Profil">

Adresse: `/customer/profile`  
➡️ **Tippen auf „Hilfe & Support“**

### Schritt 8: Hilfe & Support

<img src="klickwege/02-kunde-navigation/08.jpg" width="300" alt="Hilfe & Support">

Adresse: `/help`

### Schritt 9: Übersicht (aktiven Punkt erneut antippen führt hierher)

<img src="klickwege/02-kunde-navigation/09.jpg" width="300" alt="Übersicht (aktiven Punkt erneut antippen führt hierher)">

Adresse: `/customer`  
➡️ **Tippen auf das Postfach oben rechts**

### Schritt 10: Postfach: Nachrichten und Benachrichtigungen

<img src="klickwege/02-kunde-navigation/10.jpg" width="300" alt="Postfach: Nachrichten und Benachrichtigungen">

Adresse: `/inbox`


---

<a id="03-transport-anfragen"></a>
## 03 · Transport anfragen in vier Schritten

**Rolle:** Kunde

### Schritt 1: Übersicht

<img src="klickwege/03-transport-anfragen/01.jpg" width="300" alt="Übersicht">

Adresse: `/customer`  
➡️ **Tippen auf „Transport anfragen“**

### Schritt 2: Schritt 1 Gegenstand: oben „Online gekauft? Link einfügen“, darunter Bezeichnung, Kategorie, Größe, Gewicht, Fotos, Helfer, Montage

<img src="klickwege/03-transport-anfragen/02.jpg" width="300" alt="Schritt 1 Gegenstand: oben „Online gekauft? Link einfügen“, darunter Bezeichnung, Kategorie, Größe, Gewicht, Fotos, Helfer, Montage">

Adresse: `/customer/request`

### Schritt 3: Schritt 1 ausgefüllt

<img src="klickwege/03-transport-anfragen/03.jpg" width="300" alt="Schritt 1 ausgefüllt">

Adresse: `/customer/request`  
➡️ **Tippen auf „Weiter“**

### Schritt 4: Schritt 2 Abholung: Adresse, PLZ (zeigt Stadtteil und Servicegebiet), Stockwerk, Verkäufer-Handynummer

<img src="klickwege/03-transport-anfragen/04.jpg" width="300" alt="Schritt 2 Abholung: Adresse, PLZ (zeigt Stadtteil und Servicegebiet), Stockwerk, Verkäufer-Handynummer">

Adresse: `/customer/request`  
➡️ **Tippen auf „Weiter“**

### Schritt 5: Schritt 3 Lieferung und Zeit: Adresse, Tag, Zeitfenster

<img src="klickwege/03-transport-anfragen/05.jpg" width="300" alt="Schritt 3 Lieferung und Zeit: Adresse, Tag, Zeitfenster">

Adresse: `/customer/request`  
➡️ **Tippen auf „Weiter“**

### Schritt 6: Schritt 4 Übersicht mit Richtwert und „Ändern“-Links

<img src="klickwege/03-transport-anfragen/06.jpg" width="300" alt="Schritt 4 Übersicht mit Richtwert und „Ändern“-Links">

Adresse: `/customer/request`  
➡️ **Tippen auf „Anfrage veröffentlichen“**

### Schritt 7: Nach dem Veröffentlichen: Anfrage wartet auf Angebote

<img src="klickwege/03-transport-anfragen/07.jpg" width="300" alt="Nach dem Veröffentlichen: Anfrage wartet auf Angebote">

Adresse: `/customer`


---

<a id="04-kurier-werden"></a>
## 04 · Als Kurier registrieren und Prüfung einreichen

**Rolle:** Gast → Kurier

### Schritt 1: Startseite für Gäste

<img src="klickwege/04-kurier-werden/01.jpg" width="300" alt="Startseite für Gäste">

Adresse: `/`  
➡️ **Tippen auf „Als Kurier registrieren“**

### Schritt 2: Registrierung als Kurier (Handynummer Pflicht)

<img src="klickwege/04-kurier-werden/02.jpg" width="300" alt="Registrierung als Kurier (Handynummer Pflicht)">

Adresse: `/register?role=driver`  
➡️ **Tippen auf „Konto erstellen“**

### Schritt 3: Anmeldung Schritt 1: Geburtsdatum

<img src="klickwege/04-kurier-werden/03.jpg" width="300" alt="Anmeldung Schritt 1: Geburtsdatum">

Adresse: `/driver/onboarding`

### Schritt 4: Geburtsdatum eingetragen

<img src="klickwege/04-kurier-werden/04.jpg" width="300" alt="Geburtsdatum eingetragen">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“**

### Schritt 5: Wie bist du unterwegs? Auto, Lastenrad, Fahrrad, zu Fuß (mehrere möglich)

<img src="klickwege/04-kurier-werden/05.jpg" width="300" alt="Wie bist du unterwegs? Auto, Lastenrad, Fahrrad, zu Fuß (mehrere möglich)">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“ (Auto gewählt)**

### Schritt 6: Ausweis: Vorder- und Rückseite fotografieren

<img src="klickwege/04-kurier-werden/06.jpg" width="300" alt="Ausweis: Vorder- und Rückseite fotografieren">

Adresse: `/driver/onboarding`

### Schritt 7: Ausweis: beide Seiten aufgenommen

<img src="klickwege/04-kurier-werden/07.jpg" width="300" alt="Ausweis: beide Seiten aufgenommen">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“**

### Schritt 8: Führerschein: Vorder- und Rückseite fotografieren

<img src="klickwege/04-kurier-werden/08.jpg" width="300" alt="Führerschein: Vorder- und Rückseite fotografieren">

Adresse: `/driver/onboarding`

### Schritt 9: Führerschein: beide Seiten aufgenommen

<img src="klickwege/04-kurier-werden/09.jpg" width="300" alt="Führerschein: beide Seiten aufgenommen">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“**

### Schritt 10: Live-Selfie für den Abgleich mit dem Ausweis

<img src="klickwege/04-kurier-werden/10.jpg" width="300" alt="Live-Selfie für den Abgleich mit dem Ausweis">

Adresse: `/driver/onboarding`

### Schritt 11: Selfie aufgenommen

<img src="klickwege/04-kurier-werden/11.jpg" width="300" alt="Selfie aufgenommen">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“**

### Schritt 12: Fahrzeug: Marke/Modell aus dem Katalog oder „Anderes Fahrzeug“, Kennzeichen

<img src="klickwege/04-kurier-werden/12.jpg" width="300" alt="Fahrzeug: Marke/Modell aus dem Katalog oder „Anderes Fahrzeug“, Kennzeichen">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Weiter“**

### Schritt 13: Gewerbe & Versicherung (Kleingewerbe nötig, Nachweis kann nachgereicht werden)

<img src="klickwege/04-kurier-werden/13.jpg" width="300" alt="Gewerbe & Versicherung (Kleingewerbe nötig, Nachweis kann nachgereicht werden)">

Adresse: `/driver/onboarding`  
➡️ **Tippen auf „Zur Prüfung einreichen“**

### Schritt 14: Start des Kuriers nach dem Einreichen (Demo gibt die Prüfung automatisch frei)

<img src="klickwege/04-kurier-werden/14.jpg" width="300" alt="Start des Kuriers nach dem Einreichen (Demo gibt die Prüfung automatisch frei)">

Adresse: `/driver`


---

<a id="05-kurier-angebot"></a>
## 05 · Kurier geht online und gibt ein Angebot ab

**Rolle:** Kurier

### Schritt 1: Start des Kuriers, offline

<img src="klickwege/05-kurier-angebot/01.jpg" width="300" alt="Start des Kuriers, offline">

Adresse: `/driver`  
➡️ **Tippen auf „Online gehen“**

### Schritt 2: Online: passende Anfragen in der Nähe

<img src="klickwege/05-kurier-angebot/02.jpg" width="300" alt="Online: passende Anfragen in der Nähe">

Adresse: `/driver`  
➡️ **Tippen auf die Anfrage „Kommode“**

### Schritt 3: Anfrage: nur Stadtteil sichtbar, Preisvorschlag, Helfer, „Womit lieferst du?“

<img src="klickwege/05-kurier-angebot/03.jpg" width="300" alt="Anfrage: nur Stadtteil sichtbar, Preisvorschlag, Helfer, „Womit lieferst du?“">

Adresse: `/driver/job/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Angebot abgeben“**

### Schritt 4: Angebot abgegeben – wartet auf die Entscheidung des Kunden

<img src="klickwege/05-kurier-angebot/04.jpg" width="300" alt="Angebot abgegeben – wartet auf die Entscheidung des Kunden">

Adresse: `/driver/job/o_QhIQ0mD3vcAo`


---

<a id="06-kunde-bucht"></a>
## 06 · Kunde vergleicht Angebote und bucht

**Rolle:** Kunde

### Schritt 1: Übersicht: laufende Anfrage mit neuem Angebot

<img src="klickwege/06-kunde-bucht/01.jpg" width="300" alt="Übersicht: laufende Anfrage mit neuem Angebot">

Adresse: `/customer`  
➡️ **Tippen auf „Kommode“ (führt direkt zu den Angeboten)**

### Schritt 2: Angebote: Preis (Endpreis), Bewertung, Fahrzeug bzw. Transportart

<img src="klickwege/06-kunde-bucht/02.jpg" width="300" alt="Angebote: Preis (Endpreis), Bewertung, Fahrzeug bzw. Transportart">

Adresse: `/customer/offers/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Angebot wählen“**

### Schritt 3: Buchung abschließen (Testzahlung, kein echtes Geld)

<img src="klickwege/06-kunde-bucht/03.jpg" width="300" alt="Buchung abschließen (Testzahlung, kein echtes Geld)">

Adresse: `/customer/offers/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Zahlungspflichtig buchen“**

### Schritt 4: Gebucht

<img src="klickwege/06-kunde-bucht/04.jpg" width="300" alt="Gebucht">

Adresse: `/customer`  
➡️ **Tippen auf „Kommode“**

### Schritt 5: Auftrag gebucht: Kurier, Zeitfenster, Abholcode für den Verkäufer, Chat

<img src="klickwege/06-kunde-bucht/05.jpg" width="300" alt="Auftrag gebucht: Kurier, Zeitfenster, Abholcode für den Verkäufer, Chat">

Adresse: `/customer/order/o_QhIQ0mD3vcAo`


---

<a id="07-kurier-abholung"></a>
## 07 · Kurier holt ab (Code des Verkäufers + Fotos) und fährt zum Lieferort

**Rolle:** Kurier

### Schritt 1: Start des Kuriers mit gebuchter Fahrt

<img src="klickwege/07-kurier-abholung/01.jpg" width="300" alt="Start des Kuriers mit gebuchter Fahrt">

Adresse: `/driver`  
➡️ **Tippen auf „Meine Fahrt“**

### Schritt 2: Meine Fahrt: Abholort, Navigation, Chat

<img src="klickwege/07-kurier-abholung/02.jpg" width="300" alt="Meine Fahrt: Abholort, Navigation, Chat">

Adresse: `/driver/ride`  
➡️ **Tippen auf „Ich bin am Abholort“**

### Schritt 3: Abholung: Code des Verkäufers und zwei Fotos

<img src="klickwege/07-kurier-abholung/03.jpg" width="300" alt="Abholung: Code des Verkäufers und zwei Fotos">

Adresse: `/driver/pickup/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Abholung bestätigen“**

### Schritt 4: Unterwegs zum Lieferort

<img src="klickwege/07-kurier-abholung/04.jpg" width="300" alt="Unterwegs zum Lieferort">

Adresse: `/driver/ride`  
➡️ **Tippen auf „Ich bin am Lieferort“**

### Schritt 5: Am Lieferort: wartet auf den Übergabe-Code des Kunden

<img src="klickwege/07-kurier-abholung/05.jpg" width="300" alt="Am Lieferort: wartet auf den Übergabe-Code des Kunden">

Adresse: `/driver/drop/o_QhIQ0mD3vcAo`


---

<a id="08-kunde-uebergabecode"></a>
## 08 · Kunde prüft den Gegenstand und gibt den Übergabe-Code frei

**Rolle:** Kunde

### Schritt 1: Übersicht: Kurier ist da

<img src="klickwege/08-kunde-uebergabecode/01.jpg" width="300" alt="Übersicht: Kurier ist da">

Adresse: `/customer`  
➡️ **Tippen auf „Kommode“ (führt direkt zur Übergabe)**

### Schritt 2: Übergabe bestätigen: erst prüfen, dann Code zeigen – Knopf noch gesperrt

<img src="klickwege/08-kunde-uebergabecode/02.jpg" width="300" alt="Übergabe bestätigen: erst prüfen, dann Code zeigen – Knopf noch gesperrt">

Adresse: `/customer/code/o_QhIQ0mD3vcAo`  
➡️ **Beide Häkchen setzen**

### Schritt 3: Vor dem Code: Vollständigkeit und Schäden bestätigen

<img src="klickwege/08-kunde-uebergabecode/03.jpg" width="300" alt="Vor dem Code: Vollständigkeit und Schäden bestätigen">

Adresse: `/customer/code/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Code anzeigen“**

### Schritt 4: Übergabe-Code für den Kurier (Testdaten)

<img src="klickwege/08-kunde-uebergabecode/04.jpg" width="300" alt="Übergabe-Code für den Kurier (Testdaten)">

Adresse: `/customer/code/o_QhIQ0mD3vcAo`


---

<a id="09-kurier-uebergabe"></a>
## 09 · Kurier bestätigt die Übergabe und sieht den Verdienst

**Rolle:** Kurier

### Schritt 1: Meine Fahrt am Lieferort

<img src="klickwege/09-kurier-uebergabe/01.jpg" width="300" alt="Meine Fahrt am Lieferort">

Adresse: `/driver/ride`  
➡️ **Tippen auf „Übergabe bestätigen“**

### Schritt 2: Übergabe: Code des Kunden und zwei Fotos

<img src="klickwege/09-kurier-uebergabe/02.jpg" width="300" alt="Übergabe: Code des Kunden und zwei Fotos">

Adresse: `/driver/drop/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Übergabe bestätigen“**

### Schritt 3: Fahrt abgeschlossen: Verdienst (Testgeld), Kunde bewerten

<img src="klickwege/09-kurier-uebergabe/03.jpg" width="300" alt="Fahrt abgeschlossen: Verdienst (Testgeld), Kunde bewerten">

Adresse: `/driver/complete/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „5 Sterne“**

### Schritt 4: Bewertung gewählt

<img src="klickwege/09-kurier-uebergabe/04.jpg" width="300" alt="Bewertung gewählt">

Adresse: `/driver/complete/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Nächsten Auftrag finden“**

### Schritt 5: Profil des Kuriers

<img src="klickwege/09-kurier-uebergabe/05.jpg" width="300" alt="Profil des Kuriers">

Adresse: `/driver/profile`  
➡️ **Tippen auf „Verdienst & Auszahlungen“**

### Schritt 6: Verdienst & Auszahlungen

<img src="klickwege/09-kurier-uebergabe/06.jpg" width="300" alt="Verdienst & Auszahlungen">

Adresse: `/driver/earnings`


---

<a id="10-kunde-bewerten-beleg"></a>
## 10 · Kunde bewertet den Kurier und öffnet den Beleg

**Rolle:** Kunde

### Schritt 1: Übersicht nach der Lieferung (Hinweis zum Bewerten)

<img src="klickwege/10-kunde-bewerten-beleg/01.jpg" width="300" alt="Übersicht nach der Lieferung (Hinweis zum Bewerten)">

Adresse: `/customer`

### Schritt 2: Aufträge → Vergangen

<img src="klickwege/10-kunde-bewerten-beleg/02.jpg" width="300" alt="Aufträge → Vergangen">

Adresse: `/customer/orders`  
➡️ **Tippen auf „Kommode“**

### Schritt 3: Zugestellter Auftrag

<img src="klickwege/10-kunde-bewerten-beleg/03.jpg" width="300" alt="Zugestellter Auftrag">

Adresse: `/customer/order/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Kurier bewerten“**

### Schritt 4: Bewertung

<img src="klickwege/10-kunde-bewerten-beleg/04.jpg" width="300" alt="Bewertung">

Adresse: `/customer/rate/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Bewertung abgeben“**

### Schritt 5: Nach dem Bewerten zurück auf der Übersicht

<img src="klickwege/10-kunde-bewerten-beleg/05.jpg" width="300" alt="Nach dem Bewerten zurück auf der Übersicht">

Adresse: `/customer`  
➡️ **Tippen auf „Aufträge“**

### Schritt 6: Aufträge → Vergangen

<img src="klickwege/10-kunde-bewerten-beleg/06.jpg" width="300" alt="Aufträge → Vergangen">

Adresse: `/customer/orders`  
➡️ **Tippen auf „Kommode“**

### Schritt 7: Zugestellter und bewerteter Auftrag

<img src="klickwege/10-kunde-bewerten-beleg/07.jpg" width="300" alt="Zugestellter und bewerteter Auftrag">

Adresse: `/customer/order/o_QhIQ0mD3vcAo`  
➡️ **Tippen auf „Beleg ansehen“**

### Schritt 8: Beleg für den Kunden (Endpreis, kein Steuerbeleg)

<img src="klickwege/10-kunde-bewerten-beleg/08.jpg" width="300" alt="Beleg für den Kunden (Endpreis, kein Steuerbeleg)">

Adresse: `/receipt/o_QhIQ0mD3vcAo`


---

<a id="11-verkaufen-entwurf"></a>
## 11 · Artikel verkaufen: als Entwurf speichern, später veröffentlichen

**Rolle:** Kunde als Verkäufer

### Schritt 1: Übersicht

<img src="klickwege/11-verkaufen-entwurf/01.jpg" width="300" alt="Übersicht">

Adresse: `/customer`  
➡️ **Tippen auf den Mittelknopf „Anfragen“**

### Schritt 2: Auswahl

<img src="klickwege/11-verkaufen-entwurf/02.jpg" width="300" alt="Auswahl">

Adresse: `/customer`  
➡️ **Tippen auf „Artikel verkaufen“**

### Schritt 3: Verkaufsformular, erst Foto und Titel

<img src="klickwege/11-verkaufen-entwurf/03.jpg" width="300" alt="Verkaufsformular, erst Foto und Titel">

Adresse: `/market/sell`  
➡️ **Tippen auf „Als Entwurf speichern“**

### Schritt 4: Nach dem Speichern zurück auf der Übersicht

<img src="klickwege/11-verkaufen-entwurf/04.jpg" width="300" alt="Nach dem Speichern zurück auf der Übersicht">

Adresse: `/customer`  
➡️ **Tippen auf „Markt“**

### Schritt 5: Marktplatz

<img src="klickwege/11-verkaufen-entwurf/05.jpg" width="300" alt="Marktplatz">

Adresse: `/customer/market`  
➡️ **Tippen auf „Mein Marktplatz“ (Etikett oben rechts)**

### Schritt 6: Mein Marktplatz → Inserate mit Liste „Entwürfe“

<img src="klickwege/11-verkaufen-entwurf/06.jpg" width="300" alt="Mein Marktplatz → Inserate mit Liste „Entwürfe“">

Adresse: `/market/mine`  
➡️ **Tippen auf den Entwurf**

### Schritt 7: Entwurf ergänzt: Kategorie, Zustand, Größe, Preis, PLZ

<img src="klickwege/11-verkaufen-entwurf/07.jpg" width="300" alt="Entwurf ergänzt: Kategorie, Zustand, Größe, Preis, PLZ">

Adresse: `/market/sell?draft=dr_tLrkYIdEJLSR`  
➡️ **Tippen auf „Veröffentlichen“**

### Schritt 8: Direkt nach dem Veröffentlichen: Werbepakete (Top-Anzeige vorausgewählt)

<img src="klickwege/11-verkaufen-entwurf/08.jpg" width="300" alt="Direkt nach dem Veröffentlichen: Werbepakete (Top-Anzeige vorausgewählt)">

Adresse: `/market/item/it_rND1MX0BfYSC?boost=1`  
➡️ **Tippen auf „Nein danke“**

### Schritt 9: Eigenes Inserat aus Verkäufersicht

<img src="klickwege/11-verkaufen-entwurf/09.jpg" width="300" alt="Eigenes Inserat aus Verkäufersicht">

Adresse: `/market/item/it_rND1MX0BfYSC`


---

<a id="12-kaufen"></a>
## 12 · Käufer findet den Artikel und sendet eine Kaufanfrage; Verkäufer nimmt an

**Rolle:** Käufer / Verkäufer

### Schritt 1: Übersicht des Käufers

<img src="klickwege/12-kaufen/01.jpg" width="300" alt="Übersicht des Käufers">

Adresse: `/customer`  
➡️ **Tippen auf „Markt“**

### Schritt 2: Marktplatz mit einem Inserat

<img src="klickwege/12-kaufen/02.jpg" width="300" alt="Marktplatz mit einem Inserat">

Adresse: `/customer/market`  
➡️ **Tippen auf das Inserat**

### Schritt 3: Inserat: Fotos, Preis, Verkäuferprofil, Merken, Preis vorschlagen, Kaufen

<img src="klickwege/12-kaufen/03.jpg" width="300" alt="Inserat: Fotos, Preis, Verkäuferprofil, Merken, Preis vorschlagen, Kaufen">

Adresse: `/market/item/it_rND1MX0BfYSC`  
➡️ **Tippen auf „Kaufen für 80,00 €“**

### Schritt 4: Zahlungsweg wählen: über BringMove (Testzahlung) oder privat

<img src="klickwege/12-kaufen/04.jpg" width="300" alt="Zahlungsweg wählen: über BringMove (Testzahlung) oder privat">

Adresse: `/market/item/it_rND1MX0BfYSC`

### Schritt 5: Private Zahlung gewählt und bestätigt

<img src="klickwege/12-kaufen/05.jpg" width="300" alt="Private Zahlung gewählt und bestätigt">

Adresse: `/market/item/it_rND1MX0BfYSC`  
➡️ **Tippen auf „Kaufanfrage senden“**

### Schritt 6: Kaufanfrage gesendet – wartet auf den Verkäufer

<img src="klickwege/12-kaufen/06.jpg" width="300" alt="Kaufanfrage gesendet – wartet auf den Verkäufer">

Adresse: `/market/purchase/pu_EUsmk-iGsHME`

### Schritt 7: Verkäuferin im Marktplatz

<img src="klickwege/12-kaufen/07.jpg" width="300" alt="Verkäuferin im Marktplatz">

Adresse: `/customer/market`  
➡️ **Tippen auf „Mein Marktplatz“**

### Schritt 8: Mein Marktplatz

<img src="klickwege/12-kaufen/08.jpg" width="300" alt="Mein Marktplatz">

Adresse: `/market/mine`  
➡️ **Tippen auf „Verkäufe“**

### Schritt 9: Verkäufe mit offener Kaufanfrage

<img src="klickwege/12-kaufen/09.jpg" width="300" alt="Verkäufe mit offener Kaufanfrage">

Adresse: `/market/mine`  
➡️ **Tippen auf die Anfrage**

### Schritt 10: Kaufanfrage

<img src="klickwege/12-kaufen/10.jpg" width="300" alt="Kaufanfrage">

Adresse: `/market/purchase/pu_EUsmk-iGsHME`  
➡️ **Tippen auf „Kaufanfrage annehmen“**

### Schritt 11: Angenommen: reserviert, nächste Schritte (Übergabe, Abholadresse für einen Transport)

<img src="klickwege/12-kaufen/11.jpg" width="300" alt="Angenommen: reserviert, nächste Schritte (Übergabe, Abholadresse für einen Transport)">

Adresse: `/market/purchase/pu_EUsmk-iGsHME`

