/* Eine Reservierung, für Kunden und für den Laden */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Chip, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { dmy, money } from '@/lib/format';
import type { Reservation } from '@/lib/shops';

const TONE = { open: 'orange', ready: 'green', declined: 'grey', done: 'blue', cancelled: 'grey', expired: 'grey' } as const;
export const until = (t: number) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(t) + ' Uhr';
export function ReservationCard({ r, first, children }: { r: Reservation; first?: boolean; children?: ReactNode }) {
  const shop = r.customer != null;
  return <View style={{ gap: 6, paddingTop: first ? 0 : 16, borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>{r.qty} × {r.article}</T><Chip label={r.label} tone={TONE[r.status]} /></View>
    <T size={14} color={C.muted}>{[shop ? r.customer : r.shop, r.place !== r.shop ? r.place : null, dmy(r.at), r.price == null ? null : money(r.price * r.qty)].filter(Boolean).join(' · ')}</T>
    {r.note && <T raw size={14.5}>„{r.note}“</T>}
    {r.status === 'ready' && r.holdUntil && <T w="medium" color={C.navy}>Abholen bis {until(r.holdUntil)}</T>}
    {['open', 'ready'].includes(r.status) && <T size={14} color={C.navySoft}>Abholcode: <T w="bold" color={C.navy}>{r.code}</T></T>}
    {!shop && r.status === 'ready' && <T size={14} color={C.navySoft}>{[r.address, r.pickupNote].filter(Boolean).join('. ')}</T>}
    {r.answer && <T size={14.5}>{shop ? 'Deine Antwort' : `Antwort von ${r.shop}`}: {r.answer}</T>}
    {children}
  </View>;
}
