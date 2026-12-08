# Übergabe an die nächste Claude-Code-Sitzung (Stand 08.12.2026)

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
- **bringmove.de** läuft auf Render im **Vorstart** (`LAUNCH_MODE=waitlist`): nur Website, Warteliste und Support-Konsole (`/console/`). Impressum und Datenschutz sind fertig.
- **E-Mail** über Brevo (Absender hallo@bringmove.de) läuft. Wartelisten-Mails kommen an.
- **Render:** Dienst `srv-dcbhu8e1egvs7394r3g0`. **autoDeploy ist aus**: Nach jedem Merge muss der Eigentümer auf https://dashboard.render.com/web/srv-dcbhu8e1egvs7394r3g0/deploys → „Manual Deploy“ klicken. Sag ihm das nach jedem Merge.
- **App** (Expo, Web-App unter `/app`) ist funktional fertig: Kunde, Fahrer, Unternehmen mit Team, Marktplatz, Konsole. Sie ist noch nicht live, das kommt erst nach den Punkten in 4.
- **Neu am 08.12.2026:**
  - **SMS über Brevo** (`SMS_PROVIDER=brevo`, steht in `render.yaml`): Es fehlt nur SMS-Guthaben bei Brevo. Schutz gegen SMS-Missbrauch ist eingebaut.
  - **Kunden brauchen keine Ausweisprüfung mehr**, nur die Handynummer (Entscheidung des Eigentümers).
  - **Fahrer und Unternehmen** prüft das Team zum Start **manuell** in der Konsole (Prüfungen). Kein Ident-Dienst.
  - **Neue Bilder:** App-Startbild (Transporter), Fahrer-Kachel (Kombi), Website-Kategorien (`website/src/assets/img/kategorien/k-*.webp`).

## 3. Woran gerade gearbeitet wurde
- **Design-Prüfung** von Website und App: Zwei Prüfer (`.claude/agents/design-pruefer.md`) wurden gestartet. Die Ergebnisse und Verbesserungen sind evtl. noch nicht eingebaut. Prüfe in `git log`, ob es einen Commit „Design-Prüfung“ gibt.
  - Wenn nicht: den Agenten `design-pruefer` für Website **und** App erneut starten, sinnvolle Punkte umsetzen, testen, mergen, Demo veröffentlichen.
  - Danach dem Eigentümer eine kurze Liste mit Vorher-nachher-Bildern geben.
- **Werbevideo** ist fertig (`marketing/werbevideo/`). Die MP4-Dateien (`export/bringmove-30s.mp4`, `bringmove-15s.mp4`) sind **nicht im Repo**, der Eigentümer hat sie auf dem Handy. Er postet sie gerade auf TikTok und Instagram.

## 4. Offene Aufgaben des Eigentümers (an diese erinnern)
1. **Render „Manual Deploy“** nach den letzten Merges, damit die Website-Bilder online gehen.
2. **Geheimnisse neu erzeugen:** Auf einem Screenshot waren Werte aus Render zu sehen (ADMIN_KEY, JWT_SECRET, OWNER_PASSWORD, PAYOUT_ENCRYPTION_KEY). Diese Werte **nie wiederholen**. Der Eigentümer soll sie in Render neu setzen und in der Konsole über „Passwort ändern“ ein neues Passwort vergeben. Noch nicht bestätigt.
   - Achtung PAYOUT_ENCRYPTION_KEY: Nur ändern, solange noch keine IBANs gespeichert sind (im Vorstart ist das so).
3. **Video posten und Werbung in Darmstadt testen** (Plan siehe 6.). Nach 3–4 Tagen will er die Zahlen besprechen.
4. **Vor dem App-Start:**
   - Stripe-Konto (Kundenzahlung)
   - SMS-Guthaben bei Brevo
   - Gewerbeanmeldung
   - AGB (anwaltlich prüfen)
   - Transportversicherung
   - App auf einem echten Handy testen
   - Datenschutzerklärung für die App (Entwurf schreiben wir)

   Details stehen in `HUMAN_TASKS.md` und `docs/STARTANLEITUNG.md`.
5. **Angebot an ihn, noch offen:** Entwürfe für AGB und App-Datenschutzerklärung vorbereiten.

## 5. Technik-Hinweise für ein neues Konto
- **GitHub:** Das andere Konto braucht Zugriff auf `niklaschrstnsn-lgtm/bringmove`, also dasselbe GitHub-Konto verbinden bzw. die Claude-GitHub-App auf das Repo lassen. Ohne Zugriff kann die Sitzung nicht pushen.
- **Branch:** Jede Sitzung bekommt ihren eigenen Arbeitsbranch. Darauf committen, PR nach `main` öffnen und selbst mergen (siehe 1.).
- **Demo-Artifact:** Die bisherigen Demo-Artifacts gehören dem alten Konto und lassen sich aus einem neuen Konto **nicht** ändern.
  - Im neuen Konto einmal mit `node demo/build.mjs` (im Hauptordner) bauen.
  - Mit `publish_files` (ohne Slug, alle Dateien aus `demo/dist`) ein **neues** Artifact „BringMove App“ anlegen.
  - Den neuen Link und Slug in `CLAUDE.md` eintragen.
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
- Instagram-Link `https://bringmove.de/?utm_source=instagram&utm_campaign=start`, TikTok entsprechend mit `utm_source=tiktok`. Die Website wertet die UTM-Parameter noch nicht aus.
- Zielgruppe: Ort Darmstadt (kleinster Umkreis), Alter 18–45, keine Interessen.
- „KI-generiert“ anhaken.
- Bio-Link `https://bringmove.de/#app`.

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

**Später:** eigene Fahrer-Anzeige (Link `https://bringmove.de/fahrer/`, Alter 18–55), sobald ca. 50 Kunden auf der Warteliste sind. **App-Start**, wenn ca. 100 Kunden und 10 Fahrer auf der Warteliste stehen.
