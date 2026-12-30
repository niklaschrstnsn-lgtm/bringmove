# BringMove Local – kostenlose Webseiten für Geschäfte

Stand: 24.12.2026 · Entwurf, im Live-Betrieb **aus**, bis `LOCAL=on` gesetzt ist.

Jedes Geschäft (Blumenladen, Bäckerei, Fahrradladen, Handwerk, Dienstleistung …) baut sich in der App selbst eine Seite. Sie steht unter `bringmove.de/geschaefte/<name>-<ort>`. Es wird nichts verkauft: Produkte sind freiwillig und nur ein Schaufenster, gekauft wird im Laden.

## Aufbau
| Teil | Datei |
|---|---|
| Branchen, Farben, Schriften, Abschnitte, Themen, Grenzen | `backend/src/localdesign.ts` |
| Symbole (Lucide, ISC) und Zeichen der sozialen Netze (Simple Icons, CC0) | `backend/src/localicons.ts` |
| Darstellung der Seite (reines HTML ohne Skript im Editor) | `backend/src/localpage.ts` |
| Endpunkte, Prüfung, Übersichten, Sitemap, Zählung | `backend/src/local.ts` |
| Titelbild je Branche, bis ein eigenes da ist | `website/src/assets/img/branchen/<branche>.webp`, `stock` in `local.ts` |
| Testseite „Blumenhaus Müller“ | `backend/src/localsample.ts`, Bilder `backend/demo/beispiel/` |
| Übersicht für Geschäfte, Editor, Ansicht | `app/src/app/local/`, `app/src/components/Local*.tsx`, `app/src/lib/local.ts` |
| Ansicht für Kunden in der App | `app/src/app/site/[slug].tsx`, `app/src/components/SiteList.tsx`, „Läden aus der Region“ |
| Prüfung durch das Team | Konsole → Marktplatz → Webseiten (`marketSites` in `console.js`) |
| Tests | `backend/test/local.test.ts`, `e2e/tests/app/local.spec.ts`, `e2e/tests/console/webseiten.spec.ts` |

Neue Tabellen: `local_sites` (Entwurf, eingereichte und veröffentlichte Fassung getrennt) und `local_stats` (Zahlen je Tag). Bestehende Tabellen bleiben unverändert. Eine neue Branche ist ein Eintrag in `BRANCHES`, ein neues Thema ein Eintrag in `TOPICS`. Schlüssel nie umbenennen, sie stehen in gespeicherten Seiten.

Geschäfte brauchen keine installierte App: Registrieren, Bearbeiten und Zahlen laufen im Browser, am Handy und am Computer.

## Regeln
- **Nichts geht ohne ausdrückliche Bestätigung online** (`confirm: true`), und nur mit bestätigter E-Mail-Adresse und Handynummer.
- Pflicht vor dem Veröffentlichen: Name, mindestens 80 Zeichen „Über uns“, Adresse, Telefon, E-Mail, Impressum, dazu Öffnungszeiten oder Leistungen.
- Beim ersten Mal und wenn sich Name, Adresse oder Impressum ändern, prüft das Team. Die bisherige Fassung bleibt solange online. Texte, Bilder und Farben gehen danach ohne Prüfung.
- Jedes Konto hat genau eine Seite und kann nur seine eigene bearbeiten. Bilder müssen vom selben Konto hochgeladen sein.
- Eingaben werden immer als Text ausgegeben, nie als HTML. Die Seiten haben eine strenge CSP. Hochgeladene Dateien bekommen ihre Endung aus dem erkannten Bildtyp.
- Der Ort kommt aus der Postleitzahl, damit niemand in einer fremden Stadt gelistet wird.
- Keine Cookies, keine Einbindung von Google oder Instagram. Die Zählung speichert keine Personen, nur Summen je Tag: Besucher, Aufrufe, Herkunft (Google, BringMove-App, soziale Netze, Link …) und Tipps auf Anrufen, Route, WhatsApp, E-Mail. „Letzte 30 Minuten“ steht nur im Arbeitsspeicher und ist nach einem Neustart leer. Die Übersicht holt die Zahlen alle 10 Sekunden neu.
- Knöpfe gibt es nur für Funktionen, die es gibt: Anrufen, WhatsApp, E-Mail, Route. „Termin buchen“ oder „Bestellen“ kommt erst mit der Funktion.
- Werbespruch, Vorteile und Leistungen sind Vorschläge der Branche. Vorteile und Leistungen muss das Geschäft selbst antippen, damit nichts Falsches online steht. Preise und Jahreszahlen schlagen wir nie vor.
- Die Testseite ist oben als Testseite gekennzeichnet, `noindex` und steht in keiner Übersicht und keiner Sitemap. Im Live-Betrieb lässt sie sich nicht anlegen.
- Laden-Profile in der App und ihre Tarife sind davon getrennt und unverändert.

## Gestaltung
Vorlage waren zwölf Beispielbilder des Eigentümers (24.12.2026). Das Geschäft wählt nur seine Branche, Farbe, Schrift, Aufbau, Symbole und Überschrift sind dann eingestellt (`BRANCHES`, `PALETTES`). Von oben nach unten: Kopf mit Logo und Knopf, Titelbild mit Verlauf und großer Überschrift, Leiste mit bis zu vier Vorteilen, Über uns, Leistungen als Kacheln, Produkte, Angebote, Galerie, Zeiten und Kontakt, Banner mit Knopf, dunkler Fuß. BringMove steht nur klein ganz unten. Alle Farben sind auf Lesbarkeit geprüft (Test „Kontrast“). Seiten im alten Format ergänzt `complete()` beim Anzeigen.

Der Editor trennt „Das Wichtigste“ (Pflicht, mit Haken) von „Freiwillig“. Ein freiwilliger Abschnitt schaltet sich ein, sobald dort das Erste eingetragen ist. In der App sehen Kunden dieselbe Seite in einem Rahmen ohne Skripte.

**Titelbild:** Ohne eigenes Foto zeigt die Seite das Symbolbild der Branche mit dem sichtbaren Hinweis „Symbolbild, mit KI erstellt“. Es wird nicht gespeichert (`cover` bleibt leer), ein eigenes Foto ersetzt es sofort, der Aufbau „ruhig“ zeigt keins. Google-Daten, Vorschaubild beim Teilen und Übersichten bekommen es nie. Jede Branche in `BRANCHES` braucht ihre Datei (Test), Ablage 1280 × 720, Motiv rechts, keine Personen, Schriften oder Logos.

Die Fotos der Testseite sind mit KI erzeugt und nur Platzhalter. Echte Geschäfte laden eigene Fotos hoch.

## Suchmaschinen
Jede Seite hat eigenen Titel und Beschreibung, Canonical, Open Graph, `LocalBusiness`-Daten (erst nach Prüfung der Angaben, ohne Sterne) und eine Überschrift. Übersichten entstehen aus echten Seiten:

- Ort: `/geschaefte/darmstadt`
- Branche und Ort: `/branchen/blumenlaeden/darmstadt`
- Thema und Ort: `/themen/blumenstrauss/darmstadt` – nur Geschäfte, die das Thema selbst unter Leistungen oder Highlights nennen

Übersichten mit weniger als drei Geschäften (`MIN_INDEX`) sind erreichbar, aber `noindex` und nicht in der Sitemap. So entstehen keine inhaltsarmen Seiten.

### Suchbegriffe für Darmstadt
Die Liste ordnet Suchbegriffe der passenden Seite zu. Sie enthält keine Suchzahlen, weil keine gemessen wurden. Ob und wo Google eine Seite zeigt, entscheidet Google. Einträge im Kartenbereich kommen aus dem Google-Unternehmensprofil des Geschäfts, nicht von dieser Seite.

| Suchbegriff | Seite |
|---|---|
| Lokale Geschäfte Darmstadt | `/geschaefte/darmstadt` |
| Blumenladen Darmstadt | `/branchen/blumenlaeden/darmstadt` |
| Bäckerei Darmstadt | `/branchen/baeckereien/darmstadt` |
| Metzgerei Darmstadt | `/branchen/metzgereien/darmstadt` |
| Café Darmstadt | `/branchen/cafes/darmstadt` |
| Restaurant Darmstadt | `/branchen/restaurants/darmstadt` |
| Fahrradladen Darmstadt | `/branchen/fahrradlaeden/darmstadt` |
| Möbelgeschäft Darmstadt | `/branchen/moebelgeschaefte/darmstadt` |
| Elektronikgeschäft Darmstadt | `/branchen/elektronikgeschaefte/darmstadt` |
| Modegeschäft Darmstadt | `/branchen/modegeschaefte/darmstadt` |
| Tierbedarf Darmstadt | `/branchen/tierbedarf/darmstadt` |
| Buchhandlung Darmstadt | `/branchen/buchhandlungen/darmstadt` |
| Handwerker Darmstadt | `/branchen/handwerker/darmstadt` |
| Friseur Darmstadt | `/branchen/friseure-und-kosmetik/darmstadt` |
| Blumenstrauß Darmstadt | `/themen/blumenstrauss/darmstadt` |
| Hochzeitsfloristik Darmstadt | `/themen/hochzeitsfloristik/darmstadt` |
| Trauerfloristik Darmstadt | `/themen/trauerfloristik/darmstadt` |
| Brot und Brötchen Darmstadt | `/themen/brot/darmstadt` |
| Torten Darmstadt | `/themen/torten/darmstadt` |
| Frühstück Darmstadt | `/themen/fruehstueck/darmstadt` |
| Mittagstisch Darmstadt | `/themen/mittagstisch/darmstadt` |
| Partyservice Darmstadt | `/themen/partyservice/darmstadt` |
| Fahrradreparatur Darmstadt | `/themen/fahrradreparatur/darmstadt` |
| E-Bike Darmstadt | `/themen/e-bikes/darmstadt` |
| Möbel kaufen Darmstadt | `/themen/moebel/darmstadt` |
| Handyreparatur Darmstadt | `/themen/handyreparatur/darmstadt` |
| Änderungsschneiderei Darmstadt | `/themen/aenderungsschneiderei/darmstadt` |
| Renovierung Darmstadt | `/themen/renovierung/darmstadt` |
| Name eines Geschäfts | `/geschaefte/<name>-darmstadt` |

### Google Search Console
1. bringmove.de bestätigen (`GOOGLE_SITE_VERIFICATION` oder DNS).
2. `sitemap.xml` und getrennt davon `sitemap-geschaefte.xml` einreichen. So ist unter „Seiten“ zu sehen, wie viele Geschäftsseiten aufgenommen sind.
3. Unter „Leistung“ nach Seite filtern: „enthält `/geschaefte/`“ für alle, die genaue Adresse für ein einzelnes Geschäft. Das zeigt Suchbegriffe, Klicks und Position je Seite.

Diese Zahlen sieht nur, wer Zugang zur Search Console hat. Geschäfte sehen in ihrer Übersicht Besucher, Aufrufe und Besuche über Google, soweit der Browser die Herkunft mitschickt.

## Einschalten
**Eigener Eingang für Geschäfte (24.12.2026):** Mit `LOCAL=on` kommen Geschäfte schon im Vorstart hinein, ohne Zugangscode. Kunden und Kuriere bleiben auf der Warteliste.
- `backend/src/appgate.ts` lässt ohne Code nur Anmeldung, Registrierung als Geschäft und den Bereich für Geschäfte durch. `/app` zeigt weiter „Die App startet bald“, dazu einen Link für Geschäfte.
- QR-Code eines Ladens (`/app/shops/<id>`): führt solange auf die Webseite des Geschäfts, ohne Webseite auf eine Seite im selben Design, gefüllt aus dem Laden-Profil (Farben, Schrift und Symbolbild der Branche; eigenes Logo und Titelbild nur mit passendem Tarif; `shopLanding` und `profileDoc` in `local.ts`).
- Das Cookie `bm_laden` sagt der App, dass nur dieser Bereich offen ist (`app/src/lib/door.ts`, `components/ShopDoor.tsx`). Wer sich mit einem Kunden- oder Kurierkonto anmeldet, bekommt das erklärt und kommt nicht weiter. Es ist kein Zugangsrecht, die Rechte prüft der Server.
- Neue Kunden- und Kurierkonten brauchen weiter den Einladungscode; ohne `BETA_CODE` gibt es im Vorstart keine.
- `/api/meta` `shopOpen` = Geschäfte kommen ohne Code hinein. Dann führt `/geschaeft-eintragen/` direkt zu „Als Geschäft“ (`/app/register?role=shop&ziel=webseite`, danach `/app/local`), sonst bleibt die Warteliste.

**Alle Geschäfte (`/geschaefte`):** Suche nach Name, Branche, Leistung oder Produkt, dazu Ort oder Postleitzahl (Umkreis 50 km, nächstes zuerst), Branche und „jetzt geöffnet“. Ohne Konto und ohne Skript, alles steht in der Adresse (`q`, `ort`, `branche`, `offen`, `seite`). Gefilterte Listen sind für Google gesperrt, dafür gibt es die festen Seiten je Ort, Branche und Thema. Ohne eigenes Bild zeigt die Karte das Symbolbild der Branche mit Hinweis. Die Startseite verlinkt die Übersicht erst, wenn dort mindestens ein Geschäft steht (`/api/meta` `localSites`).

**Folgen:** Kunden folgen einem Geschäft direkt in der Liste oder auf seiner Seite (`local_follows`, `POST /api/local/sites/:slug/follow`). Veröffentlicht es ein neues Angebot, bekommen sie eine Mitteilung, höchstens eine am Tag. Auf der öffentlichen Seite steht der Knopf erst, wenn die App für Kunden offen ist. Das Geschäft sieht nur die Anzahl, keine Namen.

Konsole → „Schalter“ → Webseiten für Geschäfte (nur Inhaber, wirkt sofort, gilt vor dem Wert auf Render). Oder `LOCAL=on` auf Render, dann neu ausrollen (die Website schreibt die zweite Sitemap in die `robots.txt`). `LOCAL=off` schaltet alles ab. Ohne Angabe ist es live aus und nur für einzeln freigegebene Konten im Entwurf nutzbar.

## Offen
- Datenschutzerklärung der App nennt Geschäftsseiten seit 25.12.2026 (nicht anwaltlich geprüft); Nutzungsbedingungen fehlen noch (Prüfung durch einen Anwalt), Impressumspflichten besonderer Berufe klären.
- Meldeweg für Inhalte: derzeit über die Kontaktseite, ein eigener Meldeknopf fehlt.
- Erledigt: Geschäfte haben ein eigenes Konto (`backend/src/shopaccount.ts`), neue Webseiten gibt es nur damit.
- Kleinere Bildfassungen für Handys, eigene Domain, mehrere Seiten je Konto, Übersetzungen.
