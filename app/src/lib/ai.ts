/* KI-Hilfe (backend ai.ts): Text schicken, Vorschlag bekommen. Wirft nie: Klappt etwas nicht, geht es mit dem normalen Formular weiter.
 * Notfall und Betrug prüft der Aufrufer VORHER mit wayFor (lib/wegweiser.ts). */
import { ApiError, post } from './api';

export type AiSuggestion = { title?: string; size?: string; assembly?: string; helpers?: number; /** JJJJ-MM-TT */ day?: string; slot?: string };
const LATER = 'Die KI-Hilfe ist gerade nicht verfügbar. Füll die Anfrage bitte selbst aus.';
export async function askAi(text: string, waitMs = 13_000): Promise<{ suggestion: AiSuggestion | null; message: string | null }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<{ suggestion: null; message: string }>(ok => { timer = setTimeout(() => ok({ suggestion: null, message: LATER }), waitMs); });
  try { return await Promise.race([post<{ suggestion: AiSuggestion | null; message: string | null }>('/ai/request', { text: text.slice(0, 2000) }), late]); }
  catch (e) { return { suggestion: null, message: e instanceof ApiError && e.status !== 500 ? e.message : LATER }; }
  finally { clearTimeout(timer); }
}

/* Satz von der Startseite (WishBox) → KI-Assistent (customer/ki.tsx). Nur im Arbeitsspeicher und nur für dasselbe Konto */
let wish: { uid: string; text: string } | null = null;
export const keepWish = (uid: string, text: string | null) => { wish = text ? { uid, text } : null; };
export const wishOf = (uid?: string) => wish && wish.uid === uid ? wish.text : '';
