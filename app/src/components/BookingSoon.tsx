/* Hinweis der Buchungssperre: sagt, was schon geht, statt eine Sackgasse zu zeigen (lib/booking.ts) */
import { Info, T } from './ui';
import { C } from '@/lib/theme';
import { useBookingOpen } from '@/lib/booking';

export function BookingSoon({ courier, text }: { courier?: boolean; text?: string }) {
  if (useBookingOpen()) return null;
  return <Info><T w="bold" size={15} color={C.navy}>{courier ? 'Aufträge starten bald' : 'Buchen startet bald'}</T>
    <T size={14} color={C.navySoft}>{text ?? (courier ? 'Du kannst dich schon prüfen lassen und Aufträge ansehen. Angebote abgeben geht zum Start.' : 'Du kannst dich schon umsehen und Anfragen als Entwurf vorbereiten. Zum Start veröffentlichst du sie mit einem Tipp.')}</T></Info>;
}
