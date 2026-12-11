/* Vertrauens-Merkmale eines Marktplatz-Kontos (wie bei Kleinanzeigen): Zufriedenheit, Freundlich, Zuverlässig,
 * Antwortzeit, aktiv seit, Anzeigen online. Werte rechnet das Backend aus echten Daten (profile.ts). */
import { View } from 'react-native';
import { Icon, T } from '@/components/ui';
import { Badge } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { monthYear } from '@/lib/format';
import type { MarketSeller } from '@/lib/api';

const SAT = { top: ['Zufriedenheit: TOP', 'green'], ok: ['Zufriedenheit: OK', 'grey'], low: ['Zufriedenheit: Na ja', 'orange'] } as const;

export function TrustBadges({ s, center }: { s: MarketSeller; center?: boolean }) {
  const sat = s.satisfaction ? SAT[s.satisfaction] : null;
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: center ? 'center' : 'flex-start' }}>
      {s.business && <Badge label="Händler" tone="orange" />}
      {sat && <Badge label={sat[0]} tone={sat[1]} />}
      {s.friendly && <Badge label="Freundlich" tone="green" />}
      {s.reliable && <Badge label="Zuverlässig" tone="green" />}
      {s.phoneVerified && <Badge label="Telefon bestätigt" tone="green" />}
      {s.identityVerified && <Badge label="Identität geprüft" tone="green" />}
    </View>
  );
}

export function TrustFacts({ s }: { s: MarketSeller }) {
  const line = (icon: 'clock' | 'cal' | 'tag' | 'check', text: string) => (
    <View key={text} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={icon} size={16} color={C.muted} /><T size={14} color={C.muted}>{text}</T></View>
  );
  return (
    <View style={{ gap: 4 }}>
      {s.replyLabel ? line('clock', s.replyLabel) : null}
      {line('cal', `Aktiv seit ${monthYear(s.memberSince)}`)}
      {s.activeItems != null ? line('tag', `${s.activeItems} Anzeige${s.activeItems === 1 ? '' : 'n'} online`) : null}
      {s.sales > 0 ? line('check', `${s.sales} Verkauf${s.sales === 1 ? '' : 'e'} über BringMove`) : null}
    </View>
  );
}
