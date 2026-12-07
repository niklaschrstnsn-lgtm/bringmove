#!/usr/bin/env python3
"""Schneidet den BringMove-Werbespot (9:16, 1080x1920, 30 fps) aus den Manus-Clips und den App-Bildschirmen.

Eingaben (nicht im Repo): clips/clip1-problem.mp4 … clip7-angekommen.mp4, clips/app/*.png (e2e/werbevideo.config.ts)
Optional: clips/stimme-30.mp3 / clips/stimme-15.mp3 (ElevenLabs), clips/musik.mp3
Ausgabe: export/bringmove-30s.mp4, export/bringmove-15s.mp4

Start: python3 marketing/werbevideo/schnitt.py [30|15]
"""
import os, subprocess, sys, shutil
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CLIPS = os.path.join(HERE, 'clips')
OUT = os.path.join(HERE, 'export')
TMP = os.path.join(OUT, 'tmp')
LOGO = os.path.join(HERE, '..', '..', 'app', 'assets', 'images', 'brand', 'logo-full.png')
W, H, FPS = 1080, 1920, 30
BLUE, NAVY, WHITE = (19, 81, 232), (11, 31, 91), (255, 255, 255)
FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
FONT_X = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'


def font(size, display=True):
    return ImageFont.truetype(FONT_X if display else FONT, size)


def sh(*args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], check=True)


def caption(name, lines, y=300, size=76, accent=None):
    """Transparente Einblendung: weiße Karte mit abgerundeten Ecken, Text in Navy (accent = Zeilen in Blau)."""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    f = font(size)
    pad_x, pad_y, gap = 44, 30, 14
    sizes = [d.textbbox((0, 0), t, font=f) for t in lines]
    widths = [b[2] - b[0] for b in sizes]
    lh = size + 8
    bw = max(widths) + 2 * pad_x
    bh = len(lines) * lh + (len(lines) - 1) * gap + 2 * pad_y
    x0 = (W - bw) // 2
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((x0, y + 10, x0 + bw, y + bh + 10), 36, fill=(0, 0, 0, 90))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(18)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((x0, y, x0 + bw, y + bh), 36, fill=(255, 255, 255, 245))
    for i, t in enumerate(lines):
        col = BLUE if accent and i in accent else NAVY
        d.text(((W - widths[i]) // 2, y + pad_y + i * (lh + gap) - sizes[i][1] + 4), t, font=f, fill=col)
    p = os.path.join(TMP, name + '.png')
    img.save(p)
    return p


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), r, fill=255)
    im = im.convert('RGBA')
    im.putalpha(m)
    return im


def phone_frame(name, shot, lines):
    """App-Bildschirm im Handy auf blauem Verlauf, Überschrift oben (doppelte Auflösung für den Zoom)."""
    S = 2
    bg = Image.new('RGB', (W * S, H * S))
    d = ImageDraw.Draw(bg)
    for yy in range(H * S):
        t = yy / (H * S)
        d.line([(0, yy), (W * S, yy)], fill=tuple(int(BLUE[k] * (1 - t) + NAVY[k] * t) for k in range(3)))
    f = font(70 * S)
    y = 150 * S
    for t in lines:
        b = d.textbbox((0, 0), t, font=f)
        d.text(((W * S - (b[2] - b[0])) // 2, y - b[1]), t, font=f, fill=WHITE)
        y += 92 * S
    sc = Image.open(shot).convert('RGB')
    pw = 660 * S
    ph = int(sc.size[1] * pw / sc.size[0])
    sc = rounded(sc.resize((pw, ph), Image.LANCZOS), 54 * S)
    bez = 16 * S
    body = rounded(Image.new('RGB', (pw + 2 * bez, ph + 2 * bez), (12, 16, 30)), 68 * S)
    px, py = (W * S - body.size[0]) // 2, y + 40 * S
    sh_ = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh_).rounded_rectangle((px, py + 30 * S, px + body.size[0], py + body.size[1] + 30 * S), 68 * S, fill=(0, 0, 0, 120))
    bg = Image.alpha_composite(bg.convert('RGBA'), sh_.filter(ImageFilter.GaussianBlur(40)))
    bg.alpha_composite(body, (px, py))
    bg.alpha_composite(sc, (px + bez, py + bez))
    p = os.path.join(TMP, name + '.png')
    bg.convert('RGB').save(p)
    return p


def end_card(name, short=False):
    S = 2
    bg = Image.new('RGB', (W * S, H * S), WHITE)
    d = ImageDraw.Draw(bg)
    logo = Image.open(LOGO).convert('RGBA')
    lw = 820 * S
    logo = logo.resize((lw, int(logo.size[1] * lw / logo.size[0])), Image.LANCZOS)
    bg.paste(logo, ((W * S - lw) // 2, 560 * S), logo)

    def center(t, y, f, col):
        b = d.textbbox((0, 0), t, font=f)
        d.text(((W * S - (b[2] - b[0])) // 2, y - b[1]), t, font=f, fill=col)
    center('Bald in Darmstadt.', 860 * S, font(78 * S), NAVY)
    center('Jetzt auf die Warteliste:', 1010 * S, font(54 * S, False), (90, 100, 130))
    f = font(84 * S)
    b = d.textbbox((0, 0), 'bringmove.de', font=f)
    bw, bh = b[2] - b[0] + 120 * S, 170 * S
    x0, y0 = (W * S - bw) // 2, 1090 * S
    d.rounded_rectangle((x0, y0, x0 + bw, y0 + bh), bh // 2, fill=BLUE)
    d.text(((W * S - (b[2] - b[0])) // 2, y0 + (bh - (b[3] - b[1])) // 2 - b[1]), 'bringmove.de', font=f, fill=WHITE)
    p = os.path.join(TMP, name + '.png')
    bg.save(p)
    return p


def seg_clip(i, src, start, dur, captions=()):
    """captions: [(png, von, bis)] relativ zum Segment"""
    out = os.path.join(TMP, f'seg{i:02d}.mp4')
    args = ['-ss', str(start), '-t', str(dur), '-i', os.path.join(CLIPS, src)]
    for c in captions:
        args += ['-loop', '1', '-t', str(dur), '-i', c[0]]
    fc = f'[0:v]scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,eq=saturation=1.06[v0]'
    last = 'v0'
    for k, (_, a, b) in enumerate(captions, 1):
        fc += f';[{k}:v]format=rgba,fade=in:st={a}:d=0.2:alpha=1,fade=out:st={b - 0.15}:d=0.15:alpha=1[c{k}]'
        fc += f';[{last}][c{k}]overlay=0:0:enable=\'between(t,{a},{b})\'[v{k}]'
        last = f'v{k}'
    sh(*args, '-filter_complex', fc, '-map', f'[{last}]', '-an', '-t', str(dur), '-r', str(FPS),
       '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out)
    return out


def seg_still(i, png, dur, zoom=0.035):
    out = os.path.join(TMP, f'seg{i:02d}.mp4')
    n = int(dur * FPS)
    sh('-loop', '1', '-i', png, '-vf',
       f"zoompan=z='1+{zoom}*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS},setsar=1",
       '-frames:v', str(n), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out)
    return out


def build(length=30):
    os.makedirs(TMP, exist_ok=True)
    app = lambda f: os.path.join(CLIPS, 'app', f)
    # Stimme (ElevenLabs) wird in Stücke geschnitten und passend zu den Bildern gelegt: (von, bis in der Aufnahme, Einsatz im Video)
    if length == 30:
        segs = [
            ('clip', 'clip1-problem.mp4', 0.2, 4.2, [(caption('t1a', ['Sessel gekauft.']), 0.2, 1.6),
                                                      (caption('t1b', ['Aber wie kommt der', 'nach Hause?'], accent=[1]), 1.6, 4.2)]),
            ('clip', 'clip2-idee.mp4', 1.2, 2.6, [(caption('t2', ['Einfach Anfrage stellen.']), 0.2, 2.6)]),
            ('still', phone_frame('app1', app('03-uebersicht.png'), ['Was, wo, wann –', 'eintragen, fertig.']), 1.4),
            ('still', phone_frame('app2', app('07-angebote.png'), ['Geprüfte Fahrer', 'machen dir Angebote.']), 2.9),
            ('still', phone_frame('app3', app('09-bestaetigt.png'), ['Du wählst.', 'Gebucht.']), 1.8),
            ('clip', 'clip3-fahrer.mp4', 2.0, 2.0, []),
            ('clip', 'clip4-abholung.mp4', 0.2, 2.6, [(caption('t4', ['Abgeholt.']), 0.3, 2.6)]),
            ('clip', 'clip5-unterwegs.mp4', 1.8, 1.6, []),
            ('clip', 'clip6-lieferung.mp4', 1.4, 2.6, [(caption('t6', ['Gebracht.']), 0.3, 2.6)]),
            ('clip', 'clip7-angekommen.mp4', 0.4, 3.9, [(caption('t7', ['Fertig.'], y=260, size=96), 0.5, 3.9)]),
            ('still', end_card('ende'), 6.3, 0.02),
        ]
        vo = [(0.08, 1.50, 0.30), (1.70, 4.40, 1.70), (5.00, 7.55, 4.45), (7.60, 10.62, 8.25), (10.62, 12.40, 11.25),
              (12.45, 13.30, 15.15), (13.32, 14.07, 19.35), (14.08, 14.95, 22.15), (15.00, 17.25, 23.30), (17.30, 22.75, 25.80)]
    else:
        segs = [
            ('clip', 'clip1-problem.mp4', 0.4, 3.4, [(caption('s1', ['Sessel gekauft –', 'aber kein Auto, das passt?'], accent=[1]), 0.2, 3.4)]),
            ('still', phone_frame('sapp', app('07-angebote.png'), ['Geprüfte Fahrer', 'machen dir Angebote.']), 3.7),
            ('clip', 'clip4-abholung.mp4', 0.6, 1.7, [(caption('s4', ['Abgeholt.']), 0.15, 1.7)]),
            ('clip', 'clip6-lieferung.mp4', 1.6, 1.7, [(caption('s6', ['Gebracht.']), 0.15, 1.7)]),
            ('clip', 'clip7-angekommen.mp4', 0.8, 2.3, [(caption('s7', ['Fertig.'], y=260, size=96), 0.15, 2.3)]),
            ('still', end_card('ende'), 4.2, 0.02),
        ]
        vo = [(0.05, 3.30, 0.20), (3.70, 7.45, 3.50), (7.58, 8.43, 7.20), (8.45, 9.14, 8.85), (9.15, 9.98, 10.50),
              (10.05, 11.30, 11.50), (11.32, 14.76, 12.95)]
    files = []
    for i, s in enumerate(segs):
        files.append(seg_clip(i, *s[1:]) if s[0] == 'clip' else seg_still(i, *s[1:]))
    lst = os.path.join(TMP, 'list.txt')
    with open(lst, 'w') as fh:
        fh.writelines(f"file '{f}'\n" for f in files)
    video = os.path.join(TMP, f'video-{length}.mp4')
    sh('-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', video)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).decode())

    # Ton: Stimme (ab 0,3 s) + leise Musik, sonst Stille
    voice = os.path.join(CLIPS, f'stimme-{length}.mp3')
    music = os.path.join(CLIPS, 'musik.mp3')
    ins, parts = ['-i', video], []
    if os.path.exists(voice):
        n = len([x for x in ins if x == '-i'])
        ins += ['-i', voice]
        k = len(vo)
        chunks = ';'.join(f'[s{j}]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=in:d=0.03,afade=out:st={b - a - 0.05:.2f}:d=0.05,adelay={int(t * 1000)}:all=1[p{j}]' for j, (a, b, t) in enumerate(vo))
        parts.append(f'[{n}:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit={k}' + ''.join(f'[s{j}]' for j in range(k)) + ';' + chunks
                     + ';' + ''.join(f'[p{j}]' for j in range(k)) + f'amix=inputs={k}:normalize=0,volume=1.0[vo]')
    if os.path.exists(music):
        n = len([x for x in ins if x == '-i'])
        ins += ['-stream_loop', '-1', '-i', music]
        parts.append(f'[{n}:a]volume={0.16 if os.path.exists(voice) else 0.6},afade=out:st={dur - 1.5}:d=1.5[mu]')
    out = os.path.join(OUT, f'bringmove-{length}s.mp4')
    if parts:
        labels = ''.join(f'[{p.rsplit("[", 1)[1]}' for p in parts)
        fc = ';'.join(parts) + f';{labels}amix=inputs={len(parts)}:normalize=0,alimiter=limit=0.95[a]'
        sh(*ins, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', str(dur), '-movflags', '+faststart', out)
    else:
        sh('-i', video, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', out)
    print(f'{out}  ({dur:.1f} s)')


if __name__ == '__main__':
    for n in (sys.argv[1:] or ['30', '15']):
        build(int(n))
    shutil.rmtree(TMP, ignore_errors=True)
