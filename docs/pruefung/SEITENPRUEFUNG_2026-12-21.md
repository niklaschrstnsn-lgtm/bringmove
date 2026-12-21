# Seitenprüfung BringMove – erste Runde (21.12.2026)

**Art:** Prüfung anhand der Screenshots aus `SEITENKATALOG_2026-12-21.md` und des zugehörigen Codes. **Nur Befunde und Vorschläge.** Nichts davon ist umgesetzt. Jede Änderung braucht eine eigene Freigabe des Eigentümers.

**Grundlage:**
- **Screenshots:** Lauf vom 21.12.2026 auf `d0537d2`, Browser-Demo, 390 × 844 Pixel (App) und 1360 × 900 Pixel (Konsole). Aufgenommen ist jeweils der sichtbare Bildschirmausschnitt, nicht die ganze Seite.
- **Code:** `main` in der Fassung `53a90c3`. Das ist neuer als die Screenshots: Inzwischen wurden #129 (Marktplatz: Entwürfe, Inserieren ohne bestätigte Handynummer) und #130 (nur Doku) gemergt. Fundstellen mit Zeilennummer beziehen sich auf `53a90c3`.

**Umfang:**
- App: 107 von 107 Bildern zu 77 Routen gesichtet.
- Konsole: 27 von 27 Bildern zu 26 Ansichten gesichtet.

**Geprüft:**
- Gestaltung: Farben, Abstände, Schrift;
- Verständlichkeit und Nutzerführung;
- Barrierearmut, soweit am Bild und im Code erkennbar;
- Übereinstimmung mit Beschlüssen;
- sichtbare Fehler.

**Nicht geprüft:**
- echte Handys, Bildschirmleser im Betrieb, Kontrast mit Messwerkzeug;
- Inhalte unterhalb des sichtbaren Ausschnitts;
- Abläufe über die im Rundgang gezeigten Zustände hinaus.

**Prioritäten:**
- **P1:** falsche oder irreführende Angabe, oft an eine Entscheidung gebunden;
- **P2:** Bedienbarkeit oder Barrierearmut;
- **P3:** Gestaltung und Feinschliff.

---

## 1. Befunde

| Nr. | Prio | Seite (Screenshot) | Befund | Beleg im Code | Vorschlag | Braucht Entscheidung |
|---|---|---|---|---|---|---|
| B-01 | P1 | `driver/complete/[id]`, `driver/earnings`, `driver/listings`, `driver/listing`, `receipt/[id]`; Konsole Cockpit, Auftrag, Statistik | Gebühren nach dem alten Modell: „Vermittlungsprovision (10 %)“, „inkl. 2,00 € Servicepauschale“, Cockpit-Einnahmen aus Provision und Pauschale. Beschlossen ist seit dem 17.12.2026 das 8-%-Modell (`docs/DECISIONS.md`, Gesamtplan 9.3) | `backend/src/config.ts:97–99` (`PLATFORM_FEE_PERCENT` 10, `SERVICE_FEE_CENTS` 200); `app/src/app/driver/complete/[id].tsx` zeigt `feePercent` aus dem Backend | Umsetzung D-4 als eigenes Arbeitspaket (AP-1 in `docs/uebergabe/VISION_ABGLEICH.md`, PR #132). Bis dahin Texte nicht einzeln ändern, sonst passen Anzeige und Rechnung nicht zusammen | ja: W-1 (gilt 8 %?), Rundung, Mindestpreis, Belege |
| B-02 | P1 | `driver/complete/[id]`, `driver/earnings--nach-fahrt`, Startseite des Fahrers („Dein Verdienst“) | Verdienst aus einer Testfahrt erscheint als normaler Euro-Betrag („+46,80 €“, „Verfügbares Guthaben 46,80 €“) ohne Hinweis auf Testgeld. Die Kundenseite kennzeichnet es dagegen („Testzahlung: Bezahlt“) | `driver/earnings.tsx`, `driver/complete/[id].tsx`: keine Testkennzeichnung | Hinweis „Testphase – kein echtes Geld, keine Auszahlung“ an Verdienst und Guthaben, siehe Vorschlag R-18 (Releaseplan PR #125) | ja: R-18 |
| B-03 | P2 | `driver/complete/[id]` | Das Häkchen erscheint als Schrägstrich. Ursache: Der Screenshot fiel mitten in die Zeichen-Animation. Die Animation `SuccessCheck` beachtet die Systemeinstellung „Bewegung reduzieren“ nicht; `CountUp` und `Confetti` in derselben Datei tun es | `app/src/components/anim.tsx:38–49` ohne `useReducedMotion`; vgl. Zeilen 25 und 73 | `useReducedMotion()` auch in `SuccessCheck` verwenden: bei reduzierter Bewegung sofort das fertige Häkchen zeigen | nein |
| B-04 | P2 | u. a. `customer/order--gebucht`, `customer/rate`, `customer/tabs/index`, `driver/tabs/ride--lieferort`, `driver/job--abgegeben`, `market/item--beworben`, `market/purchase`, `receipt` | Hinweis-Meldungen liegen über Inhalten und Knöpfen, z. B. über „Problem melden“ und „Angebot aktualisieren“. Sie bleiben 3,5 Sekunden stehen | `app/src/components/ui.tsx:312` (fester Abstand `bottom: insets.bottom + 100`); `app/src/lib/session.tsx:99` (3500 ms) | Meldung über der unteren Aktionsleiste platzieren oder oben anzeigen; auf Seiten ohne Reiterleiste niedriger setzen | nein |
| B-05 | P2 | `address`, `customer/rate`, `customer/reschedule`, `forgot`, `driver/issue`, `driver/drop`, `driver/pickup`, `login`, `driver/payout-account`, `driver/join`, `market/sell` | Deaktivierte Hauptknöpfe zeigen weiße Schrift auf hellem Grau (`C.grey`), rechnerisch etwa 2:1. WCAG nimmt deaktivierte Elemente zwar aus, die Beschriftung ist trotzdem schwer zu lesen. Teilweise steht darüber „Es fehlt noch: …“, teilweise nicht | `app/src/components/ui.tsx:83–84` | Dunklere Schrift auf Grau (z. B. `C.muted`) oder ein heller Rahmen mit dunklerer Schrift; überall „Es fehlt noch: …“ anzeigen, wie bei `market/sell` und `driver/payout-account` | nein |
| B-06 | P2 | Konsole `#/users`, `#/users/:id`, `#/verify`, `#/orders/:id` | Unübersetzte Werte aus der Datenbank: „Identität none“, „Prüfung: pending/verified“, „accepted“ | `backend/console/console.js:415`, `:435`, `:829`; Angebotsliste in der Auftragsansicht | Wertetabellen auf Deutsch, wie es sie für andere Status schon gibt (`pill(...V[...])`) | nein |
| B-07 | P3 | Konsole `#/orders/:id`, `#/tickets/:id`, `#/users/:id` | Termin im ISO-Format „2026-12-22, 14:00–16:00“; sonst steht überall das deutsche Datum | `backend/console/console.js` (Termin-Ausgabe) | Gleiches Datumsformat wie `fmt()` | nein |
| B-08 | P2 | Konsole `#/team` | Der Hinweis zum Startpasswort sagt „mind. 8 Zeichen, Groß-/Kleinbuchstabe …“. Der Server verlangt mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen. Wer dem Hinweis folgt, bekommt eine Fehlermeldung | `backend/console/console.js:746` gegenüber `backend/src/domain.ts:99` (`strongPassword`, aufgerufen in `staff.ts:76`) | Hinweistext an die tatsächliche Regel anpassen | nein |
| B-09 | P3 | Konsole `login` | Das Kästchen „Auf diesem Gerät angemeldet bleiben“ steht über seiner Beschriftung statt daneben | `backend/console/` (Login-Formular, CSS) | Kästchen und Beschriftung in eine Zeile | nein |
| B-10 | P2 | `driver/team` | Gibt die Schnittstelle einen Fehler zurück, z. B. für einen Fahrer ohne Unternehmen, bleibt die Seite für immer beim Ladekreis. Es gibt keinen Fehlerzustand | `app/src/app/driver/team.tsx:25–26` (nur `q.data`, kein `q.error`) | Fehlermeldung mit „Erneut versuchen“ wie auf anderen Seiten (`ErrorText` ist schon importiert) | nein |
| B-11 | P2 | `register` | „Als Fahrer – Mit deinem Auto Geld verdienen“. Liefern geht aber auch mit Lastenrad, Rad und zu Fuß (`modes.ts`) | `app/src/app/register.tsx` | Text, der alle Transportarten nennt. Größerer Zusammenhang: „Kurier“ statt „Fahrer“ (`docs/IDEEN_KURIER_SHOPS_FOTOS.md`, Abschnitt 3) | ja: Kurier-Sprache (#130) |
| B-12 | P3 | `market/index` (mit Zurück-Pfeil) | Der Platzhalter im Suchfeld ist abgeschnitten („Was suchst c“), weil Zurück-Pfeil, Ort-Knopf und zwei Symbole die Zeile füllen | Kopf des Marktplatzes in `app/src/screens/Market.tsx` | Kürzerer Platzhalter („Suchen …“) oder Ort-Knopf unter das Feld | nein |
| B-13 | P2 | `customer/offers/[id]` | Der Knopf zu den Bewertungen des Fahrers (Sterne und „Neu · 0 Fahrten“) hat keine Beschriftung für Bildschirmleser. Vorgelesen wird nur „Neu · 0 Fahrten“, nicht wohin er führt | `app/src/app/customer/offers/[id].tsx:47` (ohne `accessibilityLabel`; Zeile 52 hat eine) | `accessibilityLabel={\`Bewertungen von ${f.driver.name}\`}` | nein |
| B-14 | P3 | `index` (Startseite für Gäste) | „Du kaufst etwas. Wir bringen es zu dir.“ Die Website in PR #121 richtet sich neu aus („Alles aus deiner Nähe – gekauft, geliefert, aufgebaut.“). App und Website würden verschieden auftreten | `app/src/components/Start.tsx` | Nach der Entscheidung über #121 angleichen. Nur Funktionen nennen, die es gibt (Vision §10) | ja: #121, Positionierung |
| B-15 | P3 | `reviews/[id]` | Ohne Bewertung steht ein dicker Strich „–“ vor fünf leeren Sternen | Bewertungsseite (`app/src/app/reviews/[id].tsx`) | Statt Strich „Noch keine Bewertungen“, das steht ohnehin darunter | nein |
| B-16 | P3 | `settings` | Die gesperrten Schalter unter „Immer aktiv“ sind grau und wirken dadurch ausgeschaltet, obwohl sie an sind | `app/src/components/ui.tsx:199` (Schalter mit `locked`) | Gesperrt und an: Farbe „an“ mit Schloss, nicht grau | nein |
| B-17 | P3 | `customer/rate/[id]` | Die Überschrift bricht den Namen um („… mit Fiona / F.?“) | Bewertungsseite (Kunde) | Geschütztes Leerzeichen zwischen Vorname und Initial | nein |
| B-18 | P3 | `customer/past--mit-fahrt` | „Ähnlichen Transport erneut anfragen“ ist unterstrichen; andere Textlinks („Problem melden“, „Abbrechen“) sind es nicht | `app/src/components/PastList.tsx:22` | Einheitlicher Link-Stil (Komponente `Button kind="link"`) | nein |
| B-19 | P3 | Konsole, alle Ansichten bei 1360 Pixel | Kacheln und Tabellen haben sehr kleine Schrift (etwa 11 Pixel). Am Laptop ist das schwer zu lesen | `backend/console/` (CSS) | Grundschrift auf 14 Pixel prüfen | nein |

## 2. Lücken der Aufnahmen

Diese Seiten wurden erreicht, aber in einem Zustand, der die Seite nicht oder nur zum Teil zeigt. Sie brauchen im nächsten Rundgang einen passenden Zustand.

| Route | Gezeigt | Was fehlt |
|---|---|---|
| `market/kaufbeleg/[id]` | „Beleg nicht gefunden.“ | Der Rundgang kaufte privat, dafür gibt es keinen Kaufbeleg. Nötig ist ein Kauf mit Zahlung über BringMove (Testzahlung) |
| `driver/team` | nur der Ladekreis | Fahrer ohne Unternehmen; nötig ist ein Transportunternehmen mit Team. Den Fehlerzustand beschreibt B-10 |
| `driver/welcome` | gleich wie `driver/(tabs)/index` | Die Route leitet nur weiter (`Redirect`). Richtig so, keine eigene Seite |
| `customer/delay/[id]` | „Keine offene Verspätung.“ | Zustand mit einer gemeldeten Verspätung des Fahrers |
| `market/sell`, `market/mine` | Stand vor #129 | #129 hat beide Seiten geändert (Entwürfe). Neu aufnehmen |
| alle Seiten | nur der sichtbare Ausschnitt | Inhalte unterhalb des Ausschnitts, z. B. untere Teile von Profil, Auftrag und Datenschutz. Im nächsten Rundgang ganze Seiten aufnehmen |

## 3. Seiten ohne Befund

Diese Seiten zeigen im aufgenommenen Zustand keinen Mangel über die übergreifenden Befunde B-04 und B-05 hinaus:
- `address/[id]`, `bio`, `case/[id]`, `chat/[thread]`;
- `customer/code/[id]` (beide Zustände), `customer/order/[id]` (drei Zustände), `customer/request` (Schritte 1 und 4), `customer/reschedule/[id]`, `customer/track/[id]`, `customer/verify`, Reiter des Kunden;
- `driver/area`, `driver/availability`, `driver/delay/[id]`, `driver/drop/[id]`, `driver/issue/[id]`, `driver/job/[id]`, `driver/join`, `driver/modes`, `driver/nav/[id]`, `driver/onboarding`, `driver/payout-account`, `driver/pickup/[id]`, `driver/selfie`, `driver/vehicle`, Reiter des Fahrers;
- `edit/[field]`, `email-confirm`, `forgot`, `help`, `inbox`, `listings`, `login`;
- `market/business`, `market/item/[id]` (vier Zustände), `market/location`, `market/payouts`, `market/purchase/[id]`, `market/receipt/[id]`, `market/searches`, `market/seller/[id]`;
- `notifications`, `password`, `privacy`, `problem`, `security`;
- Konsole: Übersicht (Handy und Desktop), Gebiete, Audit, Werbung, Support-Chat, Rückforderungen, Konto, Marktplatz, Aufträge, Zahlungen, Auszahlungen, Bewertungen, Textbausteine, Statistik, Tickets, Warteliste, Jarvis.

Das heißt nicht, dass sie geprüft und in Ordnung sind. Es heißt nur: Am Bild und im gelesenen Code fiel nichts auf.

## 4. Vorschlag für die nächsten Schritte

1. **Ohne Entscheidung umsetzbar** (kleine PRs, je mit neuen Screenshots):
   - B-03, B-05, B-06, B-07, B-08, B-09, B-10, B-13 (Bedienbarkeit, Konsole, Fehlerzustände);
   - B-04, B-12, B-15 bis B-19 (Gestaltung).
2. **Erst nach Entscheidung:**
   - B-01 (8 %, D-4);
   - B-02 (R-18);
   - B-11 (Kurier-Sprache);
   - B-14 (Positionierung, #121).
3. **Nächster Rundgang:** die Lücken aus Abschnitt 2 schließen, ganze Seiten aufnehmen, auf dem dann aktuellen `main`.

Jede Umsetzung wartet auf die ausdrückliche Freigabe des Eigentümers. Kein Merge, kein Deploy.
