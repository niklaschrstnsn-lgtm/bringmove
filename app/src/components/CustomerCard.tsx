/* Kleines Kundenprofil für Kuriere: Vorname, Bild, aktiv seit, Sterne, Transporte (backend: customerPublic in profile.ts).
 * Bewusst ohne Nachname, Kontaktdaten und Kommentare. */
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Stars, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type CustomerPublic } from '@/lib/api';
import { monthYear, rating } from '@/lib/format';

export function CustomerCard({ orderId }: { orderId: string }) {
  const { data: c } = useQuery({ queryKey: ['order-customer', orderId], queryFn: () => get<CustomerPublic>(`/orders/${orderId}/customer`), staleTime: 60_000, retry: false });
  if (!c) return null;
  return (
    <View style={{ gap: 10 }}>
      <T w="bold" size={16} color={C.navy}>Kunde</T>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar initials={c.initial} size={48} uri={c.avatarUrl} />
        <View style={{ flex: 1, gap: 1 }}>
          <T w="semibold" size={16} color={C.navy}>{c.firstName}</T>
          {c.rating != null
            ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={c.rating} size={14} /><T size={14}>{`${rating(c.rating)} · ${c.ratingCount} Bewertung${c.ratingCount === 1 ? '' : 'en'}`}</T></View>
            : <T size={14} color={C.muted}>Noch keine Bewertungen</T>}
          <T size={13} color={C.muted}>{`${c.transports} Transport${c.transports === 1 ? '' : 'e'} · Aktiv seit ${monthYear(c.memberSince)}`}</T>
        </View>
      </View>
    </View>
  );
}
