# Tonmischung für render_spot.py: Stimme vorn (-16 LUFS), Musik ca. 14 dB darunter mit sanftem Ducking,
# dezente Effekte ca. 10 dB unter der Stimme, Endmaster -14 LUFS / -1,5 dBTP (zweistufiges loudnorm).
# Aufruf: python mix_spot.py spot.json bild.mp4 ziel.mp4 arbeitsordner
import sys, json, os, subprocess, wave, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); MAT = os.path.join(HERE, '..', 'material')
spec = json.load(open(sys.argv[1])); VID, OUT, WD = sys.argv[2], sys.argv[3], sys.argv[4]
os.makedirs(WD, exist_ok=True); SR = 44100; DUR = spec['dur']; name = os.path.splitext(os.path.basename(sys.argv[1]))[0]
run = lambda a: subprocess.run(a, check=True, capture_output=True, text=True)

# Musik passend zu Länge und Packshot
mus = os.path.join(WD, name + '_music.wav')
run([sys.executable, os.path.join(HERE, 'score.py'), spec['music'], mus, str(DUR), str(spec['pack']['t'])])

# Effekte (leise, synthetisch)
rng = np.random.default_rng(4)
def rd(path):
    with wave.open(path) as w:
        d = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return d.reshape(-1, w.getnchannels()).mean(1)
def tap():
    n = int(0.06 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1800 * t) * 0.5 + rng.standard_normal(n) * 0.2) * np.exp(-t * 90)
def shimmer():
    n = int(2.2 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for k, f in enumerate([1568, 1976, 2349, 3136]):
        x += np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) * np.minimum(1, t / (0.02 + 0.04 * k)) * 0.25
    return x
whoosh = rd(os.path.join(MAT, 'audio', 'whoosh.wav'))
fx = np.zeros(int((DUR + 1) * SR))
for kind, t in spec.get('fx', []):
    sig, off, g = {'whoosh': (whoosh, -0.32, 0.5), 'tap': (tap(), 0.0, 0.6), 'shimmer': (shimmer(), 0.0, 0.5)}[kind]
    i = int(max(0, t + off) * SR); n = min(len(sig), len(fx) - i); fx[i:i + n] += sig[:n] * g
fx = fx / (np.abs(fx).max() + 1e-9) * 10 ** (-13 / 20)   # Spitzen -13 dBFS (Stimme liegt bei ca. -2 dBFS)
fxp = os.path.join(WD, name + '_fx.wav')
with wave.open(fxp, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((fx * 32767).astype(np.int16).tobytes())

voice = os.path.join(MAT, spec['voice']); cut = spec['voice_cut']
graph = (f"[1:a]aformat=sample_rates={SR}:channel_layouts=stereo,atrim=0:{cut},afade=t=out:st={cut - 0.08}:d=0.08,"
         "highpass=f=85,equalizer=f=250:t=q:w=1.2:g=-1.5,equalizer=f=3200:t=q:w=1.0:g=2,"
         "acompressor=threshold=0.12:ratio=3:attack=8:release=120:makeup=1.6,loudnorm=I=-16:TP=-2:LRA=7,"
         f"aresample={SR},apad=whole_dur={DUR},asplit=2[v][vsc];"
         f"[2:a]aformat=sample_rates={SR}:channel_layouts=stereo,loudnorm=I=-30:TP=-8:LRA=11,aresample={SR}[m0];"
         "[m0][vsc]sidechaincompress=threshold=0.05:ratio=2.5:attack=60:release=600[m];"
         f"[3:a]aformat=sample_rates={SR}:channel_layouts=stereo[f];"
         f"[v][m][f]amix=inputs=3:normalize=0:duration=first,atrim=0:{DUR}")
inputs = ['-i', VID, '-i', voice, '-i', mus, '-i', fxp]
pre = os.path.join(WD, name + '_pre.wav')
run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', graph + '[a]', '-map', '[a]', pre])
m = run(['ffmpeg', '-hide_banner', '-i', pre, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']).stderr
j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
      f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,aresample={SR}")
# Videobitrate so wählen, dass die Datei sicher unter 25 MB bleibt
kbps = int((23.5 * 8 * 1024) / DUR - 192)
run(['ffmpeg', '-y', '-loglevel', 'error', '-i', VID, '-i', pre, '-filter_complex', f'[1:a]{ln}[a]', '-map', '0:v', '-map', '[a]',
     '-c:v', 'libx264', '-preset', 'slow', '-b:v', f'{kbps}k', '-maxrate', f'{int(kbps * 1.5)}k', '-bufsize', f'{kbps * 2}k',
     '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR),
     '-t', str(DUR), OUT])
print('fertig', OUT, os.path.getsize(OUT) / 1e6, 'MB')
