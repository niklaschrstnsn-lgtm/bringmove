/* Freiwilliges Kurier-Abo – nur vorbereitet (backend/src/subscription.ts). Kein Abschluss möglich. Seite nur in der Demo erreichbar,
 * weil Kündigung und Widerruf noch Platzhalter für den Anwalt sind (showWithdrawal in lib/legal.ts). */
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Card, Empty, HeaderSub, Icon, Info, List, Loading, Row, Screen, T } from '@/components/ui';
import { Soon } from '@/components/Soon';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { showWithdrawal } from '@/lib/legal';
import { money } from '@/lib/format';

const RULES = ['Freiwillig: Du kannst BringMove auch ohne Abo vollständig nutzen.', 'Keine Pflichtschichten, keine Mindestzahl an Aufträgen.',
  'Ablehnen hat nie Nachteile, mit und ohne Abo.', 'Ohne Abo siehst du dieselben Aufträge in derselben Reihenfolge.'];
const ICON = { car: 'car', bike: 'bike', foot: 'walk' } as const;

export default function Subscription() {
  const q = useQuery({ queryKey: ['subscription'], queryFn: () => get<{ plans: { id: keyof typeof ICON; label: string; price: number | null }[] }>('/driver/subscription'), enabled: showWithdrawal() });
  const header = <HeaderSub title="Kurier-Abo" />;
  if (!showWithdrawal()) return <Screen header={header}><Empty icon="card" title="Bald verfügbar" text="Das freiwillige Kurier-Abo gibt es noch nicht." /></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  return (
    <Screen header={header}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T accessibilityRole="header" w="bold" size={20} color={C.navy} style={{ flex: 1 }}>Freiwilliges Abo für Kuriere</T><Soon long /></View>
      <T color={C.muted}>Das Abo ist erst in Planung. Du kannst es noch nicht abschließen, und es kostet dich nichts.</T>
      <List>{q.data.plans.map(p => <Row key={p.id} icon={ICON[p.id]} label={p.label} right={<T size={14} color={C.muted}>{p.price == null ? 'Preis noch offen' : `${money(p.price)} im Monat`}</T>} />)}</List>
      <Card padded style={{ gap: 10 }}>{RULES.map(r => <View key={r} style={{ flexDirection: 'row', gap: 10 }}><Icon name="check" size={20} color={C.green} /><T style={{ flex: 1 }}>{r}</T></View>)}</Card>
      <Info icon="alert">Platzhalter für den Anwalt: Laufzeit, Kündigung (Kündigungsknopf) und Widerrufsrecht. Diese Texte fehlen noch, deshalb ist das Abo nicht freigeschaltet.</Info>
    </Screen>
  );
}
