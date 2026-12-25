/* Rückfrage „Große, einfache Ansicht“ an einer Stelle für alle Schalter (Profil, Menü, Start der einfachen Ansicht).
 * Erst nach dem Ja wird umgestellt; gespeichert am Konto, gilt deshalb auf jedem Gerät. */
import { router, usePathname } from 'expo-router';
import { Button, Sheet, T } from './ui';
import { patch, type Me } from '@/lib/api';
import { wantsEasy } from '@/lib/easy';
import { useAction } from '@/lib/hooks';
import { queryClient, useSession } from '@/lib/session';

export const EASY_LABEL = 'Große, einfache Ansicht';
export function EasySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me } = useSession(), { run } = useAction(), on = me ? !wantsEasy(me) : false, page = usePathname() === '/account';
  async function switchLook() {
    onClose();
    const next = await run(() => patch<Me>('/me', { settings: { easy: on } }));
    if (!next) return;
    if (page) router.dismissTo('/customer'); else router.navigate('/customer'); // „Einstellungen“ liegt als eigene Seite über den Reitern
    queryClient.setQueryData(['me'], next);
  }
  return <Sheet visible={visible} onClose={onClose} title={on ? 'Einfache Ansicht einschalten?' : 'Zurück zur normalen Ansicht?'} actions={<>
    <Button label={on ? 'Einfache Ansicht einschalten' : 'Normale Ansicht einschalten'} onPress={() => void switchLook()} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
    <T>{on ? 'Die App zeigt dann große Schrift, große Knöpfe und einfache Seiten. Ihre Aufträge und Nachrichten bleiben unverändert.' : 'Schrift und Seiten sehen dann wieder aus wie vorher. Ihre Aufträge und Nachrichten bleiben unverändert.'}</T>
    <T>{on ? 'Das bleibt für Ihr Konto gespeichert. Sie können es im Profil jederzeit wieder ausschalten.' : 'Sie können die einfache Ansicht im Profil jederzeit wieder einschalten.'}</T>
  </Sheet>;
}
