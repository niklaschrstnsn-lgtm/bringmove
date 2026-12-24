# BringMove Local – kostenlose Webseiten für Geschäfte

Stand: 24.12.2026 · Entwurf, im Live-Betrieb **aus**, bis `LOCAL=on` gesetzt ist.

Jedes Geschäft (Blumenladen, Bäckerei, Fahrradladen, Handwerk, Dienstleistung …) baut sich in der App selbst eine Seite. Sie steht unter `bringmove.de/geschaefte/<name>-<ort>`. Es wird nichts verkauft: Highlights sind ein Schaufenster, gekauft wird im Laden.

## Aufbau
| Teil | Datei |
|---|---|
| Branchen, Farben, Schriften, Abschnitte, Themen, Grenzen | `backend/src/localdesign.ts` |
| Darstellung der Seite (reines HTML ohne Skript im Editor) | `backend/src/localpage.ts` |
| Endpunkte, Prüfung, Übersichten, Sitemap, Zählung | `backend/src/local.ts` |
| Testseite „Blumenhaus Müller“ | `backend/src/localsample.ts`, Bilder `backend/demo/beispiel/` |
| Übersicht für Geschäfte, Editor, Ansicht | `app/src/app/local/`, `app/src/components/Local*.tsx`, `app/src/lib/local.ts` |
| Prüfung durch das Team | Konsole → Marktplatz → Webseiten (`marketSites` in `console.js`) |
| Tests | `backend/test/local.test.ts`, `e2e/tests/app/local.spec.ts`, `e2e/tests/console/webseiten.spec.ts` |

Neue Tabellen: `local_sites` (Entwurf, eingereichte und veröffentlichte Fassung getrennt) und `local_stats` (Zahlen je Tag). Bestehende Tabellen bleiben unverändert. Eine neue Branche ist ein Eintrag in `BRANCHES`, ein neues Thema ein Eintrag in `TOPICS`. Schlüssel nie umbenennen, sie stehen in gespeicherten Seiten.

## Regeln
- **Nichts geht ohne ausdrückliche Bestätigung online** (`confirm: true`), und nur mit bestätigter E-Mail-Adresse und Handynummer.
- Pflicht vor dem Veröffentlichen: Name, mindestens 80 Zeichen „Über uns“, Adresse, Telefon, E-Mail, Impressum, dazu Öffnungszeiten oder Leistungen.
- Beim ersten Mal und wenn sich Name, Adresse oder Impressum ändern, prüft das Team. Die bisherige Fassung bleibt solange online. Texte, Bilder und Farben gehen danach ohne Prüfung.
- Jedes Konto hat genau eine Seite und kann nur seine eigene bearbeiten. Bilder müssen vom selben Konto hochgeladen sein.
- Eingaben werden immer als Text ausgegeben, nie als HTML. Die Seiten haben eine strenge CSP. Hochgeladene Dateien bekommen ihre Endung aus dem erkannten Bildtyp.
- Der Ort kommt aus der Postleitzahl, damit niemand in einer fremden Stadt gelistet wird.
- Keine Cookies, keine Einbindung von Google oder Instagram. Die Zählung speichert keine Personen, nur Summen je Tag.
- Die Testseite ist oben als Testseite gekennzeichnet, `noindex` und steht in keiner Übersicht und keiner Sitemap. Im Live-Betrieb lässt sie sich nicht anlegen.
- Laden-Profile in der App und ihre Tarife sind davon getrennt und unverändert.

## Gestaltung
Die Seite gehört dem Geschäft: oben stehen Logo und Name des Geschäfts, BringMove nur klein im Fuß. Das Titelbild bleibt unverdeckt, der Name steht auf einer Farbfläche in der gewählten Farbe. Überschriften in einer von drei Ladenschriften (selbst gehostet, OFL). Keine Symbole vor Textzeilen, keine Kästen mit Schatten, keine runden Karten. Die acht Farben sind auf Lesbarkeit geprüft (Test „Kontrast“).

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
`LOCAL=on` auf Render, dann neu ausrollen (die Website schreibt die zweite Sitemap in die `robots.txt`). `LOCAL=off` schaltet alles ab. Ohne Angabe ist es live aus und nur für einzeln freigegebene Konten im Entwurf nutzbar. Solange die App im Vorstart zu ist, braucht man für den Editor den Zugangscode.

## Offen
- Datenschutzerklärung und Nutzungsbedingungen um Geschäftsseiten ergänzen (Prüfung durch einen Anwalt), Impressumspflichten besonderer Berufe klären.
- Meldeweg für Inhalte: derzeit über die Kontaktseite, ein eigener Meldeknopf fehlt.
- Erledigt: Geschäfte haben ein eigenes Konto (`backend/src/shopaccount.ts`), neue Webseiten gibt es nur damit.
- Kleinere Bildfassungen für Handys, eigene Domain, mehrere Seiten je Konto, Übersetzungen.
