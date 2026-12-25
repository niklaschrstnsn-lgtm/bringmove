# Sprechertexte der Filme

Zwei Filme, gleicher Baukasten (`film.html`): **Vorstellung** (Startseite) und **Kurier** (Seite `/fahrer/`). Schnitt und Untertitel stehen je Film in `szenen/<film>.js`, die Stimme in `szenen/<film>.mp3`.

## Vorstellung

Aufgenommen mit ElevenLabs (Modell Eleven v4, Stimme „Lea Brandt – Explainer“ aus der Stimmenbibliothek), Datei `szenen/vorstellung.mp3`. Satz 9 wurde später aufgenommen und eingeschnitten.
Alle Aussagen stimmen mit dem überein, was es gibt oder was die Website schon ankündigt. Bei Änderungen am Angebot zuerst den Text prüfen.

1. Etwas Großes gekauft, aber kein Auto?
2. Dann ist BringMove für dich da: Kuriere aus deiner Region holen es ab und bringen es zu dir.
3. So einfach geht’s: Stell deine Anfrage. Was, wo und wann. Mit Fotos oder mit dem Link zur Anzeige.
4. Dann bekommst du Angebote von Kurieren. Den Preis siehst du, bevor du buchst.
5. Dein Kurier holt alles ab, mit Abholcode und Fotos.
6. Auf der Karte verfolgst du die Lieferung live, sobald dein Kurier seinen Standort teilt.
7. Bezahlt wird direkt bei der Übergabe. Für BringMove zahlst du nichts.
8. Ob Sofa, Waschmaschine oder Handy: Es kommt zu dir.
9. Lieber sprechen statt tippen? In der einfachen Ansicht sagst du einfach, was du brauchst.
10. Du möchtest selbst Kurier werden? Mit Auto, Fahrrad oder zu Fuß. Deinen Preis legst du selbst fest.
11. Und wenn du ein Geschäft hast: Bekomm zum Start deine eigene Seite, mit Fotos, Öffnungszeiten und Angeboten.
12. BringMove. Start in Darmstadt, danach Stadt für Stadt. Trag dich jetzt auf die Warteliste ein: bringmove.de.

## Kurier
Gleiche Stimme und gleiches Modell, Datei `szenen/kurier.mp3`. Der Text sagt bewusst nicht „Geld verdienen ohne Gewerbe“, sondern nennt die Grenze.

1. Du hast ein Auto, ein Fahrrad oder einfach etwas Zeit?
2. Bei BringMove siehst du Aufträge in deiner Nähe und nennst deinen eigenen Preis.
3. Keine Schichten. Was nicht passt, lehnst du ab.
4. Privat, ohne Gewerbe: gelegentlich mit dem Auto, bis zweihundertfünfzig Euro im Kalenderjahr.
5. Mit Gewerbe: so oft du willst, auch mit Fahrrad, Lastenrad oder zu Fuß.
6. Abholen, Fotos machen, Code eingeben, fertig.
7. Der Kunde bezahlt dich direkt. BringMove zieht nichts ab.
8. Klär vorher deine Versicherung. Dann trag dich ein: BringMove.de.

Ändert sich die Grenze für Private, die Art der Bezahlung oder der Abzug, stimmt der Film nicht mehr und muss neu gebaut werden.

## Filmszenen
Die acht Szenen in `clips/` sind mit ElevenLabs erzeugt (Modell LTX 2 Fast, 6 Sekunden, ohne Ton). Startbild bei `stuhl`, `bezahlen`, `abend`, `einladen`, `zufuss` und `transporter` ist ein Foto der Website, bei `senior` ein eigens erzeugtes Bild; `fahrrad` entstand nur aus einer Beschreibung.

## Geräusche
Wischen, Tippen, Kamera, Glocken und Klingel entstehen im Code (`geraeusche.mjs`), ohne fremde Aufnahmen. Die Zeiten stehen dort und müssen zum Schnitt in `szenen/<film>.js` passen.

## Hintergrundmusik
Instrumentalstück vom Eigentümer, mit ElevenLabs erzeugt (66 Sekunden, 100 Schläge pro Minute). Die Datei liegt nicht im Repo.
Damit der Schlussakkord auf das Filmende fällt, werden für die Vorstellung vier Takte wiederholt und für den Kurier-Film sieben Takte ausgelassen:
`ffmpeg -i musik.mp3 -filter_complex "[0:a]asplit[a][b];[a]atrim=0:31.761,asetpts=PTS-STARTPTS[x];[b]atrim=22.093,asetpts=PTS-STARTPTS[y];[x][y]acrossfade=d=0.06:c1=qsin:c2=qsin,adelay=650:all=1" musik-vorstellung.wav`
`ffmpeg -i musik.mp3 -filter_complex "[0:a]asplit[a][b];[a]atrim=0:9.486,asetpts=PTS-STARTPTS[x];[b]atrim=26.265,asetpts=PTS-STARTPTS[y];[x][y]acrossfade=d=0.06:c1=qsin:c2=qsin" musik-kurier.wav`
Danach `MUSIK=musik-kurier.wav node marketing/vorstellung/bauen.mjs quer --film=kurier --ton` und dasselbe mit `hoch` und dem anderen Film. Beim Sprechen liegt die Musik etwa 16 dB unter der Stimme.
