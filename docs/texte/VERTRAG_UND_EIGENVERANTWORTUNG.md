# Vertragshinweis & Kuriere in Eigenverantwortung – UI-Texte (Entwurf)

Stand: 21.12.2026 · Wunsch des Eigentümers · Branch `design/neues-app-design`

> **Entwurf – keine Rechtsberatung.** Alle Texte vor dem Start einmal von einem Fachanwalt für IT-/Plattformrecht
> prüfen lassen (Registrierungsmaske, Abschluss-Screen, AGB). Offene Punkte stehen unten.

## Grundsatz
- Der **Beförderungsvertrag** kommt **direkt zwischen Auftraggeber und Kurier** zustande. BringMove vermittelt nur den Kontakt und stellt die App bereit.
- Kuriere handeln **selbstständig auf eigene Rechnung**. Sie bestimmen **Preis, Zeiten und Auftragsauswahl** selbst (keine Schichten, kein Preisdiktat, Ablehnen ohne Folgen).
- Kuriere können sich **auch ohne Gewerbe** anmelden – in **Eigenverantwortung**, mit zwei Pflicht-Bestätigungen.

## 1. Registrierung (nur „Als Kurier“) – `app/src/app/register.tsx`
**Infobox:**
> Hinweis: Wenn du regelmäßig Lieferungen gegen Bezahlung übernimmst, brauchst du in Deutschland in der Regel ein Kleingewerbe (online meist in etwa 15 Minuten erledigt). Du handelst bei BringMove auf eigene Rechnung – Preis, Zeiten und Aufträge bestimmst du selbst.

## 2. Kurier-Onboarding, letzter Schritt – `app/src/app/driver/onboarding.tsx`
**Überschrift:** Gewerbe, Versicherung & Eigenverantwortung
**Untertitel:** Du lieferst als selbstständiger Kurier auf eigene Rechnung. Bitte lies die Hinweise und bestätige sie.

**Infobox:**
> Gut zu wissen: Gelegentliche Fahrten gegen eine reine Beteiligung an deinen Fahrtkosten sind privat möglich. Übernimmst du regelmäßig Lieferungen und willst damit Geld verdienen – auch mit dem Rad oder zu Fuß –, brauchst du ein Kleingewerbe und handelst auf eigene Rechnung (online meist in etwa 15 Minuten angemeldet).

**Frage:** Hast du ein Gewerbe angemeldet?
- **Ja, angemeldet** → Gewerbeanmeldung hochladen
- **Reiche ich nach** → „Kein Problem: Du kannst deine Unterlagen schon einreichen. Freischalten können wir dich, sobald du die Gewerbeanmeldung in der App nachreichst.“
- **Nein, nur gelegentlich** → „Du kannst dich auch ohne Gewerbe anmelden – in eigener Verantwortung. Dann gilt für deine Angebote eine Obergrenze, die deine Fahrtkosten deckt (ca. 0,35 € je km, mindestens 5,00 €). Lieferst du regelmäßig oder willst du mehr verdienen, melde dein Gewerbe an und lade den Nachweis später im Profil hoch – dann entfällt die Obergrenze.“

**Checkboxen (alle Pflicht, Zeitpunkt wird gespeichert):**
1. Versicherung (wie bisher, je nach Auto / ohne Auto).
2. „Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten (insbesondere ggf. erforderliche Gewerbeanmeldung, Versteuerung, Transportlizenz und passenden Versicherungsschutz) selbstständig erfülle.“
3. „Ich bin selbstständig tätig: Ich schließe Beförderungsverträge selbst und direkt mit den Auftraggebern. BringMove vermittelt nur den Kontakt und ist weder mein Auftraggeber noch mein Arbeitgeber. Preis, Zeiten und welche Aufträge ich annehme, bestimme ich selbst.“

**Grauer Hinweis:**
> Deine Einnahmen versteuerst du selbst. BringMove meldet Einnahmen von Kurieren, soweit gesetzlich vorgeschrieben (Plattformen-Steuertransparenzgesetz), an das Bundeszentralamt für Steuern.

**Prüfliste auf der Kurier-Startseite:** „Ohne Gewerbe – in Eigenverantwortung“ · **Konsole:** Pill „Ohne Gewerbe (Eigenverantwortung bestätigt)“, Freigabe ohne Nachweis möglich.

## 3. Kurier gibt ein Angebot ab – `app/src/app/driver/job/[id].tsx`
**Du handelst auf eigene Rechnung**
> Mit deinem Angebot bietest du den Transport in eigenem Namen an. Nimmt der Kunde an, kommt der Vertrag direkt zwischen euch zustande.
> Preis, Zeit und ob du einen Auftrag übernimmst, entscheidest du selbst. BringMove vermittelt nur den Kontakt.

**Preisdeckel ohne Gewerbe (nur bei „Nein, nur gelegentlich“):**
> Ohne Gewerbe kannst du höchstens {Betrag} verlangen – das deckt deine Fahrtkosten. Mit angemeldetem Kleingewerbe gibt es keine Obergrenze.

**Aufschlüsselung vor dem Abgeben:** Dein Preis · Vermittlungsprovision {x} % · **Deine Auszahlung** · „Der Kunde sieht deinen Preis zzgl. {Pauschale} Servicepauschale.“

## 4. Auftragserstellung, Schritt 4 „Übersicht“ – `app/src/app/customer/request.tsx`
**So kommt dein Auftrag zustande**
> Kuriere schicken dir Angebote mit ihrem eigenen Preis. Du entscheidest, ob und welches du annimmst.
> Den Beförderungsvertrag schließt du direkt mit dem Kurier, den du auswählst.
> BringMove vermittelt nur den Kontakt und stellt die App bereit – BringMove ist nicht dein Vertragspartner für den Transport.

Bei Festpreis-Direktbuchung steht stattdessen der Abschluss-Hinweis (5.) mit dem Namen des Anbieters.

## 5. Abschluss-Screen „Buchung abschließen“ – `app/src/app/customer/offers/[id].tsx`
**Preisbestandteile:** Preis des Kuriers · Servicepauschale BringMove · **Gesamtpreis (Endpreis)** · „Es kommen keine weiteren Kosten dazu.“ (auch bei Festpreis-Direktbuchung in Schritt 4)

**Pflicht-Häkchen (nicht vorausgewählt), direkt über dem Knopf – ohne Häkchen ist „Zahlungspflichtig buchen“ gesperrt:**
> Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.

Vertragshinweis am Ende des Inhalts, direkt über Häkchen und Knopf:
**Dein Vertragspartner: {Vorname des Kuriers}**
> Mit „Zahlungspflichtig buchen“ schließt du den Beförderungsvertrag direkt mit {Name}.
> BringMove vermittelt nur den Kontakt und ist nicht Vertragspartner des Transports.

## Technik
- Komponente `app/src/components/ContractNotice.tsx` (`variant`: `request` · `booking` · `offer`, Texte zentral in `CONTRACT_TEXT`).
- Backend `backend/src/trade.ts`: Gewerbe-Status `registered` / `later` / **`none`**; Pflichtfelder `dutiesConfirmed` und `independentConfirmed` (nur echtes `true`, sonst 400 `duties` / `independent`); Zeitpunkte in `drivers.duties_confirmed_at` / `independent_confirmed_at` (Migration `2026-12-21-03-courier-own-responsibility`). `none` blockiert die Freigabe nicht (nur `later` ohne Nachweis → 409 `trade_missing`).
- **Preisdeckel** (`config.privatePriceCap`, `PRIVATE_PRICE_CAP=on|off`, `PRIVATE_CAP_CENTS_PER_KM` = 35, `PRIVATE_CAP_MIN_CENTS` = 500): `privateCapCents(km)` in `pricing.ts`, gilt für `drivers.trade_status = 'none'` (`withoutTrade` in `trade.ts`). `makeOffer` → 400 `price_cap`; Mindestpreis entfällt für sie (sonst läge er über dem Deckel); `priceHint.cap`. Festpreis-Angebote ohne Gewerbe → 409 `trade_required`. **Ohne Angabe nur außerhalb des Live-Betriebs an** (Demo/Tests) – im Live-Betrieb erst nach Freigabe mit `PRIVATE_PRICE_CAP=on`.
- **Widerrufs-Zustimmung:** `POST /api/orders/:oid/offers/:fid/accept` und Direktbuchung (`POST /api/orders` mit `listingId`) verlangen `withdrawalConsent: true` (sonst 400 `withdrawal_consent`), Zeitpunkt `orders.withdrawal_consent_at` (Migration `2026-12-21-04-withdrawal-consent`).
- **Melden:** `POST /api/users/:uid/report {reason, details, orderId?}` (Gründe wie `REPORT_REASONS`, mit Auftrag nur für Beteiligte), Konsole Marktplatz → „Gemeldete Nutzer“. App `ReportUser` in `components/Legal.tsx`: Kurierprofil (`/reviews/[id]`), Auftrag (Kunde meldet Kurier), Meine Fahrt (Kurier meldet Kunde); Chat hatte schon eine Melde-Fahne.
- **Gebühren-Anzeige:** `/api/meta.fees` (`serviceFee`, `commissionPercent`), `lib/fees.ts`, `PriceBreakdown`/`PayoutBreakdown` in `components/Legal.tsx`. Rechnung unverändert (10 % + 2 €) bis zur Entscheidung über das Gebührenmodell.
- Tests: `backend/test/trade.test.ts`, `backend/test/eigenverantwortung.test.ts`, e2e `onboardDriver(page, 'none')` + Deckel in `e2e/tests/app/modes.spec.ts`, Häkchen `consentWithdrawal(page)` in `flow`/`team`/`listing`.

## Offen / bitte anwaltlich klären
1. **„Gefälligkeitsvertrag“ nicht verwendet:** Eine Gefälligkeit ist unentgeltlich. Bei bezahlten Transporten passt „Beförderungsvertrag“ (ggf. Fracht-/Werkvertrag). Bewusst so formuliert.
2. **Zahlungsabwicklung über BringMove (8 % Provision):** Läuft die Zahlung über BringMove, gilt die Meldepflicht nach dem **PStTG** – unabhängig davon, ob Kuriere ein Gewerbe haben. Dafür müssen später Daten der Kuriere erhoben werden (u. a. Steuer-ID, Geburtsdatum, Anschrift). Den Hinweis „Barzahlung zwischen Kunde und Kurier umgeht die Meldepflicht“ setzen wir **nicht** um.
3. **Scheinselbstständigkeit:** Heute erfüllt: Kuriere setzen ihren Preis selbst (Richtwert unverbindlich), keine Schichten, freie Auftragsauswahl, Ablehnen ohne Folgen. Zu prüfen: der technische **Mindestpreis** beim Angebot und das Vertrauensmerkmal „Zuverlässig“ (zählt nur selbst stornierte, bereits angenommene Aufträge – nicht abgelehnte).
4. **Sperre bei Kenntnis:** Hinweise auf dauerhaft gewerbliches Handeln ohne Gewerbe (z. B. Meldung durch Nutzer) im Team prüfen und ggf. sperren – Ablauf in der Konsole festlegen.
5. **Marktplatz-Hinweis nach § 312l BGB** (Online-Marktplatz: Angabe, ob der Anbieter Unternehmer ist) – Formulierung prüfen.
6. **AGB:** Passus zur reinen Vermittlung und Haftung; „Ohne Gewerbe“-Option und die beiden Bestätigungen aufnehmen.
7. **Preisdeckel 0,35 €/km für Kuriere ohne Gewerbe (Wunsch Eigentümer 21.12.2026, „Zwei-Stufen-System“):** Die Mitfahr-Logik (Kostenbeteiligung auf einer Fahrt, die man ohnehin macht) passt nicht sicher auf Transporte, die extra gefahren werden. Zu klären: trägt der Deckel überhaupt; Höhe; Bezug (Luftlinie Abholung → Lieferung, wie umgesetzt, oder echte Fahrstrecke inkl. Anfahrt); Mindestbetrag 5 €; gilt er auch für Rad/zu Fuß ohne Gewerbe (heute: ja, für alle ohne Gewerbe); Festpreis-Angebote ohne Gewerbe (heute gesperrt). Güterkraftverkehr: ab 3,5 t zulässiger Gesamtmasse Erlaubnis nötig – Fahrzeugkatalog hat heute keine solchen Fahrzeuge.
8. **Widerrufsrecht:** Wann ist die Vermittlung „vollständig erbracht“ (mit der Buchung? nach der Übergabe?) und gilt für den Beförderungsvertrag mit gewerblichen Kurieren ein eigenes Widerrufsrecht? Entwurf der Belehrung in `docs/texte/RECHTSTEXTE_ENTWURF.md`.
9. **DSA-Meldeweg:** Melden ist für alle Nutzer möglich; Begründung an Betroffene (Art. 17) und Beschwerdeweg (Art. 20) fehlen technisch noch.
10. **Umsatzsteuer-Hinweis beim Endpreis** (Kleinunternehmer ja/nein): Text erst nach Steuerberater; in der App steht bis dahin nur „Gesamtpreis (Endpreis) … keine weiteren Kosten“.

## Nachtrag 21.12.2026 – drei Kurier-Modi (umgesetzt auf `design/neues-app-design`)

Mikrotexte in der App (Onboarding „Wie bist du bei BringMove unterwegs?“):

- **Privat-Fahrer** – „Mitbring-Fahrt mit dem Auto, ohne Gewerbe. Dein Preis deckt nur deine Fahrtkosten – höchstens ca. 0,35 € je km, mindestens 5,00 €.“ Beim Angebot: Ampel-Regler (Grün „Fairer Preis“, Gelb „Mittlerer Preis“, Rot „Nahe an deinem Höchstpreis“).
- **Kurier mit Kleingewerbe** – „Rad, Lastenrad oder Auto – freie Preise. Für alle, die regelmäßig Geld verdienen wollen.“ Hinweis: Kleingewerbe online in ca. 10 Minuten.
- **Nachbarschaftshilfe** – „Zu Fuß oder mit dem Rad, ohne Gewerbe. Du hilfst kostenlos. Kunden können dir ein freiwilliges Trinkgeld geben – das bekommst du zu 100 %.“
- Pflicht-Häkchen (nicht vorausgewählt): „Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten (insbesondere ggf. erforderliche Gewerbeanmeldung, Versteuerung und passenden Versicherungsschutz) selbstständig erfülle.“

Offene Rechtsfragen zusätzlich zu oben:
11. Trinkgeld in der Nachbarschaftshilfe: Ab wann gilt regelmäßiges Trinkgeld als Entgelt (Gewerbe, Steuer, PStTG-Meldung)?
12. Wunschpreis des Kunden + „Auftrag annehmen“: bleibt die freie Preisbildung des Kuriers gewahrt (Scheinselbstständigkeit)? Das Gegenangebot ist immer möglich.
13. 4-stelliger Übergabe-PIN als Abnahmenachweis gegenüber Verbrauchern ausreichend?
