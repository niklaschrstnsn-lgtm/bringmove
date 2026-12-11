#!/usr/bin/env python3
"""BringMove-Werbespot 2 (9:16, 1080x1920, 30 fps, ca. 24 s) aus einem KI-Clip + echten App-Bildschirmen.

Eingaben (nicht im Repo):
  - KI-Clip (Sofa-Geschichte, 30 s, ohne Ton) als Argument
  - App-Bildschirme aus marketing/screenshots/ (cd e2e && npx playwright test -c werbung.config.ts)
Ausgabe: marketing/werbevideo/export/bringmove-sofa.mp4 (mit Musik) und bringmove-sofa-ohne-musik.mp4 (nur Geräusche,
         für Instagram/TikTok-Musik). Musik und Geräusche werden hier selbst erzeugt (keine fremden Rechte).

Start: python3 marketing/werbevideo/spot2.py <clip.mp4>
"""
import os, subprocess, sys, math, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
SHOTS = os.path.join(ROOT, 'marketing', 'screenshots')
OUT = os.path.join(HERE, 'export')
LOGO = os.path.join(ROOT, 'app', 'assets', 'images', 'brand', 'logo-full.png')
F_BOLD = os.path.join(ROOT, 'app', 'node_modules', '@expo-google-fonts', 'bricolage-grotesque', '700Bold', 'BricolageGrotesque_700Bold.ttf')
F_TEXT = os.path.join(ROOT, 'app', 'node_modules', '@expo-google-fonts', 'instrument-sans', '600SemiBold', 'InstrumentSans_600SemiBold.ttf')
W, H, FPS = 1080, 1920, 30
BPM = 120
BLUE, BRIGHT, NAVY, WHITE = (30, 64, 175), (37, 99, 235), (11, 31, 91), (255, 255, 255)

font = lambda size, bold=True: ImageFont.truetype(F_BOLD if bold else F_TEXT, size)
ease_out = lambda t: 1 - (1 - min(max(t, 0), 1)) ** 3
ease_back = lambda t: (lambda t: 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2)(min(max(t, 0), 1))

# ---------- Zeitplan (Schnitte auf den Takt: 1 Schlag = 0,5 s) ----------
# (Art, Dauer, Quelle ab s, Einblendungen [(Zeilen, Akzentzeile, von, bis)])
PLAN = [
    ('clip', 2.5, 0.3, [(['Neues Sofa', 'gefunden?'], 1, 0.15, 2.5)]),
    ('clip', 2.0, 4.5, [(['Aber wie kommt es', 'nach Hause?'], 1, 0.0, 2.0)]),
    ('app', 5.5, None, []),
    ('clip', 1.5, 13.4, [(['Geprüfte Fahrer', 'aus Darmstadt'], 1, 0.1, 1.5)]),
    ('clip', 2.0, 14.9, [(['Abgeholt.'], 0, 0.1, 2.0)]),
    ('clip', 1.0, 18.75, []),
    ('clip', 2.0, 21.2, [(['Gebracht.'], 0, 0.1, 2.0)]),
    ('clip', 2.0, 23.4, [(['Fertig.'], 0, 0.1, 2.0)]),
    ('end', 5.5, 25.0, []),
]
END = ('Bald in Darmstadt.', 'Jetzt auf die Warteliste:', 'bringmove.de')  # Schlussbild
NAME = 'bringmove-sofa'  # Dateiname der Ausgabe
NOTE = None  # kleiner Hinweis über dem Handy, z. B. 'Beispielansicht'
APP = [  # Bildschirm, Schritt, Überschrift, ab (s im App-Teil), Tipp (x, y relativ, Zeitpunkt)
    ('02-anfrage.png', '1', ['Foto machen,', 'Anfrage stellen'], 0.0, None),
    ('03-angebote.png', '2', ['Fahrer schicken', 'dir Angebote'], 1.5, (0.5, 0.525, 3.6)),
    ('04-buchen.png', '3', ['Du wählst –', 'fertig gebucht'], 4.0, (0.5, 0.878, 5.05)),
]


def sh(*a):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)


def frames(src, start, dur):
    """Bilder eines Clip-Ausschnitts (30 fps, 1080x1920, leicht kräftigere Farben)"""
    n = int(round(dur * FPS))
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(start), '-i', src, '-t', str(dur + 0.2), '-vf',
                          f'fps={FPS},scale={W}:{H}:flags=lanczos,eq=contrast=1.04:saturation=1.12', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         stdout=subprocess.PIPE)
    last = None
    for _ in range(n):
        b = p.stdout.read(W * H * 3)
        if len(b) == W * H * 3:
            last = Image.frombuffer('RGB', (W, H), b)
        yield last
    p.stdout.close(); p.wait()


def zoom(im, z, cx=0.5, cy=0.5):
    if abs(z - 1) < 1e-3:
        return im
    w, h = W / z, H / z
    x0, y0 = (W - w) * cx, (H - h) * cy
    return im.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + w, y0 + h))


# ---------- Einblendungen ----------
def caption_img(lines, accent):
    """Zeilen als Markierungs-Balken: weiß mit Navy-Schrift, Akzentzeile blau mit weißer Schrift"""
    f = font(88)
    img = Image.new('RGBA', (W, 400), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    y = 20
    for i, t in enumerate(lines):
        b = d.textbbox((0, 0), t, font=f)
        tw, th = b[2] - b[0], 92
        x = (W - tw) // 2
        box = (x - 34, y, x + tw + 34, y + th + 34)
        sh_ = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh_).rounded_rectangle((box[0], box[1] + 10, box[2], box[3] + 10), 26, fill=(0, 0, 0, 70))
        img.alpha_composite(sh_.filter(ImageFilter.GaussianBlur(14)))
        d = ImageDraw.Draw(img)
        acc = i == accent
        d.rounded_rectangle(box, 26, fill=BRIGHT if acc else WHITE)
        d.text((x, y + 17 - b[1] + 2), t, font=f, fill=WHITE if acc else NAVY)
        y += th + 34 + 12
    return img.crop((0, 0, W, y + 20))


def put_caption(frame, cap, t, a, b, y=250):
    """Pop-Animation: wächst kurz über, blendet am Ende aus"""
    if not (a <= t < b):
        return frame
    k = (t - a) / 0.28
    s = 0.6 + 0.4 * ease_back(k) if k < 1 else 1.0
    alpha = min(1, k * 2.5) * (min(1, (b - t) / 0.12) if b - t < 0.12 else 1)
    im = cap if s == 1 else cap.resize((max(1, int(cap.width * s)), max(1, int(cap.height * s))), Image.BILINEAR)
    if alpha < 1:
        im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v: int(v * alpha)))
    out = frame.convert('RGBA')
    out.alpha_composite(im, ((W - im.width) // 2, y + (cap.height - im.height) // 2))
    return out.convert('RGB')


# ---------- App-Teil ----------
def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), r, fill=255)
    im = im.convert('RGBA'); im.putalpha(m); return im


def app_assets():
    bg = Image.new('RGB', (W, H))
    a = np.linspace(0, 1, H)[:, None, None]
    top, bot = np.array(BRIGHT, float), np.array(NAVY, float)
    bg = Image.fromarray((top * (1 - a) + bot * a).repeat(W, 1).astype(np.uint8))
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-300, 1100, 700, 2100), fill=(96, 165, 250, 70)); gd.ellipse((600, -200, 1500, 700), fill=(147, 197, 253, 60))
    bg = Image.alpha_composite(bg.convert('RGBA'), glow.filter(ImageFilter.GaussianBlur(120))).convert('RGB')
    PW = 640
    screens = [rounded(Image.open(os.path.join(SHOTS, s)).convert('RGB').resize((PW, int(PW * 2532 / 1170)), Image.LANCZOS), 58) for s, *_ in APP]
    PH = screens[0].height
    bez = 18
    body = rounded(Image.new('RGB', (PW + 2 * bez, PH + 2 * bez), (14, 18, 32)), 74)
    shadow = Image.new('RGBA', (body.width + 200, body.height + 200), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((100, 130, 100 + body.width, 130 + body.height), 74, fill=(0, 0, 30, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(40))
    heads = []
    for s, step, lines, *_ in APP:
        im = Image.new('RGBA', (W, 330), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        f, fs = font(84), font(44)
        d.ellipse((W // 2 - 36, 0, W // 2 + 36, 72), fill=WHITE)
        b = d.textbbox((0, 0), step, font=fs); d.text((W // 2 - (b[2] - b[0]) // 2 - b[0], 36 - (b[3] - b[1]) // 2 - b[1]), step, font=fs, fill=BRIGHT)
        y = 100
        for t in lines:
            b = d.textbbox((0, 0), t, font=f); d.text(((W - (b[2] - b[0])) // 2 - b[0], y - b[1]), t, font=f, fill=WHITE); y += 100
        heads.append(im)
    return bg, screens, body, shadow, heads, bez


def app_frame(t, A):
    bg, screens, body, shadow, heads, bez = A
    frame = zoom(bg, 1 + 0.03 * t / 6).convert('RGBA')
    # Handy fährt am Anfang von unten herein
    rise = ease_out(t / 0.45)
    px = (W - body.width) // 2
    py = int(470 + (1 - rise) * 1300)
    frame.alpha_composite(shadow, (px - 100, py - 100))
    frame.alpha_composite(body, (px, py))
    # Bildschirmwechsel: neuer Bildschirm schiebt sich von rechts herein
    idx = max(i for i, s in enumerate(APP) if t >= s[3])
    sx, sy = px + bez, py + bez
    sw = screens[0].width
    k = ease_out((t - APP[idx][3]) / 0.3) if idx > 0 else 1
    scr = Image.new('RGBA', screens[0].size, (0, 0, 0, 0))
    if k < 1:
        scr.alpha_composite(screens[idx - 1], (int(-k * sw), 0))
    scr.alpha_composite(screens[idx], (int((1 - k) * sw), 0))
    scr.putalpha(Image.fromarray(np.minimum(np.array(scr.getchannel('A')), np.array(screens[0].getchannel('A')))))
    frame.alpha_composite(scr, (sx, sy))
    # Finger-Tipp
    tap = APP[idx][4]
    if tap and tap[2] <= t < tap[2] + 0.5:
        q = (t - tap[2]) / 0.5
        cx, cy = sx + tap[0] * sw, sy + tap[1] * screens[0].height
        ov = Image.new('RGBA', frame.size, (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
        r = 34 + 50 * ease_out(q)
        od.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, int(220 * (1 - q))), width=8)
        r2 = 30 * (1 - 0.3 * q)
        od.ellipse((cx - r2, cy - r2, cx + r2, cy + r2), fill=(255, 255, 255, int(170 * (1 - q))))
        frame.alpha_composite(ov)
    if NOTE:
        nf = font(30, False); lay = Image.new('RGBA', frame.size, (0, 0, 0, 0)); od = ImageDraw.Draw(lay)
        b = od.textbbox((0, 0), NOTE, font=nf)
        x0, y0 = W - (b[2] - b[0]) - 60, py - 58
        od.rounded_rectangle((x0 - 18, y0 - 8, x0 + b[2] - b[0] + 18, y0 + 40), 22, fill=(255, 255, 255, 60))
        od.text((x0 - b[0], y0 + 16 - (b[3] - b[1]) // 2 - b[1]), NOTE, font=nf, fill=WHITE)
        frame.alpha_composite(lay)
    # Überschrift mit Schrittnummer (Pop beim Wechsel)
    hk = (t - APP[idx][3]) / 0.3
    head = heads[idx]
    if hk < 1:
        s = 0.7 + 0.3 * ease_back(hk)
        head = head.resize((int(W * s), int(head.height * s)), Image.BILINEAR)
        head.putalpha(head.getchannel('A').point(lambda v: int(v * min(1, hk * 3))))
    frame.alpha_composite(head, ((W - head.width) // 2, 120 + (330 - head.height) // 2))
    return frame.convert('RGB')


# ---------- Schluss ----------
def end_assets(src, at):
    sh('-ss', str(at), '-i', src, '-frames:v', '1', '-vf', f'scale={W}:{H}', '/tmp/bm_endbg.png')
    bg = Image.open('/tmp/bm_endbg.png').convert('RGB').filter(ImageFilter.GaussianBlur(30))
    bg = Image.blend(bg, Image.new('RGB', bg.size, WHITE), 0.82)
    logo = Image.open(LOGO).convert('RGBA'); lw = 800
    logo = logo.resize((lw, int(logo.height * lw / logo.width)), Image.LANCZOS)
    def txt(t, f, col):
        d = ImageDraw.Draw(Image.new('RGBA', (1, 1))); b = d.textbbox((0, 0), t, font=f)
        im = Image.new('RGBA', (b[2] - b[0] + 4, b[3] - b[1] + 8), (0, 0, 0, 0)); ImageDraw.Draw(im).text((-b[0] + 2, -b[1] + 2), t, font=f, fill=col); return im
    size = 86
    while ImageDraw.Draw(Image.new('RGBA', (1, 1))).textlength(END[0], font=font(size)) > 940:
        size -= 2
    l1 = txt(END[0], font(size), NAVY)
    l2 = txt(END[1], font(52, False), (79, 91, 125))
    f = font(80); b = ImageDraw.Draw(Image.new('RGBA', (1, 1))).textbbox((0, 0), END[2], font=f)
    bw, bh = b[2] - b[0] + 130, 168
    btn = Image.new('RGBA', (bw + 80, bh + 80), (0, 0, 0, 0)); bd = ImageDraw.Draw(btn)
    sh_ = Image.new('RGBA', btn.size, (0, 0, 0, 0)); ImageDraw.Draw(sh_).rounded_rectangle((40, 56, 40 + bw, 56 + bh), bh // 2, fill=(37, 99, 235, 120))
    btn.alpha_composite(sh_.filter(ImageFilter.GaussianBlur(20))); bd = ImageDraw.Draw(btn)
    bd.rounded_rectangle((40, 40, 40 + bw, 40 + bh), bh // 2, fill=BRIGHT)
    bd.text((40 + (bw - (b[2] - b[0])) // 2 - b[0], 40 + (bh - (b[3] - b[1])) // 2 - b[1]), END[2], font=f, fill=WHITE)
    return bg, [(logo, 600, 0.0), (l1, 880, 0.35), (l2, 1030, 0.7), (btn, 1080, 1.0)]


def end_frame(t, E):
    bg, items = E
    frame = zoom(bg, 1.0 + 0.02 * t / 5.5).convert('RGBA')
    for im, y, t0 in items:
        k = (t - t0) / 0.4
        if k <= 0:
            continue
        s = 0.7 + 0.3 * ease_back(k) if k < 1 else 1.0
        if im is items[-1][0] and t > 2.2:  # Knopf pulsiert leicht im Takt
            s *= 1 + 0.035 * max(0, math.cos(math.pi * 2 * (t - 2.2) * BPM / 120)) ** 8
        x = im if s == 1 else im.resize((int(im.width * s), int(im.height * s)), Image.BILINEAR)
        if k < 1:
            x = x.copy(); x.putalpha(x.getchannel('A').point(lambda v: int(v * min(1, k * 2))))
        frame.alpha_composite(x, ((W - x.width) // 2, y + (im.height - x.height) // 2))
    return frame.convert('RGB')


# ---------- Ton (alles selbst erzeugt) ----------
SR = 48000


def music(dur, with_drums=True):
    t = np.arange(int(dur * SR)) / SR
    beat = 60 / BPM
    out = np.zeros_like(t)
    note = lambda n: 440 * 2 ** ((n - 69) / 12)
    chords = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]]  # C – Am – F – G
    bar = 4 * beat
    tl = timeline(); drums_from = tl[0][2]; drums_to = next(x[1] for x in tl if x[0] == 'end')
    kick_env = np.zeros_like(t)
    for i in range(int(dur / bar) + 1):
        ch = chords[i % 4]
        s0, s1 = int(i * bar * SR), min(len(t), int((i + 1) * bar * SR))
        if s0 >= len(t):
            break
        seg = t[s0:s1] - i * bar
        # Fläche: weiche, leicht verstimmte Sägezähne, gefiltert
        pad = sum(((((seg * note(n) * d) % 1) * 2 - 1)) for n in ch[:3] for d in (0.997, 1.003)) / 6
        a = np.minimum(1, seg / 0.25) * np.minimum(1, (bar - seg) / 0.1)
        out[s0:s1] += 0.10 * pad * a
        # Bass auf den Achteln
        for e in range(8):
            if not with_drums and e % 2:
                continue
            b0 = s0 + int(e * beat / 2 * SR); b1 = min(s1, b0 + int(beat / 2 * SR * 0.9))
            if b0 >= len(t):
                break
            ts = (np.arange(b1 - b0)) / SR
            f = note(ch[0] - 24)
            v = np.tanh(2.2 * np.sin(2 * np.pi * f * ts)) * np.exp(-ts * 5)
            gate = 1 if drums_from <= (b0 / SR) < drums_to + 2 else 0.5
            out[b0:b1] += 0.16 * v * gate
        # Zupf-Arpeggio (16tel)
        for e in range(16):
            n = ch[[0, 1, 2, 3, 2, 1, 3, 2][e % 8]] + 12
            b0 = s0 + int(e * beat / 4 * SR); b1 = min(len(t), b0 + int(0.35 * SR))
            if b0 >= len(t):
                break
            ts = np.arange(b1 - b0) / SR
            v = (np.sin(2 * np.pi * note(n) * ts) + 0.3 * np.sin(4 * np.pi * note(n) * ts)) * np.exp(-ts * 14)
            out[b0:b1] += 0.07 * v
    if with_drums:
        k = 0.0
        while k < dur:
            if drums_from <= k < drums_to:
                b0 = int(k * SR); ts = np.arange(min(len(t) - b0, int(0.4 * SR))) / SR
                f = 45 + 110 * np.exp(-ts * 30)
                out[b0:b0 + len(ts)] += 0.55 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-ts * 9)
                kick_env[b0:b0 + len(ts)] = np.maximum(kick_env[b0:b0 + len(ts)], np.exp(-ts * 8))
                beat_no = round(k / beat)
                rng = np.random.default_rng(beat_no)
                if beat_no % 2 == 1:  # Klatschen auf 2 und 4
                    n = rng.standard_normal(int(0.18 * SR)); ts2 = np.arange(len(n)) / SR
                    n = np.diff(np.concatenate([[0], n])) * np.exp(-ts2 * 22)
                    out[b0:b0 + len(n)] += 0.16 * n[:len(t) - b0]
                h0 = int((k + beat / 2) * SR)  # Hi-Hat auf den Zwischenschlägen
                if h0 < len(t):
                    n = rng.standard_normal(int(0.05 * SR)); n = np.diff(np.concatenate([[0], n]))
                    n = np.diff(np.concatenate([[0], n])) * np.exp(-np.arange(len(n)) / SR * 70)
                    out[h0:h0 + len(n)] += 0.05 * n[:len(t) - h0]
            k += beat
        out *= 1 - 0.35 * kick_env + 0.35 * kick_env * 0  # leichtes Pumpen
    # Schlussakkord klingt aus
    fade = np.ones_like(t); f0 = int((dur - 1.8) * SR); fade[f0:] = np.linspace(1, 0, len(t) - f0) ** 1.5
    return out * fade


def timeline():
    t, out = 0.0, []
    for p in PLAN:
        out.append((p[0], t, p[1], p[3])); t += p[1]
    return out


def sfx(dur):
    out = np.zeros(int(dur * SR))
    def add(at, sig):
        a = int(at * SR); out[a:a + len(sig)] += sig[:len(out) - a]
    rng = np.random.default_rng(7)
    def whoosh(l=0.45):
        n = rng.standard_normal(int(l * SR)); ts = np.arange(len(n)) / SR
        n = np.convolve(n, np.ones(6) / 6, 'same')
        return 0.22 * n * np.sin(np.pi * ts / l) ** 2
    def tap():
        ts = np.arange(int(0.06 * SR)) / SR; return 0.35 * np.sin(2 * np.pi * 1100 * ts) * np.exp(-ts * 60)
    def ding():
        ts = np.arange(int(0.7 * SR)) / SR
        return 0.22 * (np.sin(2 * np.pi * 1318 * ts) + 0.6 * np.sin(2 * np.pi * 1976 * ts)) * np.exp(-ts * 5)
    def pop():
        ts = np.arange(int(0.09 * SR)) / SR; f = 300 + 500 * np.exp(-ts * 40)
        return 0.25 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-ts * 35)
    for kind, t0, d, caps in timeline():
        if kind in ('app', 'end'):
            add(max(0, t0 - 0.2), whoosh())
        if kind == 'app':
            for i, a in enumerate(APP):
                if i:
                    add(t0 + a[3], ding() if i == 1 else pop())
                if a[4]:
                    add(t0 + a[4][2], tap())
        if kind == 'end':
            for k in (0.0, 0.35, 0.7, 1.0):
                add(t0 + k, pop())
        for c in caps:
            add(t0 + c[2], pop())
    return out


def write_wav(path, sig):
    sig = sig / max(1e-6, np.max(np.abs(sig))) * 0.89
    st = np.stack([sig, sig], 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())


def build(src):
    os.makedirs(OUT, exist_ok=True)
    total = sum(p[1] for p in PLAN)
    silent = os.path.join(OUT, 'tmp-video.mp4')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent], stdin=subprocess.PIPE)
    A = app_assets()
    caps = {}
    for kind, dur, start, cs in PLAN:
        n = int(round(dur * FPS))
        if kind == 'clip':
            for i, fr in enumerate(frames(src, start, dur)):
                t = i / FPS
                z = 1.0 + 0.045 * t / dur + 0.07 * (1 - ease_out(t / 0.22))  # Ruck beim Schnitt + langsames Heranfahren
                fr = zoom(fr, z, 0.5, 0.45)
                for lines, acc, a, b in cs:
                    key = tuple(lines)
                    caps.setdefault(key, caption_img(lines, acc))
                    fr = put_caption(fr, caps[key], t, a, b)
                enc.stdin.write(fr.tobytes())
        elif kind == 'app':
            for i in range(n):
                enc.stdin.write(app_frame(i / FPS, A).tobytes())
        else:
            E = end_assets(src, start)
            for i in range(n):
                enc.stdin.write(end_frame(i / FPS, E).tobytes())
        print(f'  {kind} {dur}s fertig', flush=True)
    enc.stdin.close(); enc.wait()
    fx = sfx(total)
    for name, mus in ((NAME + '.mp4', music(total)), (NAME + '-ohne-musik.mp4', None)):
        wav = os.path.join(OUT, 'tmp.wav')
        write_wav(wav, (mus * 1.0 + fx * 0.8) if mus is not None else fx)
        sh('-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
           '-af', 'loudnorm=I=-14:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.75:level=disabled', '-shortest', '-movflags', '+faststart', os.path.join(OUT, name))
        os.remove(wav)
    os.remove(silent)
    print('fertig:', OUT, f'({total:.1f} s)')


if __name__ == '__main__':
    build(sys.argv[1])
