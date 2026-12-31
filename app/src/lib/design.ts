/* Design der App: Blau (Standard), Dunkel, Grün oder Glas (Wunsch Eigentümer, 26.12.2026). Farben stehen in lib/theme.ts.
 * Am Konto gespeichert (me.settings.design). Auf der Seite /design gilt sofort, was angetippt ist; gespeichert wird erst mit „Übernehmen“. */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { storage } from './api';
import { useSession } from './session';
import { applyDesign, design, isDesign, watchEasy, type Design } from './theme';

const KEY = 'bringmove.design';
try { const v = (globalThis as any).localStorage?.getItem(KEY); if (isDesign(v)) applyDesign(v); } catch { /* kein Speicher */ }

let draft: Design | null = null;
const listeners = new Set<() => void>();
const watch = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
/** Vorschau setzen oder mit null verwerfen */
export function tryDesign(d: Design | null) { draft = d; listeners.forEach(f => f()); }
export const useDraft = () => useSyncExternalStore(watch, () => draft, () => null);

/** Hält die Farben passend zu Konto und Vorschau. Der Rückgabewert dient als key wie bei useEasyLook. Ohne Konto und auf den Bestätigungsseiten bleibt Blau. */
export function useDesign(path: string): Design {
  const { me } = useSession(), wish = useDraft();
  const now = useSyncExternalStore(watchEasy, () => design.name, () => 'blau' as Design);
  const saved: Design = me && !me.contactOpen && !me.termsRequired && isDesign(me.settings.design) ? me.settings.design : 'blau';
  const preview = path === '/design', want = preview && wish ? wish : saved;
  useLayoutEffect(() => { if (!preview && draft) tryDesign(null); }, [preview]);
  useLayoutEffect(() => { applyDesign(want); }, [want]);
  useLayoutEffect(() => { void storage.set(KEY, saved); }, [saved]);
  // Seitenrand im Browser (Überziehen am Handy) und helle oder dunkle Bedienelemente
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const css = document.documentElement.style; css.colorScheme = now === 'dunkel' ? 'dark' : 'light'; css.backgroundColor = now === 'dunkel' ? '#0E1424' : now === 'glas' ? '#EDEEFF' : ''; document.body.style.backgroundColor = now === 'glas' ? '#EDEEFF' : ''; // iPhone: Rand unter der Leiste

  }, [now]);
  return now;
}
