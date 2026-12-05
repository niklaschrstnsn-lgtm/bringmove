# Setzt einen echten App-Screenshot auf den schwarzen Handy-Bildschirm im Grok-Clip (Bildschirm-Erkennung je Bild)
import cv2, numpy as np, sys
src, app_png, out, t_from, t_to = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5])
cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS)
W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
app = cv2.imread(app_png)
ah, aw = app.shape[:2]
vw = cv2.VideoWriter(out, cv2.VideoWriter_fourcc(*'mp4v'), fps, (W, H))
prev = None; i = 0; hits = 0
def order(p):
    s = p.sum(1); d = np.diff(p, axis=1).ravel()
    return np.array([p[np.argmin(s)], p[np.argmin(d)], p[np.argmax(s)], p[np.argmax(d)]], dtype=np.float32)
while True:
    ok, f = cap.read()
    if not ok: break
    t = i / fps; i += 1
    quad = None
    if t_from <= t <= t_to:
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        m = (g < 45).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        best = None
        for c in cs:
            a = cv2.contourArea(c)
            if a < W * H * 0.04: continue
            r = cv2.minAreaRect(c); (cx, cy), (rw, rh), ang = r
            ratio = min(rw, rh) / max(rw, rh)
            fill = a / (rw * rh + 1)
            if 0.38 < ratio < 0.62 and fill > 0.6 and (best is None or a > best[0]): best = (a, r)
        if best:
            quad = order(cv2.boxPoints(best[1]))
            if prev is not None: quad = 0.6 * quad + 0.4 * prev   # glätten
            prev = quad
        elif prev is not None:
            quad = prev   # kurze Aussetzer überbrücken (kein Flackern)
    if quad is not None:
        # etwas nach innen, damit der Rand des Bildschirms schwarz bleibt
        c = quad.mean(0); q = c + (quad - c) * 0.97
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [aw, 0], [aw, ah], [0, ah]]), q.astype(np.float32))
        warped = cv2.warpPerspective(app, M, (W, H))
        mask = cv2.warpPerspective(np.full((ah, aw), 255, np.uint8), M, (W, H))
        # nur wo der Bildschirm dunkel ist -> Finger bleiben vorne
        dark = (cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) < 55).astype(np.uint8) * 255
        dark = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        mask = cv2.bitwise_and(mask, dark)
        mask = cv2.GaussianBlur(mask, (5, 5), 0).astype(np.float32)[..., None] / 255
        # leichter Glanz, damit es wie ein echter Bildschirm wirkt
        f = (f * (1 - mask) + (warped * 0.93 + 10) * mask).astype(np.uint8)
        hits += 1
    vw.write(f)
vw.release(); print('Bilder mit App:', hits)
