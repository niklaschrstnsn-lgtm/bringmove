# Anwaltliche Gesamtprüfung BringMove – zentrale Unterlage

> **Interner Arbeitsentwurf – nicht anwaltlich geprüft.** Diese Unterlage ist keine Rechtsberatung und enthält keine rechtliche Freigabe. Sie sammelt die Fragen und den Sachstand für eine spätere Prüfung durch einen Rechtsanwalt.

---

## 0. Verwaltung

| Feld | Inhalt |
|---|---|
| **Dokumentzweck** | Zentrale, fortlaufend gepflegte Unterlage für die anwaltliche Gesamtprüfung von BringMove: Sachstand des Geschäftsmodells, Text der Anfrage an eine Kanzlei, Status jeder Rechtsfrage, neue Entwicklungen. |
| **Aktueller Bearbeitungsstand** | Version 0.2 (19.12.2026), interner Arbeitsentwurf. Text der Anfrage (Teil I) vom Eigentümer bereitgestellt und unverändert übernommen. U-1 (Rechenweise der 8 %) geklärt, Geltungsbereich der 8 % ergänzt. Noch keine Kanzlei angefragt; noch keine anwaltliche Beurteilung erfolgt. |
| **Versionsnummer** | 0.2 |
| **Letzte Aktualisierung** | 19.12.2026 |
| **Status** | Interner Arbeitsentwurf, nicht anwaltlich geprüft |
| **Versand** | Nichts versendet. Ob, wann und an wen die Anfrage geht, entscheidet allein der Eigentümer. |

### 0.1 Statusbegriffe

Jede Aussage zum Sachstand und jede Rechtsfrage trägt genau einen dieser Status:

| Status | Bedeutung |
|---|---|
| **Beschlossen** | Vom Eigentümer ausdrücklich entschieden (mit Datum). |
| **Geplant** | Vorgesehen, aber noch nicht entschieden oder noch nicht im Detail festgelegt. |
| **Technisch noch nicht umgesetzt** | Beschlossen oder geplant, der Programmcode bildet es noch nicht oder noch anders ab. |
| **Ungeklärt** | Sachlich offen oder widersprüchlich; braucht eine Entscheidung oder weitere Angaben. |
| **Anwaltlich zu prüfen** | Rechtsfrage, die nur ein entsprechend qualifizierter Rechtsanwalt beurteilen kann. |

Ergebnisse einer späteren anwaltlichen Prüfung werden zusätzlich so eingeordnet: **Geklärt** · **Abhängig von Voraussetzungen** · **Noch offen** (siehe Teil I, Abschnitt 3).

### 0.2 Pflegeregeln

- Nur die ausdrücklich beauftragten Abschnitte ändern.
- Beschlossene Geschäftsmodellregeln nie stillschweigend ändern.
- Bei widersprüchlichen Informationen zuerst beim Eigentümer nachfragen.
- Offene Fragen nicht entfernen, sondern ihren Status in Teil III aktualisieren (mit Datum und Quelle).
- Jede Änderung im Änderungsverlauf (0.3) festhalten.
- Vermutungen nicht als Tatsachen darstellen; keine rechtliche Aussage als abschließend geprüft kennzeichnen, solange kein Anwalt sie beurteilt hat.

### 0.3 Änderungsverlauf

| Version | Datum | Änderung | Veranlasst von |
|---|---|---|---|
| 0.2 | 19.12.2026 | U-1 aufgelöst: 8-%-Rechenweise als beschlossene Geschäftsentscheidung vom 17.12.2026 dokumentiert (Teil II), rechtliche Prüfung bleibt beim Anwalt. Bearbeitungsstand im Kopf aktualisiert. Teil II: Provision eindeutig als Aufschlag beschrieben, Zeile „Geltungsbereich der 8 %“ nach `docs/DECISIONS.md` auf `main` ergänzt. Teil V: Stand der Unterlagen nach Fassung 12 des Testkatalogs aktualisiert und zwischen `main` und KI-Branch unterschieden. | Eigentümer |
| 0.1 | 19.12.2026 | Erstfassung: Verwaltungsbereich, Anfrage an die Kanzlei (Teil I, Text des Eigentümers unverändert), Sachstand mit Status (Teil II), Fragenregister 1–50 (Teil III), Abschnitt „Neue Entwicklungen und Ergänzungen“ (Teil IV), Bezug zu bestehenden Unterlagen (Teil V), interne Pflegehinweise (Teil VI). | Eigentümer |

---

## Teil I – Anfrage an eine Kanzlei (Text des Eigentümers)

> Text vom Eigentümer am 19.12.2026 bereitgestellt und **unverändert übernommen**; nur Überschriften und Listen sind als Markdown gesetzt. Abschnitt 6 des Originals (interne Pflegehinweise) steht in Teil VI, weil er nicht Teil der späteren E-Mail ist. Vor einem Versand auf Aktualität prüfen (Teil II und IV).

# Anwaltliche Gesamtprüfung der digitalen Plattform BringMove

## 1. Unternehmensbeschreibung und aktueller Stand

BringMove ist ein Einzelunternehmen mit Sitz in Darmstadt. Die Gewerbeanmeldung erfolgte laut meinen Unterlagen am 08.12.2026.

Website: https://bringmove.de

BringMove befindet sich noch vor dem öffentlichen Marktstart. Die Website dient derzeit der Information und Warteliste. Die App ist noch nicht öffentlich verfügbar.

BringMove ist als digitale Vermittlungsplattform für Transport- und Montageleistungen sowie als lokaler Marketplace für Waren geplant. Es handelt sich nicht um eine klassische Umzugs- oder Transportfirma.

### Geplantes Geschäftsmodell

**Transport und Montage:**

- Kunden stellen Transport- oder Montageanfragen ein.
- Unabhängige Fahrer und Dienstleister können Angebote abgeben.
- Kunden vergleichen die Angebote und wählen selbst einen Anbieter.
- Der Vertrag über die eigentliche Leistung soll grundsätzlich zwischen Kunde und ausgewähltem Anbieter zustande kommen.
- BringMove stellt die digitale Plattform und Vermittlungsfunktion bereit.
- BringMove besitzt keine eigenen Fahrzeuge und beschäftigt keine eigenen Fahrer für die Durchführung der vermittelten Transporte.
- Als Transportmöglichkeiten kommen beispielsweise Autos, Transporter, Lastenräder, Fahrräder und andere geeignete Möglichkeiten infrage.

**Vergütung für Transport und Montage:**

- Beschlossene Zielregel seit 17.12.2026: 8 % Aufschlag auf den vom Anbieter gewünschten Auszahlungsbetrag. Der Anbieter erhält seinen gewünschten Betrag; der Aufschlag wird in den Kundenendpreis eingerechnet.
- Diese Provision ersetzt die frühere separate Servicepauschale von 2 € auf Kundenseite.
- Der vom Anbieter gewünschte Auszahlungsbetrag wird bei der Preisberechnung berücksichtigt. Die Provision wird in den Kundenendpreis eingerechnet.
- Im aktuellen Programmcode stehen teilweise noch 10 % Provision und die frühere Servicepauschale. Die technische Umsetzung der neuen Regel steht noch aus.

**Lokaler Marketplace:**

- Privatpersonen und gewerbliche Händler können Waren einstellen.
- Kunden können Waren kaufen.
- Bei einer Zahlung über BringMove ist eine Käufer-Servicegebühr von 5 %, mindestens 0,50 €, vorgesehen.
- Die Gebühr ist im Endpreis enthalten.
- Der Verkäufer soll den vollständigen angebotenen Warenpreis erhalten.
- Der Marketplace ist vom Transport- und Montagebereich zu unterscheiden.

**Zahlungsabwicklung:**

- Geplant ist ein lizenzierter Zahlungsdienstleister mit Marktplatzmodell, beispielsweise Stripe Connect oder Mollie.
- Die endgültige Auswahl ist noch offen.
- Es besteht noch kein Vertrag.
- Zahlungsflüsse, Auszahlungen, Rückerstattungen und Gebühren sind noch nicht abschließend festgelegt.

**Geplante KI-Funktionen:**

- BringMove soll perspektivisch einen zentralen KI-Assistenten erhalten.
- Dieser soll Kundenanfragen verstehen, passende Fahrer, Dienstleister und lokale Anbieter vorschlagen und Abläufe innerhalb der Plattform unterstützen.
- Als mögliche externe KI-Anbieter werden Mistral, OpenAI und AWS geprüft.
- Noch wurde kein Anbieter ausgewählt und kein kostenpflichtiger Vertrag abgeschlossen.

## 2. Fragen zur rechtlichen Prüfung

### A. Gewerberecht, Erlaubnisse und Transportrecht

1. Benötigt BringMove als digitale Vermittlungsplattform für Transport- und Montageleistungen eine besondere Erlaubnis oder Genehmigung, beispielsweise nach der Gewerbeordnung, dem Güterkraftverkehrsgesetz oder anderen Vorschriften?
2. Gibt es eine zuständige Aufsichtsbehörde, die nach § 5 Abs. 1 Nr. 3 DDG im Impressum angegeben werden muss?
3. Macht es rechtlich einen Unterschied, dass BringMove keine Transportleistungen selbst erbringt, sondern unabhängige Fahrer und Dienstleister vermittelt?
4. Unter welchen Voraussetzungen könnte BringMove trotz der Vermittlerrolle rechtlich selbst als Frachtführer oder Auftragnehmer eingestuft werden? Welche Auswirkungen hätte dies insbesondere auf die Haftung nach dem Handelsgesetzbuch und dem Frachtrecht?
5. Welche Anforderungen gelten für die unterschiedlichen Fahrzeugklassen? Welche Rolle spielen die Gewichtsgrenzen, insbesondere bei Fahrzeugen bis beziehungsweise über 3,5 Tonnen?
6. Muss BringMove prüfen, ob Anbieter über erforderliche Güterkraftverkehrserlaubnisse oder sonstige Genehmigungen verfügen?
7. Welche Anforderungen gelten für Montageleistungen? Muss BringMove beispielsweise prüfen, ob Anbieter für Elektro-, Sanitär- oder andere zulassungspflichtige Handwerksarbeiten in der Handwerksrolle eingetragen sein müssen?

### B. Zahlungsabwicklung und Zahlungsdiensteaufsichtsgesetz

8. Darf BringMove Kundenzahlungen entgegennehmen und anschließend an Fahrer, Dienstleister oder Verkäufer weiterleiten?
9. Ab wann könnte dies als erlaubnispflichtiger Zahlungsdienst nach dem Zahlungsdiensteaufsichtsgesetz (ZAG) gelten?
10. Reicht die Nutzung eines lizenzierten Zahlungsdienstleisters mit Marktplatzmodell, beispielsweise Stripe Connect oder Mollie, aus, um die Zahlungsabwicklung rechtssicher zu gestalten?
11. Welche Anforderungen muss BringMove bei der Vertragsgestaltung und technischen Umsetzung erfüllen, damit Kundengelder nicht unzulässig selbst verwaltet werden?
12. Welche Regelungen sind für Rückerstattungen, Stornierungen, Auszahlungen, Streitfälle und Einbehalte erforderlich?

### C. Digital Services Act und Marketplace-Pflichten

13. Welche Pflichten entstehen für BringMove als Online-Plattform nach dem Digital Services Act (DSA)?
14. Muss BringMove gewerbliche Verkäufer identifizieren und deren Angaben überprüfen? Welche Anforderungen gelten für die Nachverfolgbarkeit gewerblicher Händler?
15. Welche Melde- und Beschwerdeverfahren muss BringMove bereitstellen?
16. Welche Transparenzpflichten bestehen für die Plattform, insbesondere bei Rankings, Empfehlungen und der Darstellung von Angeboten?
17. Welche Unterschiede müssen zwischen privaten und gewerblichen Verkäufern kenntlich gemacht werden?
18. Welche Informationen müssen gewerbliche Händler in ihrem Profil angeben?
19. Wie muss BringMove mit Widerrufsrechten, Gewährleistung und Verbraucherinformationen umgehen, wenn private und gewerbliche Verkäufer auf derselben Plattform tätig sind?
20. Welche Anforderungen gelten für Bewertungen? Wie muss BringMove kenntlich machen, ob und wie Bewertungen auf Echtheit überprüft werden?
21. Welche Anforderungen gelten für das Ranking von Angeboten und die Reihenfolge der angezeigten Anbieter?
22. Ist die P2B-Verordnung gegenüber gewerblichen Anbietern relevant? Falls ja, welche Anforderungen entstehen insbesondere an AGB, Ranking-Transparenz und Beschwerdeverfahren?
23. Welche Waren sollten aus rechtlichen Gründen vom Marketplace ausgeschlossen werden? Welche Prüf- und Reaktionspflichten bestehen bei rechtswidrigen oder problematischen Inseraten?

### D. Fahrer, Dienstleister und Beschäftigungsstatus

24. Ab wann gilt ein privater Fahrer rechtlich als gewerblich tätig?
25. Welche Hinweise und Prüfungen muss BringMove vorsehen, wenn private Personen regelmäßig Transportleistungen anbieten?
26. Wie hoch ist das Risiko einer Scheinselbstständigkeit und welche organisatorischen oder vertraglichen Maßnahmen sind sinnvoll?
27. Welche Anforderungen gelten, wenn private Helfer oder gelegentliche Anbieter Montage- oder Transportleistungen übernehmen?
28. Welche Versicherungen benötigen Fahrer und Dienstleister für ihre Tätigkeit? Wer muss für Transportschäden, Verlust oder Beschädigung haften?
29. Muss BringMove selbst eine besondere Plattform-, Betriebs- oder Vermögensschadenhaftpflicht abschließen?

### E. Verträge, Haftung und Verbraucherschutz

30. Wie muss die Vermittlerrolle von BringMove in den AGB und im Bestellablauf dargestellt werden?
31. Wie muss rechtlich sichergestellt werden, dass der Vertrag über die Transport- oder Montageleistung zwischen Kunde und ausgewähltem Anbieter zustande kommt und BringMove nicht unbeabsichtigt selbst Vertragspartner der Leistung wird?
32. Welche Haftung kann BringMove trotz einer reinen Vermittlerrolle treffen, beispielsweise bei falschen Anbieterangaben, Plattformfehlern, unzureichender Prüfung oder Beschwerden?
33. Welche Informationspflichten müssen Kunden vor einer verbindlichen Auftragserteilung erhalten?
34. Welche Regelungen sind für Stornierungen, Nichterscheinen, Verspätungen, Schäden und Streitfälle notwendig?
35. Welche zusätzlichen Pflichten gelten bei Fernabsatzverträgen und digitalen Dienstleistungen?
36. Wie müssen die unterschiedlichen Gebührenmodelle und die Preisberechnung transparent dargestellt werden?

### F. Impressum, Datenschutz und Rechtstexte

37. Ist das aktuelle Impressum von BringMove nach dem Digitale-Dienste-Gesetz (DDG) vollständig?
38. Muss eine Aufsichtsbehörde im Impressum angegeben werden?
39. Muss eine Umsatzsteuer-Identifikationsnummer oder Wirtschafts-Identifikationsnummer ergänzt werden, sobald eine solche Nummer erteilt wurde?
40. Ist die derzeitige Erklärung zur Verbraucherstreitbeilegung korrekt?
41. Ist ein Link zur früheren EU-Online-Streitbeilegungsplattform noch erforderlich oder aufgrund ihrer Abschaltung entbehrlich?
42. Reicht es aus, wenn die App auf das Impressum der Website verweist, oder sind zusätzliche Angaben innerhalb der App notwendig?
43. Sind die bestehenden Entwürfe der AGB und der App-Datenschutzerklärung eine geeignete Grundlage? Welche Regelungen müssen ergänzt oder geändert werden?
44. Welche datenschutzrechtlichen Anforderungen gelten für Kunden-, Anbieter-, Standort-, Chat-, Foto- und Auftragsdaten?

### G. KI-Funktionen und Datenschutz

45. Welche Pflichten entstehen nach der KI-Verordnung, wenn BringMove einen KI-Assistenten zur Unterstützung von Kunden und Anbietern einsetzt?
46. Welche Transparenz- und Kennzeichnungspflichten gelten, wenn Kunden mit einer KI interagieren?
47. Welche Anforderungen gelten bei der Übermittlung von personenbezogenen Daten an externe KI-Anbieter?
48. Benötigt BringMove Auftragsverarbeitungsverträge mit den KI-Anbietern?
49. Welche Anforderungen bestehen bei einer Verarbeitung außerhalb der EU beziehungsweise bei Drittlandübermittlungen?
50. Welche Daten dürfen an KI-Anbieter übermittelt werden und welche sollten technisch ausgeschlossen oder anonymisiert werden?

## 3. Gewünschtes Ergebnis der anwaltlichen Prüfung

Ich möchte nach Möglichkeit keine bloße allgemeine Einschätzung, sondern eine konkrete Bewertung meines Geschäftsmodells.

Besonders wichtig sind mir:

1. Erlaubnis und Genehmigungen: Darf BringMove in der geplanten Struktur starten? Welche Genehmigungen oder Prüfungen sind erforderlich?
2. Vermittlerrolle: Wie muss BringMove rechtlich und vertraglich gestaltet sein, damit die Plattform nicht unbeabsichtigt selbst als Transport- oder Montageanbieter gilt?
3. Zahlungsabwicklung: Wie muss die Zahlungsstruktur aufgebaut werden, damit BringMove keine unerlaubten Zahlungsdienste erbringt?
4. Marketplace: Welche rechtlichen Pflichten müssen vor dem Start umgesetzt sein?
5. Rechtstexte: Welche Anpassungen sind an Impressum, AGB, Datenschutz und App-Informationen notwendig?
6. KI: Welche rechtlichen Voraussetzungen müssen vor dem Einsatz externer KI-APIs erfüllt werden?
7. Prioritäten: Welche Punkte müssen zwingend vor dem Marktstart erledigt werden und welche können später umgesetzt werden?

Die Ergebnisse sollen nach Möglichkeit in drei Kategorien eingeordnet werden:

- Geklärt: rechtlich geprüft und für die geplante Umsetzung ausreichend.
- Abhängig von Voraussetzungen: zulässig, wenn bestimmte Anforderungen umgesetzt werden.
- Noch offen: weitere Prüfung, Unterlagen oder Entscheidungen erforderlich.

Bitte nennen Sie nach Möglichkeit auch die jeweilige Rechtsgrundlage und konkrete Handlungsempfehlungen.

## 4. Vorhandene Unterlagen

Folgende Unterlagen kann ich bei Bedarf zur Verfügung stellen:

- Impressum und Datenschutzerklärung der Website
- AGB-Entwurf
- Datenschutzerklärung für die App
- Rechtliche Checkliste mit den bisherigen Prüfpunkten
- Masterplan und Beschreibung der Plattform
- Beschreibung des geplanten Gebühren- und Zahlungsmodells
- Technische Beschreibung der Plattform und ihrer Abläufe

Die Unterlagen sind teilweise noch Entwürfe und nicht als abschließend anwaltlich geprüft zu verstehen.

## 5. Kosten und Beauftragung

Bitte teilen Sie mir zunächst mit:

- Ob Sie die Prüfung in diesem Umfang übernehmen können.
- Welche Rechtsgebiete Sie selbst abdecken.
- Ob gegebenenfalls weitere Spezialisten erforderlich sind.
- Welche Unterlagen Sie für eine erste Einschätzung benötigen.
- Welche Kosten für eine erste Beratung entstehen.
- Ob Sie ein Festpreisangebot für die vollständige Prüfung erstellen können.
- Welche konkreten Leistungen in diesem Festpreis enthalten wären.
- Ob eine schriftliche Stellungnahme mit priorisierten Handlungsempfehlungen enthalten ist.

Ich möchte vor einer kostenpflichtigen Beauftragung zunächst den Umfang und die Kosten nachvollziehen können.

Vielen Dank im Voraus.

Mit freundlichen Grüßen

BringMove
Einzelunternehmen

---

## Teil II – Sachstand des Geschäftsmodells mit Status (intern)

Stand 19.12.2026. Quelle: Text des Eigentümers (Teil I) und Repository, Stand Commit `7f85e73`.

| Bereich | Aussage | Status | Quelle / Bemerkung |
|---|---|---|---|
| Unternehmen | Einzelunternehmen, Sitz Darmstadt, Gewerbe angemeldet am 08.12.2026 | **Beschlossen** (Tatsache laut Eigentümer) | Teil I; `docs/STARTANLEITUNG.md` |
| Unternehmen | Vor dem öffentlichen Marktstart; Website mit Information und Warteliste, App nicht öffentlich | **Beschlossen** (aktueller Zustand) | Teil I; `docs/UEBERGABE.md` (`LAUNCH_MODE=waitlist`) |
| Rolle | Digitale Vermittlungsplattform, keine klassische Umzugs- oder Transportfirma; keine eigenen Fahrzeuge, keine eigenen Fahrer für vermittelte Transporte | **Beschlossen** (Geschäftsmodell); rechtliche Einordnung **anwaltlich zu prüfen** (Fragen 3, 4, 30–32) | Teil I |
| Vertragsverhältnis | Vertrag über die Leistung grundsätzlich zwischen Kunde und ausgewähltem Anbieter | **Geplant**; Umsetzung **anwaltlich zu prüfen** (Frage 31) | Teil I („soll“) |
| Transportmittel | Autos, Transporter, Lastenräder, Fahrräder u. a. | **Geplant** | Teil I („beispielsweise“) |
| Provision Transport und Montage | 8 % Aufschlag auf den gewünschten Auszahlungsbetrag des Anbieters; der Anbieter erhält seinen gewünschten Betrag, der Aufschlag wird in den Kundenendpreis eingerechnet. | **Beschlossen** seit 17.12.2026 | Teil I; `docs/uebergabe/KI_TESTKATALOG.md` E-05 |
| Servicepauschale 2 € | entfällt, durch die 8 % ersetzt | **Beschlossen** laut Eigentümer (Teil I, Stand 19.12.2026) | Andere Unterlagen nennen sie noch, siehe Teil V |
| Preisberechnung | Gewünschter Auszahlungsbetrag des Anbieters + 8 % Provision = Kundenendpreis; Anbieter erhält seinen gewünschten Betrag; keine Servicepauschale. Beispiele: 30,00 € → 32,40 €; 100,00 € → 108,00 € | **Beschlossen** (Geschäftsentscheidung vom 17.12.2026, Rechenweise vom Eigentümer am 19.12.2026 bestätigt); rechtliche Gestaltung **anwaltlich zu prüfen** (Fragen 30, 36) | Siehe Punkt U-1 unten |
| Geltungsbereich der 8 % | Gilt für Transport, Montage, kombinierte Aufträge (jeweils auf die betreffenden Anbieterbeträge) und Kurierdienste; weitere neue Dienstleistungskategorien können 8 % als Grundmodell erhalten, sofern sie nicht zum Marktplatzgeschäft gehören, Abweichungen nur durch bewusste Geschäftsentscheidung. **Ausgenommen:** Verkauf von Waren über den Marktplatz, auch durch gewerbliche Händler und Shops (dort gilt die Marktplatzregel unverändert). Bietet ein Shop eine Lieferung über BringMove an, gelten die 8 % für den Lieferdienstleister; die Gebührenregel für die Ware bleibt. Der Aufschlag (Beispiel 8,00 € bei 100,00 €) ist der Betrag für BringMove **vor** Zahlungsgebühren, Steuern und sonstigen Kosten. Kunde sieht vorher den vollständigen Endpreis, Anbieter vor der Annahme seinen Betrag. | **Beschlossen** (Geschäftsentscheidung vom 17.12.2026); rechtliche Prüfung der konkreten Vertrags- und Preisgestaltung **offen, Aufgabe des Anwalts** (u. a. Fragen 22, 30, 31, 36) | `docs/DECISIONS.md` auf `main` (Zeile „Provisionsmodell“ vom 17.12.2026) |
| Code | Teilweise noch 10 % Provision und Servicepauschale 2 € (`PLATFORM_FEE_PERCENT`, `SERVICE_FEE_CENTS`, `backend/src/pricing.ts`) | **Technisch noch nicht umgesetzt** | Umstellung offen (D-4 in `docs/uebergabe/UEBERGABE_KI_EINVERSTAENDNIS.md`) |
| Marketplace | Private und gewerbliche Verkäufer; Käufer-Servicegebühr 5 %, mind. 0,50 €, bei Zahlung über BringMove, im Endpreis enthalten; Verkäufer erhält vollen Warenpreis | **Beschlossen** (Masterplan-Entscheidung 06.12.2026, laut `CLAUDE.md`); Text in Teil I sagt „vorgesehen“ | Teil I; `CLAUDE.md`; `docs/MASTERPLAN.md` |
| Marketplace | Vom Transport- und Montagebereich getrennt | **Beschlossen** | Teil I |
| Zahlungsdienst | Lizenzierter Zahlungsdienstleister mit Marktplatzmodell (z. B. Stripe Connect, Mollie) | **Geplant**; Auswahl **ungeklärt**; kein Vertrag | Teil I; `docs/MASTERPLAN.md` Abschnitt 9 |
| Zahlungsflüsse | Auszahlungen, Rückerstattungen, Gebühren | **Ungeklärt** (nicht abschließend festgelegt); Code nur Testmodus → **technisch noch nicht umgesetzt** | Teil I; `docs/MASTERPLAN.md` |
| KI | Zentraler KI-Assistent | **Geplant** („perspektivisch“) | Teil I |
| KI-Anbieter | Mistral, OpenAI, AWS werden geprüft; keiner ausgewählt; kein kostenpflichtiger Vertrag | **Ungeklärt** (Auswahl offen) | Teil I; `docs/uebergabe/KI_ANBIETERANFRAGEN.md` (Anfragen nicht versendet) |
| Rechtsfragen 1–50 | siehe Teil III | **Anwaltlich zu prüfen** | – |

### Ungeklärte Punkte zum Sachstand

- **U-1 Rechenweise der 8 % – geklärt am 19.12.2026:** Der gewünschte Auszahlungsbetrag des Anbieters wird um 8 % erhöht. Dieser Aufschlag ist die BringMove-Provision und wird in den Kundenendpreis eingerechnet. Der Anbieter erhält seinen gewünschten Auszahlungsbetrag; es gibt keine zusätzliche Transport-Servicepauschale von 2 €. Beispiele: 30,00 € → 2,40 € Provision → 32,40 € Kundenendpreis; 100,00 € → 8,00 € Provision → 108,00 € Kundenendpreis. Status: **beschlossen** (Geschäftsentscheidung vom 17.12.2026). Die rechtliche Prüfung der Gebühren- und Vertragsgestaltung (u. a. Darstellung gegenüber Kunden und Anbietern, Fragen 30, 31, 36) bleibt **Aufgabe des Anwalts**. Die frühere Annahme aus Test E-05 (8 % vom Preis abgezogen) ist überholt.
- **U-2 Abweichende Unterlagen:** Mehrere bestehende Unterlagen nennen noch 10 % und die Servicepauschale (siehe Teil V). Sie werden mit dieser Unterlage nicht geändert.

---

## Teil III – Fragenregister mit Status

Jede Frage aus Teil I, Abschnitt 2, behält ihre Nummer. Fragen werden nicht entfernt; nur Status, Ergebnis und Quelle werden fortgeschrieben.

| Gruppe | Fragen | Status (19.12.2026) | Ergebnis (Geklärt / Abhängig / Offen) | Bezug `docs/LEGAL_CHECKLIST.md` |
|---|---|---|---|---|
| A. Gewerberecht, Erlaubnisse, Transportrecht | 1–7 | Anwaltlich zu prüfen | – | R-1, R-3 |
| B. Zahlungsabwicklung, ZAG | 8–12 | Anwaltlich zu prüfen | – | R-6 |
| C. DSA und Marketplace-Pflichten | 13–23 | Anwaltlich zu prüfen | – | R-10, R-13 |
| D. Fahrer, Dienstleister, Beschäftigungsstatus | 24–29 | Anwaltlich zu prüfen | – | R-2, R-4, R-5 |
| E. Verträge, Haftung, Verbraucherschutz | 30–36 | Anwaltlich zu prüfen | – | R-1, R-9 |
| F. Impressum, Datenschutz, Rechtstexte | 37–44 | Anwaltlich zu prüfen | – | R-8, R-11 |
| G. KI-Funktionen und Datenschutz | 45–50 | Anwaltlich zu prüfen | – | – (KI-Unterlagen unter `docs/uebergabe/`) |

**Nicht Gegenstand dieser Anfrage:**
- R-7 (Rechnungen und Steuer) – gehört zum Steuerberater.
- R-12 (Bildrechte) – in der Anfrage nicht enthalten. Ob er aufgenommen werden soll, entscheidet der Eigentümer.

**Einzelergebnisse** (später je Frage nachtragen):

| Nr. | Ergebnis | Rechtsgrundlage | Handlungsempfehlung | Quelle (Kanzlei, Datum) |
|---|---|---|---|---|
| – | – | – | – | – |

---

## Teil IV – Neue Entwicklungen und Ergänzungen

Hier werden neue BringMove-Funktionen, Geschäftsmodelländerungen, offene Rechtsfragen und neue anwaltliche Prüfpunkte aufgenommen. Jeder Eintrag bekommt eine laufende Nummer, ein Datum und einen Status. Neue Rechtsfragen erhalten fortlaufende Nummern ab 51.

| Nr. | Datum | Art (Funktion / Geschäftsmodell / Rechtsfrage / Prüfpunkt) | Beschreibung | Status | Betroffene Fragen | Quelle |
|---|---|---|---|---|---|---|
| – | – | – | (noch keine Einträge) | – | – | – |

---

## Teil V – Bezug zu bestehenden Unterlagen

Diese Unterlage ersetzt keine bestehende Datei. Abweichungen werden hier festgehalten, nicht in den anderen Dateien korrigiert.

| Unterlage | Inhalt | Abweichung vom Stand in Teil II |
|---|---|---|
| `docs/LEGAL_CHECKLIST.md` | Prüfpunkte R-1 bis R-13 | keine; Zuordnung siehe Teil III |
| `docs/recht/AGB_ENTWURF.md` | AGB-Entwurf, offene Punkte mit [PRÜFEN] | nennt auf `main` und KI-Branch noch 10 % Provision und Servicepauschale 2,00 €; später gesondert anzupassen |
| `docs/recht/DATENSCHUTZ_APP_ENTWURF.md` | Datenschutzerklärung der App (Entwurf) | nicht auf Gebühren geprüft |
| `docs/MASTERPLAN.md` | Gesamtplan, Zahlungs- und Gebührenmodell | nennt auf `main` und KI-Branch noch 10 % und Servicepauschale 2 €; später gesondert anzupassen |
| `docs/DECISIONS.md` | Entscheidungsverlauf | `main`: Provisionsmodell vom 17.12.2026 ausführlich dokumentiert, frühere 10 %, Servicepauschale 2 € und „2 € einmal je Projekt“ als abgelöst gekennzeichnet. KI-Branch: war veraltet; am 19.12.2026 bei den Gebührenzeilen an den Wortlaut von `main` angeglichen |
| `CLAUDE.md` | Projektregeln und Entscheidungen | `main`: 8-%-Provisionsmodell dokumentiert, alte Regel als abgelöst gekennzeichnet. KI-Branch: noch alter Stand (10 % + 2 €); wird mit dieser Unterlage nicht geändert |
| `docs/uebergabe/KI_TESTKATALOG.md` | KI-Testkatalog | B-06, E-01 und E-05 in Fassung 12 (19.12.2026) auf die beschlossene 8-%-Aufschlagsregel umgestellt |
| `docs/uebergabe/KI_ANBIETERANFRAGEN.md` | Anfragen an KI-Anbieter | nicht versendet |
| Programmcode (`backend/src/pricing.ts`, `config.ts`, ENV) | Preisberechnung | auf `main` und KI-Branch noch 10 % und 2 € → technisch noch nicht umgesetzt; später gesondert anzupassen |
| Website `website/src/pages/impressum/`, `datenschutz/` | Impressum, Datenschutz | Stand im Repo; Live-Seite nicht geprüft |

---

## Teil VI – Interne Pflegehinweise (nicht Teil der späteren E-Mail)

> Abschnitt 6 des vom Eigentümer bereitgestellten Textes, unverändert übernommen.

Diese Unterlage ist ein fortlaufendes internes Arbeitsdokument. Sie ist vor einer anwaltlichen Anfrage auf Aktualität zu prüfen.

Neue Funktionen, Gebührenänderungen, technische Abläufe, neue Geschäftsbereiche und weitere rechtliche Fragestellungen sollen ergänzt werden.

Dabei sind folgende Status zu unterscheiden:

- Beschlossen
- Geplant
- Technisch noch nicht umgesetzt
- Ungeklärt
- Anwaltlich zu prüfen

Änderungen an bereits beschlossenen Geschäftsmodellregeln dürfen nicht stillschweigend vorgenommen werden. Bei widersprüchlichen Informationen ist zunächst eine Rückfrage erforderlich.

Die anwaltliche Prüfung ist erst abgeschlossen, wenn die jeweiligen Punkte durch einen entsprechend qualifizierten Rechtsanwalt beurteilt wurden.
