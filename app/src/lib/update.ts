/* Web-App: alte Versionen automatisch ersetzen.
 *
 * Ein Browser-Tab kann tagelang eine alte App-Version weiterlaufen lassen – und beim Zurückblättern oder
 * Wiederherstellen eines Tabs holt der Browser sie sogar aus dem Speicher. Darum vergleicht die App ihr eigenes
 * JS-Paket mit dem, das der Server gerade ausliefert (`/api/meta.webBundle`), und lädt bei Abweichung einmal neu:
 * beim Start und immer, wenn man zur App zurückkehrt (Tab wieder sichtbar). Nicht während man etwas ausfüllt oder ein Foto
 * aufnimmt: Auch die Rückkehr aus der Kamera zählt als „wieder sichtbar“ und hätte sonst Code und Foto gelöscht. */
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { API_URL } from './api';
import { shopSite } from './door';
import { onHold } from './hold';

const KEY = 'bringmove.reloadedFor';

/** Pfad des laufenden JS-Pakets, z. B. /_expo/static/js/web/entry-abc.js (ohne /app davor) */
function runningBundle(): string | null {
  if (typeof document === 'undefined') return null;
  for (const s of Array.from(document.scripts)) {
    const m = /\/_expo\/static\/js\/web\/[^"'?#]+\.js/.exec(s.src || '');
    if (m) return m[0];
  }
  return null;
}

/** Steht gerade etwas in einem Eingabefeld? Dann erst beim nächsten Zurückkehren neu laden */
const filling = () => Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')).some(el => !!el.value && !['checkbox', 'radio', 'range', 'hidden'].includes(el.type));

export async function checkForUpdate() {
  const mine = runningBundle();
  if (!mine || onHold() || filling()) return false;
  let latest: string | null = null;
  try {
    const r = await fetch(`${API_URL}/api/meta`, { cache: 'no-store' });
    if (!r.ok) return false;
    latest = ((await r.json()) as { webBundle?: string | null; shopBundle?: string | null })[shopSite ? 'shopBundle' : 'webBundle'] ?? null;
  } catch { return false; }
  if (!latest || latest === mine || onHold() || filling()) return false;
  // Höchstens einmal pro neuer Version neu laden (kein Endlos-Neuladen, falls etwas schiefgeht)
  try { if (sessionStorage.getItem(KEY) === latest) return false; sessionStorage.setItem(KEY, latest); } catch { /* privat-Modus */ }
  location.reload();
  return true;
}

/** Einmal im Wurzel-Layout aufrufen */
export function useWebUpdates() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    void checkForUpdate();
    const onShow = () => { if (document.visibilityState === 'visible') void checkForUpdate(); };
    // pageshow mit persisted = Seite kam aus dem Zurück-Speicher des Browsers
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) void checkForUpdate(); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('pageshow', onPageShow);
    return () => { document.removeEventListener('visibilitychange', onShow); window.removeEventListener('pageshow', onPageShow); };
  }, []);
}
