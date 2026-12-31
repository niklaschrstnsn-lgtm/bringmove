# BringMove – Zielstruktur Teil 2: Kunden-Navigation

Stand 21.12.2026 · Konzeptphase · **keine Umsetzung ohne Freigabe des Eigentümers**
Grundlage: Vorgaben ChatGPT zu Teil 2, Briefing „Produktvision & UX/UI“ (21.12.2026), Eigentümerbeschlüsse 21.12.2026 (`docs/DECISIONS.md`, `docs/ROADMAP.md`), Code auf `main` (Stand ec701d4), Fotos `docs/app-ansicht/klickwege/02-kunde-navigation/`.

Kennzeichnung: **[heute]** = vorhanden und nutzbar · **[geplant]** = in der Struktur vorgesehen, in der Oberfläche „Bald verfügbar“ (grau, nicht antippbar) oder ausgeblendet · **[offen]** = braucht Entscheidung.

---

## 1. Hauptnavigation (Tab-Leiste) – bleibt

| Platz | Punkt | Inhalt | Status |
|---|---|---|---|
| 1 | **Aufträge** | alle Vorgänge des Kunden (siehe 4) | [heute] |
| 2 | **Markt** | Marktplatz; später Einstieg in „Entdecken“ (Shops, Anbieter) | [heute] / Shops [geplant] |
| 3 | **Anfragen** (Mittelknopf) | zentrale Aktion, Auswahl-Sheet (siehe 5) | [heute] |
| 4 | **Nachrichten** | nur persönliche Chats (Kurier, Verkäufer/Käufer, Support) | [heute] |
| 5 | **Profil** | Konto und Einstellungen (siehe 3) | [heute] |

Die Übersicht (Start) steht wie heute nicht in der Leiste; aktiven Punkt erneut antippen oder Logo → Übersicht. [heute]

**Zukunftsregel:** Neue Bereiche bekommen **keinen** eigenen Tab. Shops und Anbieter kommen unter „Markt“ (Unterreiter Marktplatz · Shops · Anbieter), Dienstleistungen/Montage über „Anfragen“, Vorgänge aller Art unter „Aufträge“. So bleibt die Leiste bei fünf Punkten.

## 2. Chats und Benachrichtigungen – getrennt

| Funktion | Inhalt | Platz | Symbol |
|---|---|---|---|
| **Nachrichten** | persönliche Chats | Tab „Nachrichten“, Zahl ungelesener Chats | Sprechblase |
| **Benachrichtigungen** | neue Angebote, Auftragsstatus, Zahlung, Hinweise vom Team, Marktplatz-Ereignisse | **Glocke oben rechts** im Kopf aller Hauptseiten, roter Punkt mit Zahl | **Glocke** (gibt es schon als `Bell` in `ui.tsx`) |

Vorschlag: Der Umschlag oben wird durch die **Glocke** ersetzt (nicht ersatzlos entfernt). Grund: Bei Kunden öffnet der Umschlag heute bereits nur die Benachrichtigungen – das Symbol „Umschlag“ verspricht aber Post/Nachrichten. Die Glocke ist das übliche Zeichen für Systemmeldungen.
Die heutige Seite „Postfach“ (`/inbox`, zwei Reiter) wird für Kunden zur Seite **„Benachrichtigungen“** (eine Liste, Filter „Alle · Aufträge · Marktplatz · Hinweise“ [geplant]). Für Kuriere bleibt `/inbox` vorerst wie heute – deren Navigation wird in Teil 6 geprüft.

## 3. Profil – erweiterbare Gruppen

| Gruppe | Einträge | Status |
|---|---|---|
| Kopf | Profilbild, Name, „Über mich“, Mitglied seit | [heute] |
| **Persönliche Daten** | Name, E-Mail, Handynummer (Bestätigung), Lieferadresse | [heute] (eine feste Adresse `/address/home`) |
| | Mehrere gespeicherte Adressen | [geplant] |
| **Zahlung** | Zahlungsarten | [geplant] – erst mit Mollie |
| | Belege | [heute] über Aufträge → Vergangen; hier Sammelansicht [geplant] |
| **Marktplatz** | Mein Marktplatz (Inserate, Käufe, Verkäufe, Entwürfe), Verkaufserlöse & Auszahlungskonto, Händlerprofil | [heute] |
| **Einstellungen** | Benachrichtigungen einstellen, Passwort, Sicherheit & Sitzungen | [heute] |
| | Ansicht (Normal / Einfach & groß), KI-Assistent ein/aus | [geplant] – erst nach VERSCHMELZEN |
| **Rollen** | „Auch als Kurier arbeiten“, „Als Anbieter/Dienstleister eintragen“ | [geplant] – Mehrfachrollen sind technisch noch nicht gebaut |
| **Hilfe & Rechtliches** | Hilfe & Support, Datenschutz & meine Daten, AGB (sobald live), Impressum | [heute] |
| **Konto** | Abmelden, Konto löschen | [heute] |

Entfällt im Profil: „Verlauf“ (doppelt zu Aufträge → Vergangen, siehe Widerspruch W3), „Postfach“ (ersetzt durch Glocke), „Marktplatz“ (doppelt zum Tab „Markt“).

## 4. Aufträge – ein Ort für alle Vorgänge

Reiter **Laufend · Vergangen** [heute]. Filter darunter: **Alle · Transporte · Käufe · Verkäufe** [geplant; Käufe/Verkäufe stehen heute in „Mein Marktplatz“], später **Dienstleistungen · Projekte** [geplant].

Auftragskarte: Gegenstand + Foto, Status in Worten **und** Symbol (nicht nur Farbe), Datum/Zeitfenster, Kurier (Bild, Name, Bewertung, Transportart), Endpreis.

Auftragsdetail (alles [heute] vorhanden, nur neu geordnet):
1. Status-Zeitleiste (angefragt → Angebote → gebucht → abgeholt → unterwegs → zugestellt)
2. Kurier mit Chat-Knopf, Live-Standort während der Fahrt
3. Abhol- und Übergabe-Code
4. Adressen, Gegenstand, Fotos (Abholung/Übergabe)
5. Aktionen: verschieben, Verspätung, Problem melden, stornieren
6. Nach Zustellung: Bewertung, Beleg

Später [geplant]: **Projekt** = mehrere verknüpfte Leistungen in einem Vorgang (z. B. Kauf + Transport + Montage) als eine Karte mit Unterschritten. Heute gibt es nur die Verknüpfung Kauf → Transport.

## 5. Anfragen-Knopf – Auswahl-Sheet

„Was möchtest du machen?“

| Eintrag | Status |
|---|---|
| **Transport anfragen** – groß, „Hauptfunktion“ | [heute] |
| Kurier mit Festpreis buchen | [heute] (heute nur über Übersicht erreichbar) |
| Artikel verkaufen | [heute] |
| Gesuch aufgeben | [heute] |
| Montage / Aufbau | [heute] als Zusatz in der Transportanfrage (Möbel) – eigenständig [geplant] |
| Dienstleistung anfragen (Reinigung, Garten, Alltagshilfe …) | [geplant] – „Bald verfügbar“ |
| Mit KI-Assistent anfragen | [geplant] – erst nach VERSCHMELZEN, freiwillig, nie Pflicht |

Aufbau: oben eine große Karte „Transport anfragen“, darunter eine Liste der übrigen Einträge; geplante Einträge grau mit „Bald verfügbar“, nicht antippbar.

## 6. Begriff „Kurier mit Festpreis“

Heute steht „Fahrer mit Festpreis“ an 7 Stellen (Übersicht `CustomerHome.tsx`, Gäste-Start `Start.tsx`, Seite `listings/index.tsx`, Festpreis-Detail `listings/[id].tsx`) – siehe Widerspruch W1.

---

## 7. Widersprüche und offene Punkte

| Nr. | Thema | Widerspruch | Braucht |
|---|---|---|---|
| **W1** | „Kurier mit Festpreis“ | `CLAUDE.md` legt seit 21.12.2026 fest: „Fahrer mit Festpreis“ bleibt bewusst, weil Festpreis-Angebote nur mit **Auto** möglich sind (`car_only`). Die neue Vorgabe hebt das auf. | Entscheidung Eigentümer; bei Umstellung `CLAUDE.md` mit anpassen. Inhaltlich bleibt: Festpreis nur für Kuriere mit Auto. |
| **W2** | Umschlag → Glocke | Die Navigationsentscheidung vom 09.12.2026 (`CLAUDE.md`) nennt den Postfach-Umschlag im Kopf. | Freigabe der Glocke als Ersatz. |
| **W3** | „Verlauf“ im Profil | Wurde auf Wunsch des Eigentümers ins Profil gelegt, ist aber dieselbe Liste wie Aufträge → Vergangen. | Entscheidung: entfernen oder behalten. |
| **W4** | Käufe/Verkäufe in „Aufträge“ | Heute getrennt in „Mein Marktplatz“. Zusammenlegen ist ein größerer Umbau (andere Datenquelle `purchases`). | Entscheidung, ob und wann (Reihenfolge: Marktplatz ist Phase 2). |
| **W5** | Shops/Anbieter unter „Markt“ | Briefing nennt Shops eigenständig; ein eigener Tab würde die Leiste sprengen. | Bestätigung „Unterreiter unter Markt“. |
| **W6** | Mehrfachrollen | Briefing und Gesamtplan wollen ein Konto mit mehreren Rollen; technisch hat jedes Konto genau eine Rolle (`users.role`). | Eigenes Architekturpaket, nicht Teil der Navigation. |
| **W7** | Kurier-Navigation | Kuriere haben eine eigene Leiste (Start · Aufträge · Meine Fahrt · Markt · Profil) und nutzen `/inbox` mit beiden Reitern. Die Trennung Chats/Benachrichtigungen muss dort einheitlich gelöst werden. | Prüfung in Teil 6. |
| **W8** | Zahlungsarten | Ohne Zahlungsanbieter (Mollie noch nicht angeschlossen) gibt es nichts zu verwalten. | Bleibt [geplant]. |

## 8. Fehlende Punkte (in keinem Dokument geregelt)

- Wo erscheinen **Systemhinweise mit Handlungsbedarf** (z. B. „Handynummer bestätigen“, „AGB zustimmen“) – Banner auf der Übersicht oder Benachrichtigung?
- **Leerzustände** je Bereich (keine Aufträge, keine Chats, keine Benachrichtigungen) mit klarer nächster Aktion.
- **Zahl an der Glocke**: nur ungelesene oder nur solche mit Handlungsbedarf?
- **Gäste**: was zeigen Aufträge/Nachrichten/Profil ohne Anmeldung (heute: Anmelde-Hinweis)?

---

## Entscheidungen des Eigentümers zu Teil 2 (21.12.2026, Zielvorgaben, keine Programmierfreigabe)

- „Fahrer“ heißt grundsätzlich „Kurier“. Die Festpreis-Funktion macht deutlich, dass sie nur fürs Auto gilt, z. B. **„Auto-Kurier zum Festpreis“** (löst W1).
- **Glocke statt Umschlag** für Benachrichtigungen; Chats bleiben im Tab „Nachrichten“ (löst W2).
- **Verlauf nur unter „Aufträge“**, kein doppelter Eintrag im Profil (löst W3).
- Langfristig alle Transaktionen unter „Aufträge“; **„Mein Marktplatz“** bleibt für die Verwaltung eigener Inserate und Angebote (löst W4).
- **Mehrfachrollen** (Kunde, Kurier, Anbieter in einem Konto) in der Architektur vorsehen, noch nicht umsetzen (W6).
