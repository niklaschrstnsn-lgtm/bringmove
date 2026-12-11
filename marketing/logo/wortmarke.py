"""Erzeugt die BringMove-Logos mit Schriftzug in Großbuchstaben (BRINGMOVE).
Symbol aus app/assets/images/brand/logo-full.png, Schrift Montserrat Bold (Vorlage des Eigentümers, 11.12.2026).
Aufruf im Hauptordner: python3 marketing/logo/wortmarke.py [--vorschau]"""
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = 'app/node_modules/@expo-google-fonts/montserrat/700Bold/Montserrat_700Bold.ttf'
SRC = 'marketing/logo/symbol.png'  # Symbol (links aus dem alten Logo ausgeschnitten)
WORD = 'BRINGMOVE'
TOP, BOTTOM = (0, 50, 150), (1, 22, 88)  # Verlauf Navy wie bisher

def mark():
    return Image.open(SRC).convert('RGBA')

def word(cap, color=None, track=0.01):
    """Schriftzug mit Großbuchstaben-Höhe `cap` px; color=None → Navy-Verlauf."""
    size = round(cap / 0.7)
    f = ImageFont.truetype(FONT, size)
    while True:  # Schriftgröße so wählen, dass die Höhe von „B“ genau `cap` ist
        b = f.getbbox('B'); h = b[3] - b[1]
        if abs(h - cap) <= 1: break
        size = round(size * cap / h); f = ImageFont.truetype(FONT, size)
    sp = round(size * track)
    widths = [f.getlength(c) for c in WORD]
    W = round(sum(widths) + sp * (len(WORD) - 1)) + 4
    top = f.getbbox('B')[1]
    m = Image.new('L', (W, cap + 2), 0); d = ImageDraw.Draw(m); x = 0
    for c, w in zip(WORD, widths):
        d.text((x, -top), c, font=f, fill=255); x += w + sp
    m = m.crop(m.getbbox())
    if color is None:
        fill = Image.new('RGBA', m.size)
        for y in range(m.size[1]):
            t = y / max(1, m.size[1] - 1)
            col = tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,)
            ImageDraw.Draw(fill).line([(0, y), (m.size[0], y)], fill=col)
    else:
        fill = Image.new('RGBA', m.size, color)
    out = Image.new('RGBA', m.size, (0, 0, 0, 0)); out.paste(fill, (0, 0), m)
    return out

def lockup(height, color=None, gap=0.16, cap=0.40):
    """Symbol + Schriftzug nebeneinander, Gesamthöhe `height`."""
    s = mark(); s = s.resize((round(s.width * height / s.height), height), Image.LANCZOS)
    w = word(round(height * cap), color)
    g = round(height * gap)
    out = Image.new('RGBA', (s.width + g + w.width, height), (0, 0, 0, 0))
    out.paste(s, (0, 0), s)
    out.paste(w, (s.width + g, round((height - w.height) / 2)), w)
    return out

if __name__ == '__main__':
    big = lockup(256)
    if '--vorschau' in sys.argv:
        bg = Image.new('RGBA', (big.width + 80, big.height + 80), 'white'); bg.paste(big, (40, 40), big)
        bg.convert('RGB').save(sys.argv[-1]); sys.exit()
    def at(img, h): return img.resize((round(img.width * h / img.height), h), Image.LANCZOS)
    white = lockup(256, (255, 255, 255, 255))
    at(big, 269).save('app/assets/images/brand/logo-full.png', optimize=True)
    at(big, 96).save('website/src/assets/img/logo.png', optimize=True)
    at(white, 96).save('website/src/assets/img/logo-white.png', optimize=True)
    print('Logos geschrieben, Seitenverhältnis', big.width, '/', big.height)
