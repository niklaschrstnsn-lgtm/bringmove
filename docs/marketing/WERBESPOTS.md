# BringMove – Werbespots (Übergabe an den Video-Chat)

Stand 05.12.2026, vom Feature-Chat. **Auftrag des Eigentümers:** zwei Werbespots im TV-Stil (echte Menschen, kleine Geschichte) – einer für **Kunden**, einer für **Fahrer** – mit **Higgsfield** (in neuen Chats als Connector verbunden). Hochkant **9:16**, je ca. **30 Sekunden**, für Reels/TikTok/Shorts.

Vorher gab es zwei Spots aus App-Bildschirmen (Text-Pop-ups, Musik) – **dem Eigentümer gefielen sie nicht** („will Werbung wie im Fernsehen“). Diese Version nicht wiederholen.

## Regeln
- **Kosten:** Higgsfield-Generierungen kosten Credits. Vor jeder Generierung Kosten nennen und auf das ausdrückliche Okay warten. Der Eigentümer möchte möglichst **kostenlos** (Gratis-/Test-Credits).
- **Keine Versprechen**, die nicht stimmen: keine festen Verdienstbeträge, nicht „keine Gebühren“ (es gibt eine Servicepauschale von 2 € im Endpreis). „Endpreis vorher sichtbar“ / „Festpreis“ sind ok. „Jetzt in Darmstadt“ erst, wenn die App live ist – sonst „Bald in Darmstadt“.
- **Kein Logo/Text von der KI erzeugen lassen** (wird falsch geschrieben) – Logo, Slogan und bringmove.de kommen im Schnitt dazu (`app/assets/images/brand/logo-glow.png`, `logo-full.png`, Farben Blau `#1546E8`, Navy `#0B1F5B`, Schrift Inter aus `app/node_modules/@expo-google-fonts/inter`).
- Personen: nur KI-generierte oder solche mit Einwilligung, keine Prominenten.

## Spot 1 – Kunden: „Gekauft. Und jetzt?“
Szenen (je 5 s, 9:16, ohne Text im Bild):

**K1** `Cinematic TV commercial, vertical 9:16. Cozy modern German apartment living room, warm evening light. A woman in her late 20s with shoulder-length brown hair, wearing a mustard yellow sweater, sits on a sofa, scrolling on her smartphone, then her face lights up with excitement and she whispers "yes!". Shallow depth of field, soft film look.`

**K2** `Cinematic TV commercial, vertical 9:16. The same woman in her late 20s with shoulder-length brown hair and mustard yellow sweater stands at a window, looking down at a tiny red city car parked on the street, then looks back at her phone with a funny worried face. Light comedic tone, warm colors.`

**K3** `Cinematic TV commercial, vertical 9:16. A friendly delivery driver in his 30s with short dark hair, wearing a navy blue t-shirt, drives a clean white compact van through a sunny German city street with old buildings and trees. Camera tracking from the side, golden hour, smooth motion.`

**K4** `Cinematic TV commercial, vertical 9:16. In front of an apartment building, the same driver in his 30s with short dark hair and navy blue t-shirt types a code on his smartphone while an older man hands over a grey armchair; both smile and give a thumbs up. Bright daylight, natural look.`

**K5** `Cinematic TV commercial, vertical 9:16. The driver in a navy blue t-shirt carefully carries a grey armchair up to an apartment door; the door opens and the woman with shoulder-length brown hair and mustard yellow sweater happily welcomes him. Warm hallway light.`

**K6** `Cinematic TV commercial, vertical 9:16. The woman with shoulder-length brown hair and mustard yellow sweater happily drops herself into the new grey armchair in her cozy living room, smiling and relaxing, slow motion, warm evening light, end shot of a commercial.`

Sprechertext (Eigentümer erzeugt ihn in ElevenLabs und schickt die MP3):
> Der perfekte Sessel. Nur sechzig Euro. Gekauft! … Und jetzt? Mit BringMove kommen geprüfte Fahrer aus Darmstadt und bringen es dir nach Hause. Sicher übergeben – mit Code. BringMove. Du kaufst etwas – wir bringen es zu dir.

## Spot 2 – Fahrer: „Dein Auto kann mehr“
**F1** `Cinematic TV commercial, vertical 9:16. Saturday morning in a German suburban street. A man in his mid-30s with a short beard, wearing a grey hoodie, washes his white compact van with a sponge. His smartphone on the van roof buzzes; he looks at it and smiles. Sunny, fresh morning light.`

**F2** `Cinematic TV commercial, vertical 9:16. Close-up: the same man in his mid-30s with a short beard and grey hoodie taps on his smartphone, nods confidently, throws the sponge into a bucket and grabs his car keys. Energetic, shallow depth of field.`

**F3** `Cinematic TV commercial, vertical 9:16. The man with a short beard and grey hoodie and a young woman helper carry a wooden chest of drawers out of a house and load it into the white compact van. Teamwork, smiling, bright daylight, dynamic handheld camera.`

**F4** `Cinematic TV commercial, vertical 9:16. The white compact van drives through a German city center with historic buildings and green trees, camera following from behind, sunny afternoon, smooth cinematic motion.`

**F5** `Cinematic TV commercial, vertical 9:16. At a front door, the man with a short beard and grey hoodie hands over the chest of drawers; a happy elderly woman thanks him and shakes his hand. Warm, friendly, natural light.`

**F6** `Cinematic TV commercial, vertical 9:16. Evening in a German beer garden with string lights. The man with a short beard and grey hoodie sits with friends, looks at his phone, smiles and raises his glass in a toast. Warm golden light, joyful mood, end shot of a commercial.`

Sprechertext:
> Samstagmorgen. Neuer Auftrag in deiner Nähe. Kommode, zwei Komma drei Kilometer. Dein Preis: fünfundzwanzig Euro. Angenommen. Laden, fahren, übergeben – fünf Sterne. Und am Abend? Gönn dir was. Dein Auto. Deine Zeit. Dein Preis. Jetzt Fahrer werden auf bringmove.de.

## Schnitt (alles lokal, kostenlos)
Werkzeuge in `docs/marketing/werkzeug/` (aus den ersten Spots, als Vorlage):
- `music.py` – erzeugt lizenzfreie Hintergrundmusik (118 BPM) und Effekte (Whoosh, Pop, Ding) mit numpy.
- `render.py` / `render_driver.py` – Bild-Renderer (PIL → ffmpeg, 1080×1920, 30 fps); Szenenzeiten passend zu den Satzgrenzen der Sprachaufnahme (`ffmpeg -af silencedetect=noise=-30dB:d=0.18`).
- `mix.sh` / `mix_driver.sh` – Ton: Stimme vorne, Musik per `sidechaincompress` darunter (ca. 13 dB leiser), Effekte ca. 10 dB unter der Stimme (**Eigentümer fand laute Effekte schlecht**), `loudnorm -14 LUFS`.
- Für die TV-Spots: Higgsfield-Clips in Satz-Reihenfolge schneiden (ffmpeg `xfade` kurze Überblendungen), Clip-Ton stumm, Stimme + Musik + dezente Effekte, Endkarte mit Logo/Slogan/bringmove.de (Endkarte-Code in `render.py`, Zweig `t >= END['t0']`).
- Achtung: unterschiedliche ElevenLabs-Stimmen haben unterschiedliche Lautstärke – vorher messen (`volumedetect`) und angleichen.

## Stand 05.12.2026 abends – TV-Fassung
- Szenen kamen von **Grok** (Eigentümer erzeugt sie selbst und lädt sie hoch); Transporter-Szenen bewusst weggelassen (Eigentümer will Privat-Kombi).
- `werkzeug/render_tv.py` + `kunden.json` / `fahrer.json`: Filmszenen mit Zoom und Film-Look, schwebende App-Einblendungen über der unscharfen Szene mit Finger-Tipp, Untertitel, Zoom-Überblendungen, Endkarte. Aufruf: `python render_tv.py kunden.json bild.mp4` (braucht opencv-python-headless, numpy, pillow), danach `mix_k.sh` / `mix_f.sh` für den Ton.
- `werkzeug/screen.py`: setzt einen echten App-Screenshot auf einen schwarzen Handy-Bildschirm im Grok-Clip (Finger bleiben davor).
- Offen: Grok-Clips mit silbernem Kombi (Fahrt, Einladen) und neue Sprechertexte im TV-Stil.

## Material für die nächste Sitzung (`docs/marketing/material/`)
- `grok/` – Grok-Szenen (9:16, 720×1280): `kunden-30s.mp4` (6 Szenen à ~5 s: Frau mit Handy · Fenster/roter Fiat · Transporter fährt **(nicht nutzen)** · Übergabe Sessel draußen · Sessel ins Treppenhaus · Frau im Sessel), `fahrer-30s.mp4` (Auto waschen **(Transporter, nicht nutzen)** · Nahaufnahme Handy · Kommode in Transporter **(nicht nutzen)** · Transporter fährt **(nicht nutzen)** · Übergabe Kommode · Biergarten), `clip1–5.mp4` (je 5 s: Biergarten mit Handy · hält Handy mit schwarzem Bildschirm in die Kamera · Transporter waschen **(nicht nutzen)** · Frau am Fenster mit Handy · Frau auf Sofa freut sich), `clip2-mit-app.mp4` (clip2 mit echter App auf dem Bildschirm, per `werkzeug/screen.py`).
- `stimmen/` – `kunden-chris.mp3` (33,6 s), `fahrer-helmut.mp3` (30,4 s, lauter aufgenommen → vor dem Mischen angleichen). Satztexte: siehe Skripte in der ersten Fassung (App-orientiert).
- `app-bilder/` – echte App-Screenshots 1170×2532.
- `audio/` – Effekte (Whoosh, Pop, Ding); Musik mit `werkzeug/music.py` neu erzeugen.
- Bisherige beste Fassung (Feature-Chat): Renderer `werkzeug/render_tv.py` mit `kunden.json`/`fahrer.json` – Pfade darin zeigen noch auf `/tmp/...` und müssen angepasst werden.
- Feedback des Eigentümers: TV-Werbung mit echten Menschen statt App-Diashow, Effekte leise, **kein Transporter** (Privat-Kombi), realistisch, Deutschland.

## Stand 06.12.2026 – Fassung „Fable“ (TV-Look)
Werkzeuge in `werkzeug/` (Pfade relativ zum Repo, laufen direkt):
- `render_spot.py` + `kunden_fable.json` / `fahrer_fable.json` – Schnittliste (Szene, Einstieg, Tempo, Kamerafahrt), Farblook (LUT, Vignette, Korn, Schärfe), Hochskalierung 720p → 1080×1920 bei 24 fps, Bauchbinden mit blauem Balken, App-Einblendung als Handy über der weiterlaufenden, unscharf gezogenen Szene, weißer Packshot mit `logo-full.png`, Slogan, bringmove.de und „Bald in Darmstadt“. Probebilder: `python render_spot.py kunden_fable.json ordner still 5 12 30`.
- `score.py` – eigene Musik (Klavier, Flächen, weicher Beat, Schlussakkord genau auf dem Packshot).
- `mix_spot.py` – Stimme -16 LUFS vorn, Musik ca. 14 dB darunter, Effekte ca. 11 dB darunter, Endmaster -14 LUFS / -1,5 dBTP, Video unter 25 MB.
- Ablauf: `python render_spot.py kunden_fable.json bild.mp4` → `python mix_spot.py kunden_fable.json bild.mp4 spot.mp4 arbeitsordner` (venv mit opencv-python-headless, numpy, pillow).
- Bewusst weggelassen: Transporter-Szenen, „Jetzt in Darmstadt“ (letzter Satz der Kunden-Stimme abgeschnitten), Kundenansicht des Festpreis-Angebots (App-Text „ohne weitere Gebühren“ widerspricht der Servicepauschale – in der App prüfen).
