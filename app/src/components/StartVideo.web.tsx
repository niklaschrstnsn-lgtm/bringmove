/*
 * Hintergrundvideos der Gäste-Startseite (Web-App, Wunsch Eigentümer 21.12.2026).
 * Mehrere kurze Szenen aus dem BringMove-Alltag laufen nacheinander und blenden ineinander über,
 * stumm und ohne Wischen. Unter den Videos liegt weiter das Standbild (start-bg.jpg): es bleibt
 * sichtbar, bis das erste Video wirklich läuft, und auch dann, wenn der Browser kein Autoplay
 * erlaubt (z. B. Stromsparmodus) oder „Bewegung reduzieren“ eingestellt ist.
 * Neue Szene: Datei als .mp4 und .webm nach app/assets/videos/ legen und unten in CLIPS ergänzen (stumm, Hochformat 9:16).
 * Es werden nur das laufende und das nächste Video geladen. Verlässt man die Seite, pausieren sie.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { useFocusEffect } from 'expo-router';

// Je Szene MP4 (H.264: iPhone, Safari, Chrome) und WebM (VP9: Browser ohne H.264). Der Browser nimmt das erste, das er kann.
const clip = (mp4: number, webm: number) => ({ mp4: Asset.fromModule(mp4).uri, webm: Asset.fromModule(webm).uri });
const CLIPS = [
  clip(require('@/assets/videos/start-1-uebergabe.mp4'), require('@/assets/videos/start-1-uebergabe.webm')),
  clip(require('@/assets/videos/start-2-haustuer.mp4'), require('@/assets/videos/start-2-haustuer.webm')),
  clip(require('@/assets/videos/start-3-fahrrad.mp4'), require('@/assets/videos/start-3-fahrrad.webm')),
  clip(require('@/assets/videos/start-4-blumenladen.mp4'), require('@/assets/videos/start-4-blumenladen.webm')),
];

const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function StartVideo() {
  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [focused, setFocused] = useState(true);
  const [off] = useState(reducedMotion);
  const refs = useRef<(HTMLVideoElement | null)[]>([]);

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  useEffect(() => {
    if (off) return;
    refs.current.forEach((v, i) => {
      if (!v) return;
      if (i === cur && focused) v.play().catch(() => { /* Autoplay gesperrt: Standbild bleibt */ });
      else v.pause();
    });
  }, [cur, focused, off]);

  if (off) return null;

  const next = (cur + 1) % CLIPS.length;
  return (
    <>
      {CLIPS.map((c, i) => (
        <video
          key={c.mp4}
          ref={el => { refs.current[i] = el; }}
          muted
          playsInline
          autoPlay={i === 0}
          preload={i === cur || i === next ? 'auto' : 'none'}
          aria-hidden
          tabIndex={-1}
          onPlaying={() => { if (i === cur) setPlaying(true); }}
          onEnded={() => {
            if (i !== cur) return;
            const v = refs.current[next];
            if (v) v.currentTime = 0;
            setCur(next);
          }}
          style={{
            position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
            objectFit: 'cover', pointerEvents: 'none',
            opacity: playing && i === cur ? 1 : 0,
            transition: 'opacity 900ms ease',
          }}
        >
          <source src={c.mp4} type="video/mp4" />
          <source src={c.webm} type="video/webm" />
        </video>
      ))}
    </>
  );
}
