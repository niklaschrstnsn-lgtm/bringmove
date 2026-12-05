# Erzeugt lizenzfreie Hintergrundmusik (120 BPM, Pop-Groove) und Soundeffekte – alles synthetisch.
import numpy as np, wave, sys
SR = 44100
def save(name, x):
    x = np.clip(x, -1, 1); d = (x * 32767).astype(np.int16)
    if d.ndim == 1: d = np.stack([d, d], 1)
    with wave.open(name, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r); return e
rng = np.random.default_rng(7)
DUR = 34.5; N = int(DUR * SR); BPM = 118; beat = 60 / BPM
L = np.zeros(N); R = np.zeros(N)
def add(sig, t0, pan=0.0, gain=1.0):
    i = int(t0 * SR); n = min(len(sig), N - i)
    if n <= 0: return
    L[i:i+n] += sig[:n] * gain * (1 - max(0, pan)); R[i:i+n] += sig[:n] * gain * (1 + min(0, pan))
def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR; f = 50 + 90 * np.exp(-t * 25)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
def clap():
    n = int(0.25 * SR); x = rng.standard_normal(n); x = np.convolve(x, np.ones(8) / 8, 'same') - np.convolve(x, np.ones(40) / 40, 'same')
    return x * env(n, 0.002, 0.07) * 0.9
def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR); x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(6) / 6, 'same')
    return x * env(n, 0.001, 0.06 if open_ else 0.015) * 0.35
def note(freq, dur, kind='saw', a=0.01, r=0.3):
    n = int(dur * SR); t = np.arange(n) / SR
    if kind == 'saw': x = 2 * ((t * freq) % 1) - 1; x = np.convolve(x, np.ones(12) / 12, 'same')
    elif kind == 'square': x = np.sign(np.sin(2 * np.pi * freq * t)) * 0.6; x = np.convolve(x, np.ones(20) / 20, 'same')
    else: x = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t)
    rel = np.ones(n); rr = int(min(0.08, dur / 3) * SR); rel[-rr:] = np.linspace(1, 0, rr)
    return x * np.minimum(1, t / a) * rel * (np.exp(-t / r) * 0.6 + 0.4)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
# Akkorde: C – G – Am – F (je 2 Takte), MIDI-Grundtöne
prog = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]
bars = int(DUR / (4 * beat)) + 1
for bar in range(bars):
    root, chord = prog[(bar // 2) % 4]; t0 = bar * 4 * beat
    intro = bar < 1
    for b in range(4):
        tb = t0 + b * beat
        if not intro or b >= 2: add(kick(), tb, gain=0.9)
        if b in (1, 3) and not intro: add(clap(), tb, gain=0.55)
        for e in range(2): add(hat(open_=(e == 1 and b == 3)), tb + e * beat / 2, pan=0.3, gain=0.8)
        # Bass: Achtel mit Oktavsprung
        for e in range(2): add(note(hz(root + (12 if e else 0)), beat / 2 * 0.9, 'square', r=0.15), tb + e * beat / 2, gain=0.33)
    # Pad-Akkord über den Takt
    pad = sum(note(hz(m), 4 * beat, 'saw', a=0.25, r=2.5) for m in chord) / 3
    add(pad, t0, pan=-0.2, gain=0.16)
    # kleine Melodie-Plucks (pentatonisch) auf Off-Beats
    if not intro:
        for k, m in enumerate([72, 76, 79, 76, 74, 72, 79, 81][(bar % 2) * 4:(bar % 2) * 4 + 4]):
            add(note(hz(m), beat * 0.45, 'sine', a=0.003, r=0.12), t0 + (k * 2 + 1) * beat / 2, pan=0.25, gain=0.12)
mix = np.stack([L, R], 1)
fade = int(1.2 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]; mix[:int(0.05*SR)] *= np.linspace(0, 1, int(0.05*SR))[:, None]
mix /= np.abs(mix).max() * 1.12
save('audio/music.wav', mix)
# Effekte
def whoosh(d=0.6):
    n = int(d * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); out = np.zeros(n); lp = 0
    cut = 0.02 + 0.5 * np.sin(np.pi * t / d) ** 2
    for i in range(n): lp += cut[i] * (x[i] - lp); out[i] = lp
    return out * np.sin(np.pi * t / d) ** 1.5 * 1.6
def pop():
    n = int(0.12 * SR); t = np.arange(n) / SR; f = 900 - 500 * t / 0.12
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 35) * 0.8
def ding():
    n = int(1.4 * SR); t = np.arange(n) / SR
    return (np.sin(2*np.pi*1318*t) + 0.5*np.sin(2*np.pi*2637*t) + 0.3*np.sin(2*np.pi*1975*t)) * np.exp(-t * 3.5) * 0.4
save('audio/whoosh.wav', whoosh()); save('audio/pop.wav', pop()); save('audio/ding.wav', ding())
print('ok')
