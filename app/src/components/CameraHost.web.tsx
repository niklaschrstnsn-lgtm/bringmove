/* Kamera innerhalb der Web-App (nur Android, siehe lib/camera.ts). Aufnehmen, ansehen, übernehmen oder neu aufnehmen –
 * ohne die Seite zu verlassen. Klappt es nicht, geht es mit der Kamera-App oder einem vorhandenen Foto weiter. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, T } from './ui';
import { setCameraHost, type CameraResult, type Shot } from '@/lib/camera';

type Job = { front: boolean; done: (r: CameraResult) => void };

export function CameraHost() {
  const [job, setJob] = useState<Job | null>(null);
  const [front, setFront] = useState(false), [ready, setReady] = useState(false), [shot, setShot] = useState<Shot | null>(null), [problem, setProblem] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null), stream = useRef<MediaStream | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    setCameraHost(w => new Promise(done => { setFront(w.front); setReady(false); setShot(null); setProblem(null); setJob({ front: w.front, done }); }));
    return () => setCameraHost(null);
  }, []);
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; };
  const finish = useCallback((r: CameraResult) => setJob(j => { j?.done(r); return null; }), []);
  const show = useCallback((el: HTMLVideoElement | null) => { video.current = el; if (el && stream.current) { el.srcObject = stream.current; el.play().catch(() => {}); } }, []);

  // Kamera an, solange das Fenster offen ist und noch kein Foto gemacht wurde
  const live = !!job && !shot && !problem;
  useEffect(() => {
    if (!live) return;
    let gone = false;
    const start = async () => {
      stop(); setReady(false);
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (gone) { s.getTracks().forEach(t => t.stop()); return; }
        stream.current = s; show(video.current);
      } catch (e) {
        if (gone) return;
        setProblem((e as Error)?.name === 'NotAllowedError' ? 'Die Kamera ist für BringMove nicht erlaubt. Du kannst das Foto trotzdem machen:' : 'Die Kamera lässt sich hier gerade nicht öffnen. Du kannst das Foto trotzdem machen:');
      }
    };
    void start();
    // Handy war gesperrt oder eine andere App hatte die Kamera: wieder einschalten
    const back = () => { if (document.visibilityState === 'visible' && stream.current?.getVideoTracks()[0]?.readyState === 'ended') void start(); };
    document.addEventListener('visibilitychange', back);
    return () => { gone = true; document.removeEventListener('visibilitychange', back); stop(); };
  }, [live, front, show]);
  // Zurück-Taste des Handys schließt die Kamera
  useEffect(() => { if (!job) return; const onBack = () => finish(null); window.addEventListener('popstate', onBack); return () => window.removeEventListener('popstate', onBack); }, [job, finish]);

  const snap = () => {
    const v = video.current; if (!v?.videoWidth) return;
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    c.toBlob(b => { if (b) setShot({ uri: URL.createObjectURL(b), file: b, mimeType: 'image/jpeg' }); else setProblem('Das Foto konnte nicht gespeichert werden. Versuch es so:'); }, 'image/jpeg', 0.9);
  };
  const again = () => { if (shot) URL.revokeObjectURL(shot.uri); setShot(null); };
  const round = (icon: 'x' | 'refresh', label: string, onPress: () => void) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color="#fff" /></Pressable>;
  const fit = { width: '100%', height: '100%', objectFit: 'contain' as const };

  return (
    <Modal visible={!!job} animationType="none" onRequestClose={() => finish(null)}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top }}>
        <View style={{ flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' }}>
          {problem ? <View style={{ padding: 24, gap: 12, width: '100%', maxWidth: 440 }}>
            <T w="semibold" size={17} color="#fff" center>{problem}</T>
            <Button label="Kamera-App öffnen" onPress={() => finish('system')} />
            {!job?.front && <Button label="Vorhandenes Foto auswählen" kind="outline" onPress={() => finish('library')} />}
          </View>
            : shot ? <img src={shot.uri} alt="Aufgenommenes Foto" style={fit} />
            : <>
              <video ref={show} muted playsInline autoPlay onPlaying={() => setReady(true)} style={{ ...fit, transform: front ? 'scaleX(-1)' : undefined }} />
              {!ready && <View style={{ position: 'absolute' }}><ActivityIndicator size="large" color="#fff" accessibilityLabel="Kamera wird geöffnet" /></View>}
            </>}
        </View>
        <View style={{ padding: 20, paddingBottom: 20 + insets.bottom, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
          {shot ? <View style={{ gap: 6 }}><Button label="Foto verwenden" onPress={() => finish(shot)} /><Button label="Neu aufnehmen" kind="outline" onPress={again} /></View>
            : <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {round('x', 'Kamera schließen', () => finish(null))}
              {!problem && <Pressable onPress={snap} disabled={!ready} accessibilityRole="button" accessibilityLabel="Auslösen" style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: ready ? 1 : 0.4 }}><View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' }} /></Pressable>}
              {problem ? <View style={{ width: 52 }} /> : round('refresh', 'Kamera wechseln', () => setFront(f => !f))}
            </View>}
        </View>
      </View>
    </Modal>
  );
}
