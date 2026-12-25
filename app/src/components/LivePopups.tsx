/* Fenster für zwei Momente, in denen jemand wartet: „Dein Kurier ist da“ (Kunde) und „Neue Direktbuchung“ (Kurier).
 * Jedes Fenster kommt je Auftrag einmal auf diesem Gerät, nie beim Tippen, Buchen, Fahren oder während einer Übergabe (POPUP_QUIET in lib/session.tsx)
 * und nur, solange es noch stimmt – der Auftrag wird vorher frisch geladen. Auslöser sind die ungelesenen Meldungen at_dropoff und direct_booking. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import { get, post, storage, type Notification, type Order } from '@/lib/api';
import { useOrder } from '@/lib/hooks';
import { linkTo, POPUP_TYPES, popupQuiet, queryClient, refreshAll, useSession } from '@/lib/session';
import { Button, sheetsOpen, Sheet, T } from './ui';

const KEY = 'bringmove.popups', KEEP = 50, RETRY = 5000;
const seenKeys = async (): Promise<string[]> => { try { const l = JSON.parse((await storage.get(KEY)) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const remember = async (k: string) => storage.set(KEY, JSON.stringify([...(await seenKeys()).filter(x => x !== k), k].slice(-KEEP)));
/** Stimmt die Meldung noch? (Übergabe schon erledigt oder Buchung schon beantwortet → kein Fenster) */
const current = (type: string, o: Order) => type === 'at_dropoff' ? o.status === 'at_dropoff' : o.status === 'open' && !!o.direct?.waiting;

type Popup = { n: Notification; id: string; uid: string };

export function LivePopups() {
  const { me, hideToast } = useSession();
  const path = usePathname();
  const [shown, setShown] = useState<Popup | null>(null);
  const [tick, setTick] = useState(0);
  const now = useRef({ path, uid: me?.id });
  useEffect(() => { now.current = { path, uid: me?.id }; }, [path, me?.id]);

  const uid = me?.id, popup = shown && shown.uid === uid ? shown : null, unread = me?.unreadNotifications ?? 0;
  const ready = !!me && !me.contactOpen && !me.termsRequired;
  useEffect(() => {
    if (!uid || !ready || !unread || popup || popupQuiet(path)) return;
    let stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => { if (!stop) timer = setTimeout(() => setTick(t => t + 1), RETRY); };
    void (async () => {
      const list = (await get<Notification[]>('/notifications')).filter(n => !n.read && POPUP_TYPES.includes(n.type) && n.link?.params?.id);
      const seen = list.length ? await seenKeys() : [];
      for (const n of list) {
        const id = n.link!.params!.id, key = `${n.type}:${id}`;
        if (seen.includes(key)) continue;
        const o = await get<Order>(`/orders/${id}`).catch(() => null);
        if (stop) return;
        if (!o || !current(n.type, o)) continue;
        // Inzwischen weitergegangen oder anderes Fenster offen → gleich noch einmal
        if (popupQuiet(now.current.path) || now.current.uid !== uid) return;
        if (sheetsOpen()) return later();
        queryClient.setQueryData(['order', id], o); // frischer Stand, sonst schlösse sich das Fenster wegen eines alten sofort wieder
        hideToast(); setShown({ n, id, uid });
        await remember(key);
        return;
      }
    })().catch(later); // kein Internet → später noch einmal
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [uid, ready, unread, path, popup, tick, hideToast]);

  const done = useCallback(() => setShown(null), []);
  if (!popup) return null;
  return <PopupSheet key={popup.n.id} {...popup} onDone={done} />;
}

function PopupSheet({ n, id, onDone }: Popup & { onDone: () => void }) {
  const o = useOrder(id).data;
  const arrived = n.type === 'at_dropoff';
  const [open, setOpen] = useState(true);
  // Hat sich die Sache erledigt, während das Fenster offen ist, schließt es sich
  const visible = open && !(o && !current(n.type, o));
  // Erst zufahren lassen, dann abräumen
  useEffect(() => { if (visible) return; const t = setTimeout(onDone, 400); return () => clearTimeout(t); }, [visible, onDone]);
  const go = () => { setOpen(false); void post(`/notifications/${n.id}/read`).catch(() => {}).then(() => refreshAll()); linkTo(n.link); };
  return (
    <Sheet visible={visible} onClose={() => setOpen(false)} title={arrived ? 'Dein Kurier ist da' : 'Neue Direktbuchung'}
      actions={<><Button label={arrived ? 'Code zeigen' : 'Ansehen'} onPress={go} /><Button label="Später" kind="link" onPress={() => setOpen(false)} /></>}>
      <T raw={n.type === 'message'}>{n.body}</T>
    </Sheet>
  );
}
