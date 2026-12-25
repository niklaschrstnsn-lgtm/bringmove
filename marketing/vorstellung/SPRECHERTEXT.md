# Sprechertext zum Vorstellungsvideo

Aufgenommen mit ElevenLabs (Modell Eleven v4, Stimme „Lea Brandt – Explainer“ aus der Stimmenbibliothek), Datei `stimme.mp3`.
Alle Aussagen stimmen mit dem überein, was es gibt oder was die Website schon ankündigt. Bei Änderungen am Angebot zuerst den Text prüfen.

1. Etwas Großes gekauft, aber kein Auto?
2. Dann ist BringMove für dich da: Kuriere aus deiner Region holen es ab und bringen es zu dir.
3. So einfach geht’s: Stell deine Anfrage. Was, wo und wann. Mit Fotos oder mit dem Link zur Anzeige.
4. Dann bekommst du Angebote von Kurieren. Den Preis siehst du, bevor du buchst.
5. Dein Kurier holt alles ab, mit Abholcode und Fotos.
6. Auf der Karte verfolgst du die Lieferung live, sobald dein Kurier seinen Standort teilt.
7. Bezahlt wird direkt bei der Übergabe. Für BringMove zahlst du nichts.
8. Ob Sofa, Waschmaschine oder Handy: Es kommt zu dir.
9. Du möchtest selbst Kurier werden? Mit Auto, Fahrrad oder zu Fuß. Deinen Preis legst du selbst fest.
10. Und wenn du ein Geschäft hast: Bekomm zum Start deine eigene Seite, mit Fotos, Öffnungszeiten und Angeboten.
11. BringMove. Start in Darmstadt, danach Stadt für Stadt. Trag dich jetzt auf die Warteliste ein: bringmove.de.

## Filmszenen
Die fünf Szenen in `clips/` sind mit ElevenLabs erzeugt (Modell LTX 2 Fast, 6 Sekunden, ohne Ton). Startbild bei `stuhl`, `bezahlen`, `abend` und `einladen` ist das gleichnamige Foto der Website, `fahrrad` entstand nur aus einer Beschreibung.

## Geräusche
Wischen, Tippen, Kamera, Glocken und Klingel entstehen im Code (`geraeusche.mjs`), ohne fremde Aufnahmen. Die Zeiten stehen dort und müssen zum Schnitt in `film.html` passen.

## Hintergrundmusik
Instrumentalstück vom Eigentümer, mit ElevenLabs erzeugt (66 Sekunden, 100 Schläge pro Minute). Die Datei liegt nicht im Repo.
Damit der Schlussakkord auf das Filmende fällt, werden zwei Takte wiederholt:
`ffmpeg -i musik.mp3 -filter_complex "[0:a]asplit[a][b];[a]atrim=0:16.249,asetpts=PTS-STARTPTS[x];[b]atrim=11.388,asetpts=PTS-STARTPTS[y];[x][y]acrossfade=d=0.06:c1=qsin:c2=qsin" musik-lang.wav`
Danach `MUSIK=musik-lang.wav node marketing/vorstellung/bauen.mjs quer --ton` und dasselbe mit `hoch`. Beim Sprechen liegt die Musik etwa 16 dB unter der Stimme.
