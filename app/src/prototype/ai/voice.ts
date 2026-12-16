/*
 * Sprechen statt tippen (nur Prototyp):
 * 1. Als Claude-Artifact: Diktierfunktion der Seite (claude.use('dictation')) – fragt beim ersten Mal nach Erlaubnis.
 * 2. Sonst im Browser: eingebaute Spracherkennung (Chrome/Edge schicken das Audio dazu an ihren Sprachdienst).
 * 3. Gibt es beides nicht, bleibt das Mikrofon ausgeblendet.
 * Vorlesen der Antworten über claude.use('tts'), wenn vorhanden.
 * Eine gemeinsame Instanz für alle Bildschirme: Text geht nur an den Bildschirm, der das Diktat gestartet hat.
 * Datenschutz: Diktat und Vorlesen werden erst nach ausdrücklicher Zustimmung verbunden (consent.ts, „voice“);
 * bei Widerruf wird sofort gestoppt. Vorgelesener Text läuft durch maskPrivate (keine Adressen).
 */
import { useEffect, useState } from 'react';
import { consent, onConsent, useConsent } from './consent';
import { maskPrivate } from '../persist';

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
let claudeBooted = false;
const wired = new WeakSet<object>();
function boot() {
  if (booted) return; booted = true;
  const BrowserSR = g.SpeechRecognition || g.webkitSpeechRecognition;
  // Im Claude-Artifact kann es ein Diktat geben – das Mikrofon zeigen, es fragt vor der Nutzung nach Zustimmung
  if (BrowserSR || g.claude?.use) Promise.resolve().then(() => { if (state === 'off') setState('idle'); });
  bootClaude();
}
/** Diktat und Vorlesen der Claude-Seite erst nach Zustimmung verbinden */
function bootClaude() {
  if (claudeBooted || consent().voice !== true) return; claudeBooted = true;
  if (g.claude?.use) {
    g.claude.use('dictation').then((d: any) => {
      if (!d) { if (!(g.SpeechRecognition || g.webkitSpeechRecognition)) setState('off'); return; }
      if (consent().voice !== true) return;
      dictation = d;
      // nach Widerruf und neuer Zustimmung dieselbe Instanz nicht doppelt verdrahten
      if (wired.has(d)) { setState('idle'); return; }
      wired.add(d);
      d.onPartial(({ text }: { text: string }) => sink?.onText(join(acc, text), false));
      d.onFinal(({ text }: { text: string }) => { acc = join(acc, text); sink?.onText(acc, true); });
      d.onState(({ state: s }: { state: string }) => setState(s === 'listening' ? 'listening' : 'idle'));
      setState('idle');
    }).catch(() => {});
    g.claude.use('tts').then((t: any) => { if (consent().voice === true) { tts = t; notify(); } }).catch(() => {});
  }
}
onConsent(c => {
  if (c.voice === true) { if (booted) bootClaude(); notify(); return; }
  // widerrufen: laufendes Zuhören und Vorlesen beenden, Verbindungen vergessen
  try { dictation?.stop(); } catch { /* egal */ }
  try { browserRec?.stop(); } catch { /* egal */ }
  try { tts?.stop(); } catch { /* egal */ }
  dictation = null; tts = null; claudeBooted = false;
  setState(g.SpeechRecognition || g.webkitSpeechRecognition ? 'idle' : 'off');
});

/** Mikrofon für einen Bildschirm: start/stop direkt aus dem Klick aufrufen */
const snapshot = () => ({ state, tts: !!tts, dictation: !!dictation });
export function useVoice() {
  // Zustand über React-State, damit Änderungen der gemeinsamen Instanz sicher neu gezeichnet werden
  const [snap, setSnap] = useState(snapshot);
  useEffect(() => { boot(); const w = () => setSnap(snapshot()); watchers.add(w); Promise.resolve().then(w); return () => { watchers.delete(w); }; }, []);
  const c = useConsent();
  const s = snap.state;
  const start = (target: Sink) => {
    if (consent().voice !== true) return;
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
  const allowed = c.voice;
  return {
    /** technisch möglich (Diktat oder Browser-Spracherkennung vorhanden) */
    available: s !== 'off',
    /** Zustimmung: true = erlaubt, false = abgelehnt (Mikrofon ausblenden), null = noch nicht gefragt */
    allowed, listening: s === 'listening', start, stop, canSpeak: snap.tts && allowed === true,
    source: snap.dictation ? 'Claude-Diktat' : g.claude?.use ? 'Claude-Diktat (nach Zustimmung)' : 'Spracherkennung des Browsers',
  };
}

/** Antwort vorlesen (nur wenn die Seite es kann); Fehler werden ignoriert */
export const canSpeak = () => !!tts && consent().voice === true;
export function speak(text: string) { if (canSpeak()) tts.speak(maskPrivate(text, 'deine Adresse').slice(0, 1900), { language: 'de' }).catch(() => {}); }
export function stopSpeaking() { try { tts?.stop(); } catch { /* egal */ } }
