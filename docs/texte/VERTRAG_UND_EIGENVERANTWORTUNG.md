# Vertragshinweis, Eigenverantwortung & Zahlung – UI-Texte (Entwurf)

Stand: 22.12.2026 · Vorgabe des Eigentümers · Branch `design/neues-app-design`

> **Entwurf – keine Rechtsberatung.** Alle Texte vor dem Start von einem Fachanwalt für IT-/Plattformrecht prüfen lassen.
> Frühere Fassungen (Direktzahlung, Preisdeckel, drei Modi) stehen im Git-Verlauf dieser Datei.

## Grundsatz
- Der Vertrag über die Lieferung kommt **direkt zwischen Auftraggeber und Kurier** zustande. BringMove vermittelt nur.
- **Eine Zahlung über BringMove:** Lieferpreis + 2,99 € Servicegebühr. Vom Lieferpreis gehen 8 % Provision ab. Trinkgeld geht zu 100 % an den Kurier.
- Kuriere legen Preise und Festpreis-Angebote selbst fest. Ablehnen hat keine Nachteile.
- Private Kuriere: immer „auf eigenem Weg / Kostenteilung“. Nie mit „ohne Gewerbe Geld verdienen“ werben.
- Nicht „geprüfte Kuriere“, sondern sagen, was geprüft wird: Ausweis und Selfie, bei Auto auch Führerschein und Fahrzeug.

## 1. Onboarding, letzter Schritt („Wie lieferst du?“) – `driver/onboarding.tsx`
**Infobox:**
> Gelegentlich etwas auf deinem eigenen Weg mitnehmen und dir die Fahrtkosten teilen: Das geht privat. Wer regelmäßig und mit Gewinnabsicht gegen Bezahlung liefert, auch zu Fuß oder mit dem Rad, braucht in Deutschland ein eigenes Kleingewerbe und handelt auf eigene Rechnung.

**Auswahl:** „Privat / Gelegentliche Mitnahme“ (nur Auto) oder „Gewerblich / Kleingewerbe“ (Nachweis jetzt oder später; Freischaltung erst mit Nachweis).

**Pflicht-Häkchen (nicht vorausgewählt).** Gespeichert je Häkchen in `courier_confirmations`: `user_id`, `checkbox_key`, `text_version`, `accepted_at`, `courier_status`. Der Wortlaut steht mit Fassung in `backend/src/trade.ts`.
1. `duties`: „Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten – insbesondere eine ggf. erforderliche Gewerbeanmeldung, Versteuerung sowie passenden Versicherungsschutz – selbstständig erfülle.“
2. `insurance`: „Mir ist bekannt, dass private Kfz- und Privathaftpflichtversicherungen gewerbliche Fahrten bzw. entgeltliche Lieferungen – mit dem Auto, dem Fahrrad oder zu Fuß – in der Regel nicht abdecken und ich selbst für ausreichenden Versicherungsschutz verantwortlich bin.“
3. `independent`: „Mir ist bekannt, dass ich nicht bei BringMove angestellt bin. Ich entscheide selbst, ob, wann und zu welchem Preis ich Aufträge übernehme. Eine Ablehnung hat keine Nachteile.“

4. `private_limits` (nur bei „Privat“, Fassung 2026-12-23, `backend/src/trade.ts`): „Ich fahre privat nur gelegentlich, auf meinen eigenen Wegen und ohne Gewinnabsicht. Mir ist bekannt, dass ich als Gewerbetreibender gelte, sobald ich regelmäßig liefere oder mehr erhalte als eine reine Fahrtkostenbeteiligung. Ein Anhaltspunkt sind etwa 10 Fahrten oder 700 € im Jahr; entscheidend ist immer der Einzelfall. Dann melde ich ein Gewerbe an und erfülle alle Pflichten daraus selbst. Ich hafte allein für alle Folgen einer nicht angemeldeten gewerblichen Tätigkeit, gegenüber Auftraggebern, Behörden und Versicherungen. BringMove übernimmt dafür keine Haftung.“

**Begründung (Entwurf, nicht rechtlich geprüft):** Ob eine Tätigkeit gewerblich ist, hängt an der Gewinnerzielungsabsicht und der Dauer, nicht an einer Zahl. Eine reine Kostenteilung ist kein Gewerbe, wiederholte Fahrten mit Gewinnabsicht sind es. Die Zahlen 10 Fahrten / 700 € sind nur die Hinweisschwellen aus `backend/src/hints.ts` und dürfen nicht als Grenze verstanden werden. Das Häkchen verlagert die Haftung auf den Kurier; ob eine solche Klausel in AGB wirksam ist (§§ 307, 309 BGB), muss der Anwalt prüfen. Offen: Wie wirkt die Klausel, wenn BringMove ein Team-Hinweis vorliegt (Abschnitt 3 und Frage 11)?

## 2. Buchen – `customer/offers/[id].tsx`, `customer/request.tsx`
- Lieferpreis · Servicegebühr BringMove 2,99 € · **Gesamtpreis**
- **Vertragshinweis:** „Der Vertrag über die Lieferung kommt ausschließlich direkt zwischen Auftraggeber und Kurier zustande. BringMove vermittelt lediglich den Kontakt.“
- **Pflicht-Häkchen:** „Ich stimme ausdrücklich zu, dass BringMove vor Ablauf der Widerrufsfrist mit der Vermittlung beginnt, und weiß, dass mein Widerrufsrecht bei vollständiger Erbringung der Vermittlungsleistung erlischt.“
- Knopf: **Zahlungspflichtig buchen** – gesperrt, bis E-Mail-Adresse und Handynummer bestätigt sind

## 3. Hinweise zu Gewerbe und Steuern – `backend/src/hints.ts`
Drei Stufen je Kalenderjahr: ab 10 Aufträgen oder 700 €, ab 20 oder 1.400 €, ab 30 oder 2.000 €. Erscheinen im Postfach und im Profil. „Gelesen“ speichert den Zeitpunkt. Schlusssatz immer: „Das ist nur eine Information, keine Rechts- oder Steuerberatung. Sie ändert nichts an deinem Konto, deiner Sichtbarkeit oder deinen Aufträgen.“

## 4. Melden – „Nutzer/Auftrag melden“
Gründe und vorgeschlagene Ampel: Missbrauch/Betrug und unzulässiger Inhalt **rot** · Verdacht auf gewerbliche Nutzung ohne Gewerbe und Verstoß gegen Plattformregeln **gelb** · Sonstiges **grün**. Das Team kann umstufen, die Ampel sperrt niemanden.

## 5. Kurier-Abo (nur vorbereitet) – `backend/src/subscription.ts`, `driver/subscription.tsx`
Freiwillig, keine Pflichtschichten, keine Nachteile beim Ablehnen, ohne Abo dieselben Aufträge in derselben Reihenfolge. Kein Preis, kein Abschluss.
- **[PLATZHALTER ANWALT: Laufzeit und Kündigung, Kündigungsknopf § 312k BGB]**
- **[PLATZHALTER ANWALT: Widerrufsbelehrung für das Abo]**

## Offen / bitte anwaltlich bzw. steuerlich klären
1. **PStTG:** Die Schwelle 30 Vorgänge / 2.000 € steht in § 4 Abs. 5 Nr. 4 PStTG und bezieht sich auf den **Verkauf von Waren**. Transport ist eine persönliche Dienstleistung: Muss BringMove Kuriere **schon ab dem ersten Auftrag** melden? Die Jahressummen werden deshalb für alle Anbieter erfasst. Es fehlen noch die Pflichtangaben für eine Meldung (z. B. Steuer-ID, Anschrift).
2. **Zahlungsabwicklung:** Reicht Mollie Connect, damit BringMove kein erlaubnispflichtiges Zahlungsinstitut ist (ZAG)?
3. **Private Mitnahme:** Die Grenze „privat“ ist jetzt im Häkchen `private_limits` festgehalten. Trägt „auf eigenen Wegen gegen Fahrtkostenbeteiligung“ auch bei Transporten auf Anfrage? Der Preis ist nicht gedeckelt, es gibt nur einen Richtwert (0,35 €/km, Luftlinie).
4. **Scheinselbstständigkeit:** Reichen freie Preise, freie Annahme und die Bestätigung `independent`? Das Häkchen allein entscheidet nicht über den Status.
5. **Widerruf:** Ab wann ist die Vermittlung vollständig erbracht? Eigenes Widerrufsrecht gegenüber gewerblichen Kurieren?
6. **Erstattung der Servicegebühr:** Storno durch den Kurier, Nichterscheinen, Sperre. Heute: Storno vor der Abholung → alles zurück.
7. **Umsatzsteuer** auf Servicegebühr und Provision, Kleinunternehmer-Hinweis, Rechnungen.
8. **Preisangabe** nach PAngV.
9. **DSA:** Begründung an Betroffene (Art. 17) und Beschwerdeweg (Art. 20) fehlen technisch noch.
10. **§ 312l BGB:** Der Kunde sieht noch nicht, ob der Kurier Unternehmer ist.
11. **Hinweise und „Verdacht ohne Gewerbe“:** Ab wann muss das Team bei Kenntnis handeln?
12. **Bestandskuriere:** Sie haben das dritte Häkchen nicht bestätigt. Nachholen?
13. **Ausweisprüfung:** externer Dienst, Auftragsverarbeitung und Speicherdauer der Ausweis-Vorderseite.
14. **Live-Standort der Kuriere:** Reicht die freiwillige Einwilligung je Auftrag (Text in `backend/src/location.ts`), auch bei Teamfahrern von Unternehmen? Wie lange darf der Nachweis der Einwilligung aufbewahrt werden? Ist eine Datenschutz-Folgenabschätzung nötig? Welche Verträge braucht es für Kartendienste (OpenStreetMap, OpenRouteService)?
15. **Ausweisprüfung von Hand:** Darf das Team Ausweis- und Selfie-Fotos selbst sichten und speichern, oder braucht es einen externen Prüfdienst mit Auftragsverarbeitungsvertrag? Welche Aussage dazu ist auf der Website zulässig?
