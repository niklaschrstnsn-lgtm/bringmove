/* Diktieren im Browser: Stimme → Text im Eingabefeld. Abgeschickt wird dabei nie etwas. Zuhören macht der Sprachdienst des Browsers (Google, Apple …),
 * BringMove bekommt keine Aufnahme. Das ganze Gespräch der Ansicht „Einfach & groß“ steht in customer/sprechen.tsx. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

const recognition = () => Platform.OS === 'web' ? (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition : undefined;
export const canDictate = () => !!recognition();
export type Dictation = { listening: boolean; problem: string; start: (onText: (heard: string) => void) => void; stop: () => void; cancel: () => void };
export function useDictation(): Dictation {
  const [listening, setListening] = useState(false), [problem, setProblem] = useState(''), rec = useRef<any>(null);
  const cancel = useCallback(() => { const r = rec.current; rec.current = null; r?.abort?.(); setListening(false); }, []);
  useEffect(() => { // Seite im Hintergrund oder verlassen: Mikrofon aus
    const away = () => { if (document.hidden) cancel(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', away);
    return () => { const r = rec.current; rec.current = null; r?.abort?.(); if (Platform.OS === 'web') document.removeEventListener('visibilitychange', away); };
  }, [cancel]);
  /** onText bekommt laufend alles, was seit dem Start verstanden wurde */
  const start = (onText: (heard: string) => void) => {
    const R = recognition(); if (!R) return;
    cancel(); setProblem('');
    const r = new R(); let heard = '', failed = ''; rec.current = r; r.lang = 'de-DE'; r.interimResults = true;
    r.onresult = (e: any) => { if (rec.current !== r) return; heard = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); if (heard) onText(heard); };
    r.onerror = (e: any) => { failed = e.error; };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null; setListening(false);
      if (heard) return;
      setProblem(failed === 'not-allowed' || failed === 'service-not-allowed' ? 'Das Mikrofon ist nicht freigegeben. Du kannst einfach schreiben.' : failed && failed !== 'no-speech' && failed !== 'aborted' ? 'Das Zuhören klappt gerade nicht. Du kannst einfach schreiben.' : 'Ich habe nichts gehört. Tipp noch einmal auf das Mikrofon oder schreib es auf.');
    };
    try { r.start(); setListening(true); setTimeout(() => { if (rec.current === r) r.stop?.(); }, 30_000); } catch { rec.current = null; setProblem('Das Zuhören klappt gerade nicht. Du kannst einfach schreiben.'); }
  };
  return { listening, problem, start, stop: () => rec.current?.stop?.(), cancel };
}
