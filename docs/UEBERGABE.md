# Übergabe an die nächste Claude-Code-Sitzung (Stand 09.12.2026, abends)

> **Neuester Stand 22.12.2026:** Neues Design, Zahlungsmodell (Lieferpreis + 2,99 €, 8 % Provision) und die neue Website liegen auf Branch `design/neues-app-design`, **nicht gemergt, nicht deployt**. Merge und Deploy nur mit ausdrücklichem Ja des Eigentümers (gilt vor Abschnitt 1). Demo-App: https://claude.ai/artifact/1hc2V87MzEgNX2LjZoy9tR (Slug `05ab560a-3c92-4066-b22f-16d5cc13d166`), Website-Vorschau: https://claude.ai/artifact/DJ98i2zr8baVkUG2SyurKv (Slug `639251f0-c3de-42a2-9aff-33def7d8652d`). Einzelheiten in `CLAUDE.md` („Eine Zahlungswahrheit“, „Website auf aktuellem Stand“).

Diese Datei ist für eine **neue Sitzung, auch aus einem anderen Claude-Konto**. Sie sieht keine früheren Chats und keine Notizen („Memory“) des alten Kontos, nur dieses Repository. Lies zuerst diese Datei, dann `CLAUDE.md`, dann `docs/PROJECT_STATUS.md`.

## 1. So arbeitet der Eigentümer (bitte genau so weitermachen)
- **Sprache:** Deutsch, „du“, kurz und konkret. Der Eigentümer ist kein Programmierer: Schritte für ihn immer als nummerierte Klick-Anleitung mit direkten Links.
- **Selbstständig arbeiten:** Nicht ständig nachfragen. Eigene PRs **selbst nach `main` mergen**, sobald grün sind:
  - Backend-Tests
  - Lint und Typecheck
  - Demo-Build
  - Klicktests (`e2e`)

  Danach Demo neu veröffentlichen (siehe 5.).
- **Fragen nur bei:** Geld, neuen Konten im Namen des Eigentümers, Verträgen/AGB akzeptieren, rechtlichen Entscheidungen.
- **Bilder:** Braucht die Website oder App ein Bild, schreib dem Eigentümer einen **fertigen ChatGPT-Bild-Prompt**. Er erzeugt das Bild und schickt es in den Chat. Jeder Prompt nennt Format, Motiv, Licht, Farben (Navy #00185f, Blau #1E40AF, warmes Papierweiß #faf7f2) und schließt Logos, Markennamen, Schrift und Wasserzeichen aus. Achtung: KI-Bilder von Darmstadt erfinden Gebäude und Inschriften, solche Bilder nicht verwenden.
- **Keine Fake-Daten:** keine Testkonten, keine erfundenen Namen oder Beispieldaten in App und Demo.
- **Sicherheit:**
  - Keine Geheimnisse (API-Keys, Passwörter) in den Chat oder ins Repo. Werte trägt der Eigentümer selbst in Render ein.
  - Keine Zahlungsdaten eingeben.
  - Die private E-Mail-Adresse des Eigentümers nirgends nach außen geben. Öffentlicher Kontakt: bringmove@gmail.com.
- **Kostenpflichtige Werkzeuge** (z. B. das aicut-Video-Tool) nur nach Kostenangebot und ausdrücklichem Ja. Bisher: **nicht benutzen**.

## 2. Was ist live, was ist fertig
- **bringmove.de** läuft auf Render. Die Website ist weiter im **Vorstart** (`LAUNCH_MODE=waitlist`: Website, Warteliste, Konsole `/console/`). Impressum und Datenschutz sind fertig.
- **Geschlossene Testphase der App seit 09.12.2026:** Die Web-App läuft unter **https://bringmove.de/app** (`WEBAPP_DIR=../app/dist`). Registrieren geht nur mit Einladungscode (`BETA_CODE` in Render, den Code kennt nur der Eigentümer – nie im Chat erfragen). `/App` in anderer Schreibweise leitet um.
- **E-Mail** über Brevo (Absender hallo@bringmove.de) läuft: Wartelisten-Mails und Bestätigungs-Mails der App kommen an. Der Bestätigungslink gilt 48 Stunden und mehrfach.
- **SMS** über Brevo ist eingebaut (`SMS_PROVIDER=brevo`), es fehlt nur **SMS-Guthaben** bei Brevo. Ohne Guthaben bricht die Handy-Bestätigung ab.
- **Render:** Dienst `srv-dcbhu8e1egvs7394r3g0`. **autoDeploy ist aus**: Nach jedem Merge muss der Eigentümer auf https://dashboard.render.com/web/srv-dcbhu8e1egvs7394r3g0/deploys → „Manual Deploy“ → „Deploy latest commit“ klicken. Sag ihm das nach jedem Merge.
- **App** ist funktional fertig: Kunde, Fahrer, Unternehmen mit Team, Marktplatz, Konsole. Kunden brauchen nur die Handynummer, Fahrer/Unternehmen prüft das Team manuell in der Konsole.

## 3. Was zuletzt gebaut wurde (08.–09.12.2026, PR #52–#73)
- Passwortfelder mit Auge zum Anzeigen, „Passwort wiederholen“ bei Registrierung und Passwort ändern.
- **Neue Navigation für Kunden:** Übersicht beim Öffnen (Darmstadt-Bild des Eigentümers mit Welle, „Transport anfragen“ / „Marktplatz entdecken“), Leiste Aufträge · Markt · **+ Anfragen** (Sheet: Transport anfragen / Artikel verkaufen / Gesuch aufgeben) · Nachrichten · Profil, Postfach-Umschlag oben rechts. Verlauf und „Hilfe & Support“ im Profil. Leisten-Schrift größer und dunkler.
- **Marktplatz:** feste Suchleiste mit Live-Suche, „Zuletzt gesucht“, Vorschläge beim Tippen, Kategorie-Kacheln mit Symbolen, eigene Seite „Standort & Umkreis“ mit Karte und Schieberegler. Am 09.12. aufgeräumt: Sortierung im Filter, keine Fußknöpfe für Kunden.
- **Intro** neu: weißer Grund, Logo baut sich Stück für Stück auf (Striche → Paket → Route → Nadel → Schriftzug).
- **Preis-Richtwert** für Kunden vor dem Veröffentlichen („Richtwert: ca. X – Y €“).
- **AGB in der Testphase (Entscheidung Eigentümer 09.12.2026):** Keine AGB-Links, stattdessen „Ich nehme an der Testphase teil …“. Zum offiziellen Start erscheinen AGB automatisch wieder (`LAUNCH_MODE` entfernen) – **dann müssen alle Testkonten den AGB noch zustimmen** – seit 13.12.2026 gebaut: die App fragt automatisch beim nächsten Öffnen (`terms.ts`, `TermsGate.tsx`).
- Ein externer Testbericht (09.12.) wurde abgearbeitet. Bewusst **nicht** umgesetzt: Beispiel-Inserate oder Beispiel-Bewertungen (keine Fake-Daten), öffentliche Testkonten.
- Ein Backend-Test schlägt selten einmal fehl (Uhrzeit-abhängig), danach erneut laufen lassen.

## 4. Offene Aufgaben des Eigentümers (an diese erinnern)
1. **Render „Manual Deploy“** nach dem letzten Merge (PR #73), falls noch nicht gemacht.
2. **Geheimnisse neu erzeugen:** Auf einem früheren Screenshot waren Werte aus Render zu sehen (ADMIN_KEY, JWT_SECRET, OWNER_PASSWORD, PAYOUT_ENCRYPTION_KEY). Diese Werte **nie wiederholen**. Der Eigentümer soll sie in Render neu setzen und in der Konsole ein neues Passwort vergeben. Noch nicht bestätigt.
   - PAYOUT_ENCRYPTION_KEY nur ändern, solange noch keine IBANs gespeichert sind (in der Testphase ohne echte Fahrer ist das so).
   - Achtung: ein neues JWT_SECRET meldet alle Testkonten ab, das ist in Ordnung.
3. **SMS-Guthaben bei Brevo kaufen** (sonst keine Handy-Bestätigung).
4. **Video posten und Werbung in Darmstadt testen** (Plan siehe 6.). Nach 3–4 Tagen will er die Zahlen besprechen.
5. **Vor dem offiziellen Start:**
   - Stripe-Konto (Kundenzahlung)
   - Fragebogen zur steuerlichen Erfassung (ELSTER), Kleinunternehmer ja/nein (Gewerbe ist angemeldet)
   - AGB anwaltlich prüfen lassen (die Zustimmung der Testkonten holt die App danach selbst ein)
   - Transportversicherung
   - App auf einem echten Handy testen (bisher nur Web)
   - Optional: Google-Anmeldung (`GOOGLE_CLIENT_ID`)

   Details stehen in `HUMAN_TASKS.md` und `docs/STARTANLEITUNG.md`.

## 5. Technik-Hinweise für ein neues Konto
- **GitHub:** Das andere Konto braucht Zugriff auf `niklaschrstnsn-lgtm/bringmove`, also dasselbe GitHub-Konto verbinden bzw. die Claude-GitHub-App auf das Repo lassen. Ohne Zugriff kann die Sitzung nicht pushen.
- **Branch:** Jede Sitzung bekommt ihren eigenen Arbeitsbranch. Darauf committen, PR nach `main` öffnen und selbst mergen (siehe 1.).
- **Demo-Artifact:** Erledigt 09.12.2026: neues Artifact „BringMove App“ https://claude.ai/artifact/59RuLSV7o6174ZSXBJ1DCB (Slug `2191d9f5-c3d6-4628-86b7-65d2d9c94e88`) – ab jetzt dorthin veröffentlichen. Die älteren Demo-Artifacts gehören anderen Konten und lassen sich von dort aus **nicht** ändern. Falls auch dieses nicht erreichbar ist:
  - Im neuen Konto einmal mit `node demo/build.mjs` (im Hauptordner) bauen.
  - Mit `publish_files` (ohne Slug, alle Dateien aus `demo/dist`) ein **neues** Artifact „BringMove App“ anlegen.
  - Den neuen Link und Slug in `CLAUDE.md` eintragen und dem Eigentümer den Link schicken. Danach immer mit diesem Slug neu veröffentlichen (`publish_files` mit `base_version`, neue `js/entry-*.js` hochladen, die alte entfernen).
- **Memory:** Das alte Konto hatte nur eine Notiz (Bilder per ChatGPT-Prompt), sie steht oben in 1. Alles Wichtige steht im Repo.
- **Prüfen vor jedem Merge:** siehe `CLAUDE.md` → „Vor dem Abschluss jeder Änderung“. Ein Werbe-Test in `backend/test/listing.test.ts` hängt selten von der Uhrzeit ab und schlägt dann einmal fehl. In dem Fall einfach erneut laufen lassen.
- **Website-Vorschau lokal:** `cd website && LAUNCH_MODE=waitlist WEB_APP_URL= node build.mjs`, dann `dist/` mit `python3 -m http.server 4399 -d dist` ausliefern.
- Die Live-Seite bringmove.de ist aus der Cloud-Umgebung meist **nicht erreichbar** (Proxy). Live-Prüfungen macht der Eigentümer auf seinem Handy.

## 6. Werbeplan Darmstadt (mit dem Eigentümer besprochen)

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
