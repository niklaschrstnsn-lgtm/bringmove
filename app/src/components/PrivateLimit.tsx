/* Privat ohne Gewerbe: 250 € im Kalenderjahr (backend/src/privatelimit.ts). Der Server rechnet, die App zeigt nur an. */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, T } from './ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import type { Me } from '@/lib/api';

export type Limit = NonNullable<NonNullable<Me['driver']>['privateLimit']>;
export const REACHED_TEXT = 'Ab 1. Januar kannst du wieder als Privatperson fahren oder jetzt mit Gewerbe weitermachen.';
export const leftOf = (l: Limit) => Math.max(0, l.maxAmount - l.amount);

/** Balken mit Stand, z. B. „140 € von 250 €“ */
export function LimitBar({ l }: { l: Limit }) {
  const color = l.reached || l.near ? C.orange : C.blue;
  return <View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><T w="semibold" size={15.5} color={C.navy}>{`${money(l.amount)} von ${money(l.maxAmount)}`}</T><T size={13.5} color={C.muted}>{l.reached ? 'erreicht' : `noch ${money(leftOf(l))}`}</T></View>
    <View accessibilityRole="progressbar" accessibilityLabel="Stand der Jahresgrenze" aria-valuemin={0} aria-valuemax={l.maxAmount} aria-valuenow={Math.min(l.amount, l.maxAmount)} style={{ height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ height: 6, width: `${Math.min(100, (l.amount / l.maxAmount) * 100)}%`, backgroundColor: color }} /></View>
  </View>;
}
/** Startseite des Kuriers: erst ab 200 € bzw. an der Grenze, vorher nichts */
export function LimitNotice({ me }: { me: Me }) {
  const l = me.driver?.privateLimit;
  if (!l || !(l.near || l.reached)) return null;
  const sent = l.request?.status === 'pending';
  return <Card padded style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="info" size={22} color={C.orange} /><T w="bold" size={16.5} color={C.navy} style={{ flex: 1 }}>{l.reached ? 'Deine Grenze für dieses Jahr ist erreicht' : `Du hast noch ${money(leftOf(l))} frei`}</T></View>
    <T size={14.5}>{sent ? 'Dein Gewerbenachweis wird geprüft. Danach fährst du ohne Grenze weiter.' : l.reached ? `${REACHED_TEXT} Gebuchte Lieferfahrten machst du normal zu Ende.` : 'Ohne Gewerbe gehen 250 € im Kalenderjahr. Mit Gewerbe fährst du ohne Grenze weiter.'}</T>
    <Button label={sent ? 'Stand ansehen' : l.reached ? 'Gewerbe hinzufügen' : 'So geht es weiter'} kind="outline" onPress={() => router.push('/driver/private')} />
  </Card>;
}
