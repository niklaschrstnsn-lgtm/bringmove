#!/usr/bin/env python3
"""Marktplatz-Spot mit Sprecherstimme (9:16 und 16:9, 24 s), gleiche Technik wie spot2.py.
Start: python3 marketing/werbevideo/marktplatz_stimme.py <bildschirm-ordner> <stimme.mp3>
       → export/bringmove-marktplatz.mp4 und -quer.mp4

Im Ordner liegen markt.png, inserat.png, angebote.png und form.png (Handy-Bildschirme 1170x2532, aus der
Vorführ-App). Die Zeiten passen zur Aufnahme vom 01.01.2027 (ElevenLabs, Stimme „Jessica“), Text:
  Das Sofa ist perfekt. | Aber wie kommt es zu dir? | Bei BringMove findest du es im Marktplatz, |
  und die Lieferung fragst du gleich mit an. | Kuriere aus deiner Region machen dir ein Angebot, du wählst aus. |
  Und was du nicht mehr brauchst, stellst du kostenlos ein. | BringMove. Menschen verbinden. Dinge bewegen.
Bei einer neuen Aufnahme die Dauern an die Sprechpausen anpassen."""
import os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter
import spot2 as s
import stimme

screens, voice = sys.argv[1], sys.argv[2]
IMG = os.path.join(s.ROOT, 'website', 'src', 'assets', 'img')
W, H, FPS = s.W, s.H, s.FPS

s.SHOTS = screens
s.NAME = 'bringmove-marktplatz'
s.NOTE = 'Beispielansicht'
s.END = ('Menschen verbinden.', 'Dinge bewegen.', 'bringmove.de')


def sofa_card():
    """Angebot als große Karte: Foto, Titel, Preis"""
    bg = Image.new('RGB', (W, H), (234, 241, 253)).convert('RGBA')
    photo = Image.open(os.path.join(IMG, 'kategorien', 'k-sofa.webp')).convert('RGB').resize((920, 690), Image.LANCZOS)
    card = (60, 560, 1020, 1530)
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((card[0], card[1] + 24, card[2], card[3] + 24), 44, fill=(11, 31, 91, 60))
    bg.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(36)))
    ImageDraw.Draw(bg).rounded_rectangle(card, 44, fill=s.WHITE)
    bg.alpha_composite(s.rounded(photo, 30), (80, 580))
    d = ImageDraw.Draw(bg)
    d.text((100, 1312), 'Schlafsofa in Grau', font=s.font(68), fill=s.NAVY)
    d.text((100, 1420), '120 € VB', font=s.font(62), fill=s.BRIGHT)
    return bg.convert('RGB')


def door_photo():
    """Zwei Leute tragen ein Sofa zur Tür, formatfüllend"""
    im = Image.open(os.path.join(IMG, 'photos', 'sofa-tragen-768.webp')).convert('RGB')
    k = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))


def shot(name, head, at):
    return (name + '.png', '', head, at, None)


# (Art, Dauer, Bild oder Bildschirme, Einblendungen)
PARTS = [
    ('still', 2.2, sofa_card, [(['Das Sofa', 'ist perfekt.'], 1, 0.15, 2.2)]),
    ('still', 1.9, sofa_card, [(['Aber wie kommt', 'es zu dir?'], 1, 0.0, 1.9)]),
    ('app', 7.7, [('markt.png', '1', ['Im Marktplatz', 'finden'], 0.0, None),
                  ('inserat.png', '2', ['Lieferung', 'gleich dazu'], 2.4, None),
                  ('angebote.png', '3', ['Du wählst', 'deinen Kurier'], 4.9, None)], []),
    ('still', 2.1, door_photo, [(['Gebracht.'], 0, 0.1, 2.1)]),
    ('app', 4.7, [('form.png', '4', ['Kostenlos', 'einstellen'], 0.0, (0.5, 0.884, 3.0))], []),
    ('end', 5.4, None, []),
]
TOTAL = sum(p[1] for p in PARTS)

# Musik und Geräusche rechnen mit diesem Zeitplan
s.PLAN = [('app' if k == 'app' else 'end' if k == 'end' else 'clip', d, None, c) for k, d, _, c in PARTS]
s.APP = [shot('markt', [''], 0.0)]
stimme.use_voice(voice, 0.4)

os.makedirs(s.OUT, exist_ok=True)
silent = os.path.join(s.OUT, 'tmp-markt.mp4')
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                        '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', silent], stdin=subprocess.PIPE)
end_bg = os.path.join(s.OUT, 'tmp-end.png')
for kind, dur, src, caps in PARTS:
    n = int(round(dur * FPS))
    if kind == 'still':
        base = src()
        made = {tuple(c[0]): s.caption_img(c[0], c[1]) for c in caps}
        for i in range(n):
            t = i / FPS
            fr = s.zoom(base, 1.0 + 0.06 * t / dur + 0.07 * (1 - s.ease_out(t / 0.22)), 0.5, 0.5)
            for lines, _, a, b in caps:
                fr = s.put_caption(fr, made[tuple(lines)], t, a, b)
            enc.stdin.write(fr.tobytes())
    elif kind == 'app':
        s.APP = src
        assets = s.app_assets()
        for i in range(n):
            enc.stdin.write(s.app_frame(i / FPS, assets).tobytes())
    else:
        door_photo().save(end_bg)
        ending = s.end_assets(end_bg, 0)
        # beide Hälften des Slogans gleich groß setzen
        _, (logo, first, second, button) = ending
        text, f = s.END[1], s.font(86)
        d = ImageDraw.Draw(first[0].copy())
        line = Image.new('RGBA', (int(d.textlength(text, font=f)) + 8, first[0].height + 24), (0, 0, 0, 0))
        ImageDraw.Draw(line).text((4, 0), text, font=f, fill=s.NAVY)
        ending = (ending[0], [logo, first, (line, 985, second[2]), (button[0], 1130, button[2])])
        for i in range(n):
            enc.stdin.write(s.end_frame(i / FPS, ending).tobytes())
enc.stdin.close(); enc.wait()

wav = os.path.join(s.OUT, 'tmp-markt.wav')
s.APP = [shot('markt', [''], 0.0)]
s.write_wav(wav, s.music(TOTAL) + s.sfx(TOTAL) * 0.8)
out = os.path.join(s.OUT, s.NAME + '.mp4')
s.sh('-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
     '-af', 'loudnorm=I=-14:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.75:level=disabled', '-shortest', '-movflags', '+faststart', out)
# Querformat: Hochformat mittig vor weichgezeichnetem Hintergrund
s.sh('-i', out, '-filter_complex', '[0:v]split[a][b];[a]scale=1920:-2,crop=1920:1080,boxblur=40:2[bg];[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:0[v]',
     '-map', '[v]', '-map', '0:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart',
     os.path.join(s.OUT, s.NAME + '-quer.mp4'))
for f in (silent, wav, end_bg):
    os.remove(f)
print('fertig', out, TOTAL)
