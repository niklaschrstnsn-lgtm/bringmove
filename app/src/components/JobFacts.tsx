/* Auf der Auftragskarte: wie weit weg, wie lang die Strecke ist und womit man ungefähr rechnen kann (App-Test 25.12.2026) */
import { View } from 'react-native';
import { T } from './ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { payoutFor, useFees } from '@/lib/fees';
import type { Order } from '@/lib/api';

const km = (n: number) => `${String(n).replace('.', ',')} km`;
/** Grobe Fahrzeit je Transportart (Durchschnitt in der Stadt, ohne Laden und Tragen) – immer als „ca.“ */
const SPEED = { car: 25, cargobike: 13, bike: 15, foot: 4.5 } as const;
export function rideMinutes(distance: number | null | undefined, mode: keyof typeof SPEED = 'car') {
  if (distance == null) return null;
  return Math.max(5, Math.ceil(distance / SPEED[mode] * 60 / 5) * 5);
}
const minutes = (m: number) => m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`;
/** Weg, Richtpreis und Auszahlung als einzelne Zeilen, für Karten mit eigenem Aufbau */
export function useJobFacts(o: Order) {
  const fees = useFees();
  const h = o.priceHint, mode = o.fitModes?.[0] ?? 'car', dur = rideMinutes(h?.km, mode);
  const way = [o.distanceKm != null ? `${km(o.distanceKm)} entfernt` : null, h?.km != null ? `Strecke ${km(h.km)}` : null, dur ? `Fahrzeit ca. ${minutes(dur)}` : null].filter(Boolean).join(' · ');
  // Privat ohne Gewerbe zählt nur der Fahrtkosten-Richtwert, wie auf der Angebotsseite
  const open = o.status === 'open' && !o.direct?.waiting && !!h;
  const price = !open ? null : h!.costGuide != null ? `Fahrtkosten ca. ${money(h!.costGuide)}` : `Richtpreis ${h!.min}–${h!.max} €`;
  // Plattformzahlung: was nach der Provision bleibt (bei direkter Bezahlung behält der Kurier alles)
  const pct = fees.commissionPercent ?? 0;
  const net = !open || !pct || h!.costGuide != null ? null : `Für dich nach ${pct} % Provision ca. ${Math.floor(payoutFor(h!.min, pct).net)}–${Math.floor(payoutFor(h!.max, pct).net)} €`;
  return { way, price, net };
}
export function JobFacts({ o }: { o: Order }) {
  const { way, price, net } = useJobFacts(o);
  if (!way && !price) return null;
  return <View style={{ gap: 1 }}>{!!way && <T size={13.5} color={C.navySoft}>{way}</T>}{!!price && <T w="semibold" size={14} color={C.navy}>{price}</T>}{!!net && <T size={13} color={C.muted}>{net}</T>}</View>;
}
