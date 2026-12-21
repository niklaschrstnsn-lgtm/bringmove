# BringMove

Transport-Marktplatz für Darmstadt: Kunden fragen einen Transport an, geprüfte Fahrer machen Angebote, der Kunde wählt aus. Abholung und Übergabe werden mit 6-stelligen Codes und Pflichtfotos abgesichert.

| Ordner | Inhalt |
|---|---|
| [`app/`](app) | Handy-App (React Native / Expo SDK 58, Expo Router, TypeScript) – Kunden- und Fahrerbereich |
| [`backend/`](backend) | API (Node.js ≥ 22.13, Fastify, SQLite) – Konten, Aufträge, Angebote, Codes, SMS, Push, Chat, Support |
| [`prototype/`](prototype) | Klickbarer HTML-Prototyp ohne Backend (Design-Referenz) |

## Schnellstart (lokal)

```bash
# 1. Backend
cd backend
npm install
AUTO_APPROVE_IDENTITY=true npm run dev   # API auf http://localhost:4000

# 2. App (zweites Terminal)
cd app
npm install
npx expo start                    # QR-Code mit Expo Go scannen, oder "w" für den Browser
```

Auf dem Handy erreicht die App das Backend automatisch über die IP des Rechners, auf dem `expo start` läuft (gleiches WLAN). Eine andere Adresse setzt du mit `EXPO_PUBLIC_API_URL=http://192.168.x.x:4000 npx expo start`.

Die Datenbank startet leer: Kunde und Fahrer registrieren sich wie im Echtbetrieb. Am besten zwei Geräte bzw. ein Gerät und einen Browser nehmen: eins als Kunde, eins als Fahrer. Solange kein SMS-Anbieter und kein Prüfdienst angebunden sind, zeigt die App den SMS-Code an und `AUTO_APPROVE_IDENTITY` / `AUTO_APPROVE_DRIVERS` geben Ausweis- und Fahrerprüfung frei. Beides wird mit dem Server-Start abgeschaltet.

Es gibt keine Beispieldaten: App, Demo und Server starten leer. Die automatischen Tests legen ihre Konten selbst an (`backend/test/fixtures.ts`).

## Startseite

Die Startseite ist Landingpage und zentraler Einstieg für Gäste (`app/src/components/StartPage.tsx`, Bausteine in `Start.tsx`). Aufbau seit 21.12.2026, mit einem einzigen Hauptziel:

- **Kopf:** Menü, Logo, „Anmelden“ oben rechts (angemeldet: Benachrichtigungen). **Hero:** „Du kaufst etwas? Wir bringen es zu dir.“, Unterzeile, Chip mit den freigeschalteten Gebieten (live aus `/api/service-areas`, nichts fest eingetragen).
- **„Jetzt Lieferung anfragen“:** einziger Hauptknopf, darunter „Ohne Konto starten“. Gäste starten den bestehenden Buchungsablauf (Anfrage wird gespeichert, am Ende Anmeldung/Registrierung).
- **Vertrauen** (`TrustRow`): Geprüfte Kuriere · Code & Fotos · Live-Standort · Endpreis vorher – nur, was die App wirklich tut.
- **So einfach geht's** (`Steps`): 3 Schritte. **Weitere Möglichkeiten:** Fahrer mit Festpreis, Marktplatz (später Shops und Dienstleistungen als weitere Karten).
- **Kurier-Bereich** (`DriverPromo`): einziger Einstieg „Als Kurier registrieren“ + Link für Speditionen/Umzugsfirmen. **Gut zu wissen** (`GoodToKnow`): Gebiet, nicht erlaubte Gegenstände, Hinweis Testphase (nur wenn `/api/meta.beta`), Hilfe. Darunter Impressum/Datenschutz/AGB.
- **Menü** in drei Gruppen: Buchen (Lieferung anfragen, Fahrer mit Festpreis, Marktplatz) · Konto (Anmelden, Als Kunde/Kurier/Unternehmen registrieren) · Hilfe, Datenschutz. „Als Kunde registrieren“ steht nur im Menü (e2e-Helfer `register` öffnet dafür das Menü).
- Jeder Baustein ist einzeln: Eine schlanke Variante (nur Anmelden/Registrieren) entsteht durch Weglassen in `StartPage.tsx`.
- **Angemeldete Kunden** sehen stattdessen ihre Übersicht (`CustomerHome.tsx`) mit nächster Aufgabe und laufenden Aufträgen.

Das Darmstadt-Bild und das Auto stammen aus dem Design-Entwurf. Für den Store-Start am besten durch lizenzierte Fotos ersetzen: `app/assets/images/brand/hero-darmstadt.jpg` und `promo-car.jpg`.

## Ablauf eines Auftrags

```
open ──Angebot annehmen──▶ confirmed ──„Ich bin am Abholort“──▶ at_pickup
  ▲                            │                                    │ Abholcode des Verkäufers + 2 Pflichtfotos
  │ Fahrer storniert           │ Kunde storniert (kostenlos)        ▼
  └────────────────────────────┤                               in_transit ──„Ich bin am Lieferort“──▶ at_dropoff
                               ▼                                                                       │ Übergabecode des Kunden + 2 Fotos
                           cancelled          Zeitfenster vorbei ohne Annahme → expired                ▼
                                                                                                   delivered → Bewertung
```

Umgesetzte Regeln (alle serverseitig geprüft):
- Warenwert max. 100 €, verbotene Gegenstände (Tiere, Gefahrstoffe, Lebensmittel, Waffen …) werden abgelehnt, Adressen müssen im Servicegebiet liegen (PLZ 642xx, Griesheim, Pfungstadt).
- Anfragen nur mit bestätigter Handynummer (SMS-Code) und bestätigter Identität.
- Fahrer sehen vor der Annahme nur Stadtteile; Abholadresse nach Annahme, Lieferadresse erst nach bestätigter Abholung.
- Bei Annahme bekommt der Verkäufer seinen Abholcode per SMS. Den Übergabecode sieht der Kunde erst, wenn der Fahrer am Lieferort ist und der Kunde die Prüf-Checkliste bestätigt hat. Nach 3 Fehlversuchen ist der Code gesperrt.
- Verspätung: Fahrer schlägt eine neue Zeit vor, sie gilt erst nach Bestätigung durch den Kunden.
- Fahrer storniert → Anfrage wieder offen, zuvor abgelehnte Angebote werden wieder gültig.
- Fahrer: online und Angebote nur mit bestandener Prüfung und gültigem Live-Selfie; Fahrzeugänderung löst Neuprüfung aus; Standort wird nur während einer aktiven Fahrt übertragen.
- Konto löschen ist gesperrt, solange ein Auftrag läuft.
- Bewertungen werden sichtbar, wenn beide bewertet haben oder nach 14 Tagen.
- Benachrichtigungen: „Probleme/Stornierungen“ und „Sicherheitsrelevantes“ kommen immer per Push, der Rest je nach Einstellung. Gelesene Meldungen werden nach 90 Tagen gelöscht.

## Verdienst & Auszahlung (Fahrer)

- Bei jeder Übergabe wird der Fahrerverdienst festgeschrieben: Auftragspreis minus Vermittlungsprovision (`PLATFORM_FEE_PERCENT`, 10 %). Kunden zahlen genau den angenommenen Festpreis, ohne weitere Gebühren.
- Der Fahrer verbindet sein Bankkonto (IBAN mit Prüfsumme, Kontoinhaber muss zum geprüften Namen passen, Bestätigung per Passwort). Die IBAN wird AES-256-GCM-verschlüsselt gespeichert; jede Änderung löst eine Sicherheits-Benachrichtigung aus.
- „Jetzt auszahlen“ ab `MIN_PAYOUT_EUR` (Standard 10 €). Verdienst aus Fahrten mit offenem Support-Fall wird zurückgehalten.
- Auszahlen läuft über den Support: `GET /api/admin/payouts.sepa.xml` erzeugt eine SEPA-Sammelüberweisung (pain.001) für alle beantragten Auszahlungen, die du im Online-Banking hochlädst. Danach `POST /api/admin/payouts/:id/paid` – der Fahrer bekommt eine Push-Nachricht.
- Wer automatisch auszahlen will, ersetzt diesen Schritt durch Stripe Connect oder einen anderen Zahlungsdienst (dafür muss auch die Kundenzahlung angebunden werden).

## Animationen

- **Start:** Das System-Startbild (schwarzer Grund, leuchtendes BringMove-Logo) geht nahtlos in ein animiertes Intro über – das Logo leuchtet auf, „BringMove“ erscheint Buchstabe für Buchstabe, das Paket fährt los und gibt die App frei (`app/src/components/Intro.tsx`).
- **Fahrt abgeschlossen:** Konfetti, animierter Haken, Verdienst zählt hoch, Vibration, direkt den Kunden bewerten (`app/src/app/driver/complete/[id].tsx`).
- Außerdem: einblendende Karten, animierter Statuswechsel auf der Kunden-Startseite, pulsierender Online-Punkt, wachsende Balken im Verdienst-Diagramm. Die Einstellung „Bewegung reduzieren“ des Systems wird respektiert.

## Support-Konsole (für Mitarbeitende)

Eigene Web-Oberfläche unter **`/console/`** (z. B. http://localhost:4000/console/), getrennt von der App. Demo-Anmeldung: `support@bringmove.de` / `BringMove!2026` (Inhaber).

- **Übersicht:** offene/neue Tickets, wartende Chats, Prüfungen, laufende Aufträge, beantragte Auszahlungen.
- **Tickets** (Support-Fälle aus der App): Filter, Priorität, Zuweisung, Rückfrage an den Nutzer, Abschluss, Wiedereröffnen, **interne Notizen** (sieht der Nutzer nie).
- **Support-Chat**, **Prüfungen** (Fahrer freigeben/ablehnen, Identität), **Nutzer** und **Aufträge** (Verlauf, Angebote), **Auszahlungen** (SEPA-Datei), **Team**, **Audit-Protokoll**.
- **Rollen:** Inhaber (alles + Team) › Administration (Prüfungen, Auszahlungen, Kontaktdaten, Audit) › Support (Tickets, Chat, Notizen) › Nur lesen. 5 falsche Passwörter → 15 Minuten gesperrt; Zugang entziehen beendet alle Sitzungen.
- Erstes Konto auf dem Server: `cd backend && npm run staff:create -- chef@bringmove.de Vorname Nachname owner`.
- Code: `backend/src/staff.ts` (API unter `/api/staff/*`), `backend/console/` (HTML/CSS/JS ohne Build).

Projektstand, Roadmap, Entscheidungen, Sicherheit und Aufgaben für den Eigentümer: [`docs/`](docs) und [`HUMAN_TASKS.md`](HUMAN_TASKS.md).

## Für den Live-Betrieb

| Thema | Was zu tun ist |
|---|---|
| **SMS** | Twilio-Konto anlegen und `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` setzen. Ohne diese Werte landen SMS in der Konsole und unter `GET /api/admin/sms` (lokal mit `DEV_OPEN_ADMIN=true` ohne Anmeldung, sonst mit `ADMIN_KEY` oder über die Support-Konsole). |
| **Push** | Für Push-Tokens braucht die App ein EAS-Projekt: `npx eas-cli@latest init` im Ordner `app/`, danach steht die `projectId` in `app.json`. Push funktioniert nur in einem Development- oder Store-Build, nicht im Browser. |
| **Ausweis- & Fahrerprüfung** | Aktuell prüft der Support über die Admin-Endpunkte (`/api/admin/drivers/:id/verify` usw.). Für automatische Prüfung einen Ident-Dienst anbinden (z. B. IDnow, Veriff); die Stellen sind im Code markiert. |
| **Zahlungen** | Fahrer-Auszahlungen laufen per SEPA-Datei (siehe oben). Die Bezahlung durch den Kunden ist noch nicht angebunden – dafür einen Zahlungsdienst (z. B. Stripe, Mollie, PayPal) wählen. |
| **Sicherheit** | `NODE_ENV=production`, langes `JWT_SECRET`, `ADMIN_KEY` setzen; Backend hinter HTTPS betreiben. |
| **Hosting** | Das Backend ist ein einzelner Node-Prozess mit SQLite-Datei (`DB_PATH`) und Upload-Ordner (`UPLOAD_DIR`) – z. B. auf Fly.io, Railway oder einem kleinen VPS mit dauerhaftem Speicher. |
| **App-Stores** | `npx eas-cli@latest build -p ios` bzw. `-p android`, danach `eas submit`. |

## Demo im Browser (ohne Server)

```bash
node demo/build.mjs     # baut demo/dist/
npx serve demo/dist     # oder als Artifact veröffentlichen
```

Die Demo ist die echte App (Web-Export) mit dem echten Backend als Browser-Paket (`backend/demo/`): SQLite läuft als sql.js, Verschlüsselung über @noble, Fastify wird durch einen kleinen Router ersetzt. Daten bleiben im Browser (localStorage). Die Demo startet leer – man registriert sich wie im Echtbetrieb. Im Login gibt es „Alle Demo-Daten in diesem Browser löschen“. Standort und Push sind in der Demo simuliert bzw. aus.

Wichtig für Backend-Code: nur `node:crypto`-Funktionen nutzen, die in `backend/demo/shims/crypto.ts` nachgebaut sind, keine weiteren `node:*`-Module, keine Nicht-ASCII-Zeichen in Regex-Literalen.

## Tests

```bash
cd backend && npm test        # Integrationstests: kompletter Auftrag, Stornierung, Sitzungen
cd app && npm run lint && npm run typecheck
```
