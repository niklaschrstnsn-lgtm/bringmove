#!/usr/bin/env python3
"""Werbebilder 4:5 (1080x1350) für Kunden und Fahrer/Firmen. Start: python3 marketing/werbevideo/bilder.py → export/"""
import os
from PIL import Image, ImageDraw, ImageFilter
import spot2 as s

IMG = os.path.join(s.ROOT, 'website', 'src', 'assets', 'img', 'photos')
W, H = 1080, 1350


def cover(path, w, h, cy=0.5):
    im = Image.open(path).convert('RGB'); sc = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * sc + 1), int(im.height * sc + 1)), Image.LANCZOS)
    x, y = (im.width - w) // 2, int((im.height - h) * cy)
    return im.crop((x, y, x + w, y + h))


def text_c(d, t, y, f, col, x0=0, w=W):
    b = d.textbbox((0, 0), t, font=f); d.text((x0 + (w - (b[2] - b[0])) // 2 - b[0], y - b[1]), t, font=f, fill=col); return b[3] - b[1]


def pill(im, t, y, size=60, x_center=W // 2):
    d = ImageDraw.Draw(im); f = s.font(size); b = d.textbbox((0, 0), t, font=f)
    bw, bh = b[2] - b[0] + 100, size + 64; x0 = x_center - bw // 2
    d.rounded_rectangle((x0, y, x0 + bw, y + bh), bh // 2, fill=s.BRIGHT)
    d.text((x0 + 50 - b[0], y + (bh - (b[3] - b[1])) // 2 - b[1]), t, font=f, fill=s.WHITE)


def phone(path, pw):
    sc = s.rounded(Image.open(path).convert('RGB').resize((pw, int(pw * 2532 / 1170)), Image.LANCZOS), int(pw * 0.09))
    bez = int(pw * 0.028)
    body = s.rounded(Image.new('RGB', (pw + 2 * bez, sc.height + 2 * bez), (14, 18, 32)), int(pw * 0.115))
    body.alpha_composite(sc, (bez, bez)); return body


def headline(d, lines, y, size, accent):
    f = s.font(size)
    for i, t in enumerate(lines):
        b = d.textbbox((0, 0), t, font=f); tw = b[2] - b[0]; x = 70
        if i == accent:
            d.rounded_rectangle((x - 18, y - 6, x + tw + 18, y + size + 22), 20, fill=s.BRIGHT)
        d.text((x - b[0], y + 6 - b[1]), t, font=f, fill=s.WHITE); y += size + 34
    return y


def kunden():
    im = Image.new('RGB', (W, H), s.NAVY)
    photo = cover(os.path.join(IMG, 'sessel-kofferraum-1400.webp'), W, 760, 0.4)
    im.paste(photo, (0, 0))
    grad = Image.new('L', (1, 760)); [grad.putpixel((0, y), int(255 * max(0, (y - 380) / 380) ** 1.4)) for y in range(760)]
    im.paste(Image.new('RGB', (W, 760), s.NAVY), (0, 0), grad.resize((W, 760)))
    d = ImageDraw.Draw(im)
    y = headline(d, ['Gekauft – aber', 'kein Transporter?'], 610, 82, 1)
    f = s.font(40, False)
    for t in ['Geprüfte Fahrer aus deiner Region holen', 'es ab und bringen es zu dir.', 'Festpreis, den du vorher kennst.']:
        d.text((70, y + 10), t, font=f, fill=(219, 228, 255)); y += 54
    p = phone(os.path.join(s.SHOTS, '03-angebote.png'), 330)
    im.paste(p, (W - p.width - 40, 1020), p) if False else None
    pill(im, 'Bald in deiner Stadt · bringmove.de', 1170, 50)
    logo = Image.open(s.LOGO).convert('RGBA'); logo = logo.resize((360, int(logo.height * 360 / logo.width)))
    white = Image.new('RGBA', logo.size, (255, 255, 255, 255)); white.putalpha(logo.getchannel('A'))
    im.paste(white, (60, 50), white)
    return im


def fahrer():
    im = Image.new('RGB', (W, H), s.NAVY)
    photo = cover(os.path.join(IMG, 'fahrer-verdienst-1400.webp'), W, 800, 0.15)
    im.paste(photo, (0, 0))
    grad = Image.new('L', (1, 800)); [grad.putpixel((0, y), int(255 * max(0, (y - 420) / 380) ** 1.4)) for y in range(800)]
    im.paste(Image.new('RGB', (W, 800), s.NAVY), (0, 0), grad.resize((W, 800)))
    d = ImageDraw.Draw(im)
    y = headline(d, ['Dein Auto. Deine Zeit.', 'Dein Nebenverdienst.'], 660, 80, 1)
    f = s.font(40, False)
    for t in ['Fahrer & Transportunternehmen gesucht:', 'Aufträge in deiner Nähe, du machst den Preis.']:
        d.text((70, y + 10), t, font=f, fill=(219, 228, 255)); y += 54
    pill(im, 'Jetzt vormerken · bringmove.de/fahrer', 1170, 48)
    logo = Image.open(s.LOGO).convert('RGBA'); logo = logo.resize((360, int(logo.height * 360 / logo.width)))
    white = Image.new('RGBA', logo.size, (255, 255, 255, 255)); white.putalpha(logo.getchannel('A'))
    im.paste(white, (60, 50), white)
    return im


if __name__ == '__main__':
    os.makedirs(s.OUT, exist_ok=True)
    kunden().save(os.path.join(s.OUT, 'bild-kunden-4x5.jpg'), quality=92)
    fahrer().save(os.path.join(s.OUT, 'bild-fahrer-4x5.jpg'), quality=92)
    print('fertig')
