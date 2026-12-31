/* „Mit der KI sprechen“ (customer/ki.tsx, Wunsch Eigentümer 31.12.2026): Der Browser liest die Antwort vor und hört danach von selbst zu.
 * Kein Telefonanruf und keine Aufnahme bei BringMove: Vorlesen und Zuhören macht der Browser. Was verstanden wurde, geht wie getippt weiter. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { aloud } from './gespraech';

const web = Platform.OS === 'web';
const recognition = () => web ? (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition : undefined;
const synth = () => web && typeof SpeechSynthesisUtterance !== 'undefined' ? globalThis.speechSynthesis : undefined;
export const canCall = () => !!recognition() && !!synth();
/** off: aufgelegt · speak: liest vor · listen: hört zu · think: die KI überlegt · wait: wartet auf Tippen */
export type CallPhase = 'off' | 'speak' | 'listen' | 'think' | 'wait';

export function useCall(onHeard: (words: string) => void) {
  const [phase, setPhase] = useState<CallPhase>('off'), [said, setSaid] = useState(''), [problem, setProblem] = useState('');
  const active = useRef(false), rec = useRef<any>(null), run = useRef(0), keep = useRef<SpeechSynthesisUtterance[]>([]), heardBy = useRef(onHeard);
  useEffect(() => { heardBy.current = onHeard; });

  /** Vorlesen und Zuhören anhalten; spätere Rückmeldungen des Browsers zählen nicht mehr */
  const hush = useCallback(() => { run.current++; synth()?.cancel(); const r = rec.current; rec.current = null; r?.abort?.(); return run.current; }, []);
  const end = useCallback(() => { active.current = false; hush(); setPhase('off'); setSaid(''); setProblem(''); }, [hush]);
  useEffect(() => { // Seite im Hintergrund oder verlassen: auflegen
    const away = () => { if (document.hidden) end(); };
    if (web) document.addEventListener('visibilitychange', away);
    return () => { active.current = false; hush(); if (web) document.removeEventListener('visibilitychange', away); };
  }, [end, hush]);

  const listen = () => {
    const R = recognition(); if (!R || !active.current) return;
    const id = hush(), r = new R(); rec.current = r; r.lang = 'de-DE'; r.interimResults = true;
    let heard = '', failed = '';
    r.onresult = (e: any) => { if (id !== run.current) return; heard = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); setSaid(heard); };
    r.onerror = (e: any) => { failed = e.error; };
    r.onend = () => {
      if (id !== run.current) return;
      rec.current = null;
      if (heard) { setPhase('think'); heardBy.current(heard); return; }
      // manche Handys verlangen zum Zuhören ein Tippen: dann wartet das Gespräch auf den Knopf
      setProblem(failed === 'not-allowed' || failed === 'service-not-allowed' ? 'Tipp auf das Mikrofon und erlaube es.' : failed && failed !== 'no-speech' && failed !== 'aborted' ? 'Das Zuhören klappt gerade nicht.' : 'Ich habe nichts gehört.');
      setPhase('wait');
    };
    try { r.start(); setProblem(''); setSaid(''); setPhase('listen'); setTimeout(() => { if (rec.current === r) r.stop?.(); }, 25_000); } catch { rec.current = null; setPhase('wait'); }
  };
  /** Vorlesen; then: danach zuhören */
  const say = (text: string, then: boolean) => {
    const s = synth(); if (!s || !active.current) return;
    const id = hush(); setPhase('speak'); setSaid('');
    let over = false; const done = () => { if (over || id !== run.current) return; over = true; if (then) listen(); else setPhase('wait'); };
    // satzweise, weil manche Browser lange Texte mittendrin abbrechen
    const parts = aloud(text).split(/(?<=[^\d][.?!])\s+(?=[A-ZÄÖÜ])/), voices = s.getVoices().filter(v => v.lang.replace('_', '-').startsWith('de')), // die natürlichste Stimme, die das Gerät mitbringt
      voice = voices.find(v => /premium|enhanced|erweitert|natural|neural|siri/i.test(v.name + v.voiceURI)) ?? voices.find(v => v.localService) ?? voices[0];
    keep.current = parts.map((p, i) => { const u = new SpeechSynthesisUtterance(p); u.lang = 'de-DE'; if (voice) u.voice = voice; if (i === parts.length - 1) { u.onend = done; u.onerror = done; } return u; });
    keep.current.forEach(u => s.speak(u));
    setTimeout(done, 3000 + text.length * 110); // falls der Browser das Ende nicht meldet
  };
  return {
    phase, said, problem, active, say, listen, hush, end,
    start: (first: string) => { active.current = true; setProblem(''); say(first, true); },
    stop: () => rec.current?.stop?.(),
  };
}
