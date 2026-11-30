# BringMove – klickbarer Nachbau

Lokal starten: `python3 -m http.server` im Ordner `bringmove/`, dann `http://localhost:8000` öffnen.
Kein Build-Schritt, reines HTML/CSS/JS. Zustand wird im Browser (localStorage) gespeichert.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Design-System (Farben, Typo, Komponenten), Telefonrahmen, Demo-Panel |
| `js/store.js` | Datenmodell, Seed-Daten, **gesamte Geschäftslogik** (Aktionen, Statuswechsel, Benachrichtigungen) |
| `js/ui.js` | Bausteine: Header, Tab-Leiste, Karten, Stepper, Karte (SVG), Code-Eingabe |
| `js/customer.js` | Kunden-Screens (Start in allen Zuständen, Anfrage-Assistent, Angebote, Auftrag, Code, Live-Standort, Bewertung) |
| `js/driver.js` | Fahrer-Screens (Prüfung, Online/Offline, Aufträge, Angebot, Meine Fahrt, Abholung/Übergabe, Verspätung, Onboarding, Selfie) |
| `js/shared.js` | Benachrichtigungen, Chat, Profil, Einstellungen, Hilfe/FAQ, Problem melden, Fall, Bewertungen, Login |
| `js/app.js` | Router (eigener Navigations-Stack je Rolle), Event-Handling, Demo-Szenen und Simulation |

## Auftragslogik (Status-Maschine)

```
open ──Angebot annehmen──▶ confirmed ──Fahrer am Abholort──▶ at_pickup
  ▲                            │                                 │ Abholcode des Verkäufers + 2 Pflichtfotos
  │ Fahrer storniert           │ Kunde storniert                 ▼
  └────────────────────────────┤                            in_transit ──am Lieferort──▶ at_dropoff
                               ▼                                                            │ Übergabecode des Kunden + 2 Fotos
                           cancelled                                                         ▼
                                                                                         delivered → Bewertung
```

Regeln, die umgesetzt sind:
- Fahrer sehen vor der Bestätigung nur den Stadtteil; Abholadresse nach Annahme, Lieferadresse erst nach bestätigter Abholung.
- Warenwert max. 100 €, verbotene Gegenstände werden abgelehnt, PLZ muss im Servicegebiet liegen.
- Abholcode (geht per SMS an den Verkäufer) und Übergabecode sind 6-stellig; 3 Fehlversuche sperren die Eingabe.
- Übergabecode wird erst nach Prüf-Checkliste angezeigt.
- Verspätung: neue Zeit muss vom Kunden bestätigt werden, bis dahin gilt das alte Zeitfenster.
- Fahrer storniert → Anfrage wieder offen, zuvor abgelehnte Angebote werden wieder gültig.
- Fahrer: online nur mit bestandener Prüfung und gültigem Live-Selfie; ohne Standortfreigabe keine Navigation; Fahrzeugänderung löst Neuprüfung aus.
- Konto löschen ist gesperrt, solange ein Auftrag läuft.
- Bewertungen werden freigegeben, wenn beide bewertet haben oder nach 14 Tagen.

Hinweis: Murat A. gibt 7 Sekunden nach jeder neuen Anfrage automatisch ein Angebot ab, damit es immer etwas zu vergleichen gibt.
