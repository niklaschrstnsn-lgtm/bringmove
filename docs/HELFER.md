# Helfer & Handwerker

Freigabe des Eigentümers vom 29.12.2026. Live aus, bis er den Schalter „Helfer & Handwerker“ in der Konsole einschaltet.

## Was es kann
1. **Kunde fragt an:** Möbelaufbau, Tragehilfe oder Gartenhilfe, mit Beschreibung, bis zu fünf Fotos, Adresse und Termin (höchstens 14 Tage voraus).
2. **Helfer nennen einen Festpreis:** geprüfte Kurierkonten im eigenen Einsatzgebiet, die sich als Helfer eingetragen haben. Für bloße Kontakte zahlt niemand.
3. **Kunde bucht:** Erst danach sehen beide Seiten Adresse und Handynummer. Bezahlt wird direkt vor Ort, BringMove behält nichts.
4. **Abschluss:** Der Kunde bestätigt, oder die Arbeit gilt drei Tage nach „Arbeit ist fertig“ als erledigt. Danach folgt die Bewertung.

## Regeln
- **Nicht erlaubt:** Arbeiten an Strom, Gas und Wasser, am Dach, an tragenden Teilen und Bäume fällen (`workProblem` in `backend/src/services.ts`). Es sind Wortregeln, sie erkennen nicht jeden Fall. Dafür gibt es „Anfrage melden“ und die Konsole.
- **Helfer bestätigt einmal,** dass er nur Erlaubtes anbietet und sich selbst um Gewerbe, Steuern und Haftpflicht kümmert (`CONFIRMATIONS.services` in `trade.ts`, mit Zeitpunkt gespeichert).
- **Ohne Gewerbe** zählt der Verdienst zusammen mit Lieferfahrten in die Grenze von 250 € im Jahr. Erledigte Arbeiten zählen auch in den Jahressummen (PStTG).
- **Kein Doppeltermin:** Lieferfahrten und Arbeiten teilen sich die Zeitfenster.
- **Sagt der Helfer ab,** ist die Anfrage wieder offen und andere Helfer werden informiert. Sagt der Kunde ab, ist sie beendet.
- **Löschen:** Adresse, Beschreibung und Fotos 180 Tage nach dem Ende, bei Kontolöschung sofort. Mit einer gebuchten Arbeit lässt sich das Konto nicht löschen.
- **Zahlung über BringMove** (`PAYMENT_MODE=platform`): Der Bereich ist dann zu, weil es dafür noch keine Zahlung gibt.

## Vor dem Einschalten
Siehe `HUMAN_TASKS.md`: Handwerkskammer und Anwalt fragen, Datenschutztext ergänzen, einige Helfer in Darmstadt gewinnen.

## Technik
Backend `services.ts` (Tabellen `service_*`), Chat `service:<Anfrage>:<Helfer>`, App `app/src/app/helfer/`, `lib/services.ts`, `components/ServiceParts.tsx`, Konsole „Helfer“. Tests `backend/test/services.test.ts`, `e2e/tests/app/helfer.spec.ts`, `e2e/tests/console/helfer.spec.ts`.
