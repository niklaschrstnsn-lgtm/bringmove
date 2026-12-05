import sys, subprocess, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H, FPS = 1080, 1920, 30
APP = '/home/user/bringmove/app'
F_XB = f'{APP}/node_modules/@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'
F_SB = f'{APP}/node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'
BLUE = (21, 70, 232); NAVY = (11, 31, 91); LIGHT = (196, 214, 255)

def ease_out_back(x):
    c1 = 1.70158; c3 = c1 + 1; x = min(max(x, 0), 1)
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
def ease_out(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3
def ease_in_out(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)

# Hintergrund mit Verlauf
yy = np.linspace(0, 1, H)[:, None]
bg_base = (np.array(BLUE)[None, None, :] * (1 - yy[..., None]) + np.array(NAVY)[None, None, :] * yy[..., None]).astype(np.float32)
bg_base = np.repeat(bg_base, W, axis=1)
xx = np.arange(W)[None, :]; yy2 = np.arange(H)[:, None]
def background(t):
    # wandernder Lichtstreifen
    d = (xx + yy2 * 0.6 - (t * 260) % (W + H * 0.6 + 600) + 300)
    glow = np.exp(-(d / 220.0) ** 2)[..., None] * 38
    return Image.fromarray(np.clip(bg_base + glow, 0, 255).astype(np.uint8))

def text_img(lines, font, size, color, width=980, spacing=12, shadow=True):
    f = ImageFont.truetype(font, size); words_lines = []
    for line in lines.split('\n'):
        cur = ''
        for w in line.split(' '):
            test = (cur + ' ' + w).strip()
            if f.getlength(test) > width and cur: words_lines.append(cur); cur = w
            else: cur = test
        words_lines.append(cur)
    lh = int(size * 1.15); h = lh * len(words_lines) + 20
    im = Image.new('RGBA', (width + 40, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i, l in enumerate(words_lines):
        x = (width + 40 - f.getlength(l)) / 2
        if shadow: d.text((x + 3, i * lh + 4), l, font=f, fill=(0, 0, 40, 110))
        d.text((x, i * lh), l, font=f, fill=color)
    return im

def phone_img(path, w=800, view_h=1240):
    src = Image.open(path).convert('RGB'); s = w / src.width
    return src.resize((w, int(src.height * s)), Image.LANCZOS), view_h
def rounded_mask(w, h, r):
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255); return m

SH = 'shots'
# Szenen (Zeiten in Sekunden, passend zur Sprachaufnahme)
scenes = [
  dict(t0=0.00, t1=4.40, shots=[('02-driver-online', 0.0, 0, 120)], texts=[('Auto? Ab und zu Zeit?', 0.1, 'h'), ('Verdien dir was dazu.', 2.95, 'h2')]),
  dict(t0=4.40, t1=10.15, shots=[('02b-driver-jobs', 4.40, 0, 260)], texts=[('Aufträge in deiner Nähe', 4.55, 'h'), ('Möbel, Kartons, Kleinanzeigen-Käufe', 6.2, 's')]),
  dict(t0=10.15, t1=15.10, shots=[('03-job', 10.15, 420, 560), ('03b-job-price', 13.05, 0, 120)], texts=[('Nur, was in dein Auto passt', 10.3, 'h'), ('Dein Preis. Deine Entscheidung.', 13.2, 's')]),
  dict(t0=15.10, t1=19.80, shots=[('04-my-listings', 15.10, 120, 300), ('08-listing-public', 17.95, 0, 160)], texts=[('Dein Festpreis-Angebot', 15.25, 'h'), ('Kunden buchen dich direkt', 18.3, 's')]),
  dict(t0=19.80, t1=24.75, shots=[('02-driver-online', 19.80, 0, 0), ('05-earnings', 21.70, 0, 200)], texts=[('Online, wann du willst', 19.95, 'h'), ('Verdienst einfach aufs Konto', 21.85, 's')]),
  dict(t0=24.75, t1=27.20, shots=[('07-register', 24.75, 0, 150)], texts=[('Privat oder als Unternehmen', 24.9, 'h')]),
]
END = dict(t0=27.20, t1=30.40)

prep = {}
for sc in scenes:
    for name, _, _, _ in sc['shots']:
        prep[name] = phone_img(f'{name}.png')
txt = {}
for sc in scenes:
    for s, _, kind in sc['texts']:
        if kind in ('h', 'h2'): txt[s] = text_img(s, F_XB, 88, (255, 255, 255) if kind == 'h' else (255, 214, 102))
        else: txt[s] = text_img(s, F_SB, 50, LIGHT)
logo = Image.open(f'{APP}/assets/images/brand/logo-glow.png').convert('RGBA')
end_texts = [('BringMove', 27.35, F_XB, 120, (255, 255, 255)), ('Jetzt Fahrer werden', 27.75, F_XB, 76, (255, 214, 102)), ('Darmstadt und Umgebung', 28.3, F_SB, 54, (255, 255, 255))]
end_imgs = [(text_img(s, f, sz, c), t) for s, t, f, sz, c in end_texts]
url = text_img('bringmove.de', F_XB, 54, NAVY, width=500, shadow=False)

PW, VH, PX, PY = 800, 1240, 140, 580
mask = rounded_mask(PW, VH, 64)
shadow = Image.new('RGBA', (PW + 120, VH + 120), (0, 0, 0, 0)); ImageDraw.Draw(shadow).rounded_rectangle((60, 70, PW + 60, VH + 70), 70, fill=(0, 0, 30, 140)); shadow = shadow.filter(ImageFilter.GaussianBlur(28))

def paste_pop(frame, im, cx, cy, t, start, dur=0.38):
    if t < start: return
    p = (t - start) / dur; s = 0.55 + 0.45 * ease_out_back(p); a = min(1, p * 3)
    w, h = int(im.width * s), int(im.height * s)
    if w < 2 or h < 2: return
    imr = im.resize((w, h), Image.BILINEAR)
    if a < 1: imr.putalpha(imr.getchannel('A').point(lambda v: int(v * a)))
    frame.alpha_composite(imr, (int(cx - w / 2), int(cy - h / 2)))

def render(t):
    frame = background(t).convert('RGBA')
    if t >= END['t0']:
        p = t - END['t0']
        s = 0.3 + 0.7 * ease_out_back(p / 0.6); fl = math.sin(t * 2.2) * 10
        lw = int(560 * s)
        if lw > 4: frame.alpha_composite(logo.resize((lw, lw), Image.BILINEAR), (int(W / 2 - lw / 2), int(560 - lw / 2 + fl)))
        ys = [930, 1110, 1330]
        for (im, st), y in zip(end_imgs, ys): paste_pop(frame, im, W / 2, y, t, st)
        if t > 28.6:
            q = ease_out((t - 28.6) / 0.4); pill = Image.new('RGBA', (560, 110), (0, 0, 0, 0)); ImageDraw.Draw(pill).rounded_rectangle((0, 0, 559, 109), 55, fill=(255, 255, 255, 255))
            pill.alpha_composite(url, (int(280 - url.width / 2), 22))
            frame.alpha_composite(pill, (int(W / 2 - 280), int(1520 + (1 - q) * 300)))
        return frame
    sc = next(s for s in scenes if s['t0'] <= t < s['t1'])
    # aktuelles Bild in der Szene
    cur = [sh for sh in sc['shots'] if sh[1] <= t][-1]
    name, st, y0, y1 = cur
    img, _ = prep[name]
    nxt = [sh for sh in sc['shots'] if sh[1] > st]
    seg_end = nxt[0][1] if nxt else sc['t1']
    k = ease_in_out((t - st) / max(0.1, seg_end - st))
    oy = int(y0 + (y1 - y0) * k); oy = max(0, min(oy, img.height - VH))
    zoom = 1.0 + 0.035 * (t - sc['t0']) / (sc['t1'] - sc['t0'])
    view = img.crop((0, oy, PW, oy + VH))
    if zoom != 1: 
        zw, zh = int(PW / zoom), int(VH / zoom); view = view.crop(((PW - zw) // 2, 0, (PW - zw) // 2 + zw, zh)).resize((PW, VH), Image.BILINEAR)
    # Einflug von unten zu Szenenbeginn, kurzer Blitz beim Bildwechsel innerhalb der Szene
    slide = 1 - ease_out_back((t - sc['t0']) / 0.5) if t - sc['t0'] < 0.5 else 0
    py = int(PY + slide * 1300)
    frame.alpha_composite(shadow, (PX - 60, py - 60))
    phone = view.convert('RGBA'); phone.putalpha(mask)
    frame.alpha_composite(phone, (PX, py))
    if st > sc['t0'] and t - st < 0.18:
        fl = Image.new('RGBA', (PW, VH), (255, 255, 255, int(200 * (1 - (t - st) / 0.18)))); fl.putalpha(Image.fromarray((np.array(mask) * (1 - (t - st) / 0.18) * 0.8).astype(np.uint8)))
        frame.alpha_composite(fl, (PX, py))
    # Texte
    heads = [x for x in sc['texts'] if x[2] in ('h', 'h2')]
    subs = [x for x in sc['texts'] if x[2] == 's']
    hy = 250
    for s, st2, kind in heads: paste_pop(frame, txt[s], W / 2, hy if kind == 'h' else hy + 125, t, st2)
    sub_y = hy + (125 if len(txt[heads[0][0]].getbbox() and [1]) and txt[heads[0][0]].height > 140 else 115)
    for s, st2, kind in subs: paste_pop(frame, txt[s], W / 2, hy + (150 if txt[heads[0][0]].height > 140 else 115), t, st2)
    return frame

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'still':
        for t in [float(x) for x in sys.argv[2:]]: render(t).convert('RGB').save(f'still_{t:05.2f}.png')
        sys.exit()
    total = END['t1']; n = int(total * FPS)
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', 'video_silent_driver.mp4'], stdin=subprocess.PIPE)
    for i in range(n):
        ff.stdin.write(render(i / FPS).convert('RGB').tobytes())
        if i % 150 == 0: print(i, '/', n, flush=True)
    ff.stdin.close(); ff.wait(); print('done')
