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


def end_seg(i, dur, bg_clip, at):
    """Schluss: unscharfes letztes Bild als Hintergrund, Logo, Text und Knopf blenden nacheinander ein."""
    S = 1
    frame = os.path.join(TMP, 'endbg.png')
    sh('-ss', str(at), '-i', os.path.join(CLIPS, bg_clip), '-frames:v', '1', '-vf', f'scale={W}:{H}', frame)
    bg = Image.open(frame).convert('RGB').filter(ImageFilter.GaussianBlur(28))
    bg = Image.blend(bg, Image.new('RGB', bg.size, WHITE), 0.80)
    bgp = os.path.join(TMP, 'endbg2.png'); bg.save(bgp)
    def layer(name, draw):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); draw(ImageDraw.Draw(im), im)
        q = os.path.join(TMP, name + '.png'); im.save(q); return q
    def center(d, t, y, f, col):
        b = d.textbbox((0, 0), t, font=f); d.text(((W - (b[2] - b[0])) // 2, y - b[1]), t, font=f, fill=col)
    def logo(d, im):
        lg = Image.open(LOGO).convert('RGBA'); lw = 820
        lg = lg.resize((lw, int(lg.size[1] * lw / lg.size[0])), Image.LANCZOS); im.alpha_composite(lg, ((W - lw) // 2, 600))
    def btn(d, im):
        f = font(84); b = d.textbbox((0, 0), 'bringmove.de', font=f)
        bw, bh = b[2] - b[0] + 120, 170; x0, y0 = (W - bw) // 2, 1110
        sh_ = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(sh_).rounded_rectangle((x0, y0 + 16, x0 + bw, y0 + bh + 16), bh // 2, fill=(19, 81, 232, 110))
        im.alpha_composite(sh_.filter(ImageFilter.GaussianBlur(22)))
        d = ImageDraw.Draw(im); d.rounded_rectangle((x0, y0, x0 + bw, y0 + bh), bh // 2, fill=BLUE)
        d.text(((W - (b[2] - b[0])) // 2, y0 + (bh - (b[3] - b[1])) // 2 - b[1]), 'bringmove.de', font=f, fill=WHITE)
    layers = [(layer('e1', logo), 0.05), (layer('e2', lambda d, im: center(d, 'Bald in Darmstadt.', 880, font(80), NAVY)), 0.45),
              (layer('e3', lambda d, im: center(d, 'Jetzt auf die Warteliste:', 1030, font(54, False), (70, 82, 120))), 0.9),
              (layer('e4', btn), 1.25)]
    out = os.path.join(TMP, f'seg{i:02d}.mp4')
    args = ['-loop', '1', '-t', str(dur), '-i', bgp]
    for q, _ in layers:
        args += ['-loop', '1', '-t', str(dur), '-i', q]
    fc, last = f'[0:v]fps={FPS},format=yuv420p[b0]', 'b0'
    for k, (_, t0) in enumerate(layers, 1):
        fc += f";[{k}:v]format=rgba,fade=in:st={t0}:d=0.35:alpha=1[l{k}];[{last}][l{k}]overlay=0:'if(lt(t,{t0}),30,30-30*min(1,(t-{t0})/0.35))'[b{k}]"
        last = f'b{k}'
    sh(*args, '-filter_complex', fc, '-map', f'[{last}]', '-t', str(dur), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out)
    return out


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


def sfx(name):
    """Kleine Geräusche, selbst erzeugt: tap (Antippen), ding (neues Angebot), whoosh (Übergang)."""
    p = os.path.join(TMP, name + '.wav')
    src = {
        'tap': 'sine=f=1050:d=0.07,afade=t=out:st=0:d=0.07,volume=0.5',
        'ding': 'sine=f=1318:d=0.6[a];sine=f=1976:d=0.6[b];[a][b]amix=inputs=2,afade=t=out:st=0.01:d=0.59:curve=exp,volume=0.9',
        'whoosh': 'anoisesrc=d=0.5:c=pink:a=0.6,highpass=f=600,lowpass=f=5000,afade=t=in:d=0.28:curve=qsin,afade=t=out:st=0.28:d=0.22,volume=0.35',
    }[name]
    if ';' in src:
        sh('-filter_complex', src, '-ac', '2', '-ar', '48000', p)
    else:
        sh('-f', 'lavfi', '-i', src, '-ac', '2', '-ar', '48000', p)
    return p


SOUND_FROM = {'clip3-fahrer.mp4': ('clip5-unterwegs.mp4', 0.0)}


def build(length=30):
    os.makedirs(TMP, exist_ok=True)
    app = lambda f: os.path.join(CLIPS, 'app', f)
    # segs: Bild-Reihenfolge. vo: Stimme in Stücken (von, bis in der Aufnahme, Einsatz im Video) – Pausen kurz halten.
    # fx: Geräusche (Name, Zeitpunkt). Original-Ton der Clips (Motor, Straße, Sessel) läuft leise mit.
    if length == 30:
        segs = [
            ('clip', 'clip1-problem.mp4', 0.2, 4.6, [(caption('t1a', ['Sessel gekauft.']), 0.2, 1.75),
                                                      (caption('t1b', ['Aber wie kommt der', 'nach Hause?'], accent=[1]), 1.75, 4.6)]),
            ('clip', 'clip2-idee.mp4', 1.4, 1.6, [(caption('t2', ['Einfach Anfrage stellen.']), 0.15, 1.6)]),
            ('still', phone_frame('app1', app('03-uebersicht.png'), ['Was, wo, wann –', 'eintragen, fertig.']), 1.2),
            ('still', phone_frame('app2', app('07-angebote.png'), ['Geprüfte Fahrer', 'machen dir Angebote.']), 3.1),
            ('still', phone_frame('app3', app('09-bestaetigt.png'), ['Du wählst.', 'Gebucht.']), 1.8),
            ('clip', 'clip3-fahrer.mp4', 2.2, 1.6, []),
            ('clip', 'clip4-abholung.mp4', 0.3, 1.4, [(caption('t4', ['Abgeholt.']), 0.1, 1.4)]),
            ('clip', 'clip5-unterwegs.mp4', 1.8, 1.0, []),
            ('clip', 'clip6-lieferung.mp4', 1.6, 1.4, [(caption('t6', ['Gebracht.']), 0.1, 1.4)]),
            ('clip', 'clip7-angekommen.mp4', 0.4, 3.4, [(caption('t7', ['Fertig.'], y=260, size=96), 0.1, 3.4)]),
            ('end', 6.0, 'clip7-angekommen.mp4', 3.6),
        ]
        vo = [(0.08, 1.50, 0.30), (1.70, 4.40, 1.75), (5.00, 7.55, 4.75), (7.60, 10.62, 7.45), (10.62, 12.40, 10.50),
              (12.45, 13.30, 13.85), (13.32, 14.07, 16.25), (14.08, 14.95, 17.70), (15.00, 17.25, 18.85), (17.30, 22.75, 21.35)]
        fx = [('whoosh', 4.45), ('tap', 5.6), ('whoosh', 6.05), ('ding', 7.45), ('tap', 10.4), ('ding', 10.6), ('whoosh', 20.9)]
    else:
        segs = [
            ('clip', 'clip1-problem.mp4', 0.4, 3.5, [(caption('s1', ['Sessel gekauft –', 'aber kein Auto, das passt?'], accent=[1]), 0.2, 3.5)]),
            ('still', phone_frame('sapp', app('07-angebote.png'), ['Geprüfte Fahrer', 'machen dir Angebote.']), 3.8),
            ('clip', 'clip4-abholung.mp4', 0.6, 1.1, [(caption('s4', ['Abgeholt.']), 0.05, 1.1)]),
            ('clip', 'clip6-lieferung.mp4', 1.6, 1.0, [(caption('s6', ['Gebracht.']), 0.05, 1.0)]),
            ('clip', 'clip7-angekommen.mp4', 0.8, 2.2, [(caption('s7', ['Fertig.'], y=260, size=96), 0.05, 2.2)]),
            ('end', 4.2, 'clip7-angekommen.mp4', 2.9),
        ]
        vo = [(0.05, 3.30, 0.20), (3.70, 7.45, 3.55), (7.58, 8.43, 7.35), (8.45, 9.14, 8.45), (9.15, 9.98, 9.45),
              (10.05, 11.30, 10.40), (11.32, 14.76, 11.80)]
        fx = [('whoosh', 3.35), ('ding', 3.55), ('whoosh', 11.45)]

    files, starts, t = [], [], 0.0
    for i, s in enumerate(segs):
        starts.append(t)
        files.append(seg_clip(i, *s[1:]) if s[0] == 'clip' else end_seg(i, *s[1:]) if s[0] == 'end' else seg_still(i, *s[1:]))
        t += s[3] if s[0] == 'clip' else s[1] if s[0] == 'end' else s[2]
    lst = os.path.join(TMP, 'list.txt')
    with open(lst, 'w') as fh:
        fh.writelines(f"file '{f}'\n" for f in files)
    video = os.path.join(TMP, f'video-{length}.mp4')
    sh('-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', video)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).decode())

    ins, parts, labels = ['-i', video], [], []
    def add(args):
        n = ins.count('-i')
        ins.extend(args)
        return n
    A = 'aformat=sample_rates=48000:channel_layouts=stereo'
    # Stimme
    voice = os.path.join(CLIPS, f'stimme-{length}.mp3')
    if os.path.exists(voice):
        n, k = add(['-i', voice]), len(vo)
        parts.append(f'[{n}:a]{A},asplit={k}' + ''.join(f'[s{j}]' for j in range(k)) + ';' + ';'.join(
            f'[s{j}]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=in:d=0.03,afade=out:st={b - a - 0.05:.2f}:d=0.05,adelay={int(t * 1000)}:all=1[p{j}]'
            for j, (a, b, t) in enumerate(vo)) + ';' + ''.join(f'[p{j}]' for j in range(k)) + f'amix=inputs={k}:normalize=0[vo]')
        labels.append('vo')
    # Original-Ton der Clips (nur wo vorhanden)
    for i, s in enumerate(segs):
        if s[0] != 'clip':
            continue
        src, ss = os.path.join(CLIPS, s[1]), s[2]
        if s[1] in SOUND_FROM:  # Clip ohne Ton: Straßen-/Motorgeräusch aus einem anderen Clip
            src, ss = os.path.join(CLIPS, SOUND_FROM[s[1]][0]), SOUND_FROM[s[1]][1]
        if not subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', src]).strip():
            continue
        n = add(['-ss', str(ss), '-t', str(s[3]), '-i', src])
        parts.append(f'[{n}:a]{A},afade=in:d=0.08,afade=out:st={s[3] - 0.12:.2f}:d=0.12,volume=0.45,adelay={int(starts[i] * 1000)}:all=1[o{i}]')
        labels.append(f'o{i}')
    # Geräusche
    for j, (name, at) in enumerate(fx):
        n = add(['-i', sfx(name)])
        parts.append(f'[{n}:a]{A},adelay={int(at * 1000)}:all=1[f{j}]')
        labels.append(f'f{j}')
    # Musik (leise unter der Stimme, am Ende ausblenden)
    music = os.path.join(CLIPS, f'musik-{length}.mp3')
    music = music if os.path.exists(music) else os.path.join(CLIPS, 'musik.mp3')
    if os.path.exists(music):
        n = add(['-stream_loop', '-1', '-i', music])
        mu = f'[{n}:a]{A},atrim=0:{dur},volume={0.34 if 'vo' in labels else 0.7},afade=in:d=0.3,afade=out:st={dur - 1.6:.2f}:d=1.6'
        if 'vo' in labels:  # Musik duckt sich unter die Stimme
            parts[0] = parts[0].replace('[vo]', ',asplit=2[vo][vokey]')
            mu += '[mraw];[mraw][vokey]sidechaincompress=threshold=0.02:ratio=5:attack=25:release=400:makeup=1'
        parts.append(mu + '[mu]')
        labels.append('mu')
    out = os.path.join(OUT, f'bringmove-{length}s.mp4')
    fc = ';'.join(parts) + ';' + ''.join(f'[{l}]' for l in labels) + f'amix=inputs={len(labels)}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad[a]'
    sh(*ins, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', str(dur), '-movflags', '+faststart', out)
    print(f'{out}  ({dur:.1f} s)')


if __name__ == '__main__':
    for n in (sys.argv[1:] or ['30', '15']):
        build(int(n))
    shutil.rmtree(TMP, ignore_errors=True)
