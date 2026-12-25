/* Auftragsliste des Kuriers: sagt ehrlich, warum nichts (oder nicht alles) zu sehen ist – Prüfung läuft, Selfie fehlt,
 * dazu „Weitere Aufträge“ mit dem Grund je Auftrag (backend: marketOthers in orders.ts). */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Grid, Info, LinkBtn, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type Me, type Order } from '@/lib/api';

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

/** Alle übrigen offenen Aufträge: ansehen darf jeder, anbieten nur mit passendem Fahrzeug bzw. passender Transportart */
export function useOtherJobs(everywhere = false, enabled = true) {
  return useQuery({ queryKey: ['market-others', everywhere], queryFn: () => get<Order[]>(`/driver/market/others${everywhere ? '?all=1' : ''}`), enabled, refetchInterval: 20_000 });
}

const PAGE = 15;
export function OtherJobs({ jobs, card }: { jobs: Order[]; card: (o: Order) => ReactNode }) {
  const [max, setMax] = useState(PAGE);
  if (!jobs.length) return null;
  return (
    <>
      <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginTop: 4 }}>
        <T w="bold" size={17} color={C.navy}>Weitere Aufträge</T>
        <T size={14} color={C.muted}>Ansehen kannst du alle. Anbieten geht, wenn dein Fahrzeug oder deine Transportart passt.</T>
      </View>
      <Grid>{jobs.slice(0, max).map(card)}</Grid>
      {jobs.length > max && <LinkBtn label="Mehr anzeigen" size={15} onPress={() => setMax(max + PAGE)} />}
    </>
  );
}

/** Auf der Auftragsseite: was fehlt, um anzubieten */
export function CannotOffer({ why }: { why: string }) {
  return (
    <>
      <Info icon="alert"><T w="bold" size={15} color={C.navy}>{why}</T><T size={14} color={C.navySoft}>Du kannst den Auftrag ansehen, aber nicht anbieten. Auch ein geliehenes Auto zählt erst, wenn es in deinem Profil steht und wir Führerschein und Fahrzeug geprüft haben.</T></Info>
      <Button label="Transportarten und Fahrzeug" kind="outline" onPress={() => router.push('/driver/modes')} />
    </>
  );
}
