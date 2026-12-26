# Datenquellen und Namensnennung

## PLZ-Datenbank (`backend/src/plzdata.ts`, seit 07.12.2026)
Alle deutschen Zustell-PLZ mit Ort, Bundesland und ungefährem Mittelpunkt – Grundlage für Servicegebiete,
Fahrer-Umkreis und Umkreissuche im Marktplatz.

| Teil | Quelle | Lizenz | Namensnennung |
|---|---|---|---|
| Orte, Bundesland, Koordinaten | GeoNames Postal Codes DE (geonames.org), als CSV aus `zauberware/postal-codes-json-xml-csv` (`data/DE.zip`) | CC BY 4.0 | „GeoNames (geonames.org), CC BY 4.0“ |
| Liste der Zustell-PLZ (ohne Großkunden- und Postfach-PLZ) | npm-Paket `postleitzahlen` (aus OpenStreetMap) | ODbL | „© OpenStreetMap-Mitwirkende“ |

Die Namensnennung steht in der App unter jeder Umkreis-Karte und in der Konsole unter „Gebiete & Nachfrage“.
Vor dem Start: auch auf der Website (Impressum/Datenquellen) ergänzen → `docs/LEGAL_CHECKLIST.md`.

Aktualisieren (etwa jährlich):
```bash
# CSV und PLZ-Liste herunterladen, dann
cd backend && node scripts/build-plz.mjs <zipcodes.de.csv> <postleitzahlen/data/plz.json>
```

Bewusst **nicht** verwendet: Datensätze, deren Koordinaten aus dem Google-Geocoding stammen (Weitergabe nicht erlaubt).

## Kartenkacheln
Live-Karte (`LiveMap.tsx`) und Umkreis-Karte (`RadiusMap.tsx`) laden Kacheln von `tile.openstreetmap.org`
(© OpenStreetMap-Mitwirkende, ODbL). Die Nutzungsregeln erlauben das nur in kleinem Umfang – vor dem Start mit
vielen Nutzern eigenen Kachelserver oder Kartendienst anbinden (gehört zu den Anbindungen am Ende, `HUMAN_TASKS.md`).
Ohne Kacheln bleibt die Umkreis-Karte verständlich: Orte und PLZ-Punkte kommen aus der eigenen Datenbank.

## Karte im Cockpit der Konsole
`backend/console/karte-darmstadt.jpg`: Ausschnitt von Darmstadt, einmalig aus Kacheln von OpenStreetMap erstellt und dunkel eingefärbt. © OpenStreetMap-Mitwirkende, Daten unter ODbL. Der Hinweis steht sichtbar auf der Karte. Beim Öffnen der Konsole wird nichts von fremden Servern geladen.
