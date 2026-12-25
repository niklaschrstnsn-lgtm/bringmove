# Community: Gruppen, Beiträge und private Nachrichten

Wunsch des Eigentümers vom 25.12.2026, nachgebaut nach seiner Vorlage mit sechs Bildschirmen (Community, Gruppen, Gruppe, Neuer Beitrag, Chat, Mein Profil). Leute aus einem Ort oder von einer Hochschule tun sich zusammen: gemeinsam transportieren, beim Umzug helfen, Fahrten teilen, Dinge verschenken.

**Stand:** gebaut und getestet, live aus. Ein- und Ausschalten: Konsole → „Schalter“ → Community (nur Inhaber, wirkt sofort). Solange dort nichts gewählt wurde, gilt `GROUPS` auf Render; `GROUPS=off` sperrt fest. Die Daten bleiben dabei erhalten.

## So funktioniert es

- **Leiste der Kunden:** Start · Community · rundes Plus · Nachrichten · Profil. „Aufträge“ steht dafür auf der Startseite, im Plus, im Menü und im Profil. In der einfachen Ansicht, mit Marktplatz oder bei ausgeschalteten Gruppen bleibt die bisherige Leiste. Kuriere finden die Gruppen im Menü.
- **Community:** Foto, Ort wählen, vier Kacheln (Meine Gruppen, Verschenken, Kaufen & Verkaufen, Hilfe & Unterstützung), beliebte Gruppen. „Beliebt“ heißt: die meisten echten Mitglieder, die Gruppe zum gewählten Ort zuerst.
- **Verschenken, Kaufen & Verkaufen, Hilfe:** Beiträge aus den eigenen Gruppen und solche, die „In meiner Nähe“ gezeigt werden, nach Ort filterbar.
- **Liste:** Suche hinter der Lupe, „Alle Gruppen“, „Meine Gruppen“, „Städte“. Jede Gruppe hat ein Titelbild. Die Mitgliederzahl ist immer die echte.
- **Startgruppen:** Darmstadt, Zu verschenken Darmstadt, Bessungen, Eberstadt, Arheilgen, Kranichstein, dazu TU Darmstadt, Hochschule Darmstadt und Evangelische Hochschule Darmstadt. Bei den Hochschulen steht, dass es keine offizielle Gruppe der Hochschule ist. Weitere legt das Team in der Konsole an.
- **Beitreten:** Regeln lesen, einmal „mindestens 18 Jahre“ bestätigen, fertig. Bei Gruppen „auf Anfrage“ entscheidet ein Admin. Hat die Gruppe keinen Admin, entscheidet das Team in der Konsole.
- **Sehen:** Beiträge und Mitglieder sieht nur, wer in der Gruppe ist. Ausnahme: Schaltet man beim Schreiben „In meiner Nähe anzeigen“ ein (Standard: aus), sehen alle in der Community den Beitrag, aber nicht die Antworten. Namen stehen dort als „Anna B.“.
- **Eine Gruppe:** Titelbild, darunter „Beiträge“, „Info“ und „Mitglieder“.
- **Schreiben:** Angebot, Gesuch, Verschenken oder Hilfe, dazu Titel, Beschreibung (500 Zeichen), Standort, bis zu fünf Fotos und auf Wunsch eine Kategorie (zum Beispiel Umzugshilfe, Fahrt teilen, Möbel). Antworten stehen darunter. Wer mitredet, bekommt eine Mitteilung. Beiträge älterer App-Versionen behalten ihre bisherige Bezeichnung.
- **Standort:** immer ein Ort aus der Liste, nie eine Adresse. Das Fadenkreuz bestimmt den nächsten Ort auf dem Gerät; die genaue Position wird nicht gesendet.
- **Private Nachrichten:** „Nachricht schreiben“ am Beitrag oder bei einem Mitglied öffnet einen Chat zu zweit, mit Fotos und Smileys. Ein Haken heißt gesendet, zwei heißen gelesen. „Online“ heißt: in den letzten 3 Minuten aktiv; abschaltbar unter Einstellungen → „Online anzeigen“.
- **Mein Profil:** Foto, Name, Mitglied seit, drei echt gezählte Zahlen (Beiträge, Gruppen, „Gefällt mir“). Statt „Follower“ aus der Vorlage steht „Gefällt mir“, weil es Folgen zwischen Personen nicht gibt. Der blaue Haken fehlt, weil Kunden keinen Ausweis zeigen. Persönliche Daten, Adresse, Sicherheit, Ansicht und Konto stehen hinter dem Zahnrad (`/account`).
- **„Gefällt mir“:** einmal je Person. Die App zeigt nur die Zahl, nicht die Namen, und schickt keine Mitteilung.
- **Titelbild:** Admins nehmen ein eigenes Foto oder eines von zehn mitgelieferten Bildern.
- **Aufräumen:** Beiträge ohne neue Antwort werden nach 90 Tagen gelöscht.

## Wer darf was

| | Mitglied | Admin | Team (Konsole) |
|---|---|---|---|
| Schreiben, antworten, melden | ja | ja | – |
| Eigene Beiträge löschen | ja | ja | – |
| Fremde Beiträge löschen (mit Grund) | – | ja | gemeldete |
| Anfragen beantworten, Leute entfernen | – | ja | ja |
| Zum Admin machen | – | ja | ja (ab Administration) |
| Admins zurückstufen oder entfernen | – | nur sich selbst zurückstufen | ja (Zurückstufen ab Administration) |
| Beitritt offen oder auf Anfrage | – | ja | ja (ab Administration) |
| Titelbild ändern | – | ja | eigenes Foto entfernen |
| Gruppen anlegen, Text ändern, ausblenden | – | – | ja (ab Administration) |

Den ersten Admin einer Gruppe ernennt immer das Team: Konsole → Marktplatz → Gruppen → Mitglieder → „Zum Admin machen“.

## Schutz

- In Beiträgen und Antworten werden Telefonnummern, E-Mail-Adressen, Links, Messenger und Adressen nicht gesendet (gleicher Filter wie im Marktplatz-Chat). Das ist ein Schutz, keine Garantie.
- **Private Nachrichten:** Anschreiben geht nur, wenn man eine Gruppe teilt oder den Beitrag der Person sehen kann. Solange die andere Person nicht geantwortet hat, gilt derselbe Filter und Fotos sind gesperrt. Danach gehen Treffpunkt und Nummer, Bankdaten und Links bleiben gesperrt. Höchstens 20 neue Unterhaltungen am Tag. 180 Tage nach der letzten Nachricht wird der Chat gelöscht.
- **Blockieren:** am Beitrag, im Chat oder bei den Mitgliedern. Beide sehen Beiträge und Antworten des anderen nicht mehr und können sich nicht schreiben. Ausnahme: Admins sehen in ihrer Gruppe alles. Aufheben: Einstellungen → „Blockierte Personen“.
- Gemeldete Chats stehen wie bisher in der Konsole. Das Team sieht dort nur die letzten zehn Nachrichten der gemeldeten Person.
- Gemeldete Beiträge und Antworten stehen in der Konsole mit Ampel und Text. Wer gemeldet hat, bekommt das Ergebnis mitgeteilt; wessen Beitrag gelöscht wird, erfährt den Grund.
- Wer entfernt oder abgelehnt wurde, kann erst nach 7 Tagen wieder anfragen, auch in offenen Gruppen nur auf Anfrage.
- Fotos liegen wie im Marktplatz unter einem langen, nicht erratbaren Link. Wer den Link hat, kann das Foto öffnen, auch ohne Mitglied zu sein. Prüfunterlagen lassen sich nicht anhängen. Wird ein Beitrag gelöscht, werden auch seine Fotos gelöscht, außer sie werden noch anderswo gebraucht.
- Beiträge gesperrter Konten sieht niemand. Höchstens 10 Beiträge und 100 Antworten am Tag.
- Mit dem Konto werden Mitgliedschaften, Beiträge, Fotos, Antworten und „Gefällt mir“ gelöscht. Die Datenauskunft enthält sie.

## Annahmen (bitte bestätigen)

- Mindestalter 18, nur durch eigene Bestätigung. Ist ein Geburtsdatum bekannt, zählt das.
- „Angebot“ heißt: Hilfe, Mitnahme oder etwas zum Abgeben anbieten. Verkäufe gehören in den Marktplatz.
- 90 Tage, 180 Tage, 7 Tage, 3 Minuten und die Tagesgrenzen sind gewählte Startwerte.

## Vor dem Einschalten

- Datenschutzerklärung um Gruppen ergänzen, Entwurf in `docs/texte/RECHTSTEXTE_ENTWURF.md`, Teil C (welche Daten, wer sie sieht, Fotos, „Gefällt mir“, private Nachrichten, „Online“, Blockieren, 90 und 180 Tage, Meldungen).
- Regeln der Gruppen und „Fahrt teilen“ in die Fragen an den Anwalt aufnehmen (Mitfahrten gegen Geld).
- Für jede Gruppe jemanden finden, der Admin sein möchte.

## Noch nicht enthalten

- Veranstaltungen, Gruppen von Geschäften, eigene Gruppen von Nutzern, Ansicht für Senioren.

## Technik

- Server: `backend/src/groups.ts` (Gruppen, Beiträge, Ort, `GET /community/posts`), `backend/src/people.ts` (private Nachrichten `person:<Konto>:<Konto>`, `POST /people/:uid/chat`, `POST /people/:uid/block`, `GET /blocks`, `GET /community/me`). Nur neue Tabellen: `community_post_place`, `person_threads`, `user_blocks`, `message_images`.
- App: `components/Community.tsx` (Bausteine), `components/PersonChat.tsx`, `screens/Groups.tsx`, `screens/MyProfile.tsx`, `app/groups/*`, `app/customer/(tabs)/community.tsx`.
