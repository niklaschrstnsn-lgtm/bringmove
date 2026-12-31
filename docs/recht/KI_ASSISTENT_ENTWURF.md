# KI-Assistent: Anbieter und Datenschutztext (Entwurf)

Stand: 31.12.2026. **Der Eigentümer hat den Datenschutztext am 31.12.2026 freigegeben.** Er geht erst zusammen mit der eingeschalteten KI-Hilfe online. Nicht anwaltlich geprüft.

Codewort: Der Eigentümer hat am 31.12.2026 in seiner eigenen Nachricht „Verschmelzen“ geschrieben. Schritt 1 aus `docs/VERSCHMELZEN.md` ist geprüft und steht auf STOPP, bis die Punkte unten erledigt sind. Entscheidung des Eigentümers am selben Tag: Mistral, EU-Server, höchstens 10 € im Monat.

## Anbieter: Mistral AI, 15 rue des Halles, 75001 Paris
Gelesen am 31.12.2026 auf den Seiten des Anbieters:

| Frage | Ergebnis | Quelle |
|---|---|---|
| Vertrag zur Auftragsverarbeitung | Gehört automatisch zu den Geschäftsbedingungen (Fassung 27.07.2026) | legal.mistral.ai/terms/data-processing-addendum |
| Ort der Verarbeitung | `https://api.eu.mistral.ai`: Rechenzentren in EU und EFTA, 10 % Aufschlag. Konto, Abrechnung und Betriebsdaten können außerhalb liegen | docs.mistral.ai/inference/regional-inference |
| Speicherdauer | Eingaben und Antworten 30 Tage zur Missbrauchskontrolle, außer „Zero data retention“ ist genehmigt (Antrag beim Support mit Begründung) | legal.mistral.ai/terms/privacy-policy, docs.mistral.ai/admin/monitor-comply/zero-data-retention |
| Training | Muss im Konto ausgeschaltet werden. Keine „Labs“- oder Preview-Modelle verwenden, dort gilt die Abschaltung nicht | help.mistral.ai, Geschäftsbedingungen 4.2 und 4.3 |
| Preis | Mistral Small 4: 0,15 $ je Mio. Wörterteile Eingabe, 0,60 $ Antwort, EU +10 % | docs.mistral.ai/inference/pricing |
| Kostengrenze | Vorausbezahltes Guthaben und monatliche Ausgabengrenze im Konto; zusätzlich eigene Grenze im BringMove-Server | docs.mistral.ai/admin/billing-usage/usage-limits |

Offen: Liste der Unterauftragnehmer (Trust Center) ansehen; mit dem Schlüssel prüfen, ob das Modell auf dem EU-Server verfügbar ist.

## Regeln für den Bau
- Nur der EU-Server, nur `chat/completions` ohne gespeicherte Agenten, Dateien oder Verläufe beim Anbieter.
- Vor dem Senden entfernt der Server Adressen, Postleitzahlen, Telefonnummern, E-Mails und Namen aus dem Konto. Adressfragen beantwortet der Kunde ohne KI.
- Notfall, Betrug und verbotene Gegenstände prüfen weiter die festen Regeln (`wegweiser.ts`, `regeln.ts`), und zwar vor der KI.
- Der Kunde sieht immer, dass er mit einer KI spricht.
- Protokoll je Aufruf: Zeit, Konto, Zweck, Modell, Menge, Kosten, Ergebnis. Nie der Text.

## Text für die Zustimmung in der App
> **KI-Hilfe einschalten?**
> Die KI versteht, was du schreibst oder sagst, und füllt die Anfrage für dich aus. Dein Text geht dafür an Mistral AI in Frankreich. Adressen, Telefonnummern und E-Mail-Adressen nehmen wir vorher heraus, soweit unser Filter sie erkennt. Bitte nenne nichts Vertrauliches, zum Beispiel zu deiner Gesundheit.
> Die KI kann sich irren. Prüfe die Angaben, bevor du sie abschickst. Die KI bucht und bezahlt nie für dich.
> Du kannst sie jederzeit im Profil ausschalten.
> [KI-Hilfe einschalten] [Ohne KI weiter]

## Neuer Abschnitt für die Datenschutzerklärung der App
Überholt: Am 31.12.2026 hat der Eigentümer eine korrigierte Fassung freigegeben, sie steht in Abschnitt 13 der App-Datenschutzerklärung.

> **KI-Hilfe (freiwillig)**
> Du kannst eine KI-Hilfe einschalten. Sie versteht, was du schreibst oder sagst, füllt deine Transportanfrage aus, erklärt Angebote und beantwortet Fragen zur App. Ohne die KI-Hilfe funktioniert BringMove genauso.
>
> **Was wir senden:** deinen Text, deine bisherigen Angaben zum Gegenstand und zum Zeitpunkt und, wenn du Angebote erklären lässt, Preis, Uhrzeit, Transportart und Bewertung dieser Angebote. Namen, Adressen, Telefonnummern und E-Mail-Adressen entfernt vorher ein automatischer Filter. Er erkennt nicht immer alles. Schreib deshalb bitte nichts Vertrauliches hinein, zum Beispiel zu deiner Gesundheit.
>
> **An wen:** an Mistral AI (15 rue des Halles, 75001 Paris, Frankreich), unseren Auftragsverarbeiter. Die KI rechnet auf Servern in der EU oder in Ländern der EFTA, zum Beispiel der Schweiz. Mistral speichert Texte und Antworten bis zu 30 Tage, um Missbrauch zu erkennen. Für das Training von KI-Modellen haben wir die Nutzung abgeschaltet.
>
> **Sprechen:** Sprichst du statt zu tippen, wandelt der Sprachdienst deines Browsers oder Geräts deine Stimme in Text um, zum Beispiel von Google oder Apple. Wir bekommen und speichern keine Aufnahme.
>
> **Was wir speichern:** deine Zustimmung mit Zeitpunkt und zu jeder Nutzung Zeit, Zweck und Kosten, aber nicht deinen Text. Diese Einträge löschen wir nach 90 Tagen, die Zustimmung mit deinem Konto.
>
> **Keine Entscheidung durch die KI:** Sie macht nur Vorschläge. Du prüfst sie und schickst die Anfrage selbst ab. Sie bucht, bezahlt und storniert nie.
>
> Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit im Profil mit Wirkung für die Zukunft widerrufen. Danach wird nichts mehr gesendet.

## Stand der Umsetzung (31.12.2026)
- Sicherungspunkt: `main` = `c278ec8`, Prototyp `prototype/all-in-one` = `486e123` (nur gelesen). Der Tag `vor-verschmelzen-2026-12-31` ließ sich aus der Cloud-Umgebung nicht hochladen (403).
- Teil a: Schalter `ASSISTANT_ENABLED` (leer = aus, `test` = nur Konten aus `AI_PREVIEW_EMAILS` bzw. `PHONE_EXEMPT_EMAILS`, `on` = alle Kunden), Zustimmung und Seite `app/src/app/ki-hilfe.tsx` im Profil.
- Teil b: `backend/src/assistant.ts` (Filter, Aufruf beim EU-Server, Prüfung der Antwort) und `backend/src/ai.ts` (Zustimmung, Grenzen, Protokoll, `POST /api/ai/request`), Konsole Statistik → Betrieb → „KI-Hilfe“.
- Teil c: `AiFill.tsx` („Beschreib es in einem Satz“ in Schritt 1 der Anfrage) und `withAi` in `lib/gespraech.ts` (erste Antwort beim Sprechen in „Einfach & groß“). Eigene Eingaben werden nie überschrieben, Notfall und Betrug prüfen vorher feste Regeln.
- Mistral (Bericht 31.12.2026): Training und Labs aus, Grenze 10 im Monat, `MISTRAL_API_KEY` auf Render, Guthaben noch 0.
- Noch offen: Teil d (Angebote erklären), echter Aufruf mit Schlüssel, Freigabe des Zustimmungstextes, Datenschutzabschnitt auf der Website.

## Datenbank: Migration `2026-12-31-03-ai` (vom Eigentümer am 31.12.2026 freigegeben)
1. `ai_consents`: Konto, Fassung des Zustimmungstextes, zugestimmt am, widerrufen am. Wird mit dem Konto gelöscht.
2. `ai_calls`: Konto, Zeit, Zweck, Modell, Menge, Kosten, Ergebnis. Nie der Text. Löschung nach 90 Tagen. Beim Löschen des Kontos bleiben nur die Kosten des laufenden Monats ohne Bezug zum Konto stehen, damit das Budget stimmt.

Grenzen: höchstens 10 € im Monat (`AI_MONTHLY_EURO` kann nur senken), 30 Aufrufe je Konto und Tag, 6 je Minute.

## Anzeige aus Foto (gebaut am 31.12.2026)
Text der Zustimmung: vom Eigentümer am 31.12.2026 freigegeben, Wortlaut in `backend/src/ai.ts` (`PHOTO_CONSENT`). Bis der folgende Absatz freigegeben und veröffentlicht ist, ist die Funktion nur für Testkonten offen (`AI_PHOTO` nicht gesetzt).

### Ergänzung für die Datenschutzerklärung (vom Eigentümer am 31.12.2026 freigegeben, veröffentlicht in Abschnitt 13 der App-Datenschutzerklärung)
> **Anzeige aus Foto:** Wenn du es erlaubst und auf „Anzeige aus dem Titelbild ausfüllen“ tippst, senden wir dieses eine Foto an Mistral AI. Die KI schlägt Titel, Beschreibung und Kategorie vor. Standort und Aufnahmedaten entfernen wir beim Hochladen aus dem Foto. Was auf dem Bild zu sehen ist, können wir nicht unkenntlich machen. Mistral speichert Foto und Antwort bis zu 30 Tage, um Missbrauch zu erkennen. Für das Training haben wir die Nutzung abgeschaltet. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du jederzeit in der App zurücknehmen kannst.

Offen: echter Aufruf mit Schlüssel (Bildformat aus dem offiziellen Paket `@mistralai/mistralai` übernommen, docs.mistral.ai aus der Cloud-Umgebung gesperrt); tatsächliche Kosten je Foto danach in Konsole → Statistik ablesen.

## Zustimmung Foto, Fassung 2 (vom Eigentümer am 31.12.2026 freigegeben)
Gilt für Inserieren und KI-Chat. Wortlaut in `backend/src/ai.ts` (`PHOTO_CONSENT`).
