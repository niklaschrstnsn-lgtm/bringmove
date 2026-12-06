# BringMove TV-Spot-Renderer (Fassung „Fable“): Filmszenen mit Farblook, Zeitlupe, Kamerafahrt,
# TV-Typografie (Bauchbinden), App-Einblendung als Handy über der weiterlaufenden, unscharf gezogenen Szene,
# Packshot mit Logo. Aufruf: python render_spot.py spot.json bild.mp4 [still t1 t2 ...]
import sys, json, math, subprocess, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
MAT = os.path.join(HERE, '..', 'material')
W, H = 1080, 1920
FONT = '/usr/share/fonts/opentype/inter/'
F_DX = FONT + 'InterDisplay-ExtraBold.otf'; F_DB = FONT + 'InterDisplay-Bold.otf'
F_SB = FONT + 'Inter-SemiBold.otf'; F_MD = FONT + 'Inter-Medium.otf'
BLUE = (21, 70, 232); NAVY = (11, 31, 91); SOFT = (222, 231, 255)

spec = json.load(open(sys.argv[1])); OUT = sys.argv[2]
FPS = spec.get('fps', 24); DUR = spec['dur']; LOOK = spec.get('look', {})

def cl(x): return min(max(x, 0.0), 1.0)
def eo(x): x = cl(x); return 1 - (1 - x) ** 3
def eio(x): x = cl(x); return x * x * (3 - 2 * x)
def eob(x, k=1.4):
    x = cl(x); return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2

# ---------- Farblook (LUT), Schärfe, Vignette, Korn ----------
x = np.linspace(0, 1, 256)
con = 0.78 * x + 0.22 * (x * x * (3 - 2 * x))
base = 0.035 + 0.94 * con
warm = LOOK.get('warm', 1.0)
lut = np.stack([base + 0.030 * warm * x ** 2 - 0.012 * (1 - x) ** 2,
                base + 0.006 * (1 - x) ** 2,
                base + 0.040 * (1 - x) ** 2 - 0.035 * warm * x ** 2], 1)
LUT = np.clip(lut * 255, 0, 255).astype(np.uint8)[None]  # 1x256x3
SAT = LOOK.get('sat', 1.06)
yy, xx = np.mgrid[0:H, 0:W]
VIG = np.clip(1 - 0.28 * (((xx - W / 2) / (W / 2)) ** 2 * 0.8 + ((yy - H / 2) / (H / 2)) ** 2), 0.6, 1)[..., None].astype(np.float32)
rng = np.random.default_rng(5)
GRAIN = [cv2.resize(rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)[..., None] for _ in range(6)]

def look(a, i):
    a = cv2.LUT(a, LUT).astype(np.float32)
    lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
    a = lum[..., None] + (a - lum[..., None]) * SAT
    blur = cv2.GaussianBlur(a, (0, 0), 1.3)
    a = a + (a - blur) * 0.45
    a = a * VIG + GRAIN[i % len(GRAIN)] * 3.2
    return np.clip(a, 0, 255).astype(np.uint8)

# ---------- Filmmaterial ----------
clips = {}
def frames(src):
    if src not in clips:
        cap = cv2.VideoCapture(os.path.join(MAT, src)); fr = []
        fps = cap.get(cv2.CAP_PROP_FPS) or 24
        while True:
            ok, f = cap.read()
            if not ok: break
            fr.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
        clips[src] = (fr, fps)
    return clips[src]

def src_frame(src, ts, snap=False):
    fr, fps = frames(src); p = ts * fps
    if snap: return fr[max(0, min(int(round(p)), len(fr) - 1))]
    i = int(p); a = p - i
    i = max(0, min(i, len(fr) - 1)); j = min(i + 1, len(fr) - 1)
    if a < 0.08 or i == j: return fr[i]
    if a > 0.92: return fr[j]
    return cv2.addWeighted(fr[i], 1 - a, fr[j], a, 0)

def shot_frame(s, t, zoom_extra=1.0):
    lt = t - s['t']; d = s['end'] - s['t']; p = lt / d
    ts = s['in'] + lt * s.get('speed', 1.0)
    a = src_frame(s['src'], ts, snap=abs(s.get('speed', 1.0) - 1) < 1e-6)
    z0, z1 = s.get('zoom', [1.0, 1.07]); z = (z0 + (z1 - z0) * eio(p) if s.get('ease') else z0 + (z1 - z0) * p) * zoom_extra
    px0, py0, px1, py1 = s.get('pan', [0, 0, 0, 0])
    sh, sw = a.shape[:2]; cw, ch = sw / z, sh / z
    cx = sw / 2 + (px0 + (px1 - px0) * p) * sw; cy = sh / 2 + (py0 + (py1 - py0) * p) * sh
    cx = min(max(cx, cw / 2), sw - cw / 2); cy = min(max(cy, ch / 2), sh - ch / 2)
    M = np.float32([[W / cw, 0, -(cx - cw / 2) * W / cw], [0, H / ch, -(cy - ch / 2) * H / ch]])
    return cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)

# ---------- Text ----------
def font(path, size): return ImageFont.truetype(path, size)
def wrap(s, f, width):
    out = []
    for para in s.split('\n'):
        cur = ''
        for w in para.split(' '):
            tst = (cur + ' ' + w).strip()
            if f.getlength(tst) > width and cur: out.append(cur); cur = w
            else: cur = tst
        out.append(cur)
    return out

def line_img(txt, path, size, color, shadow=True, track=0):
    f = font(path, size); tw = int(f.getlength(txt)) + 4; asc, desc = f.getmetrics()
    pad = 30 if shadow else 4
    im = Image.new('RGBA', (tw + 2 * pad, asc + desc + 2 * pad), (0, 0, 0, 0))
    if shadow:
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).text((pad + 2, pad + 4), txt, font=f, fill=(0, 6, 25, 170))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(10)))
    ImageDraw.Draw(im).text((pad, pad), txt, font=f, fill=color)
    return np.asarray(im).astype(np.float32), pad, asc + desc

def comp(fr, img, x, y, alpha=1.0, clip_y=None):
    """img: float RGBA array; fr: float RGB; x,y top-left; clip_y=(y0,y1) vertical window."""
    h, w = img.shape[:2]; x, y = int(round(x)), int(round(y))
    y0, y1 = max(y, 0), min(y + h, H); x0, x1 = max(x, 0), min(x + w, W)
    if clip_y: y0, y1 = max(y0, int(clip_y[0])), min(y1, int(clip_y[1]))
    if y1 <= y0 or x1 <= x0 or alpha <= 0: return
    sub = img[y0 - y:y1 - y, x0 - x:x1 - x]; a = sub[..., 3:4] / 255 * alpha
    fr[y0:y1, x0:x1] = fr[y0:y1, x0:x1] * (1 - a) + sub[..., :3] * a

# Bauchbinde: Überschrift (+ Unterzeile), linksbündig mit blauem Balken; pos low/top
class Super:
    def __init__(s, d):
        s.d = d; s.t, s.end = d['t'], d['end']; s.pos = d.get('pos', 'low'); s.center = d.get('center', s.pos == 'top')
        hs = d.get('size', 84 if s.pos == 'low' else 70); wid = 900 if s.pos == 'low' else 990
        fh = font(F_DX, hs); s.lines = [line_img(l, F_DX, hs, (255, 255, 255)) for l in wrap(d['h'], fh, wid)]
        s.sub = None
        if d.get('s'):
            fs = font(F_SB, 46); s.sub = [line_img(l, F_SB, 46, SOFT) for l in wrap(d['s'], fs, wid)]
            s.sub_t = d.get('s_t', s.t + 0.35)
        lh = int(hs * 1.08); sh_ = 58
        s.h_total = lh * len(s.lines) + ((18 + sh_ * len(s.sub)) if s.sub else 0)
        s.top = (d.get('y', 1460) - s.h_total) if s.pos == 'low' else d.get('y', 190)
        s.lh, s.slh = lh, sh_
    def vis(s, t):
        if t < s.t or t > s.end: return 0
        return min(1, (t - s.t) / 0.25, (s.end - t) / 0.3)
    def draw(s, fr, t):
        if t < s.t or t > s.end: return
        out = cl((s.end - t) / 0.3); lift = (1 - out) * 24
        y = s.top - lift; x = 92
        if not s.center:   # Akzentbalken
            g = eo((t - s.t) / 0.35); bh = int(s.h_total * g)
            if bh > 2:
                fr[int(y) + 8:int(y) + 8 + bh, 60:70] = fr[int(y) + 8:int(y) + 8 + bh, 60:70] * (1 - out) + np.array(BLUE, np.float32) * out
        for k, (img, pad, h) in enumerate(s.lines):
            p = eo((t - s.t - 0.07 * k) / 0.45); ly = y + k * s.lh
            lx = (W - (img.shape[1] - 2 * pad)) / 2 - pad if s.center else x - pad
            comp(fr, img, lx, ly - pad + (1 - p) * (s.lh * 0.9), out * cl(p * 2), clip_y=(ly - pad, ly + s.lh + pad))
        if s.sub and t >= s.sub_t:
            y2 = y + len(s.lines) * s.lh + 18
            for k, (img, pad, h) in enumerate(s.sub):
                p = eo((t - s.sub_t - 0.07 * k) / 0.45); ly = y2 + k * s.slh
                lx = (W - (img.shape[1] - 2 * pad)) / 2 - pad if s.center else x - pad
                comp(fr, img, lx, ly - pad + (1 - p) * 40, out * cl(p * 2), clip_y=(ly - pad, ly + s.slh + pad))

GRAD_LOW = np.clip((np.arange(H) - 950) / 700, 0, 1)[:, None, None].astype(np.float32) ** 1.4
GRAD_TOP = np.clip((560 - np.arange(H)) / 560, 0, 1)[:, None, None].astype(np.float32) ** 1.4

# ---------- Handy mit echtem App-Bildschirm ----------
PW, VH, BZ = 700, 1300, 22
shots_cache = {}
def screenshot(name):
    if name not in shots_cache:
        im = Image.open(os.path.join(MAT, 'app-bilder', name + '.png')).convert('RGB'); sc = PW / im.width
        shots_cache[name] = (im.resize((PW, int(im.height * sc)), Image.LANCZOS), sc)
    return shots_cache[name]
smask = Image.new('L', (PW, VH), 0); ImageDraw.Draw(smask).rounded_rectangle((0, 0, PW - 1, VH - 1), 62, fill=255)
body = Image.new('RGBA', (PW + 2 * BZ, VH + 2 * BZ), (0, 0, 0, 0)); bd = ImageDraw.Draw(body)
bd.rounded_rectangle((0, 0, body.width - 1, body.height - 1), 84, fill=(28, 30, 36, 255))
bd.rounded_rectangle((3, 3, body.width - 4, body.height - 4), 81, outline=(92, 96, 108, 255), width=3)
glare = Image.new('L', (PW, VH), 0); gd = ImageDraw.Draw(glare)
gd.polygon([(0, 0), (PW * 0.62, 0), (0, VH * 0.42)], fill=20); glare = glare.filter(ImageFilter.GaussianBlur(40))
PH_W, PH_H = body.width, body.height

def phone_img(seg, lt):
    cur = [x for x in seg['screens'] if x[1] <= lt][-1]; name, st, y0, y1 = cur
    nxt = [x for x in seg['screens'] if x[1] > st]; se = nxt[0][1] if nxt else seg['end'] - seg['t']
    im, sc = screenshot(name); k = eio((lt - st - 0.3) / max(0.1, se - st - 0.6))
    oy = int(y0 + (y1 - y0) * k); oy = max(0, min(oy, im.height - VH))
    view = im.crop((0, oy, PW, oy + VH)).convert('RGBA')
    d = ImageDraw.Draw(view)
    for tt, sx, sy in seg.get('taps', []):
        if 0 <= lt - tt < 0.75:
            vx, vy = sx * sc, sy * sc - oy; p = (lt - tt) / 0.75
            r = 26 + 64 * eo(p); a = int(210 * (1 - p))
            d.ellipse((vx - r, vy - r, vx + r, vy + r), outline=(255, 255, 255, a), width=7)
            if p < 0.35: d.ellipse((vx - 30, vy - 30, vx + 30, vy + 30), fill=(20, 40, 120, 90))
    # Bildschirmwechsel: weiche Blende
    if st > 0 and lt - st < 0.25:
        prev = [x for x in seg['screens'] if x[1] < st][-1]; pim, _ = screenshot(prev[0])
        pv = pim.crop((0, max(0, min(prev[3], pim.height - VH)), PW, max(0, min(prev[3], pim.height - VH)) + VH)).convert('RGBA')
        view = Image.blend(pv, view, eio((lt - st) / 0.25))
    wl = Image.new('RGBA', (PW, VH), (255, 255, 255, 0)); wl.putalpha(glare); view.alpha_composite(wl)
    view.putalpha(smask)
    ph = body.copy(); ph.alpha_composite(view, (BZ, BZ))
    return np.asarray(ph).astype(np.float32)

def draw_phone(fr, seg, t):
    lt = t - seg['t']; ent = eo(lt / 0.7); bob = math.sin(lt * 1.5) * 7
    img = phone_img(seg, lt)
    cx = W / 2; top = seg.get('phone_y', 540) + (1 - ent) * 1100 + bob
    tilt = (1 - ent) * 0.10 + math.sin(lt * 1.1) * 0.006; sw_ = math.sin(lt * 0.9) * 0.012
    hw, hh = PH_W / 2, PH_H
    src = np.float32([[0, 0], [PH_W, 0], [PH_W, PH_H], [0, PH_H]])
    dst = np.float32([[cx - hw * (1 - tilt) + sw_ * hw, top], [cx + hw * (1 - tilt) + sw_ * hw, top + sw_ * 40],
                      [cx + hw, top + hh], [cx - hw, top + hh - sw_ * 40]])
    M = cv2.getPerspectiveTransform(src, dst)
    # Schatten
    sh = np.zeros((H, W), np.float32)
    cv2.fillConvexPoly(sh, (dst + np.float32([0, 40])).astype(np.int32), 1.0)
    sh = cv2.GaussianBlur(cv2.resize(sh, (W // 4, H // 4)), (0, 0), 10); sh = cv2.resize(sh, (W, H))[..., None] * 0.55
    fr *= (1 - sh)
    warped = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_LINEAR)
    a = warped[..., 3:4] / 255
    fr[:] = fr * (1 - a) + warped[..., :3] * a

def ui_bg(seg, t):
    lt = t - seg['t']; b = eo(lt / 0.6)
    a = shot_frame({'t': seg['t'], 'end': seg['end'], 'src': seg['bg'], 'in': seg['bg_in'], 'speed': seg.get('bg_speed', 0.5),
                    'zoom': seg.get('bg_zoom', [1.08, 1.12])}, t)
    small = cv2.resize(a, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    if b > 0.01: small = cv2.GaussianBlur(small, (0, 0), 0.5 + 6.5 * b)
    a = cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC) if b > 0.01 else a
    return a, b

# ---------- Packshot ----------
logo = Image.open(os.path.join(ROOT, 'app/assets/images/brand/logo-full.png')).convert('RGBA')
LW = 860; logo = logo.resize((LW, int(logo.height * LW / logo.width)), Image.LANCZOS); LOGO = np.asarray(logo).astype(np.float32)
pk = spec['pack']
r2 = ((xx - W / 2) ** 2 + ((yy - 800) * 0.8) ** 2) / (900 ** 2)
PACK_BG = (np.array([248, 250, 255], np.float32) * (1 - 0.10 * np.clip(r2, 0, 1))[..., None]
           + np.array([210, 222, 255], np.float32) * (0.12 * np.exp(-r2 * 3))[..., None])
pack_lines = []
for (txt, kind, at) in pk['lines']:
    if kind == 'slogan': f, size, col = F_DB, 60, NAVY
    elif kind == 'cta': f, size, col = F_DX, 74, BLUE
    else: f, size, col = F_SB, 40, (90, 104, 140)
    pack_lines.append(([line_img(l, f, size, col, shadow=False) for l in txt.split('\n')], at, int(size * 1.2)))
pill_txt = line_img(pk.get('url', 'bringmove.de'), F_DX, 56, (255, 255, 255), shadow=False)
PILL_W, PILL_H = 560, 116
pill = Image.new('RGBA', (PILL_W, PILL_H), (0, 0, 0, 0)); ImageDraw.Draw(pill).rounded_rectangle((0, 0, PILL_W - 1, PILL_H - 1), 58, fill=BLUE + (255,))
PILL = np.asarray(pill).astype(np.float32)

def pack_frame(t, i):
    lt = t - pk['t']; fr = PACK_BG.copy()
    # Lichtschimmer, der langsam durchs Bild zieht
    sweep = np.exp(-(((xx + yy * 0.35) - (-400 + lt * 520)) / 260.0) ** 2)[..., None].astype(np.float32)
    fr += sweep * 6
    s = 0.9 + 0.1 * eo(lt / 0.8); al = cl(lt / 0.45)
    lw, lh = int(LW * s), int(LOGO.shape[0] * s)
    lg = cv2.resize(LOGO, (lw, lh), interpolation=cv2.INTER_AREA)
    # Glanzlicht über dem Logo
    gp = (lt - 0.55) / 0.7
    if 0 < gp < 1:
        gx = np.arange(lw)[None, :] + np.arange(lh)[:, None] * 0.5
        band = np.exp(-((gx - (-200 + gp * (lw + 400))) / 50.0) ** 2)[..., None] * 0.75
        lg = lg.copy(); lg[..., :3] = lg[..., :3] * (1 - band) + 255 * band
    comp(fr, lg, W / 2 - lw / 2, 700 - lh / 2 - (1 - eo(lt / 0.8)) * 30, al)
    y = 900
    py = pk.get('pill_y', 1300)
    for (imgs, at, lh_), (_, kind, _) in zip(pack_lines, pk['lines']):
        yy_ = py + 110 if kind == 'tag' else y
        for k, (img, pad, h) in enumerate(imgs):
            p = eo((lt - at - 0.08 * k) / 0.5)
            comp(fr, img, (W - img.shape[1]) / 2, yy_ + (1 - p) * 30 - pad, cl(p * 1.6))
            yy_ += lh_
        if kind != 'tag': y = yy_ + 22
    pt = pk.get('pill_at', 1.2)
    if lt > pt:
        q = eob((lt - pt) / 0.5, 1.2); pw = max(4, int(PILL_W * (0.7 + 0.3 * q))); ph_ = max(4, int(PILL_H * (0.7 + 0.3 * q)))
        comp(fr, cv2.resize(PILL, (pw, ph_)), W / 2 - pw / 2, py - ph_ / 2, cl((lt - pt) / 0.25))
        img, pad, h = pill_txt; comp(fr, img, (W - img.shape[1]) / 2, py - h / 2 - pad - 4, cl((lt - pt - 0.1) / 0.25))
    return np.clip(fr + GRAIN[i % 6] * 1.2, 0, 255)

# ---------- Ablauf ----------
segs = spec['segments']
for k, s in enumerate(segs): s['end'] = segs[k + 1]['t'] if k + 1 < len(segs) else pk['t']
supers = [Super(d) for d in spec.get('supers', [])]
uis = [s for s in segs if s.get('type') == 'ui']

def seg_at(t):
    for s in reversed(segs):
        if t >= s['t']: return s
    return segs[0]

def base_frame(s, t, i):
    if s.get('type') == 'ui':
        a, b = ui_bg(s, t); a = look(a, i).astype(np.float32)
        a = a * (1 - 0.42 * b) + np.array(NAVY, np.float32) * 0.30 * b
        draw_phone(a, s, t); return a
    return look(shot_frame(s, t), i).astype(np.float32)

def render(t, i):
    if t >= pk['t']:
        fr = pack_frame(t, i)
        if t - pk['t'] < 0.35:   # weiße Lichtblende in den Packshot
            s = segs[-1]; prev = base_frame(s, min(t, s['end'] - 1e-3), i)
            p = eio((t - pk['t']) / 0.35); fr = prev * (1 - p) + fr * p
            fr += 120 * math.sin(math.pi * p)
        return np.clip(fr, 0, 255).astype(np.uint8)
    s = seg_at(t); fr = base_frame(s, t, i)
    k = segs.index(s); tr = s.get('tr')
    if k > 0 and tr and t - s['t'] < tr:
        ps = segs[k - 1]; pf = base_frame(ps, s['t'] - 1e-3 + (t - s['t']) * 0.5, i)
        p = eio((t - s['t']) / tr); fr = pf * (1 - p) + fr * p
    v_low = max([sp.vis(t) for sp in supers if sp.pos == 'low'] + [0])
    v_top = max([sp.vis(t) for sp in supers if sp.pos == 'top'] + [0])
    if v_low: fr *= (1 - 0.5 * v_low * GRAD_LOW)
    if v_top: fr *= (1 - 0.45 * v_top * GRAD_TOP)
    for sp in supers: sp.draw(fr, t)
    # Hinweis (z. B. „Endpreis inkl. Servicepauschale“)
    for n in spec.get('notes', []):
        if n['t'] <= t <= n['end']:
            key = 'img_' + n['text']
            if key not in n: n[key] = line_img(n['text'], F_MD, 34, (235, 240, 255))
            img, pad, h = n[key]; a = min(1, (t - n['t']) / 0.3, (n['end'] - t) / 0.3)
            comp(fr, img, (W - img.shape[1]) / 2, n.get('y', 1835) - pad, a * 0.9)
    return np.clip(fr, 0, 255).astype(np.uint8)

if len(sys.argv) > 3 and sys.argv[3] == 'still':
    os.makedirs(OUT, exist_ok=True)
    for tt in [float(v) for v in sys.argv[4:]]:
        Image.fromarray(render(tt, int(tt * FPS))).save(os.path.join(OUT, f'still_{tt:05.2f}.png'))
    sys.exit()
n = int(round(DUR * FPS))
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', OUT], stdin=subprocess.PIPE)
for i in range(n):
    ff.stdin.write(render(i / FPS, i).tobytes())
    if i % 120 == 0: print(i, '/', n, flush=True)
ff.stdin.close(); ff.wait(); print('fertig', DUR)
