# Vertragshinweis, Eigenverantwortung & Direktzahlung – UI-Texte (Entwurf)

Stand: 21.12.2026 · Vorgabe des Eigentümers „Reine Vermittlungsplattform“ · Branch `design/neues-app-design`

> **Entwurf – keine Rechtsberatung.** Alle Texte vor dem Start von einem Fachanwalt für IT-/Plattformrecht prüfen lassen.
> Frühere Fassungen (Preisdeckel, drei Modi, 8 % Provision) stehen im Git-Verlauf dieser Datei.

## Grundsatz
- Der Vertrag über die Lieferung kommt **direkt zwischen Auftraggeber und Kurier** zustande. BringMove vermittelt nur den Kontakt.
- **Zwei getrennte Zahlungen:** 2,00 € Servicegebühr an BringMove (bei der Buchung) und der Lieferpreis direkt an den Kurier. BringMove behält vom Lieferpreis nichts ein und wickelt ihn nicht ab.
- Kuriere handeln auf eigene Rechnung: Preis, Zeiten und Auftragsauswahl bestimmen sie selbst, Ablehnen hat keine Nachteile.
- Private Kuriere: immer „auf eigenem Weg / Kostenteilung“. Nie mit „ohne Gewerbe Geld verdienen“ werben.

## 1. Onboarding, letzter Schritt („Wie lieferst du?“) – `driver/onboarding.tsx`
**Infobox:**
> Gelegentlich etwas auf deinem eigenen Weg mitnehmen und dir die Fahrtkosten teilen: Das geht privat. Wer regelmäßig und mit Gewinnabsicht gegen Bezahlung liefert, auch zu Fuß oder mit dem Rad, braucht in Deutschland ein eigenes Kleingewerbe und handelt auf eigene Rechnung.

**Auswahl:**
- **Privat / Gelegentliche Mitnahme** – nur mit dem Auto, auf deinen eigenen Wegen
- **Gewerblich / Kleingewerbe** – zu Fuß, Rad, Lastenrad oder Auto (Nachweis jetzt oder später; Freischaltung erst mit Nachweis)

**Pflicht-Häkchen (nicht vorausgewählt, Zeitpunkt gespeichert):**
1. „Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten – insbesondere eine ggf. erforderliche Gewerbeanmeldung, Versteuerung sowie passenden Versicherungsschutz – selbstständig erfülle.“
2. „Mir ist bekannt, dass private Kfz- und Privathaftpflichtversicherungen gewerbliche Fahrten bzw. entgeltliche Lieferungen in der Regel nicht abdecken und ich selbst für ausreichenden Versicherungsschutz verantwortlich bin.“

## 2. Buchen – `customer/offers/[id].tsx`, `customer/request.tsx`
- **1. Jetzt an BringMove: 2,00 €** – „Vermittlungs- und Freischaltgebühr. Sie ist keine Anzahlung auf den Lieferpreis.“
- **2. Direkt an {Kurier}: {Lieferpreis}** – „Ihr rechnet ihn direkt miteinander ab, z. B. bar bei der Übergabe, per PayPal oder Überweisung. Er läuft nicht über BringMove.“
- **Vertragshinweis:** „Der Vertrag über die Lieferung kommt ausschließlich direkt zwischen Auftraggeber und Kurier zustande. BringMove vermittelt lediglich den Kontakt.“
- **Pflicht-Häkchen (nicht vorausgewählt):** „Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.“
- Knopf: **Zahlungspflichtig buchen**

## 3. Angebot des Kuriers – `driver/job/[id].tsx`
- „Du bekommst vom Auftraggeber {Preis}. … BringMove behält davon nichts ein und wickelt die Zahlung nicht ab.“
- Privat: „Deine Fahrtkosten für diese Strecke liegen bei etwa {Betrag}. Das ist nur ein Richtwert …“

## 4. Melden – „Nutzer/Auftrag melden“
Gründe: Verdacht auf gewerbliche Nutzung ohne Gewerbe · Missbrauch oder Betrug · Unzulässiger Inhalt · Verstoß gegen Plattformregeln · Sonstiges

## Technik
- `config.settlement` (`direct` Standard; `SETTLEMENT=platform` nur für Tests des früheren Modells, im Live-Betrieb wirkungslos), je Auftrag `orders.settlement`.
- `drivers.courier_status` (`private_cost_sharing`/`commercial`, abgeleitet aus `trade_status`), Transportmittel `drivers.modes`, Zeitpunkte `duties_confirmed_at`, `insurance_confirmed_at`, `orders.withdrawal_consent_at`.
- Meldungen: `backend/src/moderation.ts`, Tabelle `reports`, Konsole Marktplatz → „Gemeldete Nutzer“ / „Gemeldete Aufträge“.
- Tests: `backend/test/direktzahlung.test.ts`, `eigenverantwortung.test.ts`, e2e `flow`, `kuriermodi`, `modes`, `console/auftrag-melden`.

## Offen / bitte anwaltlich bzw. steuerlich klären
1. **PStTG:** Ob und welche Meldepflichten trotz Direktzahlung bestehen (BringMove kennt den vereinbarten Preis), wird extern geprüft. Es gibt keine Aussage „ausgeschlossen“.
2. **Private Mitnahme:** Trägt „auf eigenen Wegen gegen Fahrtkostenbeteiligung“ auch bei Transporten auf Anfrage? Der Preis ist bewusst nicht gedeckelt, nur ein Richtwert (0,35 €/km, Luftlinie) wird gezeigt – reicht das?
3. **Widerruf:** Ist die Vermittlung mit der Freischaltung des Kontakts vollständig erbracht? Eigenes Widerrufsrecht gegenüber gewerblichen Kurieren?
4. **Servicegebühr:** Wann muss sie erstattet werden (Storno durch Kurier, Nichterscheinen, Sperre)? Heute: Storno vor Abholung → Erstattung.
5. **Umsatzsteuer** auf die 2,00 € / Kleinunternehmer-Hinweis.
6. **Preisangabe:** Darstellung von Gebühr + Lieferpreis + Gesamtkosten nach PAngV.
7. **DSA:** Begründung an Betroffene (Art. 17) und Beschwerdeweg (Art. 20) fehlen technisch noch.
8. **§ 312l BGB:** Hinweis, ob der Kurier Unternehmer ist (Status liegt vor, wird dem Kunden noch nicht angezeigt).
9. **Sperre bei Kenntnis** von dauerhaft gewerblichem Handeln ohne Gewerbe: Ablauf für das Team festlegen.
10. **Übergabe-PIN** (4-stellig) als Nachweis der Übergabe ausreichend?
