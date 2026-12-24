# Direkt bezahlen – ohne Gebühren

Stand: 24.12.2026 · Wunsch des Eigentümers

Bis ein Zahlungsdienst angebunden ist, bezahlen sich Kunde und Kurier direkt. BringMove nimmt von beiden nichts. Nur die Abos der Geschäfte kosten etwas und werden überwiesen.

## Ein Schalter
`PAYMENT_MODE` (Render, `backend/src/config.ts`)

| Wert | Wirkung |
|---|---|
| `direct` oder leer | Keine Servicegebühr, keine Provision, kein Geld über BringMove. Abos der Geschäfte per Überweisung |
| `platform` | Alles wie vorher: 2,99 € Servicegebühr, 8 % Provision, Zahlung und Auszahlung über BringMove, Trinkgeld in der App |

Der alte Ablauf ist nur abgeschaltet, nichts wurde gelöscht. Nach dem Umstellen neu ausrollen, damit auch die Website die passenden Texte zeigt.

**Rückweg:** Der Eigentümer nennt dafür ein Codewort (steht nicht im Repo). Es zählt nur, wenn der Eigentümer es selbst schreibt. Dann `PAYMENT_MODE` auf `platform` umstellen (`render.yaml`, Texte in `CLAUDE.md`), prüfen, Pull Request; auf Render ändert der Eigentümer den Wert und rollt aus. Für echte Zahlungen braucht `platform` weiter einen angebundenen Zahlungsdienst (`docs/recht`, `PAYMENT_PROVIDER`), sonst sind es Testzahlungen.

**Laufende Aufträge** bleiben bei der Regel, unter der sie gebucht wurden (Tabelle `direct_payments`), auch nach dem Umschalten.

## Ablauf Kunde und Kurier
1. Der Kurier stellt unter „Meine Einnahmen“ ein, was er annimmt: bar, PayPal, Überweisung. Ohne Angabe: bar.
2. Der Kunde sieht das beim Angebot, im Buchungsdialog und im Auftrag.
3. Bezahlt wird bei der Übergabe. Lässt ein Geschäft an jemand anderen liefern, zahlt es bei der Abholung.
4. Vor dem Bestätigen fragt die App den Kurier, ob das Geld da ist. „Noch nicht, trotzdem bestätigen“ ist möglich, damit eine Lieferung nie hängen bleibt.
5. Beleg und Einnahmen zeigen den Lieferpreis, keine Provision. Es entsteht kein Guthaben, nichts wird ausgezahlt.

**Grenze:** BringMove hat das Geld nicht und kann es nicht zurückhalten oder erstatten. Das steht im Buchungsdialog, in der Hilfe und auf der Website.

Marktplatz: Käufe nur noch direkt beim Verkäufer, Werbepakete für Anzeigen sind aus.

## Abos der Geschäfte
1. Das Geschäft bestellt in der App und sieht Betrag, IBAN und Verwendungszweck. Frist 14 Tage.
2. Das Team prüft den Kontoauszug und bestätigt in der Konsole unter Marktplatz → Läden („Zahlung eingegangen“).
3. Erst dann läuft das Abo und die Rechnung entsteht (`RE-Jahr-Nummer`), abrufbar unter „Dein Abo“.
4. Per Überweisung bezahlte Abos verlängern sich nie von selbst. Die App erinnert vorher, verlängern geht ab 30 Tage vor dem Ende.

Nötig auf Render, **nie im Repo**: `INVOICE_NAME`, `INVOICE_ADDRESS`, `INVOICE_IBAN`, `INVOICE_TAX_ID`, `INVOICE_VAT` (`klein` = Kleinunternehmer, sonst der Steuersatz) und `SHOP_PLAN_PRICES`. Fehlt etwas davon, ist kein Abo bestellbar.

## Dateien
| Teil | Datei |
|---|---|
| Regeln, Zahlungswege, Festhalten je Auftrag | `backend/src/directpay.ts` |
| Bestellung, Zahlungseingang, Rechnung | `backend/src/planorders.ts` |
| Neue Tabellen (nur ergänzt) | Migration `2026-12-24-03-direct-pay` |
| Texte und Umschaltung in der App | `app/src/lib/fees.ts` (`useFees().direct`), `components/Legal.tsx`, `lib/help.ts` |
| Website | `{{#direct}}…{{else}}…{{/direct}}` in `website/src/pages`, `website/build.mjs` |
| Tests | `backend/test/direktbezahlen.test.ts`, `e2e/tests/app/direkt-bezahlen.spec.ts`, `laeden.spec.ts` (App und Konsole). Alle älteren Tests laufen mit `platform` und sichern so den Rückweg |

## Offen, extern zu klären
- Steuerberatung: Pflichtangaben und Umsatzsteuer der Rechnungen.
- Anwalt: Bedingungen für Direktzahlung und Abos, Datenschutz-Absatz „Zahlung“.
