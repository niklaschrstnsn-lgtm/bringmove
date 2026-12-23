/* Auftragsliste des Kuriers: sagt ehrlich, warum nichts (oder nicht alles) zu sehen ist – Prüfung läuft, Selfie fehlt,
 * Fahrzeug/Transportart passt nicht, Umkreis oder Zeiten zu eng (backend: marketHidden in orders.ts, nur Zahlen). */
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Empty, Info, LinkBtn } from '@/components/ui';
import { MODE_LABEL } from '@/components/Modes';
import { useSession } from '@/lib/session';
import { get, type MarketHidden, type Me } from '@/lib/api';
import { sizeName } from '@/lib/format';

/** Darf der Kurier Aufträge sehen? Gleiche Regel wie assertCanWork im Backend */
export const marketOpen = (me?: Me | null) => me?.driver?.verification === 'verified' && me.driver.selfieStatus === 'ok';

export function MarketLocked({ me }: { me?: Me | null }) {
  if (!me?.driver) return null;
  const v = me.driver.verification;
  if (v !== 'verified' && v !== 'pending') return <Empty icon="clock" title="Noch keine Aufträge" text="Was du als Nächstes tun kannst, steht auf deiner Startseite." />;
  return v === 'verified'
    ? <Empty icon="clock" title="Live-Selfie noch offen" text="Sobald dein Live-Selfie bestätigt ist, siehst du hier wieder Aufträge. Den Stand siehst du auf deiner Startseite." />
    : <Empty icon="clock" title="Deine Prüfung läuft noch" text="Unser Team sieht sich deine Unterlagen an. Danach siehst du hier Aufträge und kannst online gehen. Wir benachrichtigen dich." />;
}

const n = (x: number) => x === 1 ? '1 offene Anfrage' : `${x} offene Anfragen`;
export function HiddenJobs({ everywhere, onShowAll }: { everywhere?: boolean; onShowAll: () => void }) {
  const { me } = useSession();
  const { data: h } = useQuery({ queryKey: ['market-hidden'], queryFn: () => get<MarketHidden>('/driver/market/hidden'), refetchInterval: 15_000 });
  const d = me?.driver;
  if (!h || !d) return null;
  const modes = d.modes ?? ['car'], car = modes.includes('car');
  const mine = [car && (d.vehicle.name ? `${d.vehicle.name}${d.vehicle.fits ? `, bis Größe ${sizeName(d.vehicle.fits)}` : ''}` : MODE_LABEL.car), ...modes.filter(m => m !== 'car').map(m => MODE_LABEL[m])].filter(Boolean).join(' · ');
  const away = everywhere ? 0 : h.area + h.schedule;
  const why = [h.area && 'außerhalb deines Umkreises', h.schedule && 'außerhalb deiner Zeiten'].filter(Boolean).join(' oder ');
  return (
    <>
      {!!away && <View><Info tone="grey">{`${n(away)} ${away === 1 ? 'liegt' : 'liegen'} ${why}.`}</Info><LinkBtn label="Alle Aufträge anzeigen" size={14} onPress={onShowAll} /></View>}
      {!!h.mode && <View><Info tone="grey">{`${n(h.mode)} ${h.mode === 1 ? 'passt' : 'passen'} nicht zu dem, womit du lieferst (${mine}), zum Beispiel wegen Größe, Gewicht oder Strecke.`}</Info>
        <LinkBtn label={car ? 'Mein Fahrzeug ansehen' : 'Meine Transportarten ansehen'} size={14} onPress={() => router.push(car ? '/driver/vehicle' : '/driver/modes')} /></View>}
    </>
  );
}
