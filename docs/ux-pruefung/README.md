# UX-Seitenprüfung BringMove (ab 21.12.2026)

Gemeinsamer Arbeitsordner für die Seitenprüfung: **ChatGPT** (Projektleitung, UX/UI-Konzept), **Eigentümer** (Entscheidungen, Freigaben), **Claude Code** (Abgleich mit Code und Beschlüssen, später Umsetzung).

> **Konzeptphase.** Nichts hier ist eine Freigabe zur Programmierung. Umgesetzt wird erst nach ausdrücklicher Freigabe des Eigentümers, Teil für Teil, auf eigenem Branch.

## So läuft es

1. Fotos des Ist-Stands liegen in [`docs/app-ansicht/`](../app-ansicht/) ([Klickwege](../app-ansicht/KLICKWEGE.md), [Seitenkatalog](../app-ansicht/SEITENKATALOG_2026-12-21.md)).
2. ChatGPT prüft einen Teil und schreibt ein Zielkonzept.
3. Der Eigentümer stellt ChatGPTs Rückmeldung als **Kommentar in den Prüf-PR**.
4. Claude gleicht sie mit Code, Dokumenten und Beschlüssen ab, ergänzt die Datei des Teils und antwortet im PR.
5. Der Eigentümer entscheidet; Entscheidungen stehen in der jeweiligen Datei.

Grundlage: [Briefing Produktvision & UX/UI](BRIEFING_PRODUKTVISION_2026-12-21.md), Beschlüsse in [`docs/DECISIONS.md`](../DECISIONS.md), Reihenfolge in [`docs/ROADMAP.md`](../ROADMAP.md).

## Stand

| Teil | Inhalt | Datei | Stand |
|---|---|---|---|
| 1 | Erster Besuch, Registrierung | [TEIL1_REGISTRIERUNG.md](TEIL1_REGISTRIERUNG.md) | entschieden |
| 2 | Kunden-Navigation | [TEIL2_KUNDEN_NAVIGATION.md](TEIL2_KUNDEN_NAVIGATION.md) | entschieden |
| 3 | Transport anfragen | [TEIL3_TRANSPORTANFRAGE.md](TEIL3_TRANSPORTANFRAGE.md) | abgeglichen |
| 4 | Angebote, Buchung, Übergabe, Bewertung, Beleg | [TEIL4_BUCHUNG_UEBERGABE_BELEG.md](TEIL4_BUCHUNG_UEBERGABE_BELEG.md) | abgeglichen, Zahler der 8 % geklärt |
| 5 | Kurier-Registrierung und Prüfung | [TEIL5_KURIER_REGISTRIERUNG.md](TEIL5_KURIER_REGISTRIERUNG.md) | Zielkonzept erfasst |
| 6 | Kurier-Alltag | [TEIL6_KURIER_ALLTAG.md](TEIL6_KURIER_ALLTAG.md) | wartet auf ChatGPT |
| 7 | Marktplatz: verkaufen und kaufen | – | offen |
| 8 | Übrige Seiten | – | offen |

## Bisher geklärt

- **8 %:** Anbieter legt seinen Preis fest, BringMove schlägt 8 % auf, der Kunde zahlt sie, der Anbieter erhält den vollen Preis (100 € → Kunde 108 €). Beschluss 17.12.2026, bestätigt 21.12.2026. Offen: Belegdarstellung, Steuer, Rundung.
- **Bestätigte Aufträge** behalten ihren vereinbarten Provisionssatz (Voraussetzung: Satz bei Bestätigung speichern, siehe Teil 3, V2).

## Vorgemerkte kleine Umsetzungskandidaten (nicht freigegeben)

- Nach der Bewertung zurück zum abgeschlossenen Auftrag statt zur Übersicht (Teil 4).

## Gesammelte Voraussetzungen (aus Teil 3 und 4)

V1 Anzeigen-Abruf (Rechtsfrage) · **V2 Provisionssatz je Auftrag speichern** · V3 Gewichtsklassen ↔ kg · V4 Abholort-Typen (Geschäft/Shop) · V5 mehrere Stopps · V6 Zeitfenster ohne Änderung von `SLOTS` · V7 „Projekt“ über mehrere Leistungen · **V8 Kundenbestätigung bei Übergabe speichern** · V9 Schadensfotos des Kunden · V10 strukturierter Änderungsverlauf · V11 Zahlungsstatus im Auftrag · V12 Preisaufschlüsselung im Angebot · V13 Abschluss für Dienstleistungen ohne Gegenstand
