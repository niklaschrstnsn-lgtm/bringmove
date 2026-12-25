/* Ansicht „Einfach & groß“: am Konto gespeichert (me.settings.easy), nur für Kundenkonten */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { storage, type Me } from './api';
import { applyEasy, easy, EASY_KEY, watchEasy } from './theme';
import { useSession } from './session';

export const wantsEasy = (me: Pick<Me, 'role' | 'shopAccount' | 'settings'>) => me.role === 'customer' && !me.shopAccount && me.settings.easy === true;

/** Hält die Ansicht passend zum Konto. Der Rückgabewert dient als key: Wechselt er, baut die App alle Seiten mit den neuen Farben neu auf.
 *  Abgemeldet bleibt die letzte Ansicht dieses Geräts stehen. */
export function useEasyLook(): string {
  const { me } = useSession();
  const on = useSyncExternalStore(watchEasy, () => easy.on, () => false);
  const want = me ? wantsEasy(me) : null;
  useLayoutEffect(() => {
    if (want === null || want === easy.on) return;
    applyEasy(want);
    void storage.set(EASY_KEY, want ? '1' : '0');
  }, [want]);
  return on ? 'easy' : 'normal';
}
