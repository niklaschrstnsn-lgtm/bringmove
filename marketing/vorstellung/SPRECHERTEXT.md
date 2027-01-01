# Sprechertexte der Filme

Drei Filme, gleicher Baukasten (`film.html`): **Vorstellung** (Startseite), **Kurier** (Seite `/fahrer/`) und **Bewegt** (Werbespot, 22 Sekunden). Schnitt und Untertitel stehen je Film in `szenen/<film>.js`, die Stimme in `szenen/<film>.mp3`.

## Vorstellung

Aufgenommen mit ElevenLabs (Modell Eleven v4, Stimme „Lea Brandt – Explainer“ aus der Stimmenbibliothek), Datei `szenen/vorstellung.mp3`. Satz 9 wurde zweimal nachgesprochen und eingeschnitten (zuletzt am 25.12.2026).
Alle Aussagen stimmen mit dem überein, was es gibt oder was die Website schon ankündigt. Bei Änderungen am Angebot zuerst den Text prüfen.

1. Etwas Großes gekauft, aber kein Auto?
2. Dann ist BringMove für dich da: Kuriere aus deiner Region holen es ab und bringen es zu dir.
3. So einfach geht’s: Stell deine Anfrage. Was, wo und wann. Mit Fotos oder mit dem Link zur Anzeige.
4. Dann bekommst du Angebote von Kurieren. Den Preis siehst du, bevor du buchst.
5. Dein Kurier holt alles ab, mit Abholcode und Fotos.
6. Auf der Karte verfolgst du die Lieferung live, sobald dein Kurier seinen Standort teilt.
7. Bezahlt wird direkt bei der Übergabe. Für BringMove zahlst du nichts.
8. Ob Sofa, Waschmaschine oder Handy: Es kommt zu dir.
9. Und für Senioren gibt es eine einfache Ansicht: alles groß und klar. Wer nicht tippen möchte, spricht einfach.
10. Du möchtest selbst Kurier werden? Mit Auto, Fahrrad oder zu Fuß. Deinen Preis legst du selbst fest.
11. Und wenn du ein Geschäft hast: Bekomm zum Start deine eigene Seite, mit Fotos, Öffnungszeiten und Angeboten.
12. BringMove. Start in Darmstadt, danach Stadt für Stadt. Trag dich jetzt auf die Warteliste ein: bringmove.de.

## Kurier
Gleiche Stimme und gleiches Modell, Datei `szenen/kurier.mp3`. Satz 4, 5 und 8 sind vom 25.12.2026. Der Text sagt bewusst nicht „Geld verdienen ohne Gewerbe“, sondern nennt die Grenze.

1. Du hast ein Auto, ein Fahrrad oder einfach etwas Zeit?
2. Bei BringMove siehst du Aufträge in deiner Nähe und nennst deinen eigenen Preis.
3. Keine Schichten. Was nicht passt, lehnst du ab.
4. Privat, ohne Gewerbe: gelegentlich bis zweihundertfünfzig Euro im Kalenderjahr. Mit dem Auto, dem Fahrrad oder zu Fuß.
5. Mit Gewerbe: so oft du willst, ohne diese Grenze.
6. Abholen, Fotos machen, Code eingeben, fertig.
7. Der Kunde bezahlt dich direkt. BringMove zieht nichts ab.
8. Trag dich jetzt ein: BringMove.de.

Der Hinweis auf die Versicherung steht nicht mehr im Film (Wunsch des Eigentümers), aber weiter auf der Seite `/fahrer/` und in der App.

Ändert sich die Grenze für Private, die Art der Bezahlung oder der Abzug, stimmt der Film nicht mehr und muss neu gebaut werden.

## Bildsprache
Filmszenen und animierte Folien im Wechsel, keine stehenden Fotos. Das Handy ist nur selten im Bild (Wunsch des Eigentümers, 25.12.2026): In der Vorstellung bei Anfrage, Code und einfacher Ansicht, im Kurier-Film bei Aufträgen und Code. Ganz nah ist nur das Eingeben des Codes, sonst ist das ganze Handy zu sehen.
Folien in `film.html`: Sofa mit Fragezeichen, Fotos und Link, Angebote, Preis vor dem Buchen, Karte (vereinfacht), 0 €, Sofa/Waschmaschine/Handy, Sprechen, eigener Preis, Geschäftsseite, Städte, Woche, Auswahl, Grenze. Namen, Preise und Zeiten darauf sind erfunden und als Beispiel gekennzeichnet. Die freigestellten Gegenstände liegen in `ebenen/`.

## Filmszenen
Die 14 Szenen in `clips/` sind mit ElevenLabs erzeugt (6 Sekunden, ohne Ton). Alle Personen sind erfunden, im Film steht „Symbolbild“.

| Szenen | Modell | Startbild |
|---|---|---|
| `stuhl`, `bezahlen`, `abend`, `einladen`, `zufuss`, `transporter` | LTX 2 Fast | Foto der Website |
| `senior` | LTX 2 Fast | eigens erzeugtes Bild |
| `fahrrad` | LTX 2 Fast | keins, nur Beschreibung |
| `laden`, `baeckerei` | Veo 3.1 Lite | Branchenbilder `flowers.webp`, `bakery.webp` |
| `haustuer`, `fotografieren`, `flur`, `strasse` | Veo 3.1 Lite | Fotos der Website `uebergabe-code`, `nachttisch-kombi`, `sachen-flur`, `fahrzeuge` |

Nicht jede Sekunde ist brauchbar: bei `haustuer` nur bis 1,6 s (danach wechselt der Bildschirm), bei `flur` nur 1,5 bis 3,3 s.

## App-Aufnahmen
`e2e/werbung/film.spec.ts` bedient die Browser-Demo mit erfundenen Beispieldaten und nimmt jeden Ablauf Bild für Bild auf (25 Bilder je Sekunde, `marketing/screenshots/film/<name>/`, nicht im Repo): Aufträge, Preis, Anfrage, Foto und Link, Angebote, Buchen, Navigation, Code, Foto bei der Abholung, Live-Karte, einfache Ansicht, Gespräch und die Testseite „Blumenhaus Müller“. Im Film verwendet werden davon `anfrage`, `auftraege`, `code` und `einfach`.
`cd e2e && npx playwright test -c werbung.config.ts film` (einzelne: `NUR=code,einfach`)

Echt ist alles, was die App zeigt. Nachgebaut sind Teile des Handys: Zifferntasten, Kamerasucher (Ausschnitt aus `einladen`) und das Mikrofon.

## Geräusche
Wischen, Tippen, Kamera, Glocken und Klingel entstehen im Code (`geraeusche.mjs`), ohne fremde Aufnahmen. Die Zeiten stehen dort und müssen zum Schnitt in `szenen/<film>.js` passen.

## Hintergrundmusik
Instrumentalstück vom Eigentümer, mit ElevenLabs erzeugt (66 Sekunden, 100 Schläge pro Minute). Die Datei liegt nicht im Repo.
Damit der Schlussakkord auf das Filmende fällt, werden für die Vorstellung sechs Takte wiederholt und für den Kurier-Film fünf Takte ausgelassen:
`ffmpeg -i musik.mp3 -filter_complex "[0:a]asplit[a][b];[a]atrim=0:31.761,asetpts=PTS-STARTPTS[x];[b]atrim=17.293,asetpts=PTS-STARTPTS[y];[x][y]acrossfade=d=0.06:c1=qsin:c2=qsin,adelay=650:all=1" musik-vorstellung.wav`
`ffmpeg -i musik.mp3 -filter_complex "[0:a]asplit[a][b];[a]atrim=0:9.486,asetpts=PTS-STARTPTS[x];[b]atrim=21.465,asetpts=PTS-STARTPTS[y];[x][y]acrossfade=d=0.06:c1=qsin:c2=qsin" musik-kurier.wav`
Danach `MUSIK=musik-kurier.wav node marketing/vorstellung/bauen.mjs quer --film=kurier --ton` und dasselbe mit `hoch` und dem anderen Film. Beim Sprechen liegt die Musik etwa 16 dB unter der Stimme.

## Bewegt (Werbespot)
Stimme „Jessica“ (Eleven v4) vom Eigentümer, 01.01.2027, Datei `szenen/bewegt.mp3`. App-Aufnahmen: `cd e2e && NUR=transport,markt,gruppe npx playwright test -c werbung.config.ts film -g "Spot:"`. Schrank (`ebenen/schrank-v.webp`) und `clips/schieben.mp4` stammen aus KI-Bildern des Eigentümers (01.01.2027).

1. Der Schrank muss weg.
2. Die Waschmaschine muss her.
3. Und wer hilft beim Tragen?
4. BringMove!
5. Transport anfragen.
6. Im Marktplatz kaufen und verkaufen.
7. In Gruppen aus Darmstadt und Umgebung tauschen, verschenken und fragen.
8. Eine App für alles, was bewegt werden will.
9. BringMove. Menschen verbinden. Dinge bewegen.
