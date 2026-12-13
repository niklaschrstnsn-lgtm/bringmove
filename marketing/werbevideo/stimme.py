"""Sprecherstimme in die Werbespots mischen (für sofa_stimme.py / fahrer_stimme.py)."""
import subprocess
import numpy as np
import spot2 as s


def load_voice(path, mute=(), cut=()):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(s.SR), '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    v = np.frombuffer(raw, np.int16).astype(np.float64) / 32768
    for lo, hi in mute:  # Störgeräusche (z. B. Klicken) stummschalten
        v[int(lo * s.SR):int(hi * s.SR)] = 0
    # Stellen herausschneiden (z. B. „aus Darmstadt“ für die bundesweite Fassung), Übergang 20 ms weich
    fade = int(0.02 * s.SR)
    for lo, hi in sorted(cut, reverse=True):
        a, b = int(lo * s.SR), int(hi * s.SR)
        head, tail = v[:a].copy(), v[b:].copy()
        ramp = np.linspace(0, 1, fade)
        head[-fade:] *= 1 - ramp
        tail[:fade] *= ramp
        v = np.concatenate([head, tail])
    return v


def place(sig, dur, offset):
    out = np.zeros(int(dur * s.SR))
    a = int(offset * s.SR)
    n = min(len(sig), len(out) - a)
    out[a:a + n] = sig[:n]
    return out


def duck(voice):
    """Musik unter der Stimme um ca. 12 dB absenken, weich ein- und ausblenden."""
    env = np.abs(voice)
    k = int(0.25 * s.SR)
    env = np.convolve(env, np.ones(k) / k, 'same')
    on = np.clip(env / 0.02, 0, 1)
    k = int(0.3 * s.SR)
    on = np.convolve(on, np.ones(k) / k, 'same')
    return 1 - 0.75 * np.clip(on, 0, 1)


def use_voice(path, offset, mute=(), cut=()):
    """Stimme in music()/sfx() von spot2 einhängen – beide Exporte (mit/ohne Musik) bekommen sie."""
    voice = load_voice(path, mute, cut)
    _music, _sfx = s.music, s.sfx

    def music(dur, with_drums=True):
        return _music(dur, with_drums) * duck(place(voice, dur, offset))

    def sfx(dur):
        # Stimme deutlich über Musik und Effekten; build() mischt Effekte mit 0.8
        return _sfx(dur) * 0.5 + place(voice, dur, offset) * (2.2 / 0.8)

    s.music, s.sfx = music, sfx
