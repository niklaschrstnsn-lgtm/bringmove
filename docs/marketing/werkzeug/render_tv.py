# TV-Spot-Renderer: Filmszenen + schwebende App-Einblendungen + Untertitel + Übergänge + Endkarte
import sys, json, math, subprocess
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H, FPS = 1080, 1920, 30
APP = '/home/user/bringmove/app'
F_XB = f'{APP}/node_modules/@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'
F_SB = f'{APP}/node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'
BLUE = np.array([21, 70, 232], np.float32); NAVY = (11, 31, 91); YEL = (255, 214, 102); LIGHT = (205, 220, 255)
spec = json.load(open(sys.argv[1])); OUT = sys.argv[2]
def eob(x):
    c1 = 1.70158; c3 = c1 + 1; x = min(max(x, 0), 1); return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
def eo(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3
def eio(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)
def text_img(s, font, size, color, width=960, shadow=True, box=None):
    f = ImageFont.truetype(font, size); lines = []
    for para in s.split('\n'):
        cur = ''
        for w in para.split(' '):
            tst = (cur + ' ' + w).strip()
            if f.getlength(tst) > width and cur: lines.append(cur); cur = w
            else: cur = tst
        lines.append(cur)
    lh = int(size * 1.18); tw = int(max(f.getlength(l) for l in lines)); th = lh * len(lines)
    pad = 26 if box else 0
    im = Image.new('RGBA', (tw + 2 * pad + 8, th + 2 * pad + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if box: d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), 22, fill=box)
    for i, l in enumerate(lines):
        x = pad + (tw - f.getlength(l)) / 2
        if shadow: d.text((x + 3, pad + i * lh + 4), l, font=f, fill=(0, 0, 30, 120))
        d.text((x, pad + i * lh), l, font=f, fill=color)
    return im
def paste_pop(frame, im, cx, cy, t, start, end=None, dur=0.35):
    if t < start or (end is not None and t > end): return
    p = (t - start) / dur; s = 0.6 + 0.4 * eob(p); a = min(1, p * 3)
    if end is not None and end - t < 0.2: a *= (end - t) / 0.2
    w, h = int(im.width * s), int(im.height * s)
    if w < 2 or h < 2: return
    r = im.resize((w, h), Image.BILINEAR)
    if a < 1: r.putalpha(r.getchannel('A').point(lambda v: int(v * a)))
    frame.alpha_composite(r, (int(cx - w / 2), int(cy - h / 2)))

# Film-Look: Vignette + Korn
yy, xx = np.mgrid[0:H, 0:W]; vig = 1 - 0.32 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 1.6)) ** 2)
vig = np.clip(vig, 0.55, 1)[..., None].astype(np.float32)
rng = np.random.default_rng(3)
def film(a):
    a = a.astype(np.float32) * vig
    a += rng.normal(0, 3.2, (H // 2, W // 2, 1)).repeat(2, 0).repeat(2, 1)
    return np.clip(a, 0, 255).astype(np.uint8)

# Filmszenen laden
clips = {}
def frames_of(path):
    if path not in clips:
        cap = cv2.VideoCapture(path); fr = []
        while True:
            ok, f = cap.read()
            if not ok: break
            fr.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
        clips[path] = fr
    return clips[path]
segs = spec['segments']; t = 0
for s in segs: s['t0'] = t; t += s['dur']; s['t1'] = t
TOTAL = t
def footage_frame(s, t):
    fr = frames_of(s['file']); i = min(len(fr) - 1, int((t - s['t0']) * FPS))
    a = fr[i]; z = 1.0 + 0.06 * (t - s['t0']) / s['dur']  # langsames Hineinzoomen
    if z > 1.001:
        cw, ch = int(W / z), int(H / z); x0, y0 = (W - cw) // 2, (H - ch) // 2
        a = cv2.resize(a[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_LINEAR)
    return film(a)

# Hintergründe für App-Einblendungen: unscharfe letzte Szene + Markenblau
def blurred_bg(prev_seg):
    i = segs.index(prev_seg)
    while 'file' not in segs[i]: i -= 1   # nächste Filmszene davor
    fr = frames_of(segs[i]['file'])[-1]
    b = cv2.GaussianBlur(cv2.resize(fr, (W // 4, H // 4)), (0, 0), 6); b = cv2.resize(b, (W, H)).astype(np.float32)
    b = b * 0.45 + BLUE * 0.38 + np.array(NAVY, np.float32) * 0.1
    return np.clip(b, 0, 255).astype(np.uint8)
bgs = {}
PW, VH = 760, 1180
pmask = Image.new('L', (PW, VH), 0); ImageDraw.Draw(pmask).rounded_rectangle((0, 0, PW - 1, VH - 1), 70, fill=255)
bezel = Image.new('RGBA', (PW + 36, VH + 36), (0, 0, 0, 0)); ImageDraw.Draw(bezel).rounded_rectangle((0, 0, PW + 35, VH + 35), 86, fill=(18, 20, 28, 255))
shadow = Image.new('RGBA', (PW + 200, VH + 200), (0, 0, 0, 0)); ImageDraw.Draw(shadow).rounded_rectangle((100, 120, PW + 100, VH + 120), 90, fill=(0, 0, 20, 150)); shadow = shadow.filter(ImageFilter.GaussianBlur(36))
shots = {}
def shot(name):
    if name not in shots:
        im = Image.open(f"{spec['shots']}/{name}.png").convert('RGB'); sc = PW / im.width
        shots[name] = (im.resize((PW, int(im.height * sc)), Image.LANCZOS), sc)
    return shots[name]
txtcache = {}
def T(s, kind):
    k = (s, kind)
    if k not in txtcache:
        if kind == 'h': txtcache[k] = text_img(s, F_XB, 80, (255, 255, 255))
        elif kind == 's': txtcache[k] = text_img(s, F_SB, 46, LIGHT)
        elif kind == 'cap': txtcache[k] = text_img(s, F_XB, 50, (255, 255, 255), width=900, shadow=False, box=(10, 18, 50, 175))
    return txtcache[k]

def app_frame(s, t, idx):
    if idx not in bgs: bgs[idx] = blurred_bg(segs[idx - 1])
    lt = t - s['t0']
    zb = 1 + 0.04 * lt / s['dur']; b = bgs[idx]
    cw, ch = int(W / zb), int(H / zb); b = cv2.resize(b[(H - ch) // 2:(H - ch) // 2 + ch, (W - cw) // 2:(W - cw) // 2 + cw], (W, H))
    frame = Image.fromarray(b).convert('RGBA')
    cur = [x for x in s['shots'] if x[1] <= lt][-1]; name, st, y0, y1 = cur
    nxt = [x for x in s['shots'] if x[1] > st]; se = nxt[0][1] if nxt else s['dur']
    im, sc = shot(name); k = eio((lt - st) / max(0.1, se - st)); oy = int(y0 + (y1 - y0) * k); oy = max(0, min(oy, im.height - VH))
    view = im.crop((0, oy, PW, oy + VH)).convert('RGBA')
    # Finger-Tipp
    for tap in s.get('taps', []):
        tt, sx, sy = tap
        if 0 <= lt - tt < 0.7:
            vx, vy = sx * sc, sy * sc - oy; p = (lt - tt) / 0.7
            d = ImageDraw.Draw(view); r = 30 + 70 * p; a = int(200 * (1 - p))
            d.ellipse((vx - r, vy - r, vx + r, vy + r), outline=(255, 255, 255, a), width=8)
            if p < 0.4: d.ellipse((vx - 34, vy - 34, vx + 34, vy + 34), fill=(30, 40, 80, 110))
    view.putalpha(pmask)
    ph = bezel.copy(); ph.alpha_composite(view, (18, 18))
    # Einflug + Schweben + leichte Neigung
    ent = eob(lt / 0.55); fl = math.sin(lt * 1.6) * 10; ang = math.sin(lt * 1.1) * 1.6
    scale = 0.82 + 0.18 * ent
    php = ph.resize((int(ph.width * scale), int(ph.height * scale)), Image.BILINEAR).rotate(ang, resample=Image.BICUBIC, expand=True)
    cx, cy = W / 2, 560 + VH / 2 + (1 - ent) * 500 + fl
    frame.alpha_composite(shadow.resize((int(shadow.width * scale), int(shadow.height * scale))), (int(cx - shadow.width * scale / 2), int(cy - shadow.height * scale / 2)))
    frame.alpha_composite(php, (int(cx - php.width / 2), int(cy - php.height / 2)))
    if st > 0 and lt - st < 0.15:
        fl2 = Image.new('RGBA', (W, H), (255, 255, 255, int(90 * (1 - (lt - st) / 0.15)))); frame.alpha_composite(fl2)
    for txt, ts, kind in s.get('texts', []):
        y = 250 if kind == 'h' else (250 + (T(s['texts'][0][0], 'h').height // 2) + 50)
        paste_pop(frame, T(txt, kind), W / 2, y, lt, ts)
    return np.asarray(frame.convert('RGB'))

logo = Image.open(f'{APP}/assets/images/brand/logo-glow.png').convert('RGBA')
def end_frame(s, t, idx):
    if idx not in bgs: bgs[idx] = blurred_bg(segs[idx - 1])
    lt = t - s['t0']; frame = Image.fromarray(bgs[idx]).convert('RGBA')
    sc = 0.3 + 0.7 * eob(lt / 0.6); lw = int(520 * sc); fl = math.sin(lt * 2.2) * 10
    if lw > 4: frame.alpha_composite(logo.resize((lw, lw), Image.BILINEAR), (int(W / 2 - lw / 2), int(600 - lw / 2 + fl)))
    for (txt, ts, font, size, col), y in zip(s['texts'], [960, 1120, 1300]):
        k = ('end', txt)
        if k not in txtcache: txtcache[k] = text_img(txt, F_XB if font == 'xb' else F_SB, size, tuple(col))
        paste_pop(frame, txtcache[k], W / 2, y, lt, ts)
    if lt > s['pill']:
        q = eo((lt - s['pill']) / 0.4); url = text_img('bringmove.de', F_XB, 54, NAVY, shadow=False)
        pill = Image.new('RGBA', (560, 110), (0, 0, 0, 0)); ImageDraw.Draw(pill).rounded_rectangle((0, 0, 559, 109), 55, fill=(255, 255, 255, 255)); pill.alpha_composite(url, (int(280 - url.width / 2), 22))
        frame.alpha_composite(pill, (int(W / 2 - 280), int(1500 + (1 - q) * 300)))
    return np.asarray(frame.convert('RGB'))

def render(t):
    idx = next(i for i, s in enumerate(segs) if s['t0'] <= t < s['t1'] or i == len(segs) - 1)
    s = segs[idx]
    if s['type'] == 'film': a = footage_frame(s, t)
    elif s['type'] == 'app': a = app_frame(s, t, idx)
    else: a = end_frame(s, t, idx)
    # Übergang: weiche Zoom-Überblendung in den ersten 0,3 s (außer bei harten Filmschnitten)
    TR = 0.3
    if idx > 0 and t - s['t0'] < TR and (s['type'] != 'film' or segs[idx - 1]['type'] != 'film'):
        p = eio((t - s['t0']) / TR); ps = segs[idx - 1]; tp = ps['t1'] - 1 / FPS
        b = footage_frame(ps, tp) if ps['type'] == 'film' else (app_frame(ps, tp, idx - 1) if ps['type'] == 'app' else end_frame(ps, tp, idx - 1))
        z = 1 + 0.12 * p; cw, ch = int(W / z), int(H / z)
        b = cv2.resize(b[(H - ch) // 2:(H - ch) // 2 + ch, (W - cw) // 2:(W - cw) // 2 + cw], (W, H))
        a = (a.astype(np.float32) * p + b.astype(np.float32) * (1 - p)).astype(np.uint8)
    # Untertitel
    fr = None
    for txt, a0, a1 in spec.get('captions', []):
        if a0 <= t <= a1:
            fr = fr or Image.fromarray(a).convert('RGBA'); paste_pop(fr, T(txt, 'cap'), W / 2, 1640, t, a0, a1, dur=0.2)
    return np.asarray(fr.convert('RGB')) if fr else a

if len(sys.argv) > 3 and sys.argv[3] == 'still':
    for tt in [float(x) for x in sys.argv[4:]]: Image.fromarray(render(tt)).save(f'still_{tt:05.2f}.png')
    sys.exit()
n = int(TOTAL * FPS)
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', OUT], stdin=subprocess.PIPE)
for i in range(n):
    ff.stdin.write(render(i / FPS).tobytes())
    if i % 200 == 0: print(i, '/', n, flush=True)
ff.stdin.close(); ff.wait(); print('fertig', TOTAL)
