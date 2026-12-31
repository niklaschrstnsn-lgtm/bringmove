# KI führt das Gespräch (Plan, Stand 31.12.2026)

Für die nächste Sitzung, auch aus einem anderen Konto. Regeln: `docs/VERSCHMELZEN.md`, `CLAUDE.md` („KI-Hilfe“). Das Codewort ist gegeben, **jeder Merge eines KI-Teils braucht trotzdem ein eigenes Ja des Eigentümers.**

## 1. Stand
| Teil | Stand |
|---|---|
| KI-Hilfe Grundlage (#270: Zustimmung, Schutzfilter, 10 € im Monat, 30 je Tag, Protokoll ohne Text) | online |
| Schalter auf Render | `ASSISTANT_ENABLED=test`: nur Testkonten sehen sie. Nie auf `on` ohne Ja des Eigentümers |
| Mistral | Schlüssel auf Render, 10 € Guthaben, Grenze 10 im Monat, Training aus. Der Eigentümer hat am 31.12. einen Satz getestet, die Anfrage wurde ausgefüllt. Kosten und Ergebnis stehen in der Konsole unter Statistik → Betrieb, noch nicht angesehen |
| KI-Assistent mit festen Fragen (Entwurf #272, `feat/ki-startseite`) | **vom Eigentümer so nicht gewollt, nicht mergen.** Dient als Baukasten, siehe 5 |
| Datenschutzabschnitt „KI-Hilfe“ | freigegeben (`docs/recht/KI_ASSISTENT_ENTWURF.md`), noch nicht auf der Website. Muss vor `on` online sein |

## 2. Was der Eigentümer will (31.12.2026)
- Auf der Startseite ein **eigener Bereich für die KI**. Selbst ausfüllen bleibt daneben möglich.
- Reden **wie mit einem echten Menschen**: frei antworten, mehrere Angaben auf einmal verstehen, sich alles merken, nachfragen („An welche Adresse darf es gehen?“), Zwischenfragen beantworten, auch Maße wie „2 Meter“ übernehmen.
- Sprechen oder schreiben. Danach soll sie „trainiert“ werden, bis sie wirklich schlau ist.
- Beschlossene Richtung: **Weg 1, die KI führt das Gespräch.** Weg 2 (Stimme, sie redet zurück wie am Telefon) kommt später und braucht eigene Entscheidungen zu Anbieter, Kosten und Datenschutz.

**Ton der Beispiele:** am 31.12.2026 noch einmal gezeigt, der Eigentümer hat daraufhin „einfach schon mit dem Bauen anfangen“ geschrieben. Gebaut auf `feat/ki-gespraech` (Abschnitt 7).

## 3. Feste Grenzen
- Sie bucht, bezahlt und storniert nie. Am Ende öffnet sich die Übersicht (`/customer/request`, Schritt 4), veröffentlicht wird nur mit dem Knopf dort.
- Preise erfindet sie nie: nur der Richtwert aus `POST /api/orders/estimate`, dazu „den Preis nennt der Kurier“.
- Straße, Hausnummer, Name und Nummer gehen nicht an Mistral. Der Filter ersetzt sie, die KI erfährt nur, dass die Angabe da ist. Orte und Stadtteile dürfen hinaus.
- Notfall, Betrug und Verbotenes prüfen weiter feste Regeln **vor** dem Aufruf (`lib/wegweiser.ts`, `regeln.ts`).
- Beide Orte müssen freigeschaltet sein. Geprüft am 31.12.: Darmstadt und Griesheim ja, Köln, Frankfurt, Mainz und Mannheim nein. Das sagt sie sofort, nicht erst am Ende.
- Sie beantwortet dann auch Fragen: Der **Zustimmungstext** (`CONSENT` in `ai.ts`) braucht eine neue Fassung, vorher dem Eigentümer zeigen.
- Fällt sie aus oder ist die Grenze erreicht, geht es mit dem normalen Formular weiter, nichts geht verloren.

## 4. So soll sie reden
Selbst geschriebene Beispiele, keine echten Kunden. Die Preise sind Richtwerte der App vom 31.12.2026.

**1. Alles in einem Satz**
> Kunde: Mein Vater braucht 'ne Couch von Griesheim nach Darmstadt, die ist 2 Meter.
> KI: Alles klar, eine 2-Meter-Couch von Griesheim nach Darmstadt. Wann würde es euch passen?
> Kunde: Samstag nachmittag. Was kostet das ungefähr?
> KI: Das hängt vom Tragen ab. Muss die Couch Treppen runter oder hoch?
> Kunde: Zweiter Stock ohne Aufzug, bei meinem Vater Erdgeschoss.
> KI: Dann rechne grob mit 49 bis 61 €, ein Helfer ist dabei. Den endgültigen Preis nennt dir der Kurier. Jetzt fehlen mir nur noch die beiden Adressen.

**2. Kunde weiß es selbst nicht genau**
> Kunde: Hab was bei Kleinanzeigen gekauft und kein Auto
> KI: Kein Problem, das holt ein Kurier für dich ab. Was hast du denn gekauft?
> Kunde: So'n kleines Regal
> KI: Schön. Passt es ungefähr in einen Umzugskarton, oder ist es größer?
> Kunde: Größer, aber zerlegt
> KI: Zerlegt ist gut, dann ist es leichter zu tragen. In welchem Ort steht es?

**3. Kunde ändert seine Meinung**
> Kunde: Waschmaschine morgen von Bessungen nach Eberstadt, dritter Stock
> KI: Gern. Ist der dritte Stock in Bessungen oder in Eberstadt?
> Kunde: Bessungen. Ach, morgen doch nicht, lieber Montag
> KI: Montag statt morgen, ist geändert. Lieber vormittags oder nachmittags?

**4. Kunde ist misstrauisch**
> Kunde: Und woher weiß ich, dass der nicht mit meinem Sofa abhaut?
> KI: Verständliche Frage. Jeder Kurier reicht Ausweis und ein Live-Selfie ein, das sieht sich unser Team an. Bei Abholung und Übergabe gibt es Codes und Fotos. Eine Garantie kann ich dir nicht geben, aber du suchst dir den Kurier selbst aus. Sollen wir weitermachen?

**5. Das geht nicht**
> Kunde: Kannst du meinen Hund nach Köln bringen?
> KI: Tiere dürfen unsere Kuriere leider nicht mitnehmen. Und in Köln sind wir noch nicht gestartet, zurzeit fahren wir rund um Darmstadt. Kann ich dir dort bei etwas anderem helfen?

## 5. Vorschlag für den Bau
1. **Server:** neuer Aufruf für ein Gespräch in `backend/src/assistant.ts`/`ai.ts`. Die KI bekommt den bisherigen gefilterten Verlauf, den Stand der Angaben und unser Wissen und gibt streng geprüft zurück: Antworttext und geänderte Felder. Der Antworttext wird geprüft (keine Preise außer dem Richtwert, keine Zusagen). Protokoll weiter ohne Text, der Verlauf bleibt nur in der App.
2. **Grenzen neu rechnen:** Ein Gespräch braucht viele Aufrufe. 30 am Tag und 6 je Minute reichen dann nicht. Die 10 € im Monat bleiben. Geschätzt unter 1 Cent je Gespräch mit dem jetzigen Modell, noch nicht gemessen.
3. **Wissen:** kurze Fassung unserer Regeln aus `supportbot.ts` (`INFO`) und `app/src/lib/help.ts`, nichts Neues erfinden.
4. **App:** aus #272 übernehmen: Bereich auf der Startseite (`WishBox.tsx`), Chat-Seite (`customer/ki.tsx`), Diktieren (`lib/speech.ts`), Maße und Orte (`lib/kichat.ts`), Übergabe an die Übersicht (`reqFromTalk`, `?step=4&ki=1`). Ersetzt werden die festen Fragen.
5. Neue Tabellen sind voraussichtlich nicht nötig. Falls doch, vorher einzeln zeigen und freigeben lassen.

## 6. „Trainieren“ ohne Kundendaten
Kein Training des Modells mit Texten unserer Kunden, das ist bei Mistral ausgeschaltet und bleibt so. Stattdessen:
1. **Wissen** in der Anweisung (Abschnitt 5, Punkt 3).
2. **Prüfung** mit etwa 100 selbst geschriebenen Testgesprächen: Dialekt, Tippfehler, Meinungswechsel, mehrere Angaben auf einmal, Unhöflichkeit, Versuche, sie auszutricksen, Notfall, Verbotenes, nicht freigeschaltete Orte.
3. **Benoten:** Felder richtig, nichts erfunden, kein falscher Preis, nichts Privates gesendet, höchstens eine Frage auf einmal, klingt freundlich. Fehler nachbessern, dann alles noch einmal.
4. **Größeres Modell** nur vergleichen, wenn das jetzige nicht reicht, Kosten vorher zeigen.
5. Was dem Eigentümer beim Testen auffällt, wird ein neues Testgespräch.

Der Lauf mit der echten KI kostet Geld und braucht den Schlüssel. Der liegt nur auf Render, nie im Repo oder Chat. Wie die Prüfung ihn bekommt, vorher mit dem Eigentümer klären.

## 7. Gebaut (31.12.2026, Branch `feat/ki-gespraech`, Draft-PR, Merge nur mit Ja des Eigentümers)
- **Server:** `POST /api/ai/chat` in `backend/src/ai.ts`, Kern `chat()` in `assistant.ts`. Die KI bekommt den gefilterten Verlauf (`maskPrivate` je Nachricht), den Stand der Angaben (Adressen nur als „vorhanden“) und feste Fakten. Sie gibt zurück: Antwort, Angaben (`ChatFields`), wonach sie fragt (`asking`) und ob der Kunde einen Preis wissen will (`wantsPrice`).
- **Was nie von der KI kommt:** Preise (der Server hängt den Richtwert aus `estimateFor` an, erst wenn Größe und bei Großem beide Stockwerke bekannt sind, bis dahin `priceWanted`), Gebiete (`townInfo`, nicht freigeschaltete Orte und Postleitzahlen sagt der Server sofort mit `notStarted`), „fertig“ (`missingOf`, feste Reihenfolge). Antworten mit Euro, Zusagen („gebucht“, „Kurier kommt“), Garantie, Versicherung oder Privatem verwirft `replyProblem`, dann geht es ohne KI weiter.
- **Grenzen:** eigene für das Gespräch, `CHAT_PER_DAY` = 150 Aufrufe je Konto und Tag, 20 je Minute, 10 € im Monat bleiben. Protokoll weiter ohne Text (`purpose = 'gespraech'`).
- **Zustimmung:** neue Fassung `2026-12-31-gespraech` (`CONSENT`, alte in `CONSENT_ARCHIVE`). Wer schon zugestimmt hat, wird erneut gefragt.
- **App:** Bereich auf der Startseite `WishBox.tsx`, Chat `customer/ki.tsx`, Regeln ohne KI in `lib/kigespraech.ts`: Notfall, Betrug, Personen und Verbotenes (`stopFor`) gehen nie an die KI; Adressen liest die App selbst (`readPlaces`, auch zwei in einem Satz und „zu mir nach Hause“). Am Ende „Übersicht öffnen“ → `request?step=4&ki=1`, „Selbst ausfüllen“ → Schritt 1 mit allem, was schon gesagt wurde. Diktieren `lib/speech.ts` + `MicButton.tsx` (aus #272).
- **Tests:** `backend/test/kigespraech.test.ts`, e2e `ki-gespraech.spec.ts` (Mistral nachgestellt).
- **Prüfung mit der echten KI:** 107 Testgespräche in `backend/ki-pruefung/gespraeche.ts` (Beispiele, Normal, Unvollständig, Dialekt und Tippfehler, Änderungen, Zwischenfragen, Schwierige, Gebiete, bis zum Ende) plus 20 Sätze, die die App ohne KI abfängt (im e2e-Test). Start nur mit Schlüssel und Ja des Eigentümers: `KI_PRUEFUNG=ja MISTRAL_API_KEY=… node --experimental-strip-types scripts/ki-pruefung.ts`, höchstens 0,50 € (`KI_PRUEFUNG_EURO`). Noch nicht gelaufen.
