# BringMove – Abgleich Teil 4: Angebote, Buchung, Übergabe, Bewertung, Beleg

Stand 21.12.2026 · Konzeptphase · **keine Programmierung, keine Branch-/PR-Änderung, keine Aktivierung ohne Freigabe**
Grundlage: Rückmeldung ChatGPT zu Teil 4, Code auf `main` (ec701d4), `docs/DECISIONS.md`, `docs/GEBUEHRENMODELL_8_PROZENT_ENTWURF.md`, `docs/KI_ASSISTENT_PLAN.md`.

✅ vorhanden · 🟡 teilweise · ❌ fehlt · ⚠️ Widerspruch/Risiko

---

## 1. Angebote vergleichen

| Ziel | Stand im Code | Bewertung |
|---|---|---|
| Gesamtpreis | Endpreis je Angebot (Kurierpreis + 2 € Pauschale, altes Modell). | ✅ / ⚠️ Modell |
| Nachvollziehbare Preisbestandteile | Im Angebot nur der Endpreis; Aufschlüsselung erst auf dem Beleg („inkl. Servicepauschale“). | 🟡 – Darstellung hängt am offenen 8-%-Punkt „Belege/Ausweis“ |
| Bewertung und Erfahrung | Sterne, Anzahl Fahrten, „Über mich“, Profil mit Bewertungen (`/reviews/[id]`). Vertrauenszeichen (`trustOf`) nur bei Marktplatz-Verkäufern. | 🟡 |
| Transportart und Fahrzeug | Symbol + „Kommt mit dem Fahrrad“ / Fahrzeugmodell. | ✅ |
| Verfügbarkeit / Lieferzeit | Angebote gelten für das vom Kunden gewählte Zeitfenster; keine eigene Ankunftszeit je Angebot. | 🟡 |
| Zusatzleistungen | Helfer je Angebot (Hinweis, wenn weniger als gewünscht); Montage steht in der Anfrage, nicht je Angebot. | 🟡 |
| Erweiterbar auf Unternehmen/Shops/Dienstleister | Transportunternehmen geben schon Angebote ab (Firmenkonto). Shops/Dienstleister: kein Angebotstyp. | 🟡 |

## 2. Buchung und Auftragsdetail

| Ziel | Stand | Bewertung |
|---|---|---|
| Status, Kurier, Zeitfenster, Chat, Codes, Fotos | auf der Auftragsseite vorhanden | ✅ |
| Änderungen | Verschieben, Verspätung, Storno; Verlauf als Textereignisse (`order_events`) | 🟡 |
| Zahlungsstatus | nur Hinweis „Testmodus“; kein sichtbarer Status (autorisiert/eingezogen/erstattet) | 🟡 |
| Belege | erreichbar über den zugestellten Auftrag | ✅ |
| Mehrere Anbieter / zusammenhängende Leistungen | Ein Auftrag hat genau einen Vertragspartner (`orders.driver_id`) + ggf. Teamfahrer. Nur Kauf ↔ Transport verknüpft. | ❌ – gleiche Voraussetzung „Projekt“ wie Teil 3 (V7) |

## 3. Übergabe und Sicherheit

| Ziel | Stand | Bewertung |
|---|---|---|
| Abholung und Lieferung getrennt | getrennte Codes (Abholcode für Verkäufer per SMS, Übergabecode beim Kunden), getrennte Status und Zeitpunkte (`pickup_at`, `dropoff_at`, `delivered_at`) | ✅ |
| Fotos | Pflichtfotos bei Abholung und Übergabe durch den Kurier (`order_photos`, `pickup`/`delivery`) | ✅ |
| Schadensdokumentation durch den Kunden | Kunde kann bei der Übergabe **keine** eigenen Fotos anhängen; Probleme laufen über „Problem melden“ (Support-Fall). | ❌ |
| Vollständigkeit/Zustand dokumentieren | Zwei Häkchen vor dem Code („vollständig“, „keine Schäden“) – **werden nur in der App geprüft, nicht gespeichert**. Gespeichert wird nur, dass der Code gezeigt wurde (`code_revealed`). | ⚠️ |
| Zeitpunkte und Statusänderungen nachvollziehbar | Zeitstempel je Status + Ereignistexte; keine strukturierte Protokollzeile mit Akteur (wer hat was ausgelöst). | 🟡 |
| Code nur zum richtigen Zeitpunkt | Server gibt den Übergabecode nur an den Kunden, nur nach Freigabe und nur im Status „am Lieferort“ oder „zugestellt“. | ✅ |
| Unberechtigte Bestätigungen verhindern | Code-Prüfung serverseitig, max. 3 Versuche (`MAX_CODE_ATTEMPTS`), Rechte über `canDrive`. | ✅ |

## 4. Bewertung und Beleg

| Ziel | Stand | Bewertung |
|---|---|---|
| Nach der Bewertung zurück zum Auftrag | Bewertung springt zur **Übersicht** (`router.dismissTo('/customer')` in `customer/rate/[id].tsx`). | ❌ – kleine Änderung, Kandidat für die Umsetzung |
| Beleg, Lieferdetails, Bewertung am abgeschlossenen Auftrag | Beleg und Lieferdetails ja; die abgegebene Bewertung wird am Auftrag angezeigt. | ✅ |
| „Kein Steuerbeleg“ | so gekennzeichnet | ✅ |

## 5. Gebühren und Zahlung

| Ziel | Stand | Bewertung |
|---|---|---|
| Zielgrundlage 8 % | Code: 10 % + 2 € | ⚠️ bekannt, Umstellung nur mit Freigabe |
| **Wer trägt die Provision / wie wird sie berechnet** | ChatGPT: „nicht eigenständig entscheiden“. **Beschluss Eigentümer 17.12.2026:** 8 % werden **auf den Anbieterpreis aufgeschlagen**, der Kunde zahlt sie (100 € → Kunde 108 €, Anbieter 100 €). Am 21.12. bestätigt, aber mit der Auflage, Zahler und Berechnung vor der Umsetzung zu dokumentieren. | ⚠️ **W1: klären, ob der Beschluss vom 17.12. gilt oder wieder offen ist** |
| Bestätigte Aufträge behalten ihren Satz | Provision wird erst bei Übergabe berechnet | ⚠️ Voraussetzung V2 aus Teil 3 |
| Testzahlung klar gekennzeichnet | „Testmodus: Es wird kein echtes Geld eingezogen“, „Testzahlung“ | ✅ |
| Echte Zahlungsarten erst nach Integration | keine Auswahl vorhanden, Mollie nicht angeschlossen (`PAYMENT_PROVIDER=mollie` → 503) | ✅ |

## 6. Zukunftsfähigkeit

| Ziel | Stand | Bewertung |
|---|---|---|
| Zusammenspiel mit Shops, Anbietern, Montage, Dienstleistungen | Ablauf ist auf Transport zugeschnitten (Codes, Fotos, Zeitfenster). Dienstleistungen ohne Transport (z. B. Reinigung) brauchen einen anderen Abschluss (kein Gegenstand, keine Abholung). | 🟡 |
| KI löst nichts Verbindliches aus | `docs/KI_ASSISTENT_PLAN.md`: KI füllt nur den Entwurf, bucht/zahlt nie; Code erst nach VERSCHMELZEN | ✅ Konzept |

---

## Fehlende Voraussetzungen

| Nr. | Voraussetzung | Betrifft |
|---|---|---|
| V2 | Provisionssatz je Auftrag bei Bestätigung speichern (aus Teil 3) | Gebühren |
| **V8** | Bestätigung „vollständig / keine Schäden“ **serverseitig speichern** (Zeitpunkt, Konto), sonst kein Nachweis im Streitfall | Übergabe, Erstattungen |
| V9 | Kunden-Fotos und Schadensmeldung direkt bei der Übergabe (statt nur Support-Fall) | Übergabe |
| V10 | Strukturiertes Ereignisprotokoll je Auftrag (Status alt → neu, Akteur, Zeitpunkt) zusätzlich zu den Texten | Nachvollziehbarkeit, Konsole |
| V11 | Zahlungsstatus im Auftrag (autorisiert / eingezogen / erstattet / Teil-Erstattung) | Auftragsdetail |
| V12 | Preisaufschlüsselung im Angebot – erst nach Entscheidung „Ausweis/Belege“ im 8-%-Entwurf | Angebote |
| V7 | „Projekt“ mit mehreren Anbietern/Leistungen (aus Teil 3) | Auftragsdetail |
| V13 | Abschlussart für Dienstleistungen ohne Gegenstand (statt Abhol-/Übergabecode) | Phase 4 |

## Offener Widerspruch

**W1 – Zahler der 8 %:** Beschluss vom 17.12.2026 legt fest, dass die Provision auf den Kundenpreis aufgeschlagen wird. ChatGPTs Vorgabe behandelt das als offen. Der Eigentümer sollte bestätigen, welche Fassung gilt.

## Kleinster sinnvoller Umsetzungskandidat aus Teil 4
Rücksprung nach der Bewertung zum abgeschlossenen Auftrag statt zur Übersicht (eine Zeile in `customer/rate/[id].tsx` + Klicktest). Erst nach Freigabe.
