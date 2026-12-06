# Werbespot-Musik (lizenzfrei, komplett synthetisch): warmes Klavier, Flächen, weicher Beat, Abschluss-Akkord.
# Aufruf: python score.py kunden|fahrer ziel.wav dauer_s logo_zeit_s
import sys, wave
import numpy as np
SR = 44100
mode, OUT, DUR, HIT = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
rng = np.random.default_rng(11 if mode == 'kunden' else 23)
N = int((DUR + 0.5) * SR)
L = np.zeros(N); R = np.zeros(N)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def add(sig, t0, pan=0.0, gain=1.0, dest=None):
    i = int(t0 * SR); n = min(len(sig), N - i)
    if n <= 0 or i < 0: return
    l, r = (L, R) if dest is None else dest
    l[i:i + n] += sig[:n] * gain * np.sqrt(0.5 * (1 - pan)); r[i:i + n] += sig[:n] * gain * np.sqrt(0.5 * (1 + pan))

def piano(m, dur, vel=1.0):
    # additive Klavierfarbe: leicht inharmonische Obertöne, schnell abklingende Höhen
    n = int((dur + 1.6) * SR); t = np.arange(n) / SR; f = hz(m); x = np.zeros(n)
    for k in range(1, 9):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)
        if fk > 12000: break
        x += np.sin(2 * np.pi * fk * t + rng.random()) * (0.9 ** k) / k * np.exp(-t * (0.9 + 0.55 * k))
    hammer = rng.standard_normal(n) * np.exp(-t * 180) * 0.04
    rel = np.ones(n); off = int(dur * SR); rel[off:] = np.exp(-np.arange(n - off) / SR * 7)
    return (x + hammer) * rel * np.minimum(1, t / 0.003) * vel * 0.5

def pad(ms, dur):
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for m in ms:
        for det in (-0.07, 0.0, 0.07):
            ph = rng.random()
            x += 2 * (((hz(m) * 2 ** (det / 12)) * t + ph) % 1) - 1
    k = 60; x = np.convolve(x, np.ones(k) / k, 'same'); x = np.convolve(x, np.ones(k) / k, 'same')
    e = np.minimum(1, t / 0.9) * np.minimum(1, (dur - t) / 0.9).clip(0, 1)
    return x * e / (3 * len(ms))

def sub(m, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    e = np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.08).clip(0, 1)
    return (np.sin(2 * np.pi * hz(m) * t) + 0.25 * np.sin(4 * np.pi * hz(m) * t)) * e

def kick(g=1.0):
    n = int(0.4 * SR); t = np.arange(n) / SR; f = 48 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8) * g
def snap():
    n = int(0.18 * SR); t = np.arange(n) / SR; x = rng.standard_normal(n)
    x = np.convolve(x, np.ones(5) / 5, 'same') - np.convolve(x, np.ones(30) / 30, 'same')
    return x * np.exp(-t * 38) * 1.2
def shaker():
    n = int(0.07 * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(4) / 4, 'same')
    return x * np.sin(np.pi * t / 0.07) ** 2 * 0.25

def reverb(x, secs=2.2, wet=0.28):
    n = int(secs * SR); t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 6.9 / secs); ir[:int(0.012 * SR)] = 0
    ir = np.convolve(ir, np.ones(6) / 6, 'same'); ir /= np.sqrt((ir ** 2).sum())
    m = len(x) + n; F = 1 << (m - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, F) * np.fft.rfft(ir, F), F)[:len(x)]
    return x * (1 - wet) + y * wet * 2.2

if mode == 'kunden':   # D-Dur, warm, 92 BPM: D – A/C# – Bm – G
    BPM = 92; prog = [(38, [62, 66, 69, 74]), (37, [61, 64, 69, 73]), (35, [62, 66, 71, 74]), (31, [62, 67, 71, 74])]
    final = (38, [62, 66, 69, 74, 78]); beat_from = 2; drive = 0.7
else:                  # A-Dur, mehr Schwung, 104 BPM: A – E – F#m – D
    BPM = 104; prog = [(33, [61, 64, 69, 73]), (40, [59, 64, 68, 71]), (42, [61, 66, 69, 73]), (38, [62, 66, 69, 74])]
    final = (33, [61, 64, 69, 73, 76]); beat_from = 1; drive = 1.0
beat = 60 / BPM; bar = 4 * beat
PL, PR = np.zeros(N), np.zeros(N)   # Klavier + Flächen (bekommen Hall)
nbars = int(HIT / bar) + 1
for b in range(nbars):
    t0 = b * bar
    if t0 >= HIT - 0.05: break
    root, ch = prog[b % 4]; end = min(t0 + bar, HIT)
    add(pad([m - 12 for m in ch[:3]], end - t0 + 0.6), t0, gain=0.55, dest=(PL, PR))
    # Arpeggio in Achteln (Klavier), letztes Viertel vor dem Schlussakkord ausdünnen
    pat = [0, 2, 1, 3, 2, 1, 3, 2] if b % 2 == 0 else [0, 1, 2, 3, 1, 2, 3, 1]
    for e, k in enumerate(pat):
        te = t0 + e * beat / 2
        if te >= HIT - 0.1: break
        add(piano(ch[k] + (12 if (e == 7 and b % 2) else 0), beat * 0.5, vel=0.85 if e % 2 == 0 else 0.6), te, pan=-0.25 + 0.15 * k, dest=(PL, PR))
    add(piano(root + 12, bar * 0.9, 0.7), t0, pan=0.0, dest=(PL, PR))
    if b >= beat_from - 1:
        add(sub(root, min(bar, HIT - t0) * 0.96), t0, gain=0.22)
    if b >= beat_from:
        for q in range(4):
            tq = t0 + q * beat
            if tq >= HIT - 0.15: break
            if q in (0, 2) or (drive > 0.9 and q == 3 and b % 2): add(kick(0.55 * drive + 0.25), tq)
            if q in (1, 3): add(snap(), tq, pan=0.1, gain=0.33)
            for s in range(2): add(shaker(), tq + s * beat / 2 + 0.01, pan=0.35, gain=0.5 if s else 0.3)
# Anlauf zum Logo: kurzer Rückwärts-Hauch, dann Schlussakkord
n = int(1.2 * SR); t = np.arange(n) / SR; sw = rng.standard_normal(n); sw = np.convolve(sw, np.ones(30) / 30, 'same') * (t / 1.2) ** 3
add(sw, HIT - 1.2, gain=0.25, dest=(PL, PR))
root, ch = final
for m in ch: add(piano(m, 3.5, 0.75), HIT, pan=(m - 68) / 20, dest=(PL, PR))
add(piano(root + 12, 3.5, 0.8), HIT, dest=(PL, PR)); add(sub(root, 2.8), HIT, gain=0.3)
add(pad([m - 12 for m in ch[:3]], DUR - HIT + 0.4), HIT, gain=0.5, dest=(PL, PR))
add(kick(0.7), HIT)
PL = reverb(PL); PR = reverb(PR)
mix = np.stack([L + PL, R + PR], 1)
fade = int(0.9 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
mix[:int(0.03 * SR)] *= np.linspace(0, 1, int(0.03 * SR))[:, None]
mix = np.tanh(mix / np.abs(mix).max() * 1.4) / np.tanh(1.4) * 0.89
d = (mix * 32767).astype(np.int16)
with wave.open(OUT, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
print('ok', OUT, DUR)
