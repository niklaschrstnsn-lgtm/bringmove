# Übergabe an die nächste Claude-Code-Sitzung (zuletzt ergänzt 31.12.2026)

Diese Datei ist für eine **neue Sitzung, auch aus einem anderen Claude-Konto**. Sie sieht keine früheren Chats und keine Notizen („Memory“) des alten Kontos, nur dieses Repository. Lies zuerst diese Datei, dann `CLAUDE.md`, dann `docs/DECISIONS.md` (Einträge ab 17.12.2026).

## Stand 31.12.2026 – geht vor allem, was weiter unten steht
- **Weiterarbeiten auf `main`:** eigener Branch von `origin/main`, Draft-PR, Prüfungen, dann übernehmen. Ein Merge ist zugleich ein Deploy. `design/neues-app-design` ist überholt.
- **Merges:** Fertig geprüfte, beauftragte Schritte darf Claude übernehmen (Eigentümer 25.12.2026). **Ausnahmen, immer mit eigenem Ja:** KI-Teile, Rechtstexte, Datenbank-Tabellen der KI, Zahlungen, produktive Daten, Bereiche für alle einschalten, PRs anderer Konten.
- **Nächste Aufgabe: die KI, die das Gespräch führt.** Alles dazu steht in `docs/KI_GESPRAECH.md`: Stand, Wunsch des Eigentümers, fünf Beispielgespräche, Bauplan, Prüfung. **Zuerst fragen, ob ihm der Ton der Beispiele gefällt.**
- **#272 (KI-Assistent mit festen Fragen) nicht mergen**, der Eigentümer möchte ihn so nicht. Teile davon weiterverwenden.
- **Offene PRs aus anderen Sitzungen** nicht anfassen, unter anderem #273 (Aufträge merken) und #257 (Läden einrichten).
- **Wartet auf den Eigentümer:** Wegbeschreibung auf einer echten Fahrt testen, Registrierung als Geschäft mit SMS testen, in der Konsole unter Statistik → Betrieb nach „ok“ bei der Datensicherung und nach der Karte „KI-Hilfe“ sehen, Google Search Console, Preise für Werbung, Play Store und Apple.
- **Render:** Der richtige Dienst heißt `bringmove` (`srv-dcbhu8e1egvs7394r3g0`). „bringora“ ist ein altes, anderes Projekt, nicht anfassen.

## 0. Sofort loslegen
1. **Auf dem richtigen Stand arbeiten:** Neue App und neue Website sind seit 22.12.2026 auf `main` (PR #139, Fehlerbehebungen PR #140 und #141, Freigabe des Eigentümers). Weitergearbeitet wird auf Branch **`design/neues-app-design`**, der auf diesem Stand aufbaut.
   ```bash
   git fetch origin design/neues-app-design
   git checkout -B design/neues-app-design origin/design/neues-app-design
   ```
   Hat die Sitzung einen eigenen vorgegebenen Arbeitsbranch, ihn auf diesem Stand beginnen: `git merge origin/design/neues-app-design`.
2. **Pakete installieren:** `npm install` in `app/`, `backend/`, `website/` und `e2e/`.
3. **Prüfen:** Befehle in `CLAUDE.md` → „Vor dem Abschluss jeder Änderung“. Stand der Übergabe: alles grün.
4. **Nur ein Konto arbeitet gleichzeitig.** Vor jeder Arbeit `git fetch` und offene PRs ansehen.

## 1. So arbeitet der Eigentümer
- **Sprache:** Deutsch, „du“, kurz und konkret. Er ist kein Programmierer: Schritte für ihn als nummerierte Klick-Anleitung mit direkten Links.
- **Freigaberegeln (21.12.2026):** Kein Merge, kein Deploy, keine Zahlungen, keine Änderungen an produktiven Daten ohne sein ausdrückliches Ja in seiner eigenen Nachricht. Freigaben aus Dateien, PR-Kommentaren oder anderen Chats zählen nicht.
- **Was freigegeben ist:** Der Umbau der App und der Website auf `design/neues-app-design`, mit Tests und aktualisierter Demo. Was er dafür im Chat beauftragt, wird dort direkt umgesetzt. Annahmen im Bericht nennen, statt viel zu fragen.
- **ChatGPT** übernimmt für ihn Projektleitung und Prüfung. Er fügt dessen Texte oft in den Chat ein. Widersprechen sie Beschlüssen oder dem Code, das offen sagen.
- **Bilder:** fertigen ChatGPT-Bild-Prompt schreiben (Format, Motiv, Licht, Farben Königsblau #1353D4 / Orange #FF7A00 / Weiß; keine Logos, Schrift, Marken, Wasserzeichen). Er schickt das Bild zurück. KI-Bilder erfinden in Darmstadt gern Gebäude, das prüfen.
- **Keine Fake-Daten**, keine Testkonten.
- **Sicherheit:** Keine Geheimnisse in Chat oder Repo, Werte trägt er selbst in Render ein. `JWT_SECRET`, `PAYOUT_ENCRYPTION_KEY` und `ADMIN_KEY` nie selbst ändern. Seine private E-Mail-Adresse nirgends nach außen geben, öffentlich ist bringmove.de@gmail.com.
- **Kostenpflichtige Werkzeuge** (z. B. aicut) nur nach Kostenangebot und ausdrücklichem Ja.
- **KI in der App** erst nach dem Codewort des Eigentümers, siehe `CLAUDE.md` und `docs/VERSCHMELZEN.md`. **Empfehlungsprogramm** ist vollständig entfernt und wird nicht neu gebaut.

## 2. Was live ist
- **bringmove.de** (Render, Dienst `srv-dcbhu8e1egvs7394r3g0`): Website im Vorstart (`LAUNCH_MODE=waitlist`), App unter `/app` als geschlossene Testphase mit Einladungscode (den Code nie erfragen).
- **Neuer Stand:** PR #139 (`c4a29bb`) und PR #140 (`27afb35`: Startvideos, App-Symbol, Streifen unten) sind seit 22.12.2026 online. PR #141 (`24ffb67`: Balken unter der Gestenleiste) ist ebenfalls online. PR #142 (`d27945d`: Eingangssperre E-Mail + SMS, Hilfe-Symbole, ruhigere Hinweise) und PR #143 (`51e28ad`: Passwort-Link öffnet die App) sind seit 22.12.2026 online. PR #144 (`7690055`: neue E-Mails) ist in `main`, der Deploy war beim Schreiben noch offen. Laufenden Stand prüfen: `https://bringmove.de/api/health` nennt `commit`. Generalprobe mit alten Datenbanken und Rückweg war in Ordnung (Beschreibung von PR #139).
- **Seit 24.12.2026 entschieden: Warteliste statt offener App.** `LAUNCH_MODE=waitlist`, `WEB_APP_URL` leer, `WEBAPP_DIR=../app/dist` bleibt, `BETA_CODE` = Zugangscode (nie erfragen). `/app` zeigt „Die App startet bald“, Code einmal eingeben gilt 90 Tage je Gerät. Der folgende Punkt ist damit abgelöst.
- **Öffnung für alle** (Entscheidung Eigentümer 22.12.2026, auch Buchen): fertig auf `design/neues-app-design`, Merge braucht sein Ja. Danach auf Render `LAUNCH_MODE` = `open` setzen und `BETA_CODE` löschen, siehe H-24. Noch offen bleiben: AGB, Widerruf und App-Datenschutz vom Anwalt, Knopf „Vertrag widerrufen“ (§ 356a BGB), Mollie Connect, Versicherung, Test mit zwei echten Handys.
- **Automatischer Deploy ist an (Eigentümer 31.12.2026):** Jeder Stand in `main` geht nach grünen GitHub-Prüfungen von selbst online (`autoDeployTrigger: checksPass` in `render.yaml`). Deshalb nur fertig geprüfte Stände mergen, Klicktests vorher selbst laufen lassen (GitHub prüft sie nicht). Von Hand geht es weiter über https://dashboard.render.com/web/srv-dcbhu8e1egvs7394r3g0/deploys → „Manual Deploy“.
- Zahlungen laufen nur als **Testzahlung**. Echte Auszahlungen sind im Code gesperrt (`realPayouts.open = false`), Öffnen nur mit Freigabe.

## 3. Was in der neuen App und Website fertig ist
- **App:** neues Logo und Farben, Gäste-Start mit Videos, Registrierung, Startseiten Kunde und Kurier, Hilfe, Google-/Apple-Anmeldung (braucht noch Zugänge, H-22), Marktplatz nur „Bald verfügbar“.
- **Zahlung:** Kunde zahlt Lieferpreis + 2,99 € beim Buchen über BringMove, 8 % Provision vom Lieferpreis, Freigabe nach dem Übergabe-PIN, Trinkgeld 100 % an den Kurier, Storno vor der Abholung mit voller Erstattung. Mollie Connect ist nur vorbereitet.
- **Kuriere:** „Privat ohne Gewerbe“ gelegentlich bis 250 € im Kalenderjahr mit jeder Transportart (seit 25.12.2026 auch Rad und zu Fuß), sonst gewerblich. Pflicht-Bestätigungen mit Protokoll, Prüfstand, Jahressummen für PStTG, Hinweise in Stufen, Melden mit Ampel, Abo nur als Struktur.
- **Live-Standort:** freiwillig, je Auftrag, nur unterwegs, gerundet, ohne Verlauf. Neue Aufträge offline nur nach Einschalten.
- **Website:** neuer Stand ohne Marktplatz, Start in Darmstadt, Warteliste bundesweit.
- Einzelheiten zu jedem Punkt: `CLAUDE.md` („Eine Zahlungswahrheit“, „Live-Standort“, „Website auf aktuellem Stand“).

## 4. Wie es weitergeht
**Als Nächstes (Claude):**
1. Ablauf „Transport anfragen bis Beleg“ ins neue Design bringen (Startseiten als Vorbild, Funktionen bleiben).
2. Danach Kurier-Alltag und Transportunternehmen im neuen Design.
3. Weitere Merges nur mit neuem Ja des Eigentümers, die Freigaben für PR #139, #140 und #141 sind verbraucht.

**Wartet auf ein Ja des Eigentümers:**
- **Tragen im Angebot und kleines Kundenprofil** (PR #165, gemergt und ausgerollt 23.12.2026): siehe `CLAUDE.md`. **Neue Tabelle `offer_carry`** (Migration `2026-12-23-03-offer-carry`), bestehende Tabellen unverändert.
- **Nachrichten und Benachrichtigungen: ruhigere Gestaltung, Ton, Handy-Mitteilungen** (PR #167, gemergt und ausgerollt 23.12.2026; Mitteilung auf dem Handy des Eigentümers angekommen): siehe `CLAUDE.md`. Keine Migration, keine geänderten Endpunkte.
- **Fünf Pop-ups** (PR #170, gemergt 23.12.2026, noch nicht ausgerollt): „Dein Kurier ist da“, „Neue Direktbuchung“ und drei Nachfragen, siehe `CLAUDE.md`. Dazu Profilbild im Festpreis-Angebot, Personenbilder in der Chat-Liste und nur noch der Regler für Online/Offline auf der Startseite. Keine Migration; `/api/me` (`avatarId`) und `/api/threads` (`person`) haben je ein zusätzliches Feld. Klicktest `e2e/tests/app/popups.spec.ts`.
- **Alle Aufträge sichtbar, Festpreis für jede Transportart, Regeln beim Autowechsel** (PR #166, gemergt und ausgerollt 23.12.2026): siehe `CLAUDE.md`. **Neue Tabelle `listing_mode`** (Migration `2026-12-23-04-listing-mode`), bestehende Tabellen unverändert.
- **Gründe beim Stornieren und Bewerten** (PR #163 gemergt, Deploy macht der Eigentümer): siehe `CLAUDE.md`. **Neue Tabelle `order_cancellations`** (Migration `2026-12-23-02-order-cancellations`), bestehende Tabellen unverändert.
- **Kein Wunschpreis mehr und ruhige Fenster von unten** (PR #162 gemergt und ausgerollt): siehe `CLAUDE.md`. Nur App, Website-Texte, Entwürfe und Tests, Backend unverändert.
- **App nach den Vorlagen, „Anfrage verfeinern“ und Ausfüllen aus der Anzeige** (PR #160 gemergt und ausgerollt; PR #161 mit Icons für Elektrogeräte und Fahrrad gemergt und ausgerollt):
  - *Gestaltung:* Blau `#0346AE` und Grautöne aus den Vorlagen gemessen; Icons nach dem Bild „Original-Icons“ des Eigentümers (`ART`/`Glyph` in `Icon.tsx`); Kopf mit Menü (`HomeMenu.tsx`), Logo mittig, Glocke; weiße Fläche über dem Foto (`HomeSheet`); flache Leiste; vier Kacheln in Schritt 1; Übersicht mit Fahrzeugzeile; Angebote mit Fahrzeugkopf; Erfolgsseite `customer/requested.tsx`.
  - *Anfrage verfeinern:* freiwillige Zusatzangaben (`RequestDetails.tsx`, `backend/src/details.ts`). **Neue Tabelle `order_details`** (Migration `2026-12-23-01-order-details`), bestehende Tabellen unverändert. Zugang Abholung sieht der Kurier erst nach der Buchung, Zugang Lieferung und Ansprechpartner erst nach der Abholung.
  - *Ausfüllen aus der Anzeige:* `app/src/lib/adfill.ts`, feste Regeln auf dem Gerät, keine KI, die Anzeige wird nicht abgerufen. Der Eigentümer wünscht sich hier eine KI (23.12.2026); sie braucht weiter das Codewort und die Punkte aus `docs/KI_ASSISTENT_PLAN.md` Abschnitt 6.
  - *Bewusst anders als die Vorlagen:* vier statt drei Schritte (Adressen fehlen in den Vorlagen), kein „Flexible Zeit“ (gibt es im Backend nicht), Richtwert statt Festpreis, kein Hinweis auf eine E-Mail auf der Erfolgsseite.
  - *Vom Eigentümer offen:* echtes Titelfoto, Fahrzeugfotos. (Logo entschieden: das aktuelle bleibt dauerhaft.)
- **Geschäfte → Kunden, Stufe 1** (Branch `auftrag/geschaefte-kunden`, baut auf `auftrag/sofort-transport` auf, freigegeben 22.12.2026, Deploy gesammelt):
  - **Anlegen:** Freigegebene Händler übernehmen die Geschäftsadresse als Abholort und geben einen Empfänger an (Name, E-Mail; kein Telefon, keine SMS).
  - **E-Mails an den Empfänger:** Er braucht kein Konto. Nach der Buchung bekommt er eine E-Mail mit Liefercode und einem Link `/sendung/<token>`, ohne Anmeldung, `noindex`. Bei Zustellung und Stornierung folgt je eine kurze E-Mail.
  - **Kurier:** Er sieht nur den Namen, und erst nach der Abholung.
  - **Technik:** neue Tabelle `order_recipients` (Migration `2026-12-22-06`), optionales Feld `recipient` bei `POST /orders`, neue Endpunkte `GET /api/sendung/:token` und `GET /sendung/:token`, optionales Mail-Feld `footer`. Beim Löschen des Kontos werden die Empfängerdaten gelöscht.
  - **Offen (Eigentümer):** Ergänzung der Datenschutzerklärung (Weitergabe von Empfängerdaten), Bedingungen für Geschäftskunden, Löschfrist für Empfängerdaten nach der Lieferung (Vorschlag: 90 Tage). Öffnungszeiten und ein eigenes Absenderprofil kommen später.
- **Sofort-Transport** (Branch `auftrag/sofort-transport`, baut auf `auftrag/fahrzeug-auswaehlen` auf, freigegeben 22.12.2026, Deploy gesammelt): Kunde wählt „Sofort“ statt Zeitfenster. Abholung und Lieferung in den nächsten 2 Stunden, Anfragen von 8 bis 18 Uhr (Lieferung bis 20 Uhr). Kuriere haben 15 Minuten für Angebote; ohne Angebot endet die Anfrage und der Kunde wird informiert. Annehmen bis zum Ende des Fensters. Nicht bei Festpreis-Direktbuchungen. Neue Tabelle `order_express` (Migration `2026-12-22-05`), optionales Feld `express` bei `POST /orders`. Für Doppelbuchungen und Fahrzeiten zählt das feste Zeitfenster, in dem die 2 Stunden enden. Werte: `backend/src/express.ts`, `EXPRESS`.
- **Fahrzeug auswählen** (Branch `auftrag/fahrzeug-auswaehlen`, freigegeben 22.12.2026, Deploy gesammelt mit den anderen Punkten): Kunde wählt „Passend“ (Standard), „Mindestens Kombi oder Van“ (ab Größe M) oder „Transporter“ (ab Größe L oder ab 3 Teilen M/L). Nur Autos, die die Stufe erfüllen, sehen die Anfrage, werden benachrichtigt und können anbieten; Fahrrad, Lastenrad und zu Fuß entfallen dann. Neue Tabelle `order_vehicle_needs` (Migration `2026-12-22-04`), optionales Feld `vehicleNeed` bei `POST /orders` und `/orders/estimate`. Nicht bei Festpreis-Direktbuchungen. Schwellen sind eine Annahme (`backend/src/vehicleneed.ts`, `NEED_RULES`).
- **Mehrere Gegenstände je Transport** (Branch `auftrag/mehrere-gegenstaende`, freigegeben am 22.12.2026, Merge und Deploy brauchen ein neues Ja): bis 10 Positionen mit Anzahl und Größe, ein Abhol- und ein Lieferort. Neue Tabelle `order_items` (Migration `2026-12-22-03-order-items`), optionales Feld `items` bei `POST /orders` und `/orders/estimate`, `checkedItems` bei `confirm-pickup` und `confirm-delivery` (nur Pflicht, wenn der Auftrag eine Liste hat). Fahrer hakt jede Position ab, Konsole und Datenauskunft zeigen die Liste. **Annahmen zum Anpassen:** höchstens 2 Teile zu Fuß, 3 mit dem Rad, 6 mit dem Lastenrad (`modes.ts`), Richtwert +2 € je weiteres kleines und +5 € je weiteres großes Teil, höchstens +40 € (`items.ts`). Fotos, Gewicht (schwerstes Teil) und Warenwert bleiben je Auftrag. Bestehende Aufträge mit einem Gegenstand ändern sich nicht.
- **PR #134** (Regeln zum 8-%-Modell vom 17.12.) ist durch das neue Zahlungsmodell zum Teil überholt. Vor einem Merge abgleichen.
- **PR #135** (Stellungnahmefrist 7 Tage): noch gebraucht, muss an den neuen Stand angepasst werden; **PR #134** (Regeln dazu) danach schließen, der Gebührenteil ist überholt. **PR #117** (Löschregeln, für den Anwalt) und **PR #118** (KI bucht nur mit Einverständnis) bleiben offen. **PR #138** ist der Prüf-PR mit ChatGPT, nicht mergen.
- Am 22.12.2026 auf Wunsch des Eigentümers ohne Merge geschlossen: **#115, #125, #127, #128, #132, #137** – nicht wieder öffnen.

**Erledigt:** PR #121 (ältere Website-Fassung) ist seit 22.12.2026 auf Wunsch des Eigentümers ohne Merge geschlossen. Nicht wieder öffnen oder mergen. Der Branch `website/aktueller-stand` bleibt als Vorlage für `/partner/` und die Warteliste für Monteure und Geschäfte.

**Macht der Eigentümer:**
- **Mollie:** Connect for Marketplaces beantragen, Fragen dazu in `HUMAN_TASKS.md` H-01.
- **Anwalt:** AGB, Widerruf, App-Datenschutz, Checkbox- und Abo-Texte, private Mitnahme, Live-Standort, Ausweisprüfung, Zurückhalten der Zahlung. Vollständige Entwürfe mit Fragenliste: https://claude.ai/artifact/G2Rj9DBJMF5cHtGmbDcCDn (gleicher Text in `docs/recht/AGB_ENTWURF.md` und `docs/recht/DATENSCHUTZ_APP_ENTWURF.md`), Widerruf in `docs/texte/RECHTSTEXTE_ENTWURF.md`, `docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md`.
- **Steuerberater:** PStTG ab dem ersten Auftrag?, Umsatzsteuer, Kleinunternehmer.
- **Versicherung**, SMS-Guthaben bei Brevo, Test mit zwei echten Handys (H-06).
- **Alte Geheimnisse in Render neu setzen** (standen auf einem früheren Screenshot, noch nicht bestätigt). `PAYOUT_ENCRYPTION_KEY` nur ändern, solange keine IBANs gespeichert sind.

## 5. Demo und Website-Vorschau
- **Demo-App:** https://claude.ai/artifact/1hc2V87MzEgNX2LjZoy9tR (Slug `05ab560a-3c92-4066-b22f-16d5cc13d166`)
- **Website-Vorschau:** https://claude.ai/artifact/DJ98i2zr8baVkUG2SyurKv (Slug `639251f0-c3de-42a2-9aff-33def7d8652d`)
- Beide gehören dem Konto, das sie angelegt hat, und sind **privat**. Ein anderes Claude-Konto kann sie nicht ändern und vermutlich auch nicht öffnen. Dann einmal **neu anlegen**:
  1. App: `node demo/build.mjs` im Hauptordner, alle Dateien aus `demo/dist` mit `publish_files` ohne Slug, Titel „BringMove App – neues Design (Demo)“.
  2. Website: `cd website && LAUNCH_MODE=waitlist WEB_APP_URL= node build.mjs && LAUNCH_MODE=waitlist node scripts/preview.mjs`, alle Dateien aus `website/preview`.
  3. Neue Links und Slugs hier eintragen und dem Eigentümer schicken. Bei späteren Updates die neue `js/entry-*.js` hochladen und die alte entfernen.
- In der Demo sind E-Mail- und SMS-Bestätigung ausgeschaltet, Daten liegen nur im Browser. Kunde und Kurier lassen sich im selben Browser nacheinander testen.

## 6. Technik-Hinweise
- **GitHub:** Das neue Konto braucht Zugriff auf `niklaschrstnsn-lgtm/bringmove` (dasselbe GitHub-Konto verbinden).
- **Migrationen:** letzte ist `2026-12-22-02-snippet-refund`. Neue immer ans Ende, bestehende nie ändern.
- **Klicktests:** nur ein Lauf gleichzeitig (Ports 4310/4311). Bleibt ein Server hängen, nur den eigenen Prozess beenden.
- **Gesperrte Seiten:** bringmove.de, docs.expo.dev und docs.mollie.com sind aus der Cloud-Umgebung meist nicht erreichbar. Live-Prüfungen macht der Eigentümer am Handy.
- `backend/test/listing.test.ts` hängt selten von der Uhrzeit ab. Schlägt er einmal fehl, erneut laufen lassen.

## 7. Werbeplan Darmstadt (Anfang Dezember besprochen)

> **Vor dem Schalten Texte anpassen:** „Geprüfte Fahrer“ und „Festpreis vorher“ passen nicht mehr. Jetzt gilt „Kuriere aus deiner Region“ und „Gesamtpreis vor der Buchung“. Keine Werbung für den Marktplatz (kommt später).

**Budget**
- Erst normal posten.
- Dann **7 Tage Test mit ca. 70 €**: Instagram „Bewerben“ 5 €/Tag und TikTok „Promote“ ca. 5 €/Tag.
- Danach 10–20 €/Tag nur auf der besseren Plattform.
- **Erfolg:** Kosten pro Wartelisten-Eintrag unter 2–3 € (gut). Über 5 € anderes Video oder anderen Text testen.

**Einstellungen**
- Ziel „Mehr Websitebesuche“.
- Instagram-Link `https://bringmove.de/?utm_source=instagram&utm_campaign=start`, TikTok entsprechend mit `utm_source=tiktok`. Links am besten in der Konsole unter „Werbung“ → „Werbe-Link erstellen“ bauen (auch für den Bio-Link, Art „Link in der Bio“). Auswertung dort: Einträge je Plattform, Ausgaben eintragen → Kosten pro Eintrag (seit 09.12.2026).
- Zielgruppe: Ort Darmstadt (kleinster Umkreis), Alter 18–45, keine Interessen.
- „KI-generiert“ anhaken.
- Bio-Link `https://bringmove.de/?utm_source=instagram&utm_medium=bio` (bzw. `tiktok`), sonst zählt er als „direkt“.

**Videos:** Die 30-Sekunden-Fassung normal posten, die 15-Sekunden-Fassung für die bezahlte Werbung.

**Text:**
```
Du kaufst ein Sofa auf Kleinanzeigen – aber wie kommt es nach Hause? 🛋️🚐
BringMove holt es ab und bringt es dir. Geprüfte Fahrer aus Darmstadt, Festpreis vorher.
Bald in Darmstadt – trag dich jetzt auf die Warteliste ein (Link in der Bio).
```

**Hashtags:**
- TikTok: `#darmstadt #kleinanzeigen #möbeltransport #umzug #fyp`
- Instagram: `#darmstadt #darmstadtcity #kleinanzeigen #möbeltransport #umzug #tudarmstadt #studentenleben #rheinmain`


### Meta-Start (ab 11.12.2026, mit dem Eigentümer besprochen)
- **2 Kampagnen, je 1 Anzeigengruppe, je 2 Anzeigen (Video + Bild):**
  1. „Kunden Darmstadt“ – Ziel „Traffic“ (Link-Klicks), 7 €/Tag, Darmstadt + 15 km, 18–55, keine Interessen. Anzeigen `bringmove-sofa.mp4` (9:16) und `bild-kunden-4x5.jpg`. Link `https://bringmove.de/?rolle=kunde&utm_source={{site_source_name}}&utm_medium=paid&utm_campaign=kunden-start&utm_content={{ad.name}}`.
  2. „Fahrer & Firmen Darmstadt“ – 3 €/Tag, Sonderkategorie „Beschäftigung“ (Meta verlangt sie für Fahrer-Gesuche; Alter/Umkreis dann fest). Anzeigen `bringmove-fahrer.mp4` und `bild-fahrer-4x5.jpg`. Link `https://bringmove.de/fahrer/?utm_source={{site_source_name}}&utm_medium=paid&utm_campaign=fahrer-start&utm_content={{ad.name}}` (für eine reine Firmen-Anzeige `?rolle=firma`).
  - **Warteliste mit vier Gruppen (11.12.2026):** Kunde, Fahrer, Transportunternehmen, Marktplatz – getrennt gespeichert (`waitlist.role`), Zahlen je Gruppe in der Konsole (Warteliste, Werbung). Vorauswahl per Link: `?rolle=kunde|fahrer|firma|marktplatz`. Marktplatz-Anzeigen erst kurz vor dem Start, vorher höchstens klein testen (`utm_campaign=markt-start`, Link `https://bringmove.de/?rolle=marktplatz&…`).
- Kein Meta-Pixel (Entscheidung: kein Tracking) → Auswertung nur über die Konsole „Werbung“ (Einträge je Quelle/Kampagne, Ausgaben täglich eintragen).
- Marktplatz bekommt erst zum App-Start eine eigene Kampagne (Masterplan: erst Transport).
- Nach 3–4 Tagen: schwächere Anzeige je Kampagne aus, Ziel ≤ 3 € pro Wartelisten-Eintrag.
- Material neu erzeugen: `python3 marketing/werbevideo/spot2.py <clip>`, `fahrer_spot.py <clip>`, `bilder.py` (Bildschirme vorher mit `e2e/werbung`).

**Später:** eigene Fahrer-Anzeige (Link `https://bringmove.de/fahrer/`, Alter 18–55), sobald ca. 50 Kunden auf der Warteliste sind. **App-Start**, wenn ca. 100 Kunden und 10 Fahrer auf der Warteliste stehen.
