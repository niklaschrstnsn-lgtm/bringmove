# BringMove – Teil 5: Als Kurier registrieren und Prüfung einreichen

Stand 21.12.2026 · Konzeptphase · keine Umsetzung ohne Freigabe des Eigentümers
Fotos des Ist-Stands: [`docs/app-ansicht/klickwege/04-kurier-werden/`](../app-ansicht/KLICKWEGE.md#04-kurier-werden) (Ausweis/Führerschein/Selfie sind Testbilder)

## Ist-Stand im Code

- Führerschein, Fahrzeug und Kennzeichen **nur bei Transportart Auto**; Rad- und Fußkuriere reichen Ausweis + Selfie ein.
- Mindestalter 18 prüft der Server.
- Kleingewerbe + Versicherungsbestätigung verlangt die App heute von **allen** privaten Kurieren (auch Rad/Fuß); Nachweis kann nachgereicht werden.
- Demo gibt automatisch frei. Im Betrieb prüft das Team jeden Kurier manuell in der Konsole; Selfie bleibt bis dahin „in Prüfung“. Prüfstatus steht auf der Kurier-Startseite.
- Prüfunterlagen liegen geschützt (nur Team mit Recht `documents.read`); Ausweis-Rückseite und Führerschein werden 30 Tage nach Freigabe gelöscht.

## Zielkonzept ChatGPT (Zusammenfassung)

Grundstruktur bleibt, moderner und stärker abhängig von der Transportart: klare Kontoauswahl, Geburtsdatum mit Hinweis auf 18, Mehrfachauswahl der Transportart, Anleitung für Ausweis, Führerschein und Fahrzeug nur bei Auto, Erklärung zum Live-Selfie, verständliche Erklärung zu Gewerbe & Versicherung, transparenter Status „Unterlagen werden geprüft“, Kurier-Startseite mit Prüfstatus und nächsten Schritten. Keine automatische Freigabe im echten Betrieb.

## Anmerkungen Claude

- Kontoauswahl muss nach Teil 1 auch **Transportunternehmen** enthalten, nicht nur Kunde/Kurier.
- **Offen (rechtlich):** Ob Rad- und Fußkuriere dieselben Nachweise (Kleingewerbe, Versicherung) brauchen – nicht von Design oder Entwicklung zu entscheiden.
