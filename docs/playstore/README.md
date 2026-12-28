# BringMove im Google Play Store

Stand 28.12.2026. Vorbereitet, noch nicht eingereicht. Texte und Angaben gibt der Eigentümer vor dem Einreichen frei.

## Eintrag im Store
- **Name:** BringMove
- **Kategorie:** Karten & Navigation oder Lifestyle (Empfehlung: Lifestyle)
- **Kontakt:** bringmove.de@gmail.com · https://bringmove.de
- **Datenschutz:** https://bringmove.de/datenschutz/app/
- **Konto löschen:** https://bringmove.de/konto-loeschen/ (erst nach dem nächsten Deploy erreichbar)

**Kurzbeschreibung (höchstens 80 Zeichen)**
> Möbel, Pakete und Einkäufe von Kurieren aus deiner Region bringen lassen.

**Beschreibung**
> Menschen verbinden. Dinge bewegen.
>
> Du hast ein Sofa gekauft, aber kein Auto? Mit BringMove findest du Kuriere aus deiner Region, die deine Sachen abholen und zu dir bringen.
>
> SO GEHT ES
> • Beschreibe, was transportiert werden soll.
> • Kuriere nennen dir ihren Preis.
> • Du vergleichst die Angebote und buchst, was dir passt.
> • Bei Abholung und Übergabe sorgen Codes und Fotos für Sicherheit.
>
> FÜR KURIERE
> • Aufträge in deiner Nähe finden, mit Auto, Lastenrad, Fahrrad oder zu Fuß.
> • Du legst deinen Preis selbst fest und entscheidest, was du annimmst.
>
> AUSSERDEM
> • Marktplatz: Gebrauchtes kaufen, verkaufen und verschenken.
> • Community: Gruppen für Darmstadt und Umgebung.
> • Einfache Ansicht mit großer Schrift.
>
> BringMove vermittelt den Kontakt. Der Vertrag über die Lieferung kommt direkt zwischen dir und dem Kurier zustande. Wir starten in Darmstadt.

## Bilder (`bilder/`)
Symbol 512 × 512, Vorstellungsgrafik 1024 × 500, acht Handybilder 1080 × 1920. Die Handybilder zeigen erfundene Beispieldaten.

## Datensicherheit (Entwurf nach der Datenschutzerklärung)
| Daten | Wofür |
|---|---|
| Name, E-Mail, Telefonnummer, Adresse | Konto, Abholung und Lieferung |
| Fotos | Gegenstände, Übergabe, Profil |
| Ausweisfoto und Selfie | Prüfung der Kuriere |
| Genauer Standort, freiwillig je Auftrag | Lieferung verfolgen |
| Nachrichten und Beiträge | Chat, Community, Marktplatz |
| Kontodaten (IBAN), nur für Auszahlungen | Auszahlung |

Verschlüsselte Übertragung: ja. Löschen möglich: ja. Verkauf von Daten: nein. Werbe- oder Analyse-Dienste anderer Firmen: keine. Standort nur bei geöffneter App.

## Vor dem Einreichen offen
1. Entwicklerkonto des Eigentümers (Kosten und Ausweisprüfung nur durch den Eigentümer).
2. Nutzungsbedingungen: Google verlangt sie für Apps mit Beiträgen von Nutzern. Die AGB sind nur ein Entwurf und nicht anwaltlich geprüft.
3. Datenschutzerklärung nennt nur die App im Browser. Ergänzen: Android-App und, falls eingebaut, Mitteilungen über Google.
4. Testzugang für die Google-Prüfer, weil Registrieren einen Zugangscode und SMS braucht. Zugangsdaten nur in der Play Console eintragen, nie hier.
5. Mitteilungen (Firebase) sind in der Android-App noch nicht eingerichtet.
6. App-Paket (AAB) aus dem dann neuesten Stand bauen. Der Signaturschlüssel gehört nie ins Repo und muss sicher beim Eigentümer liegen.
7. Paketname `de.bringmove.app` lässt sich nach dem ersten Hochladen nicht mehr ändern.
