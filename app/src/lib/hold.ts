/* Solange jemand ein Foto aufnimmt oder etwas ausfüllt, lädt sich die Web-App nicht von selbst neu (update.ts). */
import { useEffect } from 'react';

let holds = 0;
export const onHold = () => holds > 0;
export function hold() { holds++; let on = true; return () => { if (on) { on = false; holds--; } }; }
/** Seite mit wichtigen Eingaben: kein Neuladen, solange sie offen ist */
export function useHold() { useEffect(() => hold(), []); }
