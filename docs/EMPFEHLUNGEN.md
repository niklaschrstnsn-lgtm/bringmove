# „Freunde werben Freunde“ – Stand und kontrollierte Aktivierung

Stand 16.12.2026: Das Programm ist vollständig gebaut und getestet, aber **ausgeschaltet**. Es darf nur mit ausdrücklicher Freigabe des Eigentümers eingeschaltet werden.

## Regeln (Stand 3, freigegeben)
- Werber und Neukunde bekommen je 5 € Guthaben (Werte in der Konsole änderbar, höchstens 5 € je Person).
- Nur Kunden werben Kunden. Der Einladungscode der Testphase bleibt zusätzlich Pflicht.
- Zählt nur der erste Transport des Neukunden, der innerhalb von **90 Tagen** nach der Registrierung erstellt wurde, mindestens **25 €** Kundenpreis hat, **mit echter Zahlung** bezahlt und zugestellt wurde. Gutschrift **14 Tage nach der Zustellung**.
- Guthaben gilt **24 Monate**, nur für Transporte, nur auf die Servicepauschale (höchstens 2 € je Auftrag). Fahrerpreis und Fahrerverdienst ändern sich nie. Keine Auszahlung.
- Aktionsbudget: harte Obergrenze **150 €**. Reicht es nicht mehr für beide Prämien, wird nichts gebucht (Status „wartet auf Budget“). Verfallenes Guthaben zählt nicht zurück.
- Berechtigte Reklamation (Erstattung): nur nicht eingelöstes Guthaben wird zurückgebucht, kein Minus, keine Sperre. Nachgewiesener Missbrauch: volle Rückbuchung, Kontostand darf negativ werden (wird mit künftigem Guthaben verrechnet), Sperre des Neukunden (Werber optional).
- Prüfung durch das Team bei Auffälligkeiten: gleiche Lieferadresse wie der Werber, Auftrag in weniger als 30 Minuten erstellt und zugestellt, mehr als 5 Prämien eines Werbers in 30 Tagen.
- Datensparsam: keine IP- oder Gerätedaten. Gegen Mehrfachkonten nur eine Prüfsumme der Handynummer (HMAC, nach 24 Monaten gelöscht).

## Drei Sicherungen
1. **Server:** ohne `REFERRALS=on` und ohne echten Zahlungsanbieter (`PAYMENT_PROVIDER` ≠ `test`) lässt sich nichts einschalten.
2. **Konsole:** Schalter „Programm aktiv“ (nur Inhaber), Standard aus.
3. **Testzahlungen** lösen nie Guthaben aus. Der Testschalter für Demo und Klicktests verweigert in Produktion den Start, und Testbuchungen werden in Produktion abgelehnt.

## Aktivierung – Schritt für Schritt
1. Echte Zahlung läuft (Mollie angeschlossen, `PAYMENT_PROVIDER=mollie`), mindestens ein echter Auftrag ist sauber durchgelaufen.
2. Rechtliche Prüfung abgeschlossen (siehe `HUMAN_TASKS.md` H-22); Teilnahmebedingungen und Datenschutz-Abschnitt sind veröffentlicht.
3. Optional: echte Zahlungsgebühren eintragen – `PAYMENT_FEE_FIXED_CENTS` (Standard 30) und `PAYMENT_FEE_PERCENT` (Standard 1,5). Sie schützen die Marge bei der Einlösung.
4. Auf Render unter Environment `REFERRALS` = `on` eintragen, speichern, **Manual Deploy**.
5. Konsole → **Empfehlungen**: Der Hinweis „Serverseitig gesperrt“ ist weg. Prämien und Budget prüfen (z. B. erst 50 € Budget), „Programm aktiv“ anhaken, speichern.
6. In der App erscheint für Kunden Profil → „Freunde werben“ mit Link und Code.
7. Beobachten: Konsole → Empfehlungen (Budget, offene Verpflichtung, „Zu prüfen“), Cockpit meldet Empfehlungen in Prüfung.

## Abschalten
- Sofort: Konsole → Empfehlungen → „Programm aktiv“ abhaken. Neue Empfehlungen und Gutschriften stoppen; vorhandenes Guthaben bleibt einlösbar.
- Vollständig: `REFERRALS` auf Render entfernen + Manual Deploy.

## Technik
`backend/src/referrals.ts`, Migration `2026-12-16-02-referrals`, Job `referrals.tick` (stündlich), Konsole `#/referrals`, App `app/src/app/referrals.tsx`. Tests: `backend/test/referrals.test.ts` (20 Tests), `e2e/tests/app/empfehlung.spec.ts`, `e2e/tests/console/referrals.spec.ts`.
