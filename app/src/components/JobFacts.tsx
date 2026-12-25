/* Auf der Auftragskarte: wie weit weg, wie lang die Strecke ist und womit man ungefähr rechnen kann (App-Test 25.12.2026) */
import { View } from 'react-native';
import { T } from './ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import type { Order } from '@/lib/api';

const km = (n: number) => `${String(n).replace('.', ',')} km`;
export function JobFacts({ o }: { o: Order }) {
  const h = o.priceHint, way = [o.distanceKm != null ? `${km(o.distanceKm)} entfernt` : null, h?.km != null ? `Strecke ${km(h.km)}` : null].filter(Boolean).join(' · ');
  // Privat ohne Gewerbe zählt nur der Fahrtkosten-Richtwert, wie auf der Angebotsseite
  const price = o.status !== 'open' || o.direct?.waiting || !h ? null : h.costGuide != null ? `Fahrtkosten ca. ${money(h.costGuide)}` : `Richtpreis ${h.min}–${h.max} €`;
  if (!way && !price) return null;
  return <View style={{ gap: 1 }}>{!!way && <T size={13.5} color={C.navySoft}>{way}</T>}{!!price && <T w="semibold" size={14} color={C.navy}>{price}</T>}</View>;
}
