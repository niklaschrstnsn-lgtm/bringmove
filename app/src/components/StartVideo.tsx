/*
 * Hintergrundvideos der Gäste-Startseite – Fassung für die installierte App (Android, iPhone).
 * Gleiche Szenen und gleicher Ablauf wie im Browser (StartVideo.web.tsx): nacheinander, stumm, weich überblendet.
 * Das Standbild darunter bleibt sichtbar, bis das erste Video wirklich läuft, und bei „Bewegung reduzieren“.
 * Geladen sind höchstens drei Szenen: die laufende, die nächste und die gerade ausblendende.
 */
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { useEventListener } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';

const CLIPS: number[] = [
  require('@/assets/videos/start-1-uebergabe.mp4'),
  require('@/assets/videos/start-2-haustuer.mp4'),
  require('@/assets/videos/start-3-fahrrad.mp4'),
  require('@/assets/videos/start-4-blumenladen.mp4'),
];

function Clip({ source, active, focused, onEnd }: { source: number; active: boolean; focused: boolean; onEnd: () => void }) {
  const player = useVideoPlayer(source, p => { p.muted = true; p.loop = false; p.audioMixingMode = 'mixWithOthers'; });
  const [opacity] = useState(() => new Animated.Value(0));
  const [started, setStarted] = useState(false);
  useEffect(() => { if (active && focused) player.play(); else player.pause(); }, [player, active, focused]);
  useEventListener(player, 'playingChange', ({ isPlaying }) => { if (isPlaying) setStarted(true); });
  useEventListener(player, 'playToEnd', () => { if (active) onEnd(); });
  // Lässt sich eine Szene nicht abspielen, geht es mit der nächsten weiter
  useEventListener(player, 'statusChange', ({ status }) => { if (status === 'error' && active) onEnd(); });
  useEffect(() => { Animated.timing(opacity, { toValue: active && started ? 1 : 0, duration: 900, useNativeDriver: true }).start(); }, [opacity, active, started]);
  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { opacity }]}>
      <VideoView player={player} surfaceType="textureView" contentFit="cover" nativeControls={false} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

export function StartVideo() {
  const [cur, setCur] = useState(0);
  const [focused, setFocused] = useState(true);
  const [off, setOff] = useState<boolean | null>(null); // null = noch nicht bekannt

  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setOff, () => setOff(false)); }, []);
  if (off !== false) return null;

  const n = CLIPS.length, loaded = [cur, (cur + 1) % n, (cur + n - 1) % n];
  return <>{CLIPS.map((c, i) => loaded.includes(i) ? <Clip key={i} source={c} active={i === cur} focused={focused} onEnd={() => setCur((i + 1) % n)} /> : null)}</>;
}
