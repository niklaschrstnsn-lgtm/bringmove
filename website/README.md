# BringMove – Website & Fahrer-Recruiting

Marketing-Website für BringMove: Startseite für Kunden (`/`) und eigenständige Landingpage für Fahrer (`/fahrer/`), dazu Kontakt, Impressum, Datenschutz, AGB und eine 404-Seite.

Die Website ist **statisch** und kommt ohne npm-Abhängigkeiten aus (eigener kleiner Build in `build.mjs`). Das einzige dynamische Element ist die **Warteliste**. Sie läuft über das bestehende Backend (`POST /api/waitlist`) und speichert in dessen SQLite-Datenbank.

Die App selbst (`../prototype`, `../backend`) bleibt unverändert. Im Backend kamen nur die Wartelisten-Endpunkte und optional das Ausliefern der Website dazu.

---

## Schnellstart

```bash
# 1) Backend (für das Wartelisten-Formular)
cd backend && npm install && npm run dev          # http://localhost:4000

# 2) Website bauen und lokal ansehen (leitet /api an das Backend weiter)
cd website && npm run dev                          # http://localhost:8080
```

Alternativ liefert das Backend die gebaute Website direkt mit aus, also eine Domain und kein CORS:

```bash
cd website && npm run build
cd ../backend && WEBSITE_DIR=../website/dist npm start   # http://localhost:4000
```

| Befehl | Zweck |
|---|---|
| `npm run build` | baut nach `dist/` und listet offene Punkte |
| `npm run build:release` | wie `build`, **bricht aber ab**, solange Pflichtangaben fehlen (Domain, Rechtstexte, Platzhalter) |
| `npm run check` | statische Prüfung: Titel/Descriptions, eine h1, Überschriften-Reihenfolge, Labels, Alt-Texte, tote Links und Anker, JSON-LD, CSP-Konformität, Abgleich mit den App-Regeln |
| `npm run test:e2e` | startet das echte Backend mit temporärer DB und testet im Browser (Chromium/Playwright); Screenshots landen in `screenshots/` |
| `npm run images` | erzeugt Social-Vorschaubilder und App-Icons neu (Playwright) |

Playwright wird nur für `test:e2e` und `images` gebraucht: `npm i -D playwright && npx playwright install chromium`.

---

## Aufbau

```
website/
├── site.config.mjs        ← zentrale Einstellungen: Domain, Store-Links, Kontakt, Social, Tracking, Rechtstexte
├── build.mjs              ← Build: Partials, Icons, Fotos, SEO-Head, JSON-LD, Sitemap, robots.txt, Asset-Hashing
├── src/
│   ├── pages/             ← Seiten (Front-Matter oben als JSON-Kommentar)
│   ├── partials/          ← Header, Footer, Logo, App-Mockups
│   ├── assets/css|js|fonts|img
│   ├── icons.mjs          ← eigenes Icon-Set
│   ├── artwork.mjs        ← Grafiken für Foto-Plätze, solange keine Fotos vorliegen
│   └── static/            ← Favicons, Manifest (landen unverändert im Root)
└── scripts/               ← Dev-Server, Prüfungen, E2E-Test, Bildgenerator
```

**Eine Quelle für die Regeln.** Servicegebiet (PLZ), Kategorien, Warenwert-Grenze, Zeitfenster und Fahrzeugtypen liest der Build direkt aus `backend/src/domain.ts` bzw. `waitlist.ts`. Ändert sich dort etwas, z. B. eine neue Stadt, passen sich Karte, PLZ-Check, FAQ und Formular beim nächsten Build automatisch an.

---

## Designkonzept

- **Optik wie die App.** Farben aus Logo und App-Design: App-Blau `#0049E5` für Buttons und Akzente, Navy `#00185F` für Text und dunkle Flächen, helles Blau `#E3EBFE` / `#F8FAFE` für Hintergründe. Schrift für Überschriften: Plus Jakarta Sans (nah an der Logo-Schrift), für Text: Inter. Beide lokal gehostet (SIL Open Font License).
- **Logo:** Die Bildmarke kommt aus der gelieferten Logo-Datei (`src/assets/img/logo-mark.png`), die Wortmarke „BringMove“ ist gesetzter Text. Originale liegen in `brand/`.
- **Hero:** Das Darmstadt-Bild als großes Hintergrundbild, dazu der App-Slogan „Du kaufst etwas. Wir bringen es zu dir.“ und die echte App-Startseite.
- **Echte App-Ansichten:** Die drei gelieferten Screens (Startseite, Neue Buchung, Fahrer-Startseite) liegen freigestellt unter `src/assets/img/app/`. Sie erscheinen im Hero, im Abschnitt „So sieht BringMove aus“, im Fahrer-Teaser, im App-Abschnitt und auf `/fahrer/`. Sie sind als „Beispieldaten“ gekennzeichnet, weil u. a. ein Wochenverdienst zu sehen ist.
- **Interaktiver Ablauf:** Die vier Schritte heißen wie in der App (Buchung erstellen, Angebote erhalten, Fahrer wählen, Lieferung erhalten); der Telefon-Bildschirm daneben wechselt mit.
- **Bewegung:** dezentes Einblenden und Hover-Effekte; bei „Bewegung reduzieren“ abgeschaltet.

## Was wurde geprüft (Stand der Umsetzung)

**Funktioniert vollständig**
- Startseite mit allen Abschnitten A–L sowie Fahrer-Landingpage mit allen Abschnitten A–G
- Warteliste für Kunden und Fahrer: Client- und Server-Validierung, Honeypot gegen Bots, Drosselung, doppelte Einträge werden still aktualisiert, Einwilligung mit Versionsstempel, PLZ-Prüfung mit Rückmeldung zum Startgebiet, Fehlerzustände bei Server- und Netzfehlern
- Verwaltung: `GET /api/admin/waitlist` (JSON oder `?format=csv`, Filter `?role=driver`) und `DELETE /api/admin/waitlist` (Löschung nach Art. 17 DSGVO). In Produktion ist dafür der Header `x-admin-key: $ADMIN_KEY` nötig.
- UTM-Parameter werden ohne Cookies und ohne Browser-Speicher erfasst, mit der Eintragung gespeichert und von `/` nach `/fahrer/` weitergegeben
- Store-Buttons erscheinen erst, wenn es die Store-Apps gibt. Sobald Links in `site.config.mjs` stehen, werden sie echte Links, und die Warteliste auf der Startseite blendet sich aus.
- SEO: Titel, Descriptions, Canonical, Open Graph und Twitter Cards mit eigenen Vorschaubildern, JSON-LD (Organization, WebSite, FAQPage, BreadcrumbList), Sitemap, robots.txt, semantisches HTML, saubere Überschriften
- Sicherheit: strikte Content-Security-Policy (keine Inline-Skripte oder -Styles), `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, keine externen Anfragen
- Barrierefreiheit: Skip-Link, sichtbarer Fokus, Labels an allen Feldern, `aria-invalid` und Fehlermeldungen pro Feld, Tab-Steuerung per Tastatur, ausreichende Kontraste, `prefers-reduced-motion`

**Tests (alle grün)**
- Backend: 10/10, davon 7 neue Tests für Warteliste und Website-Auslieferung; TypeScript-Prüfung ohne Fehler
- `npm run check`: 7 Seiten ohne Fehler. Hinweise gibt es nur zu kurzen Descriptions auf Seiten mit `noindex`.
- `npm run test:e2e`: 15/15, darunter kein horizontales Scrollen bei 320–1920 px, Navigation, Tabs, FAQ, PLZ-Check, beide Formulare bis in die Datenbank, Netzfehler, UTM-Weitergabe, Sticky-CTA, Sicherheits-Header, Tastatur, keine Konsolen- und CSP-Fehler

**Behobene Fehler während der Entwicklung**
- Die Laufzeit-Konfiguration wurde HTML-escaped in ein JSON-Script geschrieben. Dadurch bekam der PLZ-Check keine Daten.
- Horizontales Scrollen bei 320 px (Hero-Button, Regel-Kacheln, Header der Fahrer-Seite, lange Wörter in Rechtstexten)
- Telefon-Mockups wurden auf Smartphones abgeschnitten (jetzt skaliert)
- Verwaiste Kacheln in den Rastern, abgeschnittene Kartenbeschriftungen, zu lange Fahrer-Headline

---

## Offene Punkte vor der Veröffentlichung

`npm run build` listet sie jedes Mal auf. Im Entwicklungsstand sind offene Inhalte auf der Seite **gelb als „OFFEN“ markiert**. `npm run build:release` lässt sie nicht durch.

**Pflicht**
1. **Domains registrieren und einrichten:** `bringmove.de` ist Hauptdomain (bereits als `siteUrl` eingetragen), `bringmove.com` per 301 auf `bringmove.de` weiterleiten.
2. **Impressum** (§ 5 DDG), **Datenschutzerklärung** und **AGB** einfügen und rechtlich prüfen lassen, danach `legalReady` in `site.config.mjs` auf `true` setzen. Die Datenschutzseite beschreibt bereits ehrlich, was die Website technisch tut.
3. ~~Kontakt-E-Mail~~ erledigt: `bringmove.de@gmail.com`. Fürs Impressum fehlt noch ein zweiter Kontaktweg (z. B. Telefon).
4. **Geschäftsmodell:** Festgelegt sind 10 % Vermittlungsprovision vom Fahrerpreis, keine Servicegebühr für Kunden und eine Auszahlung ab 10 €. Die Werte kommen aus `backend/src/config.ts`. Offen ist noch der Zahlungsablauf für Kunden (Zahlungsanbieter und -methoden).
5. **Fahrer-Regeln klären:** Muss das Auto auf den Fahrer zugelassen sein? Gibt es Anforderungen an die Versicherung? Hinweise zu Steuern und Gewerbe
6. **E-Mail-Versand** für die Warteliste einrichten. Empfohlen ist Double-Opt-in. Aktuell wird nur gespeichert, es geht noch keine E-Mail raus. Speicherdauer festlegen.
7. **Identitätsprüfung im Betrieb:** Die Website sagt „Wir prüfen Ausweis, Live-Selfie und Fahrzeugdaten“. Das entspricht der App-Logik (Prüfung durch den Support). Das Backend bestätigt Selfies derzeit aber automatisch (`// Produktiv: Abgleich … über Ident-Dienst`). Vor dem Start muss der Prozess tatsächlich laufen.
8. **Store-Apps:** Plaketten für App Store und Google Play erscheinen automatisch, sobald die Links in `site.config.mjs` stehen – vorher zeigt die Website nichts davon.

**Empfohlen**
- Darmstadt-Bild ggf. durch ein echtes, lizenziertes Foto ersetzen (siehe „Bilder“).
- Social-Media-Profile in `site.config.mjs → social` eintragen. Die Icons im Footer erscheinen dann automatisch.
- Google Search Console und Bing Webmaster einrichten und die Sitemap einreichen. Google-Unternehmensprofil, sobald es eine Anschrift gibt.

---

## Bilder

| Datei | Herkunft | Verwendung |
|---|---|---|
| `src/assets/img/photos/darmstadt*.jpg/.webp` | geliefertes Darmstadt-Bild (mobil 900 px, Desktop 1672 px) | Hero auf `/` und `/fahrer/`, Social-Vorschau |
| `src/assets/img/app/app-*.webp` | gelieferte App-Mockups, freigestellt | Hero, App-Einblick, Fahrer-Teaser, App-Abschnitt |
| `src/assets/img/logo-mark.png` | geliefertes Logo (Bildmarke) | Header, Footer, Favicons |

**Hinweis:** Das Darmstadt-Bild wirkt KI-generiert (Fantasie-Kombination aus Gebäuden und „DARMSTADT ♥“-Schriftzug). Als Stimmungsbild ist das in Ordnung; im Alt-Text wird kein konkretes Gebäude behauptet. Für mehr Glaubwürdigkeit später gern durch ein echtes Foto (z. B. Hochzeitsturm/Mathildenhöhe, mit Nutzungsrecht) ersetzen – einfach die Dateien gleichen Namens überschreiben und `npm run images` für die Social-Vorschau ausführen.

Optional weiter möglich: echte Menschen-Fotos über `<bm-photo name="…">` (Build nimmt `src/assets/img/photos/<name>.jpg` automatisch).

## SEO-Strategie (lokal, Darmstadt)

| Seite | Suchintention | Fokus |
|---|---|---|
| `/` | „Kleinanzeigen Lieferung Darmstadt“, „Möbel abholen lassen Darmstadt“, „Transport ohne eigenes Auto“, „Gegenstände abholen lassen“ | Titel, H1/Lead, Abschnitte „Was wir bringen“ und „Darmstadt“, FAQ |
| `/fahrer/` | „Nebenjob Fahrer Darmstadt“, „Geld verdienen mit eigenem Auto“ | Titel, Hero, Voraussetzungen, Fahrer-FAQ |

- Keywords stehen natürlich im Text, ohne Keyword-Listen. Stadtteile und PLZ sind echte, nützliche Inhalte (PLZ-Liste, Karte, FAQ).
- FAQ als `FAQPage`-Schema, dazu `Organization` mit `areaServed: Darmstadt`.
- **Nächste Schritte:** Sobald Kontaktdaten und Adresse feststehen, ein Google-Unternehmensprofil anlegen und `LocalBusiness`-Daten ergänzen. Stadtteil- und Anwendungsseiten nur, wenn es echten Inhalt gibt, z. B. „Waschmaschine abholen lassen in Darmstadt“ mit Tipps zu Maßen, Etage und Anschlüssen. Lokale Backlinks (Hochschulen, Stadtteil-Portale, Nachhaltigkeits-Initiativen).
- **Neue Städte:** PLZ im Backend ergänzen und neu bauen. Karte, Liste, PLZ-Check und FAQ aktualisieren sich automatisch.

---

## E-Mails

Der Versand liegt im Backend (`backend/src/email.ts`). Die Links in den Mails führen auf diese Website-Seiten (alle `noindex`), die den Token per POST an die API schicken und ihn sofort aus der Adresszeile entfernen:

| Seite | E-Mail | API |
|---|---|---|
| `/warteliste-bestaetigen/` | Double-Opt-in nach Eintragung in die Warteliste | `POST /api/waitlist/confirm` |
| `/abmelden/` | Abmeldelink in jeder Wartelisten-Mail (löscht den Eintrag) | `POST /api/waitlist/unsubscribe` |
| `/e-mail-bestaetigen/` | nach Registrierung oder Änderung der E-Mail-Adresse | `POST /api/auth/email/verify` |
| `/passwort-zuruecksetzen/` | „Passwort vergessen“ (60 Minuten gültig) | `POST /api/auth/password/reset` |

Weitere Mails: Hinweis „Passwort geändert“, Hinweis an die alte Adresse bei E-Mail-Änderung, Start-Benachrichtigung an bestätigte Wartelisten-Einträge (`POST /api/admin/waitlist/notify` mit `{ "role": "driver" }`, vorher mit `"dryRun": true` zählen).

Ohne Anbieter landen alle Mails im Postausgang (`GET /api/admin/emails`, im Entwicklungsmodus mit Inhalt). Für den Live-Betrieb im Backend setzen: `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` (Domain mit SPF/DKIM/DMARC), `EMAIL_FOOTER_ADDRESS` (Absenderangaben) und `WEBSITE_URL`.

## Kampagnen & Tracking

**Landingpage für Anzeigen:** `https://<domain>/fahrer/` (mit Schrägstrich am Ende, das spart eine Weiterleitung). Die Seite hat eine reduzierte Navigation (nur Logo + CTA), die mobile Sticky-CTA und das Formular als einziges Ziel.

**UTM-Schema (Vorschlag)**

```
/fahrer/?utm_source=instagram&utm_medium=paid_social&utm_campaign=fahrer_start_da&utm_content=reel_auto_feierabend
/fahrer/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=fahrer_start_da&utm_content=video_a
/fahrer/?utm_source=google&utm_medium=cpc&utm_campaign=fahrer_nebenjob_da&utm_term=nebenjob+fahrer+darmstadt
/?utm_source=facebook&utm_medium=paid_social&utm_campaign=kunden_start_da
```

Jede Eintragung speichert `utm_*` und die Einstiegsseite. Der CSV-Export zeigt direkt, welche Kampagne und welches Creative Fahrer bringt, **ganz ohne Tracking-Pixel**.

**Tracking-Pixel (vorbereitet, standardmäßig aus)**
- IDs in `site.config.mjs → tracking` eintragen (`metaPixelId`, `tiktokPixelId`, `ga4Id`). Danach erscheint automatisch ein Einwilligungsbanner (Opt-in mit gleichwertigem „Ablehnen“). Skripte laden **erst nach Zustimmung**. Im Footer erscheint „Cookie-Einstellungen“.
- Ereignisse: `generate_lead` (Formular erfolgreich, an Meta als `Lead`, an TikTok als `SubmitForm`), `cta_click`, `faq_open`, `zip_check`, `app_store_click`.
- **Vorher nötig:** Datenschutzerklärung ergänzen, Auftragsverarbeitung und Drittlandtransfer prüfen und die CSP-Header um die Anbieter-Domains erweitern (`backend/src/app.ts → WEBSITE_HEADERS` bzw. `scripts/serve.mjs`).
- Eine datenschutzfreundliche Alternative ohne Banner wäre eine cookielose, selbst gehostete Reichweitenmessung. Auch dafür vorher rechtlich prüfen.

---

## Deployment

- **Variante A (empfohlen):** Das Backend liefert die Website mit aus: `WEBSITE_DIR=/pfad/zu/website/dist`. Sicherheits-Header, saubere URLs (`/fahrer` → `/fahrer/`), 404-Seite und Caching (Assets mit Hash ein Jahr, HTML 5 Minuten) sind eingebaut.
- **Variante B:** `dist/` auf einen beliebigen statischen Host legen und `/api/*` per Reverse-Proxy an das Backend weiterleiten. Die Header aus `scripts/serve.mjs → HEADERS` übernehmen. Liegt die API auf einer anderen Domain, `API_BASE=https://api.… npm run build` setzen und `connect-src` in der CSP erweitern.
- Release-Build: `SITE_URL=https://… CONTACT_EMAIL=… npm run build:release`

## Videos

Auf der Startseite steht „BringMove in einer Minute“ (`#video`). Zuerst lädt nur ein Standbild, das Video erst nach dem Tippen: überall im Querformat, auch auf dem Handy (`assets/video/bringmove-quer.mp4`; `bringmove-hoch.mp4` ist die Fassung für soziale Medien und nicht eingebunden). Es nennt Warteliste und direkte Bezahlung und erscheint deshalb nur bei `LAUNCH_MODE=waitlist` ohne `PAYMENT_MODE=platform` (Vorlagen-Block `{{#film}}`).

Auf der Kurier-Seite steht unter denselben Bedingungen „Kurier werden, kurz erklärt“ (`kurier-quer.mp4`, `kurier-hoch.mp4` für soziale Medien). Es nennt die 250-€-Grenze für Private und „BringMove zieht nichts ab“; ändert sich eines davon, muss das Video neu gebaut oder ausgeblendet werden.

Neu erzeugen: App-Bilder mit `e2e/werbung` aufnehmen, Texte und Schnitt in `marketing/vorstellung/szenen/<film>.js` ändern (Sprechertext: `SPRECHERTEXT.md`, Aufnahme: `szenen/<film>.mp3`, Bildaufbau: `film.html`, Filmszenen: `clips/`, Geräusche: `geraeusche.mjs`, Musik: `MUSIK=Datei`), dann `node marketing/vorstellung/bauen.mjs quer` bzw. `hoch`, für das Kurier-Video mit `--film=kurier` (braucht ffmpeg; `FOTOS=Ordner/` nennt den Ordner mit den Titelfotos und Branchenbildern) und die Dateien aus `marketing/werbevideo/export/web/` nach `website/src/assets/video/` kopieren.
