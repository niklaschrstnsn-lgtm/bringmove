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
> Hinweis: Wenn du regelmäßig Lieferungen gegen Bezahlung übernimmst, brauchst du in Deutschland in der Regel ein Kleingewerbe (online meist in etwa 15 Minuten erledigt). Ob das für dich gilt, prüfst und entscheidest du selbst.

**Frage:** Hast du ein Gewerbe angemeldet?
- **Ja, angemeldet** → Gewerbeanmeldung hochladen
- **Reiche ich nach** → „Kein Problem: Du kannst deine Unterlagen schon einreichen. Freischalten können wir dich, sobald du die Gewerbeanmeldung in der App nachreichst.“
- **Nein, nur gelegentlich** → „Du kannst dich auch ohne Gewerbe anmelden – in eigener Verantwortung. Lieferst du regelmäßig oder verdienst du mehr, melde dein Gewerbe an und lade den Nachweis später im Profil hoch.“

**Checkboxen (alle Pflicht, Zeitpunkt wird gespeichert):**
1. Versicherung (wie bisher, je nach Auto / ohne Auto).
2. „Ich bestätige, dass ich gesetzliche Pflichten wie eine ggf. erforderliche Gewerbeanmeldung und die Versteuerung meiner Einnahmen selbst erfülle.“
3. „Ich bin selbstständig tätig: Ich schließe Beförderungsverträge selbst und direkt mit den Auftraggebern. BringMove vermittelt nur den Kontakt und ist weder mein Auftraggeber noch mein Arbeitgeber. Preis, Zeiten und welche Aufträge ich annehme, bestimme ich selbst.“

**Grauer Hinweis:**
> Deine Einnahmen versteuerst du selbst. BringMove meldet Einnahmen von Kurieren, soweit gesetzlich vorgeschrieben (Plattformen-Steuertransparenzgesetz), an das Bundeszentralamt für Steuern.

**Prüfliste auf der Kurier-Startseite:** „Ohne Gewerbe – in Eigenverantwortung“ · **Konsole:** Pill „Ohne Gewerbe (Eigenverantwortung bestätigt)“, Freigabe ohne Nachweis möglich.

## 3. Kurier gibt ein Angebot ab – `app/src/app/driver/job/[id].tsx`
**Du handelst auf eigene Rechnung**
> Mit deinem Angebot bietest du den Transport in eigenem Namen an. Nimmt der Kunde an, kommt der Vertrag direkt zwischen euch zustande.
> Preis, Zeit und ob du einen Auftrag übernimmst, entscheidest du selbst. BringMove vermittelt nur den Kontakt.

## 4. Auftragserstellung, Schritt 4 „Übersicht“ – `app/src/app/customer/request.tsx`
**So kommt dein Auftrag zustande**
> Kuriere schicken dir Angebote mit ihrem eigenen Preis. Du entscheidest, ob und welches du annimmst.
> Den Beförderungsvertrag schließt du direkt mit dem Kurier, den du auswählst.
> BringMove vermittelt nur den Kontakt und stellt die App bereit – BringMove ist nicht dein Vertragspartner für den Transport.

Bei Festpreis-Direktbuchung steht stattdessen der Abschluss-Hinweis (5.) mit dem Namen des Anbieters.

## 5. Abschluss-Screen „Buchung abschließen“ – `app/src/app/customer/offers/[id].tsx`
Direkt über „Zahlungspflichtig buchen“:
**Dein Vertragspartner: {Vorname des Kuriers}**
> Mit „Zahlungspflichtig buchen“ schließt du den Beförderungsvertrag direkt mit {Name}.
> BringMove vermittelt nur den Kontakt und ist nicht Vertragspartner des Transports.

## Technik
- Komponente `app/src/components/ContractNotice.tsx` (`variant`: `request` · `booking` · `offer`, Texte zentral in `CONTRACT_TEXT`).
- Backend `backend/src/trade.ts`: Gewerbe-Status `registered` / `later` / **`none`**; Pflichtfelder `dutiesConfirmed` und `independentConfirmed` (nur echtes `true`, sonst 400 `duties` / `independent`); Zeitpunkte in `drivers.duties_confirmed_at` / `independent_confirmed_at` (Migration `2026-12-21-03-courier-own-responsibility`). `none` blockiert die Freigabe nicht (nur `later` ohne Nachweis → 409 `trade_missing`).
- Tests: `backend/test/trade.test.ts`, e2e `onboardDriver(page, 'none')` in `e2e/tests/app/modes.spec.ts`.

## Offen / bitte anwaltlich klären
1. **„Gefälligkeitsvertrag“ nicht verwendet:** Eine Gefälligkeit ist unentgeltlich. Bei bezahlten Transporten passt „Beförderungsvertrag“ (ggf. Fracht-/Werkvertrag). Bewusst so formuliert.
2. **Zahlungsabwicklung über BringMove (8 % Provision):** Läuft die Zahlung über BringMove, gilt die Meldepflicht nach dem **PStTG** – unabhängig davon, ob Kuriere ein Gewerbe haben. Dafür müssen später Daten der Kuriere erhoben werden (u. a. Steuer-ID, Geburtsdatum, Anschrift). Den Hinweis „Barzahlung zwischen Kunde und Kurier umgeht die Meldepflicht“ setzen wir **nicht** um.
3. **Scheinselbstständigkeit:** Heute erfüllt: Kuriere setzen ihren Preis selbst (Richtwert unverbindlich), keine Schichten, freie Auftragsauswahl, Ablehnen ohne Folgen. Zu prüfen: der technische **Mindestpreis** beim Angebot und das Vertrauensmerkmal „Zuverlässig“ (zählt nur selbst stornierte, bereits angenommene Aufträge – nicht abgelehnte).
4. **Sperre bei Kenntnis:** Hinweise auf dauerhaft gewerbliches Handeln ohne Gewerbe (z. B. Meldung durch Nutzer) im Team prüfen und ggf. sperren – Ablauf in der Konsole festlegen.
5. **Marktplatz-Hinweis nach § 312l BGB** (Online-Marktplatz: Angabe, ob der Anbieter Unternehmer ist) – Formulierung prüfen.
6. **AGB:** Passus zur reinen Vermittlung und Haftung; „Ohne Gewerbe“-Option und die beiden Bestätigungen aufnehmen.
