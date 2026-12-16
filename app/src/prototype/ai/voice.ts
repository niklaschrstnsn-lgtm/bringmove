/*
 * Sprechen statt tippen (nur Prototyp):
 * 1. Als Claude-Artifact: Diktierfunktion der Seite (claude.use('dictation')) – fragt beim ersten Mal nach Erlaubnis.
 * 2. Sonst im Browser: eingebaute Spracherkennung (Chrome/Edge schicken das Audio dazu an ihren Sprachdienst).
 * 3. Gibt es beides nicht, bleibt das Mikrofon ausgeblendet.
 * Vorlesen der Antworten über claude.use('tts'), wenn vorhanden.
 * Eine gemeinsame Instanz für alle Bildschirme: Text geht nur an den Bildschirm, der das Diktat gestartet hat.
 */
import { useEffect, useState } from 'react';

type Sink = { onText: (text: string, final: boolean) => void; onEnd: () => void };
type State = 'off' | 'idle' | 'listening';

const g = globalThis as any;
let dictation: any = null;
let tts: any = null;
let browserRec: any = null;
let state: State = 'off';
let sink: Sink | null = null;
/** bereits fest erkannte Sätze des laufenden Diktats (onFinal liefert sie einzeln) */
let acc = '';
const join = (a: string, b: string) => [a, b].map(x => x.trim()).filter(Boolean).join(' ');
const watchers = new Set<() => void>();
const notify = () => watchers.forEach(w => w());
const setState = (s: State) => { const was = state; state = s; notify(); if (was === 'listening' && s !== 'listening') { const k = sink; sink = null; k?.onEnd(); } };

let booted = false;
function boot() {
  if (booted) return; booted = true;
  const BrowserSR = g.SpeechRecognition || g.webkitSpeechRecognition;
  if (BrowserSR) Promise.resolve().then(() => { if (state === 'off') setState('idle'); });
  if (g.claude?.use) {
    g.claude.use('dictation').then((d: any) => {
      if (!d) return;
      dictation = d;
      d.onPartial(({ text }: { text: string }) => sink?.onText(join(acc, text), false));
      d.onFinal(({ text }: { text: string }) => { acc = join(acc, text); sink?.onText(acc, true); });
      d.onState(({ state: s }: { state: string }) => setState(s === 'listening' ? 'listening' : 'idle'));
      setState('idle');
    }).catch(() => {});
    g.claude.use('tts').then((t: any) => { tts = t; notify(); }).catch(() => {});
  }
}

/** Mikrofon für einen Bildschirm: start/stop direkt aus dem Klick aufrufen */
export function useVoice() {
  const [, bump] = useState(0);
  useEffect(() => { boot(); const w = () => bump(n => n + 1); watchers.add(w); Promise.resolve().then(w); return () => { watchers.delete(w); }; }, []);
  const s = state;
  const start = (target: Sink) => {
    sink = target; acc = '';
    if (dictation) {
      dictation.start().catch((e: any) => {
        sink = null;
        // „nein“ der Person: Diktat nicht erneut anbieten
        if (e?.code === 'not_granted') { dictation = null; setState(g.SpeechRecognition || g.webkitSpeechRecognition ? 'idle' : 'off'); } else setState('idle');
      });
      return;
    }
    const BrowserSR = g.SpeechRecognition || g.webkitSpeechRecognition;
    if (!BrowserSR) return;
    const rec = new BrowserSR();
    rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e: any) => { const r = e.results[e.results.length - 1]; sink?.onText(r[0].transcript, r.isFinal); };
    rec.onend = () => { browserRec = null; setState('idle'); };
    rec.onerror = () => { browserRec = null; setState('idle'); };
    browserRec = rec; rec.start(); setState('listening');
  };
  const stop = () => { if (dictation) dictation.stop().catch(() => {}); else browserRec?.stop(); };
  return { available: s !== 'off', listening: s === 'listening', start, stop, canSpeak: !!tts, source: dictation ? 'Claude-Diktat' : 'Spracherkennung des Browsers' };
}

/** Antwort vorlesen (nur wenn die Seite es kann); Fehler werden ignoriert */
export const canSpeak = () => !!tts;
export function speak(text: string) { tts?.speak(text.slice(0, 1900), { language: 'de' }).catch(() => {}); }
export function stopSpeaking() { try { tts?.stop(); } catch { /* egal */ } }
