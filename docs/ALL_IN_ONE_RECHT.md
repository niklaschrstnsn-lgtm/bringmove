# BringMove All-in-One – Recht und Sicherheit: Fragen vor echtem Betrieb

**Stand:** 16.12.2026 · **Wichtig:** Das ist **keine Rechtsberatung**. Die Liste spiegelt meinen Wissensstand bis Mitte 2026. Jeder Punkt muss vor echtem Betrieb von einem Anwalt, Steuerberater oder Versicherungsmakler bestätigt werden.
**Ergänzt:** [docs/LEGAL_CHECKLIST.md](LEGAL_CHECKLIST.md) (Punkte R-1 bis R-13 für den Transport). Diese Datei ändert die Checkliste nicht, sondern erweitert sie für die All-in-One-Bereiche. In Klammern steht jeweils der Bezug zu R-Nummern.
**Zugehörig:** [Konzept](ALL_IN_ONE_KONZEPT.md) · [Marktstart](ALL_IN_ONE_MARKTSTART.md) · [Wirtschaftlichkeit](ALL_IN_ONE_WIRTSCHAFT.md)

---

## 1. Feststehende Anforderungen (gelten sicher; die Umsetzung ist zu prüfen)

| Thema | Anforderung | Betrifft |
|---|---|---|
| DSGVO | Rechtsgrundlagen, Informationspflichten, Auskunft (vorhanden), Löschfristen (teils vorhanden), Auftragsverarbeitung mit allen Dienstleistern (Mollie, Brevo, Render, künftig KI-Anbieter) (R-8) | alle |
| Preisangaben | Gesamtpreis einschließlich aller Gebühren vor der Buchung (bei Leistungen im Provisionsmodell wie Transport, Montage und Kurier: Anbieterbetrag + 8 %, ohne Zusatzgebühren beim Bezahlen; beim Warenkauf über den Marktplatz unverändert Warenpreis + Käufergebühr 5 %, mind. 0,50 €; [Gesamtplan](ALL_IN_ONE_GESAMTPLAN.md), Abschnitt 9.3) | alle |
| Fernabsatz | Widerrufsrecht und Belehrung, Button-Lösung „zahlungspflichtig buchen“ (vorhanden) (R-9) | alle B2C |
| Online-Marktplätze (§ 312l BGB) | angeben, ob der Anbieter Unternehmer oder Privatperson ist; wichtigste Ranking-Kriterien offenlegen (R-13) | Marktplatz, Matching |
| P2B-Verordnung | Ranking-Kriterien und AGB-Transparenz gegenüber gewerblichen Anbietern | alle gewerblichen Anbieter |
| Digital Services Act | Grundpflichten für Vermittlungsdienste (Kontaktstelle, AGB, Meldeverfahren). Für weitergehende Pflichten gelten teils Ausnahmen für Klein- und Kleinstunternehmen; Anwendung prüfen (R-10, R-13) | Plattform |
| DAC7 / PStTG | jährliche Meldung der Einnahmen von Verkäufern, Dienstleistern und Vermietern an das BZSt; dafür Daten erheben (u. a. Steuer-ID). Bagatellgrenzen nur für Waren (R-7) | Marktplatz, Dienstleistungen, Verleih |
| ZAG | Kundengelder für Dritte nur über einen lizenzierten Zahlungsdienst (Mollie Connect) und ausschließlich darüber (R-6) | alle Zahlungen |
| Handwerksordnung | zulassungspflichtige Handwerke (Anlage A, z. B. Elektro, Installation) nur mit Eintragung in die Handwerksrolle | Handwerk, Montage |
| Güterkraftverkehr | über 3,5 t: Erlaubnis und Güterschaden-Haftpflicht (R-3) | Transport |
| HGB-Frachtrecht | gilt für den, der als Frachtführer handelt (R-1) | Transport, Pakete |
| Jugendschutz | Alkohol: Altersprüfung bei der Übergabe | Getränke, Shops |
| Apothekenrecht | rezeptpflichtige Arzneimittel nur über den Botendienst der Apotheke | Besorgungen |
| Lebensmittelrecht | Allergene, Kühlkette, Pflichtangaben im Online-Verkauf | Restaurants, Lebensmittel |
| UWG | keine unaufgeforderte Werbung an nicht registrierte Geschäfte; Werbung kennzeichnen (R-10) | Matching, Anzeigen |
| KI-Verordnung | Hinweis, dass eine KI antwortet (Transparenzpflicht); KI-Kompetenz der Betreiber. Zeitpunkt der Geltung prüfen | KI-Assistenz |
| Barrierefreiheitsstärkungsgesetz | gilt für Online-Dienste im Verbraucherverkehr; Ausnahme für Kleinstunternehmen bei Dienstleistungen. Prüfen, ab wann sie entfällt | App, Senior-Funktionen |
| Mindestlohn und Sozialversicherung | sobald Beschäftigung vorliegt | alle Anbieter |

## 2. Offene Auslegungsfragen

| # | Frage | Warum wichtig |
|---|---|---|
| O-1 | **Plattformarbeits-Richtlinie (EU 2024/2831):** Wann greift die Vermutung eines Arbeitsverhältnisses? Zählen Preisvorschläge, Ranking, Bewertungen und Einladungen als „Kontrolle“? Wie hat Deutschland umgesetzt (Frist lief Anfang Dezember 2026 ab)? (R-2, R-5) | kann das Geschäftsmodell mit privaten und selbstständigen Anbietern grundsätzlich verändern |
| O-2 | **KI-Verordnung:** Ist das Matching ein Hochrisiko-System („Zugang zur Selbstständigkeit / Aufgabenverteilung“)? Ab wann gelten diese Pflichten (Zeitplan politisch diskutiert)? | Dokumentation, menschliche Aufsicht, Konformität |
| O-3 | **DSGVO Art. 22:** Ist eine Rangfolge oder Nicht-Einladung eine automatisierte Entscheidung mit erheblicher Wirkung für Anbieter? | Widerspruchs- und Erklärungsrechte |
| O-4 | **Rolle bei Paketen:** Wird BringMove bei einer „Gesamtlösung“ zum Frachtführer, Spediteur oder Werkunternehmer? (R-1) | Haftung |
| O-5 | **Umsatzsteuer:** Leistungskommission bei gebündelten Leistungen; Haftung des Marktplatzbetreibers für die Umsatzsteuer der Verkäufer (§ 25e UStG) (R-7) | Steuerlast, Haftung |
| O-6 | **Private Anbieter:** Ab wann ist eine Tätigkeit gewerblich? Wo endet die erlaubte Nachbarschaftshilfe (Schwarzarbeitsgesetz)? (R-2) | Zulässigkeit privater Helfer |
| O-7 | **Haushaltshilfe:** Wird der Kunde bei privater Reinigung oder Gartenhilfe zum Arbeitgeber (Minijob)? | Pflichten des Kunden, Hinweispflichten |
| O-8 | **Versicherung privater Anbieter:** Greifen private Haftpflicht und private Kfz-Versicherung bei bezahlten Fahrten und Montagen? (R-4) | ungedeckte Schäden |
| O-9 | **Empfehlungen:** Haftet BringMove für Bezeichnungen wie „Beste Gesamtlösung“ oder „geprüft“? | Haftung, Werbung |
| O-10 | **Angehörige:** Reicht eine Einwilligung oder braucht es eine Vollmacht? Wie wird Missbrauch verhindert? | Senior-Funktionen |
| O-11 | **Unfallversicherung** von Helfern und Monteuren beim Tragen und Aufbauen (R-5) | Personenschäden |

## 3. Prüfaufträge je Berater (vor echtem Betrieb jeder Kategorie)

| Wer | Was |
|---|---|
| Anwalt (Plattform- und Arbeitsrecht) | AGB je Rolle und Kategorie; Vermittlervertrag; Gestaltung gegen Scheinselbstständigkeit (Preisfreiheit, keine Weisungen, transparente Regeln) (O-1); Einstufung nach der KI-Verordnung (O-2); DSA und P2B; Positivliste der Montage-Tätigkeiten ohne Meisterpflicht; Regeln für Alkohol, Apotheke und Lebensmittel; Empfehlungsbezeichnungen (O-9) |
| Datenschutz (Anwalt oder Beauftragter) | Datenschutz-Folgenabschätzung für Matching, Standort und Senior-Funktionen; Auftragsverarbeitungsverträge; Sprachdaten; Art. 22 (O-3); Angehörige (O-10) |
| Steuerberater | Umsatzsteuer der Gebühren und gebündelter Vorgänge (O-5); Umsetzung von DAC7; Hinweise für private Anbieter (Kleinunternehmer); Belege |
| Versicherungsmakler | Plattform-Haftpflicht; Deckung für Transport- und Montageschäden, auch bei privaten Anbietern (O-8); Unfall (O-11); Cyber; Prämie je Auftrag als Rechengröße für die Wirtschaftlichkeit |
| Mollie | Wer trägt Gebühren und Rückbuchungen; Split-Zahlungen je Teil; Auszahlungen an Privatpersonen |

**Kosten:** Diese Beratungen kosten Geld. Sie werden nur nach Kostenangebot und ausdrücklicher Zustimmung des Eigentümers beauftragt.

## 4. Sicherheitsregeln (fest in der Architektur, nicht durch die KI übersteuerbar)
1. **Sperrliste regulierter Tätigkeiten** (z. B. Elektro-, Gas- und Wasseranschluss): nur mit geprüftem Nachweis vermittelbar.
2. **Grenzen für zu Fuß und Fahrrad** bei Größe, Gewicht, Strecke und Sicherheit (wie `backend/src/modes.ts`).
3. **Kein Zugang zu Wohnungen Älterer durch ungeprüfte Personen.** Später erweiterter Prüfstatus, z. B. Führungszeugnis.
4. **Datensparsamkeit:** Vor der Beauftragung sehen Anbieter nur Ortsteil, ungefähre Größe und Zeitfenster.
5. **Nachvollziehbarkeit:** Jede Matching-Entscheidung wird mit Gründen protokolliert; ein Mensch kann sie überprüfen und korrigieren.
6. **Keine Verbindlichkeit ohne Bestätigung:** Buchungen, Käufe und kostenpflichtige Aufträge nur nach ausdrücklicher Bestätigung mit Endpreis.
7. **Keine erfundenen Angaben:** Preise, Produkte und Verfügbarkeiten nur aus Anbieterdaten, mit Quelle und Aktualisierungszeit.
8. **Kein Spam:** Einladungen nur an registrierte Anbieter mit Einwilligung, mit Tageslimit, Ruhezeiten und Abbestellmöglichkeit.
